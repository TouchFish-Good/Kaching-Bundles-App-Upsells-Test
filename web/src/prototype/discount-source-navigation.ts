export type DiscountSourceFocus = { ruleId: string; revision: number };

export function discountSourceId(kind: 'tier' | 'bundle' | 'gift', id: string): string {
  return `discount-source-${kind}-${encodeURIComponent(id)}`;
}

let highlighted: HTMLElement | null = null;
let highlightTimer: ReturnType<typeof setTimeout> | undefined;

export function focusDiscountSource(kind: 'tier' | 'bundle' | 'gift', id: string): void {
  const target = document.getElementById(discountSourceId(kind, id));
  if (!target) return;
  highlighted?.removeAttribute('data-source-highlight');
  clearTimeout(highlightTimer);
  highlighted = target;
  target.setAttribute('data-source-highlight', '');
  target.focus({ preventScroll: true });
  target.scrollIntoView?.({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  highlightTimer = setTimeout(() => {
    target.removeAttribute('data-source-highlight');
    if (highlighted === target) highlighted = null;
  }, 1800);
}
