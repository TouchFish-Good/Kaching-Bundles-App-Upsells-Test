import { offerLockText } from './offer-lock-messages';
import { useId, useState } from 'react';
import type { OfferDeviceStyle, OfferLayout, OfferModuleKind, OfferModuleConfig } from '../../../shared/offer-core.mjs';
import { campaignText, type CampaignEditorMessageKey } from './campaign-editor-messages';
import { offerText } from './offer-messages';
import { offerUiText, offerPriceTitle, offerBadgeRadiusTitle, offerReceiptSavingsTitle, offerEligibleBackgroundTitle, offerTierLayoutText } from './offer-ui-copy';
import { OfferColorPicker } from './OfferColorPicker';
import styles from '../pages/quantity-breaks.module.css';
import local from './offer-style-editor.module.css';

const layouts = ['stacked', 'horizontal', 'grid'] as const;
const layoutColumns = { stacked: 1, horizontal: 3, grid: 2, tiered: 1 } as const;
const baseColorFields = [
  { key: 'sectionTitle', label: 'styleColorsectionTitle', fallback: '#171717' },
  { key: 'title', label: null, fallback: '#171717' },
  { key: 'badgeBackground', label: 'styleColorbadgeBackground', fallback: '#171717' },
  { key: 'badgeText', label: 'styleColorbadgeText', fallback: '#ffffff' },
] as const;
const baseFonts = [
  { key: 'sectionTitle', label: 'styleTypesectionTitle', sizePx: 16, weight: 600 },
  { key: 'title', label: null, sizePx: 14, weight: 600 },
  { key: 'badge', label: 'styleTypebadge', sizePx: 11, weight: 600 },
] as const;

export function OfferStyleEditor({ value, onChange, locale, kind = 'bundles', display, onDisplayChange, showCartVariantDetails = true }: {
  showCartVariantDetails?: boolean;
  display?: OfferModuleConfig["display"]; onDisplayChange?: (display: NonNullable<OfferModuleConfig["display"]>) => void;
  kind?: OfferModuleKind; value: OfferDeviceStyle; onChange: (value: OfferDeviceStyle) => void; locale: string;
}) {
  const colorFields = [...baseColorFields,
    ...(kind === 'gifts' ? [
      { key: 'variant', label: 'styleColorvariantValue', fallback: '#171717' },
    ] : [
      { key: 'price', label: 'styleColorprice', fallback: '#171717' },
      { key: 'savings', label: 'styleColorsavingsPrice', fallback: '#171717' },
      { key: 'comparePrice', label: 'styleColorcomparePrice', fallback: '#777777' },
    ]),
    { key: 'border', label: 'styleColorcardBorder', fallback: '#dedede' },
    { key: 'selectedBorder', label: 'styleColorborder', fallback: '#171717' },
    { key: 'eligibleBackground', label: null, fallback: '#ffffff' },
    { key: 'lockedBackground', label: null, fallback: '#eeeeee80' },
    { key: 'lockedIcon', label: null, fallback: '#667085' },
    ...(kind === 'bundles' ? [{ key: 'receiptSavings', label: null, fallback: '#171717' }] : []),
  ];
  const fonts = [...baseFonts,
    ...(kind === 'gifts' ? [{ key: 'variant', label: 'styleTypevariantValue', sizePx: 13, weight: 400 }] : [
      { key: 'price', label: 'styleTypeprice', sizePx: 14, weight: 600 },
      { key: 'comparePrice', label: 'styleTypecomparePrice', sizePx: 12, weight: 400 },
    ]),
    ...(kind === 'bundles' ? [{ key: 'savings', label: 'styleTypesavingsPrice', sizePx: 12, weight: 400 }] : []),
  ];
  const id = useId();
  const [openColor, setOpenColor] = useState<string | null>(null);
  const text = (key: Parameters<typeof offerText>[1]) => offerText(locale, key);
  const label = (key: CampaignEditorMessageKey) => campaignText(locale, key);
  const fieldLabel = (key: string, message: string | null) => key === 'eligibleBackground' ? offerEligibleBackgroundTitle(locale) : key.startsWith('locked') ? offerLockText(locale, key === 'lockedBackground' ? 'background' : 'icon') : key === 'receiptSavings' ? offerReceiptSavingsTitle(locale) : key === 'price' || key === 'comparePrice' ? offerPriceTitle(locale, key === 'comparePrice') : message ? label(message as CampaignEditorMessageKey) : key === 'title' ? offerUiText(locale, 'productTitle') : text(key === 'text' ? 'textColor' : 'background');
  const availableLayouts = kind === 'gifts' ? [...layouts, 'tiered' as const] : layouts;
  const tieredLabel = offerTierLayoutText(locale);
  const cardLayout = value.layout.cardLayout === 'list' ? 'stacked' : value.layout.cardLayout ?? (value.layout.columns === 3 ? 'horizontal' : value.layout.columns === 2 ? 'grid' : 'stacked');
  const tieredGift = kind === 'gifts' && cardLayout === 'tiered';
  const changeLayout = (patch: Partial<OfferLayout>) => onChange({ ...value, layout: { ...value.layout, ...patch } });
  const isStyleVisible = ({ key }: { key: string }) =>
    !(tieredGift && ['sectionTitle', 'border', 'selectedBorder'].includes(key)) &&
    (key !== 'receiptSavings' || showCartVariantDetails);
  const visibleFonts = fonts.filter(isStyleVisible);
  return <div className={`${styles.campaignStyleEditor} ${local.editor}`}>
    <fieldset className={styles.styleGroup}>
      <legend>{text('layout')}</legend>
      <div className={`${styles.styleLayoutChoices} ${kind === 'bundles' ? local.bundleLayoutChoices : ''}`}>
        {availableLayouts.map((layout) => <label className={styles.styleLayoutChoice} key={layout}>
          <input type="radio" name={`${id}-layout`} value={layout} aria-label={layout === 'tiered' ? tieredLabel : label(`styleLayout${layout}`)} checked={cardLayout === layout} onChange={() => changeLayout({ cardLayout: layout, columns: layoutColumns[layout], ...(layout === 'tiered' ? { mode: 'grid' } : {}) })} />
          <span className={styles.styleLayoutThumbnail} data-layout={layout} aria-hidden="true">{layout === 'tiered' ? <TierGiftLayoutIcon /> : <><i /><i /><i /></>}</span>
          <span className={styles.srOnly}>{layout === 'tiered' ? tieredLabel : label(`styleLayout${layout}`)}</span>
        </label>)}
      </div>
      <div className={`${local.displayControls} ${tieredGift ? local.tieredDisplayControls : ''}`} data-offer-display-controls>
        {cardLayout !== 'tiered' && <label className={local.carousel}><span>{text('carousel')}</span><button type="button" role="switch" aria-label={text('carousel')} aria-checked={value.layout.mode === 'carousel'} onClick={() => changeLayout({ mode: value.layout.mode === 'carousel' ? 'grid' : 'carousel' })}><span /></button></label>}
        {onDisplayChange && <label className={local.carousel}><span>{offerLockText(locale, 'hide')}</span><button type="button" role="switch" data-offer-hide-locked aria-label={offerLockText(locale, 'hide')} aria-checked={display?.hideUntilUnlocked ?? false} onClick={() => onDisplayChange({showImage: true, labelPosition: 'corner', ...display, hideUntilUnlocked: !display?.hideUntilUnlocked})}><span /></button></label>}
        {onDisplayChange && <label className={local.carousel}><span>{offerLockText(locale, 'showInfo')}</span><button type="button" role="switch" data-offer-show-locked-info aria-label={offerLockText(locale, 'showInfo')} aria-checked={display?.showLockedProductInfo ?? false} onClick={() => onDisplayChange({showImage: true, labelPosition: 'corner', ...display, showLockedProductInfo: !display?.showLockedProductInfo})}><span /></button></label>}
        {!display?.showLockedProductInfo && <div className={local.lockBlur}><label className={local.field}><span className={local.blurHeading}>{offerLockText(locale, 'blur')} <output>{value.lock?.blurPx ?? 5}px</output></span>
          <input data-offer-lock-blur aria-label={offerLockText(locale, 'blur')} type="range" min="0" max="20" value={value.lock?.blurPx ?? 5} onChange={event => onChange({...value, lock: {blurPx: Number(event.target.value)}})} />
        </label></div>}
      </div>
      {!display?.showLockedProductInfo && /^#[0-9a-f]{6}(ff)?$/i.test(value.colors?.lockedBackground ?? '#eeeeee80') && <small>{offerLockText(locale, 'opaque')}</small>}
      <div className={`${styles.styleFieldGrid} ${local.dimensions}`}>
        {cardLayout !== 'tiered' && (['columnGapPx', 'rowGapPx'] as const).map((key, i) => <label className={local.field} key={key}><span className={local.blurHeading}>{text(i ? 'rowGap' : 'columnGap')} <output>{value.layout[key]}px</output></span>
          <input aria-label={text(i ? 'rowGap' : 'columnGap')} type="range" min="0" max="128" value={value.layout[key]} onChange={(event) => changeLayout({ [key]: Number(event.target.value) })} />
        </label>)}
        {(['sizePx', 'radiusPx'] as const).map((key, i) => {
          const dimension = i ? value.image.radiusPx : Math.min(200, value.image.sizePx);
          return <label className={local.field} key={key}><span className={local.blurHeading}>{text(i ? 'radius' : 'imageSize')} <output>{dimension}px</output></span>
            <input aria-label={text(i ? 'radius' : 'imageSize')} type="range" min={i ? 0 : Math.min(10, dimension)} max={i ? Math.max(64, dimension) : 200} value={dimension} onChange={(event) => onChange({ ...value, image: { ...value.image, [key]: Number(event.target.value) } })} />
          </label>;
        })}
        {!tieredGift && <label className={local.field}><span className={local.blurHeading}>{label('styleCardRadius')} <output>{value.card?.radiusPx ?? 8}px</output></span>
          <input data-offer-card-radius aria-label={label('styleCardRadius')} type="range" min="0" max={Math.max(64, value.card?.radiusPx ?? 8)} value={value.card?.radiusPx ?? 8} onChange={event => onChange({ ...value, card: { radiusPx: Number(event.target.value) } })} />
        </label>}
        <label className={local.field}><span className={local.blurHeading}>{offerBadgeRadiusTitle(locale)} <output>{value.badge?.radiusPx ?? 4}px</output></span>
          <input data-offer-badge-radius aria-label={offerBadgeRadiusTitle(locale)} type="range" min="0" max={Math.max(64, value.badge?.radiusPx ?? 4)} value={value.badge?.radiusPx ?? 4} onChange={event => onChange({ ...value, badge: { radiusPx: Number(event.target.value) } })} />
        </label>
      </div>
    </fieldset>
    <fieldset className={styles.styleGroup}>
      <legend>{label('styleColors')}</legend>
      <div className={`${styles.styleColorGrid} ${local.colors}`}>
        {colorFields.filter(isStyleVisible).map(({ key, label: message, fallback }) => <OfferColorPicker key={key}
          name={fieldLabel(key, message)}
          value={value.colors?.[key] ?? ((key === "sectionTitle" || key === "title") ? value.colors?.text ?? fallback : fallback)} fallback={fallback} locale={locale} open={openColor === key}
          onOpen={(open) => setOpenColor(current => open ? key : current === key ? null : current)}
          onChange={(color) => onChange({ ...value, colors: { ...value.colors, [key]: color } })} />)}
      </div>
    </fieldset>
    <fieldset className={styles.styleGroup}>
      <legend>{label('styleTypography')}</legend>
      <div className={styles.styleTypeGrid} style={kind === 'gifts' ? { gridTemplateColumns: `repeat(${visibleFonts.length}, minmax(0, 1fr))` } : undefined}>
        {visibleFonts.map(({ key, label: message, sizePx, weight }) => {
        const font = value.typography?.[key] ?? { sizePx, weight };
        const name = fieldLabel(key, message);
        const setFont = (patch: Partial<typeof font>) => onChange({ ...value, typography: { ...value.typography, [key]: { ...font, ...patch } } });
        return <div className={styles.styleTypeRow} data-offer-font={key} key={key}>
          <span>{name}</span>
          <label>{label('styleSize')}<input aria-label={`${name} size`} type="number" min="1" max={Math.max(72, font.sizePx)} step="1" value={font.sizePx} onChange={(event) => setFont({ sizePx: Number(event.target.value) })} /></label>
          <label>{label('styleWeight')}<select aria-label={`${name} weight`} value={font.weight} onChange={(event) => setFont({ weight: Number(event.target.value) })}>{[100, 200, 300, 400, 500, 600, 700, 800, 900].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        </div>;
        })}
      </div>
    </fieldset>
  </div>;
}

// Decoded from the merchant-supplied 70×28 SVG layout reference.
function TierGiftLayoutIcon() {
  return <svg width="70" height="28" viewBox="0 0 70 28" fill="none" aria-hidden="true">
    <path d="M.5 12.5V.5H69.5V12.5" fill="white" stroke="#303030" />
    <rect x="4" y="4" width="16" height="2" rx="1" fill="#303030" />
    <rect x="4" y="8" width="16" height="1" rx=".5" fill="#bdbdbd" />
    <rect x="58" y="4" width="8" height="2" rx="1" fill="#303030" />
    {[13,18,23].map(y=><g key={y}><rect y={y} width="70" height="5" fill="#303030" /><rect x="4" y={y+2} width="16" height="1" rx=".5" fill="white" /><rect x="58" y={y+2} width="8" height="1" rx=".5" fill="white" /></g>)}
  </svg>;
}
