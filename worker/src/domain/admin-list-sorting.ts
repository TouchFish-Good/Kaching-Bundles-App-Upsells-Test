export const storeSortKeys = ['handle', 'storeId', 'campaignCount', 'status', 'subscriptionState', 'plan', 'expiryAt', 'nextStartsAt', 'installedAt', 'updatedAt'] as const;
export const campaignSortKeys = ['name', 'shopHandle', 'status', 'platformDiscountState', 'scope', 'tierCount', 'revision', 'updatedAt'] as const;
export type AdminListSort = { sortBy: string; sortDirection: 'asc' | 'desc' };

export function parseAdminListSort(kind: 'stores' | 'campaigns', sortBy?: string, sortDirection?: string): AdminListSort | null {
  const key = sortBy ?? (kind === 'stores' ? 'updatedAt' : 'shopHandle');
  const direction = sortDirection ?? (sortBy ? 'asc' : kind === 'stores' ? 'desc' : 'asc');
  const keys: readonly string[] = kind === 'stores' ? storeSortKeys : campaignSortKeys;
  return keys.includes(key) && ['asc', 'desc'].includes(direction) ? { sortBy: key, sortDirection: direction as 'asc' | 'desc' } : null;
}

// Only server-owned expressions reach ORDER BY; client strings select an allowlisted key.
export function adminSortOrder(sort: AdminListSort, expressions: Record<string, readonly string[]>, tieBreaker: string): string {
  if (!Object.hasOwn(expressions, sort.sortBy) || !['asc', 'desc'].includes(sort.sortDirection)) throw new Error('Invalid admin sorting');
  return [...expressions[sort.sortBy].flatMap(expression => [`(${expression}) IS NULL ASC`, `${expression} ${sort.sortDirection.toUpperCase()}`]), tieBreaker].join(', ');
}
