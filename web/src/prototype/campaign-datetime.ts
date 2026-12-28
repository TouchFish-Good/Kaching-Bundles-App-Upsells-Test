export function scheduleTimeZone(preferred?: string): string {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: preferred }).resolvedOptions().timeZone;
  } catch {
    return new Intl.DateTimeFormat().resolvedOptions().timeZone;
  }
}

function wallTime(date: Date, zone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}:${values.second}`;
}

export function toDateTimeInput(value?: string, timeZone?: string): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? wallTime(date, scheduleTimeZone(timeZone)) : '';
}

export function withSeconds(value: string): string {
  return value.length === 16 ? value + ':00' : value;
}

export function fromDateTimeInput(value: string, original?: string, timeZone?: string, after?: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return undefined;
  const zone = scheduleTimeZone(timeZone);
  const local = withSeconds(value);
  // Preserve milliseconds and which occurrence of a repeated hour the merchant saved.
  if (original && local === toDateTimeInput(original, zone)) return original;
  const nominal = Date.parse(local + 'Z');
  if (!Number.isFinite(nominal)) return undefined;
  // Probe offsets on both sides of DST. A gap has no match. For a new ambiguous
  // time, prefer the first occurrence, as a native local date input does.
  const day = 86_400_000;
  let firstMatch: string | undefined;
  for (const probe of [nominal - day, nominal + day]) {
    const offset = Date.parse(wallTime(new Date(probe), zone) + 'Z') - probe;
    const candidate = new Date(nominal - offset);
    if (wallTime(candidate, zone) !== local) continue;
    firstMatch ??= candidate.toISOString();
    // A campaign may already start in the second occurrence of a repeated hour.
    if (!after || candidate.getTime() > Date.parse(after)) return candidate.toISOString();
  }
  return firstMatch;
}

export function validScheduleRange(start: string, end: string): boolean {
  return Date.parse(start) < Date.parse(end);
}

// datetime-local cannot distinguish the two occurrences of a repeated hour.
// Advance both clocks so neither a DST gap nor a rollback lowers the displayed bound.
export function minimumEndInput(start: string | undefined, zone: string): string {
  const local = toDateTimeInput(start, zone);
  if (!local || !start) return '';
  const nextSecond = new Date(Math.floor(Date.parse(start) / 1000) * 1000 + 1000);
  const nextLocal = new Date(Date.parse(local + 'Z') + 1000).toISOString().slice(0, 19);
  const nextActual = toDateTimeInput(nextSecond.toISOString(), zone);
  return nextActual > nextLocal ? nextActual : nextLocal;
}
