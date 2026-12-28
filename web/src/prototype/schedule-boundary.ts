import type { Campaign } from './model';

// Long campaigns can exceed the browser's signed 32-bit timeout range.
export function scheduleAt(at: number, callback: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  const check = () => {
    const delay = at - Date.now();
    if (delay > 0) timer = setTimeout(check, Math.min(delay, 2147483647));
    else callback();
  };
  if (Number.isFinite(at)) check();
  return () => clearTimeout(timer);
}

export function nextBoundary(campaign: Campaign, now: number) {
  const status = campaign.listStatus ?? campaign.status;
  if (status !== 'Scheduled' && status !== 'Active') return Infinity;
  const start = Date.parse(campaign.startsAt ?? '');
  const end = Date.parse(campaign.endsAt ?? '');
  return Math.min(status === 'Scheduled' && start > now ? start : Infinity,
    !campaign.neverExpires && end > now ? end : Infinity);
}

// Only advance a confirmed schedule. Pending operations and uncertain platform
// states must stay visible until an authoritative read resolves them.
export function advanceSchedule(campaign: Campaign, now: number): Campaign {
  const status = campaign.listStatus ?? campaign.status;
  if (status !== 'Active' && status !== 'Scheduled') return campaign;
  if (!campaign.neverExpires && Date.parse(campaign.endsAt ?? '') <= now)
    return { ...campaign, status: 'Ended', listStatus: 'Ended' };
  if (status === 'Scheduled' && Date.parse(campaign.startsAt ?? '') <= now)
    return { ...campaign, status: 'Active', listStatus: 'Active' };
  return campaign;
}
