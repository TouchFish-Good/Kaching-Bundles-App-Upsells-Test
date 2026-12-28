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

export function fromDateTimeInput(value: string, original?: string, timeZone?: string): string | undefined {
  if (!value) return undefined;
  const zone = scheduleTimeZone(timeZone);
  const local = value.length === 16 ? value + ':00' : value;
  // Preserve milliseconds and which occurrence of a repeated hour the merchant saved.
  if (original && local === toDateTimeInput(original, zone)) return original;
  const nominal = Date.parse(local + 'Z');
  if (!Number.isFinite(nominal)) return undefined;
  // Probe offsets on both sides of DST. A gap has no match. For a new ambiguous
  // time, prefer the first occurrence, as a native local date input does.
  const day = 86_400_000;
  for (const probe of [nominal - day, nominal + day]) {
    const offset = Date.parse(wallTime(new Date(probe), zone) + 'Z') - probe;
    const candidate = new Date(nominal - offset);
    if (wallTime(candidate, zone) === local) return candidate.toISOString();
  }
  return undefined;
}

export function validScheduleRange(start: string, end: string): boolean {
  return Date.parse(start) < Date.parse(end);
}
