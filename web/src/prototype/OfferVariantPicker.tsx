import { batchCopy } from './campaign-batch-feedback';
import { offerVariantName } from '../../../shared/offer-core.mjs';
import { type ReactNode, useState } from 'react';
import type { Product } from './CampaignProductPicker';
import { isVariantSoldOut, SoldOutBadge } from './ProductSoldOutBadge';
import { productPickerLabels } from './CampaignProductPicker';
import { SelectionDialog } from './SelectionDialog';
import { offerText } from './offer-messages';
import { offerUiText } from './offer-ui-copy';
import shared from '../pages/quantity-breaks.module.css';
import styles from './offers.module.css';

export function OfferVariantPicker({ product, selected, onChange, locale, action }: { action?: ReactNode; product?: Product; selected: string[]; onChange: (ids: string[]) => void; locale: string }) {
  const [open, setOpen] = useState(false);
  const variants = product?.variants ?? [];
  const currentIds = new Set(variants.map(v => v.id));
  const missing = product?.variants ? selected.filter(id => !currentIds.has(id)) : [];
  const availableVariants = variants.filter((variant) => variant.available !== false);
  // Do not display a replacement variant as if the merchant had selected it.
  const compactVariant = availableVariants.length === 1 && selected.includes(availableVariants[0].id);
  const variantLabel = (variant: NonNullable<Product['variants']>[number]) => {
    const name = offerVariantName(variant.title, [], variant.id)
      || offerVariantName(undefined, variant.options?.map(option => option.value) ?? [], variant.id)
      || variant.id;
    return <span className={styles.variantNameWithBadge}><span>{name}</span>{isVariantSoldOut(variant) && <SoldOutBadge />}</span>;
  };
  const labels = productPickerLabels(locale);
  const toggle = (id: string, checked: boolean) => onChange(checked ? [...selected.filter(v => v !== id), id] : selected.filter(v => v !== id));
  const title = `${offerUiText(locale, 'viewVariants')} (${selected.length})`;
  const list = <ul className={`${shared.selectorResults} ${styles.variantDialogList}`} data-variant-list>{variants.map(v => <li key={v.id}><label><input type="checkbox" checked={selected.includes(v.id)} onChange={e => toggle(v.id, e.target.checked)} />{v.imageUrl ? <img src={v.imageUrl} alt="" /> : <span className={shared.selectorImageFallback} aria-hidden="true" />}<span>{variantLabel(v)}</span></label></li>)}</ul>;
  return <fieldset className={styles.variantList}>
    <legend><span className={styles.variantHeading}><span>{offerText(locale, 'variants')}</span>{!compactVariant && variants.length > 5 && <button type="button" className={shared.scopePickerView} onClick={() => setOpen(true)}>{title}</button>}</span>{action}</legend>
    {compactVariant
      ? <div className={styles.variantSingleValue} data-variant-value>{variantLabel(availableVariants[0])}</div>
      : variants.length <= 5 && <div data-variant-list>{variants.map(v => <label key={v.id}><input type="checkbox" checked={selected.includes(v.id)} onChange={e => toggle(v.id, e.target.checked)} />{variantLabel(v)}</label>)}</div>}
    {missing.length > 0 && <span role="alert" data-missing-variants>
      {batchCopy(locale).missing} <bdi style={{ overflowWrap: 'anywhere' }}>{missing.join(', ')}</bdi>{' '}
      <button type="button" className={shared.scopePickerView} onClick={() => onChange(selected.filter(id => currentIds.has(id)))}>{batchCopy(locale).remove}</button>
    </span>}
    {!selected.length && <span role="alert">{offerText(locale, 'noVariants')}</span>}
    {open && !compactVariant && <SelectionDialog ariaLabel={title} title={`${product?.title ?? ''} · ${title}`} closeLabel={labels.close} onClose={() => setOpen(false)} footer={<button type="button" data-dialog-autofocus onClick={() => setOpen(false)}>{labels.close}</button>}>{list}</SelectionDialog>}
  </fieldset>;
}
