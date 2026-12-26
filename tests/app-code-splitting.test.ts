import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const lazyPages = [
  'Dashboard',
  'Collection',
  'Radar',
  'RadarReleaseDetail',
  'CollectionWall',
  'ReleaseDetail',
  'Settings',
  'Login',
  'Setup'
];

describe('App route code splitting', () => {
  it('lazy loads page modules instead of statically importing them', () => {
    for (const page of lazyPages) {
      expect(appSource).not.toContain(`import ${page} from './pages/${page}'`);
      expect(appSource).toContain(`const ${page} = lazy(() => import('./pages/${page}'))`);
    }
  });

  it('wraps lazy routes with Suspense using the existing app loading copy', () => {
    const imports = appSource.match(/import \{([^}]+)\} from 'react'/)?.[1].split(',').map(name => name.trim());
    expect(imports).toEqual(expect.arrayContaining(['lazy', 'Suspense']));
    expect(appSource).toContain('<Suspense fallback={<AppLoading />}>');
    expect(appSource).toContain("t('app.loading')");
  });

  it('exposes Radar as its own navigation entry and route', () => {
    expect(appSource).toContain("to=\"/radar\"");
    expect(appSource).toContain("t('nav.radar')");
    expect(appSource).toContain('<Route path="/radar" element={<Radar />} />');
    expect(appSource).toContain('<Route path="/radar/:id" element={<RadarReleaseDetail />} />');
  });
});
