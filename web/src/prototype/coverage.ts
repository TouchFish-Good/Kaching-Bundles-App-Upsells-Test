import type { Campaign } from "./model";

export type PrototypeScope = import('./product-scope').ScopeOption;
export type PrototypeCoverage = { state: "clear" | "conflict" | "unverified"; campaigns: Campaign[] };
export type CollectionPriorityNotice = { productTitle: string; campaignName: string; discountName: string };

export function findPrototypeCoverageConflicts(
  campaigns: Campaign[],
  scope: PrototypeScope,
  product: string,
  editingId?: string,
): PrototypeCoverage {
  if (scope === "Product collections") return { state: "unverified", campaigns: [] };
  const conflicts = campaigns.filter((campaign) => {
    if (campaign.id === editingId || !["Active", "Scheduled"].includes(campaign.status)) return false;
    if (scope === "All products" || campaign.products === "All eligible products") return true;
    return campaign.products === product || campaign.products.startsWith(`${product},`);
  });
  return { state: conflicts.length ? "conflict" : "clear", campaigns: conflicts };
}

export function findCollectionPriorityNotices(campaigns: Campaign[], products: Array<{ id: string; title: string }>, editingId?: string,
  schedule?: { startsAt?: string; endsAt?: string; neverExpires?: boolean }): CollectionPriorityNotice[] {
  const overlaps = (other: Campaign) => {
    if (!schedule) return true;
    const start = (date?: string) => date ? Date.parse(date) : -Infinity;
    const end = (date?: string, never?: boolean) => date && !never ? Date.parse(date) : Infinity;
    return start(other.startsAt) < end(schedule.endsAt, schedule.neverExpires)
      && start(schedule.startsAt) < end(other.endsAt, other.neverExpires);
  };
  const directCampaigns = campaigns.filter((campaign) => campaign.id !== editingId && ["Active", "Scheduled"].includes(campaign.status) && campaign.scope?.kind === 'products' && overlaps(campaign));
  const notices: CollectionPriorityNotice[] = [];
  for (const product of products) {
    for (const campaign of directCampaigns) {
      if (campaign.scope?.productIds?.includes(product.id) && !campaign.scope.excludedProductIds?.includes(product.id)) notices.push({ productTitle: product.title, campaignName: campaign.name, discountName: campaign.discountName?.trim() || campaign.name });
    }
  }
  return notices;
}
