import type Database from 'better-sqlite3';
import { parseJsonArray } from './jsonStorage.js';

function fold(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC').replace(/\s+/g, ' ').trim();
}

// Only index visible text and catalogue numbers, never JSON keys or resource URLs.
export function catalogText(artist: unknown, title: unknown, labels: unknown): string {
  const values = [artist, title];
  for (const label of parseJsonArray(labels)) {
    if (typeof label === 'string') values.push(label);
    else if (label && typeof label === 'object') {
      const { name, catno } = label as Record<string, unknown>;
      values.push(name, catno);
    }
  }
  return fold(values.filter(value => typeof value === 'string').join(' '));
}

export function migrateCatalogSearch(db: Database.Database) {
  db.function('catalog_text', { deterministic: true }, catalogText);
  if (!db.prepare("SELECT 1 FROM pragma_table_info('releases') WHERE name = 'search_text'").get()) {
    db.exec('ALTER TABLE releases ADD COLUMN search_text TEXT');
  }
  // Old installations and inserts by older clients are searchable before the next sync.
  // Keep the trigger plain SQL so older connections can still update the original fields.
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS release_catalog_changed
    AFTER UPDATE OF artist, title, labels ON releases
    WHEN NEW.search_text IS OLD.search_text AND NEW.search_text IS NOT NULL AND
      (NEW.artist IS NOT OLD.artist OR NEW.title IS NOT OLD.title OR NEW.labels IS NOT OLD.labels)
    BEGIN
      UPDATE releases SET search_text = NULL WHERE id = NEW.id;
    END;
    UPDATE releases SET search_text = catalog_text(artist, title, labels) WHERE search_text IS NULL;
  `);
}

export function catalogSearch(search: string, source: 'collection' | 'radar') {
  const clauses: string[] = [];
  const params: (number | string)[] = [];
  const column = source === 'collection'
    ? 'COALESCE(search_text, catalog_text(artist, title, labels))'
    : "catalog_text(artist, title, NULL) || ' ' || catalog_text(local_note, '', NULL)";
  const words = fold(search).split(' ').filter(Boolean);
  // Bound SQL expression depth even for a pasted paragraph.
  if (words.length > 16) words.push(words.splice(15).join(' '));
  for (const word of words) {
    if (/^#\d+$/.test(word)) {
      clauses.push('release_id = ?');
      params.push(word.slice(1));
    } else {
      clauses.push(`instr(${column}, ?) > 0`);
      params.push(word);
    }
  }
  return { clauses, params };
}
