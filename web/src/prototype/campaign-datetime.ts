export function toDateTimeInput(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 19);
}

export function fromDateTimeInput(value: string, original?: string): string | undefined {
  if (!value) return undefined;
  // Native datetime-local inputs may omit :00. Preserve the original ISO
  // timestamp (including milliseconds) when the displayed second is unchanged.
  const withSeconds = value.length === 16 ? value + ':00' : value;
  if (original && withSeconds === toDateTimeInput(original)) return original;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}
