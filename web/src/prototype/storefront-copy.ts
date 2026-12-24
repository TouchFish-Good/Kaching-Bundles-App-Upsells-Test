export const storefrontCopy = [
  { key: "widget.title", source: "Bundle & save", location: "Widget header", editorLabel: "区域标题 · 多件折扣" },
  { key: "widget.gifts.title", source: "🎁 Free gifts with your order", location: "Widget header", editorLabel: "区域标题 · 赠品" },
  { key: "widget.bundles.title", source: "Frequently Bought Together", location: "Widget header", editorLabel: "区域标题 · 捆绑商品" },
  { key: "widget.tier_discount_text", source: "Save", location: "Offer badge", editorLabel: "档位 · 优惠文案" },
  { key: "widget.tier_savings_badge", source: "Save {saving_amount}", location: "Offer badge", editorLabel: "档位优惠标签" },
  { key: "widget.gifts.discount_text", source: "FREE", location: "Offer badge", editorLabel: "赠品 · 优惠文案" },
  { key: "widget.bundles.discount_text", source: "Save", location: "Offer badge", editorLabel: "捆绑商品 · 优惠文案" },
  { key: "widget.gifts.cart_label", source: "🎁 {product_title} {variant_name}", location: "Cart details", editorLabel: "赠品 · 商品标题：{product_title}、商品规格：{variant_name}" },
  { key: "widget.bundles.cart_label", source: "Bundled products · {product_title} · {variant_name}", location: "Cart details", editorLabel: "捆绑商品 · 商品标题：{product_title}、商品规格：{variant_name}" },
  { key: "widget.original", source: "Original", location: "Price summary", editorLabel: "原价" },
  { key: "widget.savings", source: "Estimated savings", location: "Price summary", editorLabel: "预计节省金额" },
  { key: "widget.total", source: "Discounted subtotal", location: "Price summary", editorLabel: "折扣价" },
  { key: "widget.calculated_at_checkout", source: "Calculated at checkout", location: "Price summary", editorLabel: "计算总额" },
  { key: "widget.add_to_cart", source: "Add {quantity} to cart · {price}", location: "Cart action", editorLabel: "购物车按钮文案 · 商品数量：{quantity}  折后总价：{price}" },
  { key: "widget.cart_failure", source: "Bundle could not be added. Your selections have been kept so you can retry.", location: "Cart feedback", editorLabel: "加购失败提示" },
  { key: "widget.cart_success", source: "{quantity} items were added as {lines} cart lines.", location: "Cart feedback", editorLabel: "加购成功提示 · 商品数量：{quantity}  购物车商品行数量：{lines}" },
  { key: "widget.cart_uncertain", source: "We could not confirm your cart. Check it before trying again.", location: "Cart feedback", editorLabel: "购物车操作结果未知提示" },
  { key: "widget.no_stock", source: "Not enough available variants for this quantity.", location: "Variant selection", editorLabel: "规格选择提示" },
  { key: "widget.sold_out", source: "Sold out", location: "Variant selection", editorLabel: "缺货" },
  { key: "widget.choose_option", source: "Choose an option", location: "Variant selection", editorLabel: "请选择档位规格" },
  { key: "widget.tier_items", source: "{quantity} items", location: "Tier selection", editorLabel: "档位商品数量：{quantity}" },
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
  if (['widget.bundles.discount_text', 'widget.gifts.discount_text', 'widget.title', 'widget.gifts.title', 'widget.bundles.title', 'widget.gifts.cart_label', 'widget.bundles.cart_label', 'widget.gift_property_label', 'widget.gift_property_value'].includes(key) && Object.prototype.hasOwnProperty.call(translations, key) && !translations[key]?.trim()) return '';
  const translated = translations[key];
  const source = translated || entry.source;
  return source.replace(/\{([a-z_]+)\}/g, (_match, name: string) => String(variables[name] ?? `{${name}}`));
}
