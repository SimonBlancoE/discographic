import type { ReleasePagination } from '../../shared/contracts/release.js';

function positive(value: unknown, fallback: number) {
  const num = typeof value === 'string' ? Number(value) : NaN;
  return Number.isSafeInteger(num) && num > 0 ? num : fallback;
}

export function paginate(query: { page?: unknown; limit?: unknown }, total: number): ReleasePagination {
  const limit = Math.min(100, positive(query.limit, 25));
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return { page: Math.min(totalPages, positive(query.page, 1)), limit, total, totalPages };
}
