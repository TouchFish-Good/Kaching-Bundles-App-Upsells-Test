import { offerModuleOrder, type OfferModuleConfig } from '../../../shared/offer-core.mjs';
import type { Hono } from 'hono';
import { D1SessionStore } from '../db/sessions';
import { resolveStorefrontCollections } from '../services/storefront-collections';
import { bodyLimit } from 'hono/body-limit';
import { hasExpiredStorefrontCountdown, isCampaignLive, type Campaign, type CampaignScope } from '../domain/campaign';
import { D1CampaignRepository } from '../db/campaigns';
import { D1TranslationRepository } from '../db/translations';
import type { Env } from '../env';
import type { AuthContext } from '../auth/session';
import { requirePublicRateLimit } from '../auth/rate-limit';
import { D1SubscriptionRepository } from '../db/subscriptions';
import { hasSubscriptionAccess } from './subscription-access';
import { normalizeStorefrontLocale } from '../services/locales';
import { resolveStorefrontMarketId } from '../services/storefront-market';
import { hasEnabledOffers, offerConfigDigest, offerSelections, validOfferSelection, type OfferSelection } from '../services/offer-config';
import { supportedOfferFunction } from '../services/discounts';
import { OFFER_INDEX_NAMESPACE, OFFER_INDEX_KEY } from '../services/offer-index';
import { resolveQueuedOfferPreview } from '../services/offer-preview';
import { requireShoplineSession } from '../auth/session';
import { requireSubscriptionAccess } from './subscription-access';

type App = Hono<{ Bindings: Env; Variables: { auth: AuthContext } }>;

type CollectionContext = { complete: boolean; ids: string[] };

function includesProduct(scope: CampaignScope, productId: string, collections?: CollectionContext): boolean {
  if (scope.excludedProductIds?.includes(productId)) return false;
  if (scope.kind === 'all') return true;
  // Theme membership is display context only; never persist it or use it for checkout.
  // A new theme reporting an empty/incomplete list must not fall back to a stale snapshot.
  if (scope.kind === 'collections' && collections) {
    return collections.complete && (scope.collectionIds ?? []).some((id) => collections.ids.includes(id));
  }
  return (scope.kind === 'collections' ? scope.resolvedProductIds : scope.productIds)?.includes(productId) === true;
}

function scopePriority(scope: CampaignScope): number {
  if (scope.kind === 'products') return 3;
  if (scope.kind === 'collections') return 2;
  return scope.excludedProductIds?.length ? 1 : 0;
}

// Keep existing embedded theme validators compatible with newly saved positions.
function publicOfferModule(module: OfferModuleConfig): OfferModuleConfig {
  const result = {...module};
  delete result.displayOrder;
  return result;
}

function publicCampaign(campaign: Campaign) {
  return {
    id: campaign.id, name: campaign.name, revision: campaign.revision,
    ...(campaign.endsAt ? { endsAt: campaign.endsAt } : {}),
    tiers: [...campaign.tiers].sort((left, right) => left.displayOrder - right.displayOrder).map((tier) => ({
      tierId: tier.tierId, quantity: tier.quantity, discountType: tier.discountType,
      ...(tier.discountValue === undefined ? {} : { discountValue: tier.discountValue }),
      ...(tier.marketOverrides ? { marketOverrides: tier.marketOverrides } : {}),
      ...(tier.label ? { label: tier.label } : {}), ...(tier.subtitle ? { subtitle: tier.subtitle } : {}),
      ...(tier.tag ? { tag: tier.tag } : {}), ...(tier.recommended ? { recommended: true } : {}),
      ...(tier.countdown ? { countdown: tier.countdown } : {}), ...(tier.scratchCard ? { scratchCard: tier.scratchCard } : {}),
    })), ...(campaign.widget ? { widget: campaign.widget } : {}),
  };
}

export function registerStorefrontRoutes(app: App): void {
  // Anonymous display identity only. Never returns tokens, drafts or discount pricing.
  app.get('/public/quantity-breaks/cart-badges', async c => {
    c.header('Cache-Control', 'no-store');
    c.header('Access-Control-Allow-Origin', '*');
    try {
      const sessions = new D1SessionStore(c.env.DB, c.env.TOKEN_ENCRYPTION_KEY);
      const shopId = c.req.query('shopId');
      if (shopId !== undefined && !/^\d{1,64}$/.test(shopId)) return c.json({error:'Invalid shop identity.'}, 400);
      const shop = shopId ? await sessions.getInstalledHandleByStoreId(shopId) : c.req.query('shop');
      if (!shop || !/^[a-z0-9][a-z0-9-]{0,127}$/i.test(shop)) return c.json({error:'Invalid shop identity.'}, 400);
      if (shopId && c.req.query('shop') !== undefined && c.req.query('shop') !== shop) return c.json({error:'Shop identity mismatch.'}, 400);
      const empty = {version:1, discountIds:[] as string[], sources:[] as Array<{id:string;campaignId:string;name:string}>};
      const installed = await sessions.installationScope(shop);
      const limited = await requirePublicRateLimit(c.req.raw, c.env, installed ? shop : '');
      if (limited) return limited;
      if (!installed?.storeId || (shopId && installed.storeId !== shopId) || !hasSubscriptionAccess(await new D1SubscriptionRepository(c.env.DB).readEntitlement(c.env.SHOPLINE_APP_KEY, shop))) return c.json(empty);
      const repository = new D1CampaignRepository(c.env.DB), now = c.env.now?.() ?? Date.now();
      const discountIds: string[] = [], sources: Array<{id:string;campaignId:string;name:string}> = [];
      for (const {campaign, discountId} of await repository.listPublished(shop, now)) {
        if (discountId) { discountIds.push(discountId); sources.push({id:discountId,campaignId:campaign.id,name:campaign.name}); }
      }
      if (sources.length && (await sessions.installationScope(shop))?.cacheKey !== installed.cacheKey) return c.json(empty);
      return c.json({version:1, discountIds:[...new Set(discountIds)], sources});
    } catch { return c.json({error:'Badge identity unavailable.'}, 503); }
  });

  app.use('/public/quantity-breaks/campaign', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    c.header('Access-Control-Allow-Origin', '*');
    await next();
    if (c.res.status === 429) c.header('Access-Control-Expose-Headers', 'Retry-After');
  });
  app.on(['GET', 'POST'], '/public/quantity-breaks/campaign', bodyLimit({ maxSize: 128 * 1024 }), async (c) => {
    let params: URLSearchParams;
    if (c.req.method === 'POST') {
      if (c.req.header('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/x-www-form-urlencoded') return c.json({ error: 'Expected form data.' }, 415);
      params = new URLSearchParams(await c.req.text());
    } else params = new URL(c.req.url).searchParams;
    const v2 = params.get('clientFeatures') === 'gift-bundles-v1';
    let shop = params.get('shop');
    const shopId = params.get('shopId');
    const os21 = params.get('themeVersion') === '2.1';
    if (shopId !== null) {
      if (!os21 || !/^\d{1,64}$/.test(shopId)) return c.json({ error: 'Invalid shop identity.' }, 400);
      const resolved = await new D1SessionStore(c.env.DB, c.env.TOKEN_ENCRYPTION_KEY).getInstalledHandleByStoreId(shopId);
      if (!resolved) return c.json({ error: 'No published campaign for this product.' }, 404);
      if (shop && shop !== resolved) return c.json({ error: 'Shop identity mismatch.' }, 400);
      shop = resolved;
    }
    if (os21 && !shopId) return c.json({ error: 'Shop ID required for OS2.1.' }, 400);
    const productId = params.get('productId');
    if (!shop || !/^[a-z0-9][a-z0-9-]{0,127}$/i.test(shop) || !productId || !/^[a-z0-9][a-z0-9_-]{0,127}$/i.test(productId)) return c.json({ error: 'Valid shop and productId are required.' }, 400);
    let collections: CollectionContext | undefined;
    if (c.req.method === 'POST' || params.has('collectionsComplete') || params.has('collectionIds')) {
      const complete = params.get('collectionsComplete');
      const ids = params.get('collectionIds') ? params.get('collectionIds')!.split(',') : [];
      const count = params.get('collectionCount');
      if (!['true', 'false'].includes(complete ?? '') || ids.length > 1000 || ids.some((id) => !/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(id)) || new Set(ids).size !== ids.length || !/^\d{1,7}$/.test(count ?? '') || (complete === 'true' && Number(count) !== ids.length)) {
        return c.json({ error: 'Invalid product collection context.' }, 400);
      }
      collections = { complete: complete === 'true', ids };
    }
    try {
      const sessions = new D1SessionStore(c.env.DB, c.env.TOKEN_ENCRYPTION_KEY);
      const installed = await sessions.installationScope(shop);
      const limited = await requirePublicRateLimit(c.req.raw, c.env, installed ? shop : '');
      if (limited) return limited;
      if (!installed || (v2 && !installed.storeId) || (shopId && installed.storeId !== shopId)) return c.json({ error: 'No published campaign for this product.' }, 404);
      const entitlement = await new D1SubscriptionRepository(c.env.DB).readEntitlement(c.env.SHOPLINE_APP_KEY, shop);
      if (!hasSubscriptionAccess(entitlement)) {
        return c.json({ error: 'No published campaign for this product.' }, 404);
      }
      const now = v2 ? (c.env.now?.() ?? Date.now()) : Date.now();
      const repository = new D1CampaignRepository(c.env.DB);
      // Main eligibility follows campaign scope; accessory identity is per cart line.
      const scheduled = (await repository.listPublished(shop, now, true)).map(row => row.campaign);
      const published = scheduled.filter(campaign => isCampaignLive(campaign, now) && !hasExpiredStorefrontCountdown(campaign, now));
      // OS 2.1 resolves live category membership at the boundary. Avoid an
      // Admin lookup now or sending future offer details to the storefront.
      const future = scheduled.filter(({ startsAt, scope }) =>
        Date.parse(startsAt ?? '') > now && !scope.excludedProductIds.includes(productId) &&
        ((os21 && scope.kind === 'collections') || includesProduct(scope, productId, collections)));
      const nextStart = (priority = -1) => {
        const start = Math.min(...future.filter(item => scopePriority(item.scope) >= priority).map(item => Date.parse(item.startsAt!)));
        return Number.isFinite(start) ? { nextChangeAt: new Date(start).toISOString() } : {};
      };
      // Legacy published rules have generated accessory exclusions. Keep their
      // public behavior until the new Function and rules have been verified.
      if (c.env.SHOPLINE_MAIN_LINE_ELIGIBILITY_ENABLED !== 'true' && published.some(campaign => offerSelections(campaign).some(selection => selection.productId === productId))) {
        return c.json({ error: 'No published campaign for this product.' }, 404);
      }
      const candidates = published.filter(campaign => !campaign.scope.excludedProductIds?.includes(productId) && ((os21 && campaign.scope.kind === 'collections') || includesProduct(campaign.scope, productId, collections)));
      if (os21 && !candidates.some(campaign => campaign.scope.kind === 'products' && includesProduct(campaign.scope, productId)) && candidates.some(campaign => campaign.scope.kind === 'collections')) {
        collections = { complete: true, ids: await resolveStorefrontCollections(shop, productId, c.env, v2, installed.cacheKey) };
      }
      // An incomplete theme list cannot rule out a higher-priority category.
      if (collections?.complete === false && published.some(({ scope }) =>
        scope.kind === 'collections' && !scope.excludedProductIds.includes(productId)) &&
        !candidates.some(({ scope }) => scope.kind === 'products')) {
        return c.json({ error: 'No published campaign for this product.' }, 404);
      }
      const matches: Campaign[] = [];
      for (const campaign of candidates) {
        if (!includesProduct(campaign.scope, productId, collections)) continue;
        matches.push(campaign);
      }
      if (!matches.length) return c.json({ ...nextStart(), error: 'No published campaign for this product.' }, 404);
      const priority = Math.max(...matches.map((campaign) => scopePriority(campaign.scope)));
      const preferred = matches.filter((campaign) => scopePriority(campaign.scope) === priority);
      // Same ordering as productRuleMatch in the Function. Never use updatedAt.
      const newestWins = priority === 2 || priority === 1;
      if (newestWins) preferred.sort((left, right) =>
        (right.createdAtMs ?? 0) - (left.createdAtMs ?? 0) || (right.id > left.id ? 1 : right.id < left.id ? -1 : 0));
      if (preferred.length > 1 && !newestWins) return c.json({ error: 'Multiple published campaigns match this product.' }, 409);
      const requested = params.get('locale') ?? '';
      const locale = normalizeStorefrontLocale(requested) ??
        (/^[a-z]{2,3}(?:-[a-z0-9]{2,8}){1,3}$/i.test(requested) ? requested : 'en');
      const copy: Record<string, string> = await new D1TranslationRepository(c.env.DB).readStorefront(shop, locale).catch(() => ({}));
      const countryCode = params.get('countryCode') ?? undefined;
      const marketId = await resolveStorefrontMarketId(shop, countryCode, c.env, v2, installed.cacheKey);
      const selected = preferred[0];
      const digest = v2 && hasEnabledOffers(selected) ? await offerConfigDigest(selected) : null;
      const latest = await repository.get(shop, selected.id);
      if (!latest || latest.revision !== selected.revision) return c.json({ error: 'Campaign revision changed.', code: 'STALE_REVISION' }, 409);
      const currentNow = v2 ? (c.env.now?.() ?? Date.now()) : Date.now();
      if (!isCampaignLive(latest, currentNow) || hasExpiredStorefrontCountdown(latest, currentNow) || (await repository.getPublication(shop, selected.id)).state !== 'active' || (await sessions.installationScope(shop))?.cacheKey !== installed.cacheKey || !hasSubscriptionAccess(await new D1SubscriptionRepository(c.env.DB).readEntitlement(c.env.SHOPLINE_APP_KEY, shop))) return c.json({ error: 'No published campaign for this product.' }, 404);
      if (digest) {
        return c.json({ ...nextStart(priority), version: 2, clientFeatures: 'gift-bundles-v1', campaign: { ...publicCampaign(selected), shopHandle:shop, ...(marketId ? { marketId } : {}), widgetTitle: copy['widget.title']?.trim() ?? '', copy,
          ...(selected.gifts?.enabled ? { gifts: publicOfferModule(selected.gifts) } : {}), ...(selected.bundles?.enabled ? { bundles: publicOfferModule(selected.bundles) } : {}),
          offerModuleOrder: offerModuleOrder(selected.gifts, selected.bundles),
          offerTitles: { gifts: copy['widget.gifts.title'] ?? '🎁 Free gifts with your order', bundles: copy['widget.bundles.title'] ?? 'Frequently Bought Together' },
          catalogSource: 'theme', catalogIndex: { namespace: OFFER_INDEX_NAMESPACE, key: OFFER_INDEX_KEY, version: 1, digest },
          offerCapability: { protocol: 'gift-bundles-v1', functionVerified: supportedOfferFunction(shop, c.env) },
        } });
      }
      return c.json({ ...nextStart(priority), campaign: { ...publicCampaign(preferred[0]), shopHandle:shop, ...(marketId ? { marketId } : {}), widgetTitle: copy['widget.title']?.trim() ?? '', copy } });
    } catch { return c.json({ error: 'Campaign data is unavailable.' }, 503); }
  });
  for (const path of ['/api/quantity-breaks/offer-preview', '/api/quantity-breaks/gifts/preview', '/api/quantity-breaks/bundles/preview']) app.post(path, bodyLimit({ maxSize: 64 * 1024 }), async c => {
    c.header('Cache-Control', 'no-store');
    const session = await requireShoplineSession(c.req.raw, c.env);
    if (session instanceof Response) return session;
    c.set('auth', session);
    const denied = await requireSubscriptionAccess(c.env.DB, c.env.SHOPLINE_APP_KEY, session.handle);
    if (denied) return denied;
    const limited = await requirePublicRateLimit(c.req.raw, c.env, session.handle); if (limited) return limited;
    let body: { selection?: OfferSelection[]; marketId?: string; currencyCode?: string; countryCode?: string; locale?: string; revision?: string };
    try { body = await c.req.json(); } catch { return c.json({ error: 'Invalid preview payload.' }, 400); }
    if (!body || !validOfferSelection(body.selection) || typeof body.revision !== 'string' || !body.revision || body.revision.length > 128 || [body.marketId, body.currencyCode, body.countryCode, body.locale].some(value => value !== undefined && (typeof value !== 'string' || value.length > 128))) return c.json({ error: 'Invalid preview payload.' }, 400);
    const locale = normalizeStorefrontLocale(body.locale) ?? 'en';
    try {
      const result = await resolveQueuedOfferPreview(session, body.selection, body, c.req.raw.signal);
      if (result.retryAfter) c.header('Retry-After', String(result.retryAfter));
      return c.json({ version: 2, revision: body.revision, locale, marketId: body.marketId ?? null, currencyCode: body.currencyCode ?? null, ...result }, result.retryAfter ? 429 : 200);
    } catch { return c.json({ error: 'Preview Product/variant identity is unavailable.' }, 422); }
  });

}
