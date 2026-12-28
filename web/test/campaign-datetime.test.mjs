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
