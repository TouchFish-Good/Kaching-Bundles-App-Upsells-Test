import type { Product, ProductVariant } from './CampaignProductPicker';
import styles from './offers.module.css';

export function isVariantSoldOut(variant: ProductVariant): boolean {
  return variant.inventoryTracker === true
    && variant.inventoryPolicy === 'deny'
    && Number.isFinite(variant.inventory)
    && variant.inventory <= 0;
}

export function SoldOutBadge() {
  return <span data-variant-sold-out="true" className={styles.soldOutBadge}>Sold out</span>;
}

export function ProductSoldOutBadge({ product }: { product?: Product }) {
  const variants = product?.variants ?? [];
  return variants.length > 0 && variants.every(isVariantSoldOut) ? <SoldOutBadge /> : null;
}
