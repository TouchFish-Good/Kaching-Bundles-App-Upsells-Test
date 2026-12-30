export const storefrontCopy = [
  { key: "widget.title", source: "Bundle & save", location: "Widget header" },
  { key: "widget.gifts.title", source: "🎁 Free gifts with your order", location: "Widget header" },
  { key: "widget.bundles.title", source: "Frequently Bought Together", location: "Widget header" },
  { key: "widget.tier_discount_text", source: "Save", location: "Offer badge" },
  { key: "widget.gifts.discount_text", source: "FREE", location: "Offer badge" },
  { key: "widget.bundles.discount_text", source: "Save", location: "Offer badge" },
  { key: "widget.tier_savings_badge", source: "Save {saving_amount}", location: "Offer badge" },
  { key: "widget.gifts.cart_label", source: "🎁 {product_title} {variant_name}", location: "Cart details" },
  { key: "widget.bundles.cart_label", source: "Bundled products · {product_title} · {variant_name}", location: "Cart details" },
  { key: "widget.original", source: "Original", location: "Price summary" },
  { key: "widget.savings", source: "Estimated savings", location: "Price summary" },
  { key: "widget.total", source: "Discounted subtotal", location: "Price summary" },
  { key: "widget.calculated_at_checkout", source: "Calculated at checkout", location: "Price summary" },
  { key: "widget.add_to_cart", source: "Add {quantity} to cart · {price}", location: "Cart button" },
  { key: "widget.cart_failure", source: "Bundle could not be added. Your selections have been kept so you can retry.", location: "Cart button" },
  { key: "widget.cart_success", source: "{quantity} items were added as {lines} cart lines.", location: "Cart button" },
  { key: "widget.cart_uncertain", source: "We could not confirm your cart. Check it before trying again.", location: "Cart button" },
  { key: "widget.tier_items", source: "{quantity} items", location: "Tier selection" },
  { key: "widget.countdown_label", source: "Offer ends in {time}", location: "Countdown" },
  { key: "widget.scratch_card_title", source: "Scratch more special offers", location: "Scratch card" },
  { key: "widget.scratch_card_hint", source: "Scratch to reveal", location: "Scratch card" },
  { key: "widget.scratch_card_revealed", source: "Offer revealed", location: "Scratch card" },
  { key: "widget.no_stock", source: "Not enough available variants for this quantity.", location: "Variant selection" },
  { key: "widget.sold_out", source: "Sold out", location: "Variant selection" },
  { key: "widget.choose_option", source: "Choose an option", location: "Variant selection" },
  { key: "widget.select_options_progress", source: "Select options ({selected_quantity}/{quantity})", location: "Variant selection" },
  { key: "widget.description", source: "Choose a quantity, then set each item.", location: "Widget header" },
  { key: "widget.tier_rule", source: "Highest tier applies to all items", location: "Widget header" },
  { key: "widget.adding", source: "Adding bundle...", location: "Cart action" },
  { key: "widget.checkout_note", source: "Taxes and final discount are calculated by SHOPLINE at checkout.", location: "Checkout note" },
  { key: "widget.gift_property_label", source: "Gift Source", location: "Cart feedback" },
  { key: "widget.gift_property_value", source: "{product_title}", location: "Cart feedback" },
] as const;

export type StorefrontCopyKey = typeof storefrontCopy[number]["key"];
export type StorefrontTranslations = Partial<Record<StorefrontCopyKey, string>>;

export function validateTranslation(key: StorefrontCopyKey, value: string): string {
  void key;
  void value;
  return "";
}

export function renderStorefrontCopy(key: StorefrontCopyKey, translations: StorefrontTranslations = {}, variables: Record<string, string | number> = {}): string {
  const entry = storefrontCopy.find((item) => item.key === key)!;
  if (['widget.tier_discount_text', 'widget.bundles.discount_text', 'widget.gifts.discount_text', 'widget.title', 'widget.gifts.title', 'widget.bundles.title', 'widget.gifts.cart_label', 'widget.bundles.cart_label', 'widget.gift_property_label', 'widget.gift_property_value'].includes(key) && Object.prototype.hasOwnProperty.call(translations, key) && !translations[key]?.trim()) return '';
  const translated = translations[key];
  const source = translated || entry.source;
  if (key === 'widget.tier_items' && source === '{quantity} items' && variables.quantity === 1) return '1 item';
  return source.replace(/\{([a-z_]+)\}/g, (_match, name: string) => String(variables[name] ?? `{${name}}`));
}
