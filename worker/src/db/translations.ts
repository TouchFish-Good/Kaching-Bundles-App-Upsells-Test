const placeholdersByKey: Record<string, string[]> = {
  'widget.tier_discount_text': [],
  'widget.select_options_progress': ['selected_quantity', 'quantity'],
  'widget.gifts.discount_text': [],
  'widget.bundles.discount_text': [],
  // Retired UI field: accept existing stored payloads so other translations remain readable.
  'widget.offer_locked': [],
  'widget.gifts.cart_label': [], 'widget.bundles.cart_label': [],
  'widget.gift_property_label': [], 'widget.gift_property_value': ['product_title'],
  'widget.gifts.title': [], 'widget.bundles.title': [], 'widget.title': [], 'widget.tier_savings_badge': ['saving_amount'], 'widget.description': [], 'widget.tier_rule': [], 'widget.original': [], 'widget.savings': [], 'widget.total': [],
  'widget.add_to_cart': ['quantity', 'price'], 'widget.add_to_cart_quantity': ['quantity'], 'widget.adding': [], 'widget.cart_failure': [], 'widget.cart_success': ['quantity', 'lines'],
  'widget.stock_shortage': ['item', 'quantity', 'available'], 'widget.no_stock': [], 'widget.sold_out': [], 'widget.color': [], 'widget.size': [], 'widget.checkout_note': [],
  'widget.calculated_at_checkout': [], 'widget.choose_option': [], 'widget.item_option': ['index', 'option'], 'widget.tier_items': ['quantity'], 'widget.cart_uncertain': [],
  'widget.countdown_label': ['time'], 'widget.scratch_card_title': [], 'widget.scratch_card_hint': [], 'widget.scratch_card_revealed': [],
};

const MAX_TRANSLATION_VALUE_LENGTH = 64 * 1024;

export class TranslationDataError extends Error {}

function validateCopy(copy: Record<string, unknown>, stored: boolean): string {
  if (!copy || typeof copy !== 'object' || Array.isArray(copy)) return 'Translation payload must be an object.';
  for (const [key, value] of Object.entries(copy)) {
    if (!stored && !Object.prototype.hasOwnProperty.call(placeholdersByKey, key)) return `Unknown translation key: ${key}.`;
    if (typeof value !== 'string') return `Translation ${key} must be text.`;
    if (value.length > MAX_TRANSLATION_VALUE_LENGTH) return `Translation ${key} is too large.`;
  }
  return '';
}

type Copy = Record<string, string>;

export function validateTranslations(copy: Record<string, unknown>): string {
  return validateCopy(copy, false);
}

export class TranslationConflictError extends Error {
  constructor(readonly translations: Copy) {
    super('Translations changed. Review the latest values before saving.');
  }
}

// Preserve retired keys in storage without exposing unknown text in public responses.
function knownCopy(copy: Copy): Copy {
  return Object.fromEntries(Object.entries(copy).filter(([key]) => Object.hasOwn(placeholdersByKey, key)));
}

function parseStoredCopy(raw: string): Copy {
  try {
    const copy = JSON.parse(raw) as Record<string, unknown>;
    const error = validateCopy(copy, true);
    if (error) throw new Error(error);
    return copy as Record<string, string>;
  } catch {
    throw new TranslationDataError('Stored translation data is invalid.');
  }
}

export class D1TranslationRepository {
  constructor(private readonly database: D1Database, private readonly clock: () => number = Date.now) {}

  private row(shopHandle: string, locale: string) {
    return this.database.prepare('SELECT copy_json FROM quantity_breaks_translations WHERE shop_handle = ? AND locale = ?')
      .bind(shopHandle, locale).first<{ copy_json: string }>();
  }

  // The editor reads only the exact saved key. On the storefront a regional
  // locale can use its base language when no regional record exists.
  async readStorefront(shopHandle: string, locale: string): Promise<Record<string, string>> {
    const row = await this.database.prepare(`SELECT copy_json FROM quantity_breaks_translations
      WHERE shop_handle = ? AND locale COLLATE NOCASE IN (?, ?)
      ORDER BY locale = ? DESC, locale = ? COLLATE NOCASE DESC, locale LIMIT 1`)
      .bind(shopHandle, locale, locale.split('-')[0], locale, locale).first<{ copy_json: string }>();
    return row ? knownCopy(parseStoredCopy(row.copy_json)) : {};
  }

  async read(shopHandle: string, locale: string): Promise<Copy> {
    const row = await this.row(shopHandle, locale);
    return row ? knownCopy(parseStoredCopy(row.copy_json)) : {};
  }

  async write(shopHandle: string, locale: string, changes: Copy, expected?: Copy): Promise<Copy> {
    const error = validateTranslations(changes) || (expected !== undefined && validateTranslations(expected));
    if (error) throw new Error(error);
    const keys = Object.keys(changes);
    // A missing key in expected means no stored override, distinct from an explicit empty string.
    // Compare the exact row read, even for writes within the same millisecond.
    for (let attempt = 0; attempt < 8; attempt++) {
      const row = await this.row(shopHandle, locale);
      const current = row ? parseStoredCopy(row.copy_json) : {};
      if (expected === undefined && row) {
        // Older clients submit a whole document. Only an identical retry is safe.
        if (Object.keys(current).length === keys.length && keys.every(key => current[key] === changes[key])) return knownCopy(current);
        throw new TranslationConflictError(knownCopy(current));
      }
      if (expected && keys.some(key => current[key] !== expected[key] && current[key] !== changes[key])) {
        throw new TranslationConflictError(knownCopy(current));
      }
      const merged = { ...current, ...changes };
      const json = JSON.stringify(merged);
      const now = new Date(this.clock()).toISOString();
      const statement = row
        ? this.database.prepare(`UPDATE quantity_breaks_translations SET copy_json = ?, updated_at = ?
            WHERE shop_handle = ? AND locale = ? AND copy_json = ? RETURNING 1`)
          .bind(json, now, shopHandle, locale, row.copy_json)
        : this.database.prepare(`INSERT INTO quantity_breaks_translations (shop_handle, locale, copy_json, updated_at)
            VALUES (?, ?, ?, ?) ON CONFLICT(shop_handle, locale) DO NOTHING RETURNING 1`)
          .bind(shopHandle, locale, json, now);
      if (await statement.first()) return knownCopy(merged);
      // A concurrent request won. Re-read and check only the edited fields before retrying.
    }
    throw new TranslationConflictError(await this.read(shopHandle, locale));
  }
}
