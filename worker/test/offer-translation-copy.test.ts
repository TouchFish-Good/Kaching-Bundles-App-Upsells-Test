import { describe, it, expect } from 'vitest';
import { validateTranslations } from '../src/db/translations';
describe('offer translation fields', () => {
 it('accepts editable gift discount wording for persistence', () => {
  expect(validateTranslations({'widget.gifts.discount_text':'优惠'})).toBe('');
  expect(validateTranslations({'widget.gifts.discount_text':''})).toBe('');
 });
 it('accepts custom receipt and visible gift property translations', () => {
  expect(validateTranslations({'widget.gifts.cart_label':'赠品','widget.bundles.cart_label':'搭配商品','widget.gift_property_label':'赠品','widget.gift_property_value':'参与「{product_title}」活动获得','widget.offer_locked':'未解锁'})).toBe('');
 });
 it('accepts empty labels without accepting unknown fields', () => {
  expect(validateTranslations({'widget.offer_locked':'','widget.gifts.cart_label':'','widget.bundles.cart_label':''})).toBe('');
  expect(validateTranslations({'unknown':''})).not.toBe('');
 });
});
