type UnknownRecord = Record<string, unknown>;
export type NamedCountRow = {
  name: string;
  count: number;
};
export type ArtistCountRow = {
  artist: string;
  count: number;
};
export type GrowthRow = {
  month: string;
  count: number;
};
export type TopValueRow = {
  id: number;
  release_id: number | null;
  artist: string;
  title: string;
  year: number | null;
  cover_url: string | null;
  estimated_value: number | null;
};
export type DashboardLastSync = {
  started_at: string | null;
  finished_at: string | null;
  records_synced: number;
  status: string | null;
};
export type DashboardRadarSummary = {
  totalWanted: number;
  activeOpportunities: number;
  belowTarget: number;
  alreadyOwned: number;
};
export type CommunityRow = {
  id: number;
  artist: string;
  title: string;
  year: number | null;
  have: number;
  want: number;
  rating: number | null;
};
export type FolderCountRow = {
  id: number;
  name: string;
  count: number;
};
export type DashboardCommunity = {
  covered: number;
  pending: number;
  mostWanted: CommunityRow[];
  rarest: CommunityRow[];
  hotRatio: CommunityRow[];
};
export type CollectionValuePoint = {
  date: string;
  minimum: number | null;
  median: number | null;
  maximum: number | null;
};
export type DashboardCollectionValue = {
  /** Currency the points are expressed in (the display currency when conversion was possible). */
  currency: string | null;
  history: CollectionValuePoint[];
};
export type DashboardStats = {
  totals: {
    total_records: number;
    total_value: number | null;
    rated_records: number;
    notes_records: number;
    priced_records: number;
    value_pending_records: number;
    value_failed_records: number;
    value_unavailable_records: number;
  };
  /** Counts indexed by stars. Zero is unrated. */
  ratings: number[];
  recentCoverIds: number[];
  genres: NamedCountRow[];
  decades: NamedCountRow[];
  formats: NamedCountRow[];
  labels: NamedCountRow[];
  styles: NamedCountRow[];
  growth: GrowthRow[];
  topValue: TopValueRow[];
  artists: ArtistCountRow[];
  radar: DashboardRadarSummary;
  conditions: NamedCountRow[];
  folders: FolderCountRow[];
  community: DashboardCommunity;
  collectionValue: DashboardCollectionValue;
  lastSync: DashboardLastSync | null;
  displayCurrency: string | null;
};

type TopValueCandidate = Omit<TopValueRow, 'id'> & {
  id: number | null;
};

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asNumber(value: unknown): number;
function asNumber(value: unknown, fallback: number): number;
function asNumber(value: unknown, fallback: null): number | null;
function asNumber(value: unknown, fallback: number | null = 0): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function asNullableNumber(value: unknown): number | null {
  if (value == null || value === '') {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function asText(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

function hasTopValueId(row: TopValueCandidate): row is TopValueRow {
  return row.id != null;
}

function normalizeNamedCountRows(rows: unknown): NamedCountRow[] {
  return asArray(rows)
    .map((row) => {
      const source = asRecord(row);
      return {
        name: asText(source?.name),
        count: asNumber(source?.count),
      };
    })
    .filter((row) => row.name);
}

function normalizeArtistRows(rows: unknown): ArtistCountRow[] {
  return asArray(rows)
    .map((row) => {
      const source = asRecord(row);
      return {
        artist: asText(source?.artist),
        count: asNumber(source?.count),
      };
    })
    .filter((row) => row.artist);
}

function normalizeGrowthRows(rows: unknown): GrowthRow[] {
  return asArray(rows)
    .map((row) => {
      const source = asRecord(row);
      return {
        month: asText(source?.month),
        count: asNumber(source?.count),
      };
    })
    .filter((row) => row.month);
}

function normalizeTopValueRows(rows: unknown): TopValueRow[] {
  return asArray(rows)
    .map((row): TopValueCandidate => {
      const source = asRecord(row);
      return {
        id: asNumber(source?.id, null),
        release_id: asNumber(source?.release_id, null),
        artist: asText(source?.artist, '-'),
        title: asText(source?.title, '-'),
        year: asNullableNumber(source?.year),
        cover_url: typeof source?.cover_url === 'string' ? source.cover_url : null,
        estimated_value: asNullableNumber(source?.estimated_value),
      };
    })
    .filter(hasTopValueId);
}

function normalizeCommunityRows(rows: unknown): CommunityRow[] {
  return asArray(rows).flatMap((row) => {
    const source = asRecord(row);
    const id = asNumber(source?.id, null);
    if (id == null) {
      return [];
    }

    return [{
      id,
      artist: asText(source?.artist, '-'),
      title: asText(source?.title, '-'),
      year: asNullableNumber(source?.year),
      have: asNumber(source?.have),
      want: asNumber(source?.want),
      rating: asNullableNumber(source?.rating),
    }];
  });
}

function normalizeFolderRows(rows: unknown): FolderCountRow[] {
  return asArray(rows).flatMap((row) => {
    const source = asRecord(row);
    const id = asNumber(source?.id, null);
    return id == null ? [] : [{ id, name: asText(source?.name, `#${id}`), count: asNumber(source?.count) }];
  });
}

function normalizeCommunity(community: unknown): DashboardCommunity {
  const source = asRecord(community) ?? {};
  return {
    covered: asNumber(source.covered),
    pending: asNumber(source.pending),
    mostWanted: normalizeCommunityRows(source.mostWanted),
    rarest: normalizeCommunityRows(source.rarest),
    hotRatio: normalizeCommunityRows(source.hotRatio),
  };
}

function normalizeCollectionValue(value: unknown): DashboardCollectionValue {
  const source = asRecord(value) ?? {};
  return {
    currency: typeof source.currency === 'string' ? source.currency : null,
    history: asArray(source.history).flatMap((row) => {
      const point = asRecord(row);
      const date = asText(point?.date);
      return date ? [{
        date,
        minimum: asNullableNumber(point?.minimum),
        median: asNullableNumber(point?.median),
        maximum: asNullableNumber(point?.maximum),
      }] : [];
    }),
  };
}

function normalizeLastSync(lastSync: unknown): DashboardLastSync | null {
  if (!lastSync || typeof lastSync !== 'object') {
    return null;
  }

  const source = asRecord(lastSync);
  return {
    started_at: typeof source?.started_at === 'string' ? source.started_at : null,
    finished_at: typeof source?.finished_at === 'string' ? source.finished_at : null,
    records_synced: asNumber(source?.records_synced),
    status: typeof source?.status === 'string' ? source.status : null
  };
}

function normalizeRadarSummary(radar: unknown): DashboardRadarSummary {
  const source = asRecord(radar) ?? {};

  return {
    totalWanted: asNumber(source.totalWanted),
    activeOpportunities: asNumber(source.activeOpportunities),
    belowTarget: asNumber(source.belowTarget),
    alreadyOwned: asNumber(source.alreadyOwned),
  };
}

export function normalizeDashboardStats(payload: UnknownRecord = {}): DashboardStats {
  const totals = asRecord(payload?.totals) ?? {};
  const ratings = asArray(payload?.ratings);

  return {
    totals: {
      total_records: asNumber(totals.total_records),
      total_value: asNullableNumber(totals.total_value),
      rated_records: asNumber(totals.rated_records),
      notes_records: asNumber(totals.notes_records),
      priced_records: asNumber(totals.priced_records),
      value_pending_records: asNumber(totals.value_pending_records),
      value_failed_records: asNumber(totals.value_failed_records),
      value_unavailable_records: asNumber(totals.value_unavailable_records)
    },
    recentCoverIds: asArray(payload.recentCoverIds)
      .map(value => asNumber(value)).filter(id => Number.isSafeInteger(id) && id > 0).slice(0, 3),
    ratings: Array.from({ length: 6 }, (_, index) => Math.max(0, Math.trunc(asNumber(ratings[index])))),
    genres: normalizeNamedCountRows(payload.genres),
    decades: normalizeNamedCountRows(payload.decades),
    formats: normalizeNamedCountRows(payload.formats),
    labels: normalizeNamedCountRows(payload.labels),
    styles: normalizeNamedCountRows(payload.styles),
    growth: normalizeGrowthRows(payload.growth),
    topValue: normalizeTopValueRows(payload.topValue),
    artists: normalizeArtistRows(payload.artists),
    radar: normalizeRadarSummary(payload.radar),
    conditions: normalizeNamedCountRows(payload.conditions),
    folders: normalizeFolderRows(payload.folders),
    community: normalizeCommunity(payload.community),
    collectionValue: normalizeCollectionValue(payload.collectionValue),
    lastSync: normalizeLastSync(payload.lastSync),
    displayCurrency: typeof payload.displayCurrency === 'string' ? payload.displayCurrency : null
  };
}

export function getDashboardBadgeGenres(
  stats: Record<string, unknown> | null | undefined,
  limit = 5,
): NamedCountRow[] {
  return asArray(stats?.genres).slice(0, limit) as NamedCountRow[];
}
