import { storefrontCopy, type StorefrontCopyKey } from './storefront-copy';

// Keep stored legacy translations intact, but expose only copy used by the storefront.
const unusedStorefrontKeys = new Set<StorefrontCopyKey>(['widget.gift_property_label', 'widget.gift_property_value', 'widget.description', 'widget.tier_rule', 'widget.checkout_note', 'widget.adding']);
export const translationCopy = storefrontCopy.filter((entry) => !unusedStorefrontKeys.has(entry.key));
export const allTranslationCopy = translationCopy;
