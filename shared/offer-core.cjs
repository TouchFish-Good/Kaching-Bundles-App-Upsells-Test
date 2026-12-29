'use strict';

// Pure application protocol. Catalog prices and availability are never config fields.
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const integer = (value, min = 0, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= min && value <= max;
const id = value => typeof value === 'string' && value.trim().length > 0;
const uniqueIds = value => Array.isArray(value) && value.length > 0 && value.every(id) && new Set(value).size === value.length;
const clone = value => structuredClone(value);
function keys(raw, allowed, path, errors, optional = []) {
  if (!object(raw)) { errors.push(`${path} must be an object.`); return false; }
  for (const key of Object.keys(raw)) if (!allowed.includes(key)) errors.push(`Unknown ${path}.${key}.`);
  for (const key of allowed) if (!(key in raw) && !optional.includes(key)) errors.push(`${path}.${key} is required.`);
  return true;
}
function device(columns) {
  return { layout: { mode: 'grid', columns, columnGapPx: 12, rowGapPx: 12 }, image: { sizePx: 96, radiusPx: 6 } };
}
function defaultOfferModule(kind) {
  if (!['gifts', 'bundles'].includes(kind)) throw new Error('Unknown offer module kind.');
  return { version: 1, enabled: false, selectionMode: kind === 'gifts' ? 'all_eligible' : 'single', quantityMode: 'fixed', quotaScope: 'main_product', display: { showImage: true, labelPosition: 'corner', showSavings: true }, items: [], style: { desktop: device(3), mobile: device(1) } };
}
function normalizeOfferModule(raw, kind) {
  const defaults = defaultOfferModule(kind);
  if (raw === undefined) return defaults;
  if (!object(raw)) throw new Error(`${kind} must be an object.`);
  const candidate = { ...defaults, ...clone(raw) };
  // Historical modules retain their rule display fallback until edited.
  if (raw.display === undefined) delete candidate.display;
  if (raw.style !== undefined && !object(raw.style)) throw new Error(`${kind}.style must be an object.`);
  candidate.style = { ...defaults.style, ...candidate.style };
  for (const name of ['desktop', 'mobile']) {
    const source = candidate.style[name];
    if (!object(source)) throw new Error(`${kind}.style.${name} must be an object.`);
    candidate.style[name] = { ...defaults.style[name], ...source,
      layout: source.layout === undefined ? clone(defaults.style[name].layout) : object(source.layout) ? { ...defaults.style[name].layout, ...source.layout } : source.layout,
      image: source.image === undefined ? clone(defaults.style[name].image) : object(source.image) ? { ...defaults.style[name].image, ...source.image } : source.image };
  }
  const errors = validateOfferModule(candidate, kind);
  if (errors.length) throw new Error(errors.join(' '));
  // Validate historical values before reducing them: malformed quantities/IDs
  // must never become a valid discounted item by normalization.
  candidate.items.sort((a, b) => a.displayOrder - b.displayOrder);
  if (kind === 'bundles') candidate.items = candidate.items.map(rule => ({ ...rule, quantity: 1 }));
  return candidate;
}
function normalizeOfferModules(campaign) {
  return { ...campaign,
    ...(campaign.gifts !== undefined ? { gifts: normalizeOfferModule(campaign.gifts, 'gifts') } : {}),
    ...(campaign.bundles !== undefined ? { bundles: normalizeOfferModule(campaign.bundles, 'bundles') } : {}),
  };
}
function validateOfferModule(raw, kind, tiers) {
  const errors = [];
  if (raw === undefined) return errors;
  if (!['gifts', 'bundles'].includes(kind)) return ['Unknown offer module kind.'];
  if (!keys(raw, ['version','enabled','selectionMode','quantityMode','quotaScope','items','style','display','displayOrder'], kind, errors, ['display','displayOrder'])) return errors;
  if (raw.display !== undefined && keys(raw.display, ['showImage','labelPosition','showSavings','hideUntilUnlocked','showLockedProductInfo'], `${kind}.display`, errors, ['showSavings','hideUntilUnlocked','showLockedProductInfo'])) {
    for (const key of ['hideUntilUnlocked','showLockedProductInfo']) if (raw.display[key] !== undefined && typeof raw.display[key] !== 'boolean') errors.push(`${kind}.display.${key} must be boolean.`);
    if (typeof raw.display.showImage !== 'boolean') errors.push(`${kind}.display.showImage must be boolean.`);
    if (!['corner','below_title'].includes(raw.display.labelPosition)) errors.push(`${kind}.display.labelPosition is invalid.`);
    if (raw.display.showSavings !== undefined && typeof raw.display.showSavings !== 'boolean') errors.push(`${kind}.display.showSavings must be boolean.`);
  }
  if (raw.displayOrder !== undefined && !integer(raw.displayOrder, 0, 1)) errors.push(`${kind}.displayOrder must be 0 or 1.`);
  if (raw.version !== 1) errors.push(`${kind}.version must be 1.`);
  if (typeof raw.enabled !== 'boolean') errors.push(`${kind}.enabled must be boolean.`);
  if (!(kind === 'gifts' ? ['all_eligible'] : ['single','multiple']).includes(raw.selectionMode)) errors.push(`${kind}.selectionMode is invalid.`);
  if (raw.quantityMode !== 'fixed' || raw.quotaScope !== 'main_product') errors.push(`${kind} requires fixed quantities per main_product.`);
  if (!Array.isArray(raw.items)) errors.push(`${kind}.items must be an array.`);
  else {
    if (raw.enabled && raw.items.length === 0) errors.push(`${kind}.items must not be empty when enabled.`);
    const ruleIds = new Set(), orders = new Set(), currencies = new Map();
    for (const [index, rule] of raw.items.entries()) {
      const path = `${kind}.items[${index}]`;
      if (!keys(rule, ['ruleId','displayOrder','productId','allowedVariantIds','quantity','label','labelPosition','showImage','showSavings','discountType','discountValue','marketOverrides','trigger'], path, errors, ['marketOverrides','showSavings'])) continue;
      if (!id(rule.ruleId) || ruleIds.has(rule.ruleId)) errors.push(`${path}.ruleId must be unique and nonempty.`);
      else ruleIds.add(rule.ruleId);
      if (!integer(rule.displayOrder) || orders.has(rule.displayOrder)) errors.push(`${path}.displayOrder must be a unique safe nonnegative integer.`);
      else orders.add(rule.displayOrder);
      if (!id(rule.productId)) errors.push(`${path}.productId must be a nonempty string ID.`);
      if (!uniqueIds(rule.allowedVariantIds)) errors.push(`${path}.allowedVariantIds must contain unique nonempty string IDs.`);
      if (!integer(rule.quantity, 1)) errors.push(`${path}.quantity must be a positive safe integer.`);
      if (typeof rule.label !== 'string') errors.push(`${path}.label must be text.`);
      if (!['corner','below_title'].includes(rule.labelPosition)) errors.push(`${path}.labelPosition is invalid.`);
      if (rule.showSavings !== undefined && typeof rule.showSavings !== 'boolean') errors.push(`${path}.showSavings must be boolean.`);
      if (typeof rule.showImage !== 'boolean') errors.push(`${path}.showImage must be boolean.`);
      if (!['fixed_amount','fixed_price','percentage'].includes(rule.discountType) || !integer(rule.discountValue) || (rule.discountType === 'percentage' && rule.discountValue > 10000)) errors.push(`${path} has an invalid discount.`);
      if (kind === 'gifts' && (rule.discountType !== 'fixed_price' || rule.discountValue !== 0)) errors.push(`${path} gifts must be free (fixed_price 0).`);
      if (rule.marketOverrides !== undefined) {
        if (!object(rule.marketOverrides)) errors.push(`${path}.marketOverrides must be an object.`);
        else for (const [market, override] of Object.entries(rule.marketOverrides)) {
          if (!id(market) || !object(override)) { errors.push(`${path} invalid market override.`); continue; }
          if (override.mode === 'auto_convert') keys(override, ['mode'], `${path}.marketOverrides.${market}`, errors);
          else if (override.mode === 'specified_amount') {
            keys(override, ['mode','currencyCode','amountMinor'], `${path}.marketOverrides.${market}`, errors);
            if (!['fixed_amount','fixed_price'].includes(rule.discountType) || !integer(override.amountMinor) || typeof override.currencyCode !== 'string' || !/^[A-Z]{3}$/.test(override.currencyCode)) errors.push(`${path} invalid specified market amount.`);
            if (kind === 'gifts' && override.amountMinor !== 0) errors.push(`${path} gifts must be free in every market.`);
            if (currencies.has(market) && currencies.get(market) !== override.currencyCode) errors.push(`${path} market currency must be consistent.`);
            currencies.set(market, override.currencyCode);
          } else errors.push(`${path} invalid market mode.`);
        }
      }
      if (!object(rule.trigger)) errors.push(`${path}.trigger must be an object.`);
      else if (rule.trigger.type === 'tiers') {
        keys(rule.trigger, ['type','tierIds'], `${path}.trigger`, errors);
        if (!uniqueIds(rule.trigger.tierIds) || (Array.isArray(tiers) && rule.trigger.tierIds.some(tierId => !tiers.some(t => t?.tierId === tierId && integer(t.quantity, 1))))) errors.push(`${path}.trigger contains invalid tier IDs.`);
      } else if (rule.trigger.type === 'quantity') {
        keys(rule.trigger, ['type','operator','quantity'], `${path}.trigger`, errors);
        if (!['gt','gte','eq'].includes(rule.trigger.operator) || !integer(rule.trigger.quantity, 1)) errors.push(`${path}.trigger quantity is invalid.`);
      } else errors.push(`${path}.trigger type is invalid.`);
      if (Array.isArray(tiers) && !offerUnlockTier(rule, tiers)) errors.push(`${path}.trigger is unreachable from configured tiers.`);
    }
  }
  if (keys(raw.style, ['desktop','mobile'], `${kind}.style`, errors)) for (const name of ['desktop','mobile']) {
    const style = raw.style[name], path = `${kind}.style.${name}`;
    if (!keys(style, ['layout','image','colors','typography','card','badge','lock'], path, errors, ['colors','typography','card','badge','lock'])) continue;
    if (keys(style.layout, ['mode','columns','columnGapPx','rowGapPx','cardLayout'], `${path}.layout`, errors, ['cardLayout'])) {
      if (!['grid','carousel'].includes(style.layout.mode) || ![1,2,3].includes(style.layout.columns)) errors.push(`${path} invalid layout.`);
      if (style.layout.cardLayout !== undefined && !['stacked','horizontal','grid','list', ...(kind === 'gifts' ? ['tiered'] : [])].includes(style.layout.cardLayout)) errors.push(`${path}.layout.cardLayout is invalid.`);
      for (const key of ['columnGapPx','rowGapPx']) if (!integer(style.layout[key], 0, 128)) errors.push(`${path}.${key} must be 0–128px.`);
    }
    if (keys(style.image, ['sizePx','radiusPx'], `${path}.image`, errors)) {
      if (!integer(style.image.sizePx, 1, 1024) || !integer(style.image.radiusPx, 0, 1024)) errors.push(`${path} invalid image dimensions.`);
    }
    if (style.lock !== undefined && keys(style.lock, ['blurPx'], `${path}.lock`, errors) && !integer(style.lock.blurPx, 0, 20)) errors.push(`${path}.lock.blurPx must be 0–20px.`);
    if (style.card !== undefined && keys(style.card, ['radiusPx'], `${path}.card`, errors) && !integer(style.card.radiusPx, 0, 1024)) errors.push(`${path}.card.radiusPx must be 0–1024px.`);
    if (style.badge !== undefined && keys(style.badge, ['radiusPx'], `${path}.badge`, errors) && !integer(style.badge.radiusPx, 0, 1024)) errors.push(`${path}.badge.radiusPx must be 0–1024px.`);
    if (style.colors !== undefined) {
      if (!object(style.colors)) errors.push(`${path}.colors must be an object.`);
      else for (const value of Object.values(style.colors)) if (typeof value !== 'string' || !/^#[\da-f]{6}([\da-f]{2})?$/i.test(value)) errors.push(`${path} colors must be #RRGGBB or #RRGGBBAA.`);
    }
    if (style.typography !== undefined) {
      if (!object(style.typography)) errors.push(`${path}.typography must be an object.`);
      else for (const [key, font] of Object.entries(style.typography)) {
        if (keys(font, ['sizePx','weight'], `${path}.typography.${key}`, errors) && (!integer(font.sizePx, 1) || !integer(font.weight, 100, 900) || font.weight % 100)) errors.push(`${path} invalid font.`);
      }
    }
  }
  return errors;
}
// Presentation order only; discount/eligibility projection remains independent.
function offerModuleOrder(gifts, bundles, publicOrder) {
  if (Array.isArray(publicOrder) && publicOrder.length === 2 && new Set(publicOrder).size === 2 && publicOrder.every(kind => kind === 'gifts' || kind === 'bundles')) return [...publicOrder];
  return (bundles?.displayOrder ?? 1) < (gifts?.displayOrder ?? 0) ? ['bundles', 'gifts'] : ['gifts', 'bundles'];
}
exports.offerModuleOrder = offerModuleOrder;
function offerEligible(rule, tiers, mainQuantity) {
  if (!object(rule?.trigger) || !integer(mainQuantity, 1)) return false;
  const trigger = rule.trigger;
  if (trigger.type === 'quantity' && integer(trigger.quantity, 1)) {
    return trigger.operator === 'gt' ? mainQuantity > trigger.quantity : trigger.operator === 'gte' ? mainQuantity >= trigger.quantity : trigger.operator === 'eq' && mainQuantity === trigger.quantity;
  }
  if (trigger.type !== 'tiers' || !uniqueIds(trigger.tierIds) || !Array.isArray(tiers)) return false;
  const reached = tiers.filter(tier => id(tier?.tierId) && integer(tier.quantity, 1) && tier.quantity <= mainQuantity).sort((a,b) => b.quantity - a.quantity)[0];
  return !!reached && trigger.tierIds.includes(reached.tierId);
}
function offerUnlockTier(rule, tiers) {
  if (!Array.isArray(tiers)) return undefined;
  return [...tiers].filter(tier => id(tier?.tierId) && integer(tier.quantity, 1) && offerEligible(rule, tiers, tier.quantity)).sort((a,b) => a.quantity - b.quantity || (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || a.tierId.localeCompare(b.tierId))[0];
}
function offerQuota(rule, tiers, mainProducts) {
  if (!integer(rule?.quantity, 1) || !Array.isArray(mainProducts)) return 0;
  const quantities = new Map();
  for (const item of mainProducts) {
    if (!id(item?.productId) || item.productId === rule.productId) continue;
    // Dropping a malformed row can falsely satisfy eq or highest-tier triggers.
    if (!integer(item.quantity, 1)) return 0;
    const total = (quantities.get(item.productId) ?? 0) + item.quantity;
    if (!integer(total, 1)) return 0;
    quantities.set(item.productId, total);
  }
  const count = [...quantities.values()].filter(quantity => offerEligible(rule, tiers, quantity)).length;
  const quota = count * rule.quantity;
  return integer(quota) ? quota : 0;
}
// A specified bundle amount is supplemental: fixed tiers decide which amount
// applies. Percent/none tiers keep the existing independent bundle context.
// null means a required amount is missing; undefined uses the shop base amount.
function offerMarketOverrideForTier(rule, tier, marketId) {
  const own = marketId ? rule.marketOverrides?.[marketId] : undefined;
  if (!tier || !['fixed_amount','fixed_price','bundle_fixed_amount','bundle_fixed_price'].includes(tier.discountType)) return own;
  const main = marketId ? tier.marketOverrides?.[marketId] : undefined;
  if (main?.mode !== 'specified_amount') return undefined;
  if (rule.discountType === 'percentage') return undefined;
  if (own?.mode === 'specified_amount' && own.amountMinor === 0 || rule.discountValue === 0 && own?.mode !== 'specified_amount') return { mode: 'specified_amount', currencyCode: main.currencyCode, amountMinor: 0 };
  return own?.mode === 'specified_amount' && own.currencyCode === main.currencyCode ? own : null;
}
exports.offerMarketOverrideForTier = offerMarketOverrideForTier;

// Older WebViews can format currency without enumerating it. NumberFormat
// alone accepts invented three-letter codes. Use a snapshot of the Node 22
// Intl currency list only when enumeration is unavailable.
let supportedCurrencies;
function supportsOfferCurrency(code) {
  if (!/^[A-Z]{3}$/.test(code)) return false;
  if (!supportedCurrencies) {
    const codes = typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('currency')
      : 'AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HRK HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XCG XDR XOF XPF XSU YER ZAR ZMW ZWG ZWL'.split(' ');
    supportedCurrencies = new Set(codes);
  }
  return supportedCurrencies.has(code);
}
exports.supportsOfferCurrency = supportsOfferCurrency;

// Returns per-unit savings, not the resulting price. auto_convert requires the caller
// to supply a trusted converted specified_amount; this pure core does no FX lookup.
function offerDiscountMinor(unitPrice, rule, override) {
  if (!integer(unitPrice) || !integer(rule?.discountValue)) return 0;
  if (override !== undefined && (!object(override) || override.mode !== 'specified_amount' || !integer(override.amountMinor) || !/^[A-Z]{3}$/.test(override.currencyCode))) return 0;
  const value = override?.amountMinor ?? rule.discountValue;
  if (rule.discountType === 'fixed_amount') return Math.min(unitPrice, value);
  if (rule.discountType === 'fixed_price') return Math.max(0, unitPrice - value);
  if (rule.discountType !== 'percentage' || override !== undefined || value > 10000) return 0;
  const finalPrice = (BigInt(unitPrice) * BigInt(10000 - value) + 5000n) / 10000n;
  return unitPrice - Number(finalPrice);
}
function effectiveOfferColumns(width, layout) {
  if (!Number.isFinite(width) || width <= 0 || !object(layout) || ![1,2,3].includes(layout.columns) || !integer(layout.columnGapPx)) return 1;
  return Math.max(1, Math.min(layout.columns, Math.floor((width + layout.columnGapPx) / (100 + layout.columnGapPx))));
}
exports.defaultOfferModule = defaultOfferModule;
exports.normalizeOfferModule = normalizeOfferModule;
exports.normalizeOfferModules = normalizeOfferModules;
exports.validateOfferModule = validateOfferModule;
exports.offerEligible = offerEligible;
exports.offerUnlockTier = offerUnlockTier;
exports.offerQuota = offerQuota;
exports.offerDiscountMinor = offerDiscountMinor;
exports.effectiveOfferColumns = effectiveOfferColumns;

// Replace in one pass so product text containing placeholders stays literal.
function formatOfferReceiptName(template, productTitle, variantName) {
  return template.replace(/\{(product_title|variant_name)\}/g, (_match, name) =>
    name === 'product_title' ? productTitle : variantName);
}

exports.formatOfferReceiptName = formatOfferReceiptName;

// Keep actual option values in catalog order. Older themes only supply a title.
function offerVariantName(title, values, id) {
  const clean = value => {
    const text = typeof value === 'string' ? value.trim() : '';
    return /^default\s+title$/i.test(text) ? '' : text;
  };
  const options = values.map(clean).filter(Boolean);
  return options.length ? options.join(' / ') : title === id ? '' : clean(title);
}
exports.offerVariantName = offerVariantName;

// Split the template before interpolation. Product names and options are literal text.
// Preserve custom word order and phrasing when the variant isn't a trailing field.
function offerReceiptParts(template, productTitle, variantName) {
  const trailing = /[\s·•|,，、:：–—-]*\{variant_name\}\s*$/;
  if (trailing.test(template)) {
    const prefix = variantName ? template.slice(0, template.lastIndexOf('{variant_name}')) : template.replace(trailing, '');
    if (prefix.includes('{product_title}') && !prefix.includes('{variant_name}')) {
      return { title: formatOfferReceiptName(prefix, productTitle, ''), detail: variantName };
    }
  }
  const text = variantName ? template : template
    .replace(/^\s*\{variant_name\}[\s·•|,，、:：–—-]*/, '')
    .replace(/\s*[(（]\s*\{variant_name\}\s*[)）]/g, '')
    .replace(trailing, '');
  return { title: formatOfferReceiptName(text, productTitle, variantName), detail: '' };
}
exports.offerReceiptParts = offerReceiptParts;

// Group only displayed rows. Selection, totals and cart payload remain per unit.
function receiptUnits(units) {
  const rows = new Map();
  for (const unit of units) {
    const key = JSON.stringify([unit.role, unit.ruleId, unit.id]);
    const row = rows.get(key);
    if (row) row.quantity++;
    else rows.set(key, { ...unit, quantity: 1 });
  }
  return [...rows.values()];
}
exports.receiptUnits = receiptUnits;

// Themes may encode an unset compare-at as zero. Fall back per selected
// unit, keeping a genuine zero selling price and never inventing a missing one.
function giftOriginalTotalMinor(units) {
  if (!units.length) return undefined;
  let total = 0;
  for (const unit of units) {
    if (!integer(unit?.priceMinor)) return undefined;
    const { priceMinor, compareAtPriceMinor } = unit;
    total += integer(compareAtPriceMinor) && compareAtPriceMinor > priceMinor ? compareAtPriceMinor : priceMinor;
    if (!integer(total)) return undefined;
  }
  return total;
}
exports.giftOriginalTotalMinor = giftOriginalTotalMinor;

// Preserve token identity for safe rendering: only price variables are struck.
// Merchant text and translations stay literal, never nested templates or HTML.
function formatGiftLabelParts(template, originalPrice, price, discountText) {
  if ((template.includes('{original_price}') && originalPrice === undefined) ||
      (template.includes('{price}') && price === undefined)) return [];
  const values = { original_price: originalPrice, price, discount_text: discountText };
  const parts = [];
  let offset = 0;
  for (const match of template.matchAll(/\{(original_price|price|discount_text)\}/g)) {
    if (match.index > offset) parts.push({ text: template.slice(offset, match.index), strikethrough: false });
    parts.push({ text: values[match[1]], strikethrough: match[1] !== 'discount_text' });
    offset = match.index + match[0].length;
  }
  if (offset < template.length) parts.push({ text: template.slice(offset), strikethrough: false });
  return parts;
}
exports.formatGiftLabelParts = formatGiftLabelParts;

function formatGiftLabel(template, originalPrice, price, discountText) {
  return formatGiftLabelParts(template, originalPrice, price, discountText).map(part => part.text).join('');
}
exports.formatGiftLabel = formatGiftLabel;

// Badge variables never recursively expand merchant wording or produce unknown money.
function formatBundleLabel(template, discountText, savingAmount, discountValue) {
  if ((template.includes('{saving_amount}') && savingAmount === undefined) ||
      (template.includes('{discount_value}') && discountValue === undefined)) return '';
  const values = { discount_text: discountText, saving_amount: savingAmount, discount_value: discountValue };
  return template.replace(/\{(discount_text|saving_amount|discount_value)\}/g, (_match, key) => values[key]);
}
exports.formatBundleLabel = formatBundleLabel;

const bundleCartLabels = {
 en:'Bundled products',id:'Produk bundel',ms:'Produk pakej',ar:'منتجات الحزمة',bg:'Продукти в комплект',cs:'Produkty v sadě',da:'Produkter i pakken',de:'Bundle-Produkte',el:'Προϊόντα πακέτου',es:'Productos del paquete',et:'Komplekti tooted',fi:'Pakettituotteet',fr:'Produits du lot',hi:'बंडल उत्पाद',hr:'Proizvodi u paketu',hu:'Csomagtermékek',it:'Prodotti del pacchetto',ja:'セット商品',ko:'묶음 상품',lt:'Rinkinio prekės',lv:'Komplekta preces',nb:'Pakkeprodukter',nl:'Bundelproducten',pl:'Produkty w zestawie','pt-br':'Produtos do pacote','pt-pt':'Produtos do conjunto',ro:'Produse din pachet',ru:'Товары в комплекте',sk:'Produkty v súprave',sl:'Izdelki v paketu',sv:'Paketprodukter',th:'สินค้าในชุด',tr:'Paket ürünleri',uk:'Товари в комплекті',vi:'Sản phẩm theo bộ','zh-hans':'捆绑商品','zh-hant':'捆綁商品'
};
function bundleCartLabel(locale) {
  const code = String(locale || 'en').toLowerCase();
  const prefix = bundleCartLabels[code] || bundleCartLabels[code.split('-')[0]] || bundleCartLabels.en;
  return prefix + ' · {product_title} · {variant_name}';
}
exports.bundleCartLabel = bundleCartLabel;

// Allocate the configured quantity in full. Never silently reduce a gift.
// Reserve explicit choices first, starting with the most recent edit.
function allocateOfferUnits(options, count, choices, latest) {
  const remaining = new Map(options.map(v => [v.id, v.inventoryLimit ?? Infinity]));
  const result = Array(count);
  const take = (i, v) => {
    if (!v || !(remaining.get(v.id) > 0)) return;
    result[i] = v;
    remaining.set(v.id, remaining.get(v.id) - 1);
  };
  if (Number.isInteger(latest) && latest >= 0 && latest < count)
    take(latest, options.find(v => v.id === choices[latest]));
  for (let i = 0; i < count; i++) {
    if (!result[i] && choices[i]) take(i, options.find(v => v.id === choices[i]));
  }
  for (let i = 0; i < count; i++) {
    if (!result[i]) take(i, options.find(v => remaining.get(v.id) > 0));
    if (!result[i]) return [];
  }
  return result;
}
exports.allocateOfferUnits = allocateOfferUnits;

// Gifts are automatic. A bundle needs one additional unit, even when its
// card is displayed first. Keep the original limit for the final cart check.
function createGiftReservation() {
  const used = new Map();
  return {
    reserve(units) {
      for (const v of units) {
        const slot = used.get(v.id) || { count: 0, limit: Infinity };
        slot.count++;
        slot.limit = Math.min(slot.limit, v.inventoryLimit ?? Infinity);
        used.set(v.id, slot);
      }
    },
    hasSpare(v) {
      const slot = used.get(v.id);
      return !slot || slot.count < Math.min(slot.limit, v.inventoryLimit ?? Infinity);
    },
  };
}
exports.createGiftReservation = createGiftReservation;

// Count the units of each SKU across all roles in this submission only.
function exceedsUnitLimit(units) {
  const remaining = new Map();
  for (const unit of units) {
    const left = remaining.get(unit.id) || { limit: Infinity, count: 0 };
    left.limit = Math.min(left.limit, unit.inventoryLimit ?? Infinity);
    if (++left.count > left.limit) return true;
    remaining.set(unit.id, left);
  }
  return false;
}
exports.exceedsUnitLimit = exceedsUnitLimit;
