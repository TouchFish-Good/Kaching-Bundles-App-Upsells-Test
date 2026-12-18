import { useTranslation } from 'react-i18next';
import type { Product, ProductVariant } from './CampaignProductPicker';
import { offerUiText } from './offer-ui-copy';
import styles from './offers.module.css';

export function isVariantSoldOut(variant: ProductVariant): boolean {
  return variant.inventoryTracker === true
    && variant.inventoryPolicy === 'deny'
    && Number.isFinite(variant.inventory)
    && variant.inventory <= 0;
}

export function SoldOutBadge() {
  const { i18n } = useTranslation();
  return <span data-variant-sold-out="true" className={styles.soldOutBadge}>{offerUiText(i18n.language, 'soldOut')}</span>;
}

export function ProductSoldOutBadge({ product }: { product?: Product }) {
  const variants = product?.variants ?? [];
  return variants.length > 0 && variants.every(isVariantSoldOut) ? <SoldOutBadge /> : null;
}
