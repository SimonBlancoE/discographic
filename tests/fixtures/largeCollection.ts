// One instance per row, with a second copy of every tenth edition. A partial
// last page exercises both the count and the coverage checks in Discogs sync.
export const COLLECTION_SIZE = 12_037;
export const WANTLIST_SIZE = 2_603;

export function collectionItem(index: number) {
  const edition = index % 10 === 9 ? index - 1 : index;
  return {
    instance_id: 100_000 + index,
    rating: index % 6,
    folder_id: 1 + (index % 3),
    date_added: new Date(Date.UTC(2026, 9, 1) - index * 36_000_000).toISOString(),
    notes: [
      ...(index % 4 ? [{ field_id: 1, value: 'Very Good Plus (VG+)' }] : []),
      ...(index % 7 === 0 ? [{ field_id: 3, value: 'First pressing' }] : []),
    ],
    basic_information: {
      id: 200_000 + edition,
      title: edition === 0 ? 'Días de verano 100%_' : `Session ${edition % 811}`,
      artists: [{ name: edition === 0 ? 'Ángela Ruiz' : `Artist ${edition % 237}` }],
      year: edition % 17 ? 1950 + edition % 75 : 0,
      genres: [edition % 2 ? 'Jazz' : 'Electronic'],
      styles: [edition % 2 ? 'Fusion' : 'Ambient'],
      formats: [{ name: edition % 3 ? 'Vinyl' : 'CD', qty: '1' }],
      labels: [{ name: `Label ${edition % 3201}`, catno: `DSC-${edition}` }],
    },
  };
}

export function fixturePage(url: URL) {
  const page = Number(url.searchParams.get('page'));
  const perPage = Number(url.searchParams.get('per_page'));
  if (!Number.isInteger(page) || page < 1 || perPage !== 100) throw new Error('Invalid Discogs page');
  const wants = url.pathname.endsWith('/wants');
  const items = wants ? WANTLIST_SIZE : COLLECTION_SIZE;
  const offset = (page - 1) * perPage;
  const rows = Array.from({ length: Math.min(perPage, items - offset) }, (_, i) => {
    const index = offset + i;
    if (!wants) return collectionItem(index);
    const { date_added, basic_information } = collectionItem(index);
    const id = (index % 2 ? 300_000 : 200_000) + index;
    return { id, date_added, basic_information: { ...basic_information, id } };
  });
  return {
    pagination: { page, per_page: perPage, pages: Math.ceil(items / perPage), items },
    [wants ? 'wants' : 'releases']: rows,
  };
}
