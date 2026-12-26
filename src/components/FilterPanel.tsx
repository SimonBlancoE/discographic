import { useEffect, useId, useMemo, useState } from 'react';
import { useI18n } from '../lib/I18nContext';
import { foldSearchText, UNGRADED_CONDITION, type CollectionFilters } from '../../shared/collectionFilters.js';
import type { CollectionFilterOptions, FilterKey } from '../lib/types';

type FilterItem = {
  key: FilterKey;
  label: string;
  options: Array<{ value: string; label: string }>;
};

function toOptions(values: Array<string | number>, format: (value: string) => string = (value) => value) {
  return values.map((value) => ({ value: String(value), label: format(String(value)) }));
}

function NameFilter({ name, value, names, onChange }: { name: 'artist' | 'label'; value: string; names: string[]; onChange: (value: string) => void }) {
  const { t } = useI18n();
  const id = useId();
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  const folded = useMemo(() => names.map(foldSearchText), [names]);
  const query = foldSearchText(draft);
  const matches = !query || draft === value ? names : names.filter((_, index) => folded[index].includes(query));

  // Native completion keeps the keyboard and mobile picker. Only mount a
  // short list, even when thousands of different names are available.
  function commit() {
    if (draft === value) return;
    const exact = names.filter((_, index) => folded[index] === query);
    const next = !query ? '' : exact.includes(draft) ? draft : exact.length === 1 ? exact[0] : value;
    setDraft(next);
    if (next !== value) onChange(next);
  }
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-xs uppercase tracking-[0.14em] text-slate-400">
      <span>{t(`collection.${name}`)}</span>
      <input type="search" name={name} value={draft} list={id} placeholder={t(name === 'artist' ? 'collection.findArtist' : 'collection.findLabel')} title={t('collection.nameHint')}
        onChange={event => {
          const text = event.target.value;
          setDraft(text);
          if ((!text || names.includes(text)) && text !== value) onChange(text);
        }}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Enter') commit();
          if (event.key === 'Escape') setDraft(value);
        }}
        onBlur={commit}
        className={`field-input min-w-0 normal-case tracking-normal ${value ? 'border-brand-300/50' : ''}`}
      />
      <datalist id={id}>{matches.slice(0, 60).map(label => <option key={label} value={label} />)}</datalist>
      {draft !== value && <span role="status" className="normal-case tracking-normal">
        {matches.length ? t('collection.nameHint') : t('collection.noName')}
      </span>}
    </label>
  );
}

function FilterPanel({
  filters,
  options,
  onChange,
  onReset,
}: {
  filters: CollectionFilters;
  options: CollectionFilterOptions;
  onChange: (key: FilterKey, value: string) => void;
  onReset: () => void;
}) {
  const { t } = useI18n();

  const items: FilterItem[] = [
    { key: 'artist', label: t('collection.artist'), options: (options.artists?.length ?? 0) > 100 ? [] : toOptions(options.artists || []) },
    { key: 'genre', label: t('collection.genre'), options: toOptions(options.genres || []) },
    { key: 'style', label: t('collection.style'), options: toOptions(options.styles || []) },
    { key: 'decade', label: t('collection.decade'), options: toOptions(options.decades || [], (value) => `${value}s`) },
    { key: 'format', label: t('collection.format'), options: toOptions(options.formats || []) },
    { key: 'rating', label: t('collection.rating'), options: [
      ...toOptions([5, 4, 3, 2, 1], value => '★'.repeat(Number(value)) + ' · ' + value),
      { value: '0', label: t('collection.unrated') },
    ] },
    { key: 'label', label: t('collection.label'), options: options.labels?.length > 100 ? [] : toOptions(options.labels || []) },
  ];

  if (options.folders?.length) {
    items.push({
      key: 'folder',
      label: t('collection.folder'),
      options: options.folders.map((folder) => ({ value: String(folder.id), label: `${folder.name} (${folder.count})` })),
    });
  }

  if (options.conditions) {
    items.push({
      key: 'condition',
      label: t('collection.condition'),
      options: [
        ...toOptions(options.conditions),
        { value: UNGRADED_CONDITION, label: t('condition.ungraded') },
      ],
    });
  }

  return (
    <div className="glass-panel flex flex-col gap-4 p-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-lg text-slate-100">{t('collection.filtersTitle')}</h3>
          <p className="text-sm text-slate-400">{t('collection.filtersSubtitle')}</p>
        </div>
        <button type="button" onClick={onReset} className="text-sm text-brand-200 transition hover:text-brand-100">
          {t('collection.clearFilters')}
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
        {items.map(item => item.key === 'label' && options.labels?.length > 100 ? (
          <NameFilter key="label" name="label" names={options.labels} value={filters.label} onChange={value => onChange('label', value)} />
        ) : item.key === 'artist' && options.artists && options.artists.length > 100 ? (
          <NameFilter key="artist" name="artist" names={options.artists} value={filters.artist} onChange={value => onChange('artist', value)} />
        ) : (
          <label key={item.key} className="flex min-w-0 flex-col gap-1.5 text-xs uppercase tracking-[0.14em] text-slate-400">
            <span>{item.label}</span>
            <select
              name={item.key}
              value={filters[item.key] || ''}
              onChange={(event) => onChange(item.key, event.target.value)}
              className={`field-input normal-case tracking-normal ${filters[item.key] ? 'border-brand-300/50' : ''}`}
            >
              <option value="" className="bg-slate-950">{t('collection.all')}</option>
              {item.options.map((option) => (
                <option key={option.value} value={option.value} className="bg-slate-950">
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
    </div>
  );
}

export default FilterPanel;
