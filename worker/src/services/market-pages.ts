type PageCursorResult = {
  cursor: string | null;
  reason: 'missing_link' | 'missing_next_relation' | 'missing_next_url' | 'invalid_url' | 'missing_page_info' | 'invalid_page_info' | null;
  nextSegmentFound: boolean;
  linkedUrlFound: boolean;
};

export function parsePageCursor(link: string | null): PageCursorResult {
  if (!link) return { cursor: null, reason: 'missing_link', nextSegmentFound: false, linkedUrlFound: false };
  const nextRelationPresent = /rel\s*=\s*["']?next["']?/i.test(link);
  if (!nextRelationPresent) return { cursor: null, reason: 'missing_next_relation', nextSegmentFound: false, linkedUrlFound: false };
  const linkedUrl = /<([^>]+)>[^<]*?rel\s*=\s*["']?next["']?/i.exec(link)?.[1] ?? null;
  if (!linkedUrl) return { cursor: null, reason: 'missing_next_url', nextSegmentFound: true, linkedUrlFound: false };
  const href = linkedUrl
    .replace(/^\\+/, '')
    .replace(/\\+$/, '')
    .replace(/&amp;/gi, '&');
  if (!href) return { cursor: null, reason: 'missing_next_url', nextSegmentFound: true, linkedUrlFound: true };
  try {
    const cursor = new URL(href, 'https://pagination.invalid').searchParams.get('page_info');
    if (!cursor) return { cursor: null, reason: 'missing_page_info', nextSegmentFound: true, linkedUrlFound: true };
    if (/\s/.test(cursor)) return { cursor: null, reason: 'invalid_page_info', nextSegmentFound: true, linkedUrlFound: true };
    return { cursor, reason: null, nextSegmentFound: true, linkedUrlFound: true };
  } catch {
    return { cursor: null, reason: 'invalid_url', nextSegmentFound: true, linkedUrlFound: true };
  }
}
