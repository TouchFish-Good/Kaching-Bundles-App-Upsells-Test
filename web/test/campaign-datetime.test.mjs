import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

test('server ISO schedule displays locally and unchanged input round trips exactly', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { toDateTimeInput, fromDateTimeInput } = await vite.ssrLoadModule('/src/prototype/campaign-datetime.ts');
    const original = '2026-10-20T10:30:42.321Z';
    const input = toDateTimeInput(original);
    assert.match(input, /:42$/);
    assert.equal(fromDateTimeInput(input, original), original);
    const changed = fromDateTimeInput(input.slice(0, -2) + '09', original);
    assert.equal(changed, '2026-10-20T10:30:09.000Z');
    const zero = '2026-10-20T10:30:00.456Z';
    assert.match(toDateTimeInput(zero), /:00$/);
    // datetime-local normalizes an exact minute by omitting the seconds segment.
    const minuteOnly = toDateTimeInput(zero).slice(0, 16);
    assert.equal(fromDateTimeInput(minuteOnly, zero), zero);
    assert.equal(fromDateTimeInput(minuteOnly, original), '2026-10-20T10:30:00.000Z');
    assert.equal(fromDateTimeInput('', original), undefined);
  } finally { await vite.close(); }
});

test('schedule edits use the campaign zone, reject missing DST hours and preserve the repeated hour', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { toDateTimeInput, fromDateTimeInput, validScheduleRange } = await vite.ssrLoadModule('/src/prototype/campaign-datetime.ts');
    const zone = 'America/Los_Angeles';
    const original = '2026-10-21T04:33:12.345Z';
    assert.equal(toDateTimeInput(original, zone), '2026-10-20T21:33:12');
    assert.equal(fromDateTimeInput('2026-10-20T21:33:12', original, zone), original);
    assert.equal(fromDateTimeInput('2026-10-20T21:33:13', original, zone), '2026-10-21T04:33:13.000Z');
    assert.equal(fromDateTimeInput('2026-03-08T02:30', undefined, zone), undefined);
    assert.equal(fromDateTimeInput('2026-11-01T01:15', '2026-11-01T09:15:00Z', zone), '2026-11-01T09:15:00Z');
    assert.equal(fromDateTimeInput('2026-11-01T01:15:01', undefined, zone, '2026-11-01T09:15:00Z'), '2026-11-01T09:15:01.000Z');
    assert.equal(fromDateTimeInput('2026-10-21T00:00', undefined, 'Asia/Kathmandu'), '2026-10-20T18:15:00.000Z');
    assert.equal(validScheduleRange(original, original), false);
    assert.equal(validScheduleRange(original, '2026-10-21T04:33:12.346Z'), true);
  } finally { await vite.close(); }
});

test('end picker starts at the next whole second in the campaign zone', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  try {
    const { minimumEndInput } = await vite.ssrLoadModule('/src/prototype/campaign-datetime.ts');
    assert.equal(minimumEndInput(undefined, 'UTC'), '');
    assert.equal(minimumEndInput('2026-12-31T15:59:59.999Z', 'Asia/Shanghai'), '2027-01-01T00:00:00');
    assert.equal(minimumEndInput('2026-03-08T09:59:59Z', 'America/Los_Angeles'), '2026-03-08T03:00:00');
    assert.equal(minimumEndInput('2026-11-01T08:59:59Z', 'America/Los_Angeles'), '2026-11-01T02:00:00');
  } finally { await vite.close(); }
});
