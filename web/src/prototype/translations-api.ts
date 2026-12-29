import type { StorefrontTranslations } from "./storefront-copy";

type Fetcher = typeof fetch;
export class TranslationApiError extends Error {
  constructor(readonly status: number, readonly endpoint: string, message: string, readonly translations?: StorefrontTranslations) { super(message); }
}

async function requestTranslations(locale: string, options: RequestInit, fetcher: Fetcher, storefront = false): Promise<StorefrontTranslations> {
  const response = await fetcher(`/api/quantity-breaks/translations/${encodeURIComponent(locale)}${storefront ? '?view=storefront' : ''}`, { credentials: "same-origin", ...options });
  const body = await response.json().catch(() => ({}));
  const valid = body?.translations && typeof body.translations === "object" && !Array.isArray(body.translations)
    && Object.values(body.translations).every(value => typeof value === "string");
  if (!response.ok) throw new TranslationApiError(response.status, `/api/quantity-breaks/translations/${locale}`, body?.error ?? `Translation request failed (${response.status}).`, valid ? body.translations : undefined);
  if (!valid) throw new TranslationApiError(response.status, `/api/quantity-breaks/translations/${locale}`, "Translation response is invalid.");
  return body.translations;
}

export function readTranslations(locale: string, fetcher: Fetcher = fetch, storefront = false): Promise<StorefrontTranslations> {
  return requestTranslations(locale, { cache: "no-store" }, fetcher, storefront);
}

export function writeTranslations(locale: string, patch: { changes: StorefrontTranslations; expected: StorefrontTranslations }, fetcher: Fetcher = fetch): Promise<StorefrontTranslations> {
  return requestTranslations(locale, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }, fetcher);
}
