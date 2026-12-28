import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';

import { applyMigrations } from '../src/db/migrate';
import { D1TranslationRepository } from '../src/db/translations';
import type { Env } from '../src/env';

describe('D1 translation repository', () => {
  const database = (env as Env).DB;

  beforeEach(async () => {
    await applyMigrations(database);
    await database.prepare('DELETE FROM quantity_breaks_translations').run();
  });

  it('round trips tenant-scoped locale copy', async () => {
    const repository = new D1TranslationRepository(database);
    const copy = { 'widget.add_to_cart': 'Buy {quantity} for {price}' };
    await repository.write('shop-a', 'en', copy);
    await expect(repository.read('shop-a', 'en')).resolves.toEqual(copy);
    await expect(repository.read('shop-b', 'en')).resolves.toEqual({});
  });

  it('rejects unknown keys but allows merchants to omit placeholders', async () => {
    const repository = new D1TranslationRepository(database);
    await expect(repository.write('shop-a', 'en', { 'widget.unknown': 'x' })).rejects.toThrow('Unknown translation key');
    await expect(repository.write('shop-a', 'en', { 'widget.add_to_cart': 'Buy now' })).resolves.toEqual({ 'widget.add_to_cart': 'Buy now' });
  });

  it('merges simultaneous edits to separate fields while retaining blank and retired translations', async () => {
    const repository = new D1TranslationRepository(database, () => 1);
    await repository.write('shop-a', 'en', { 'widget.title': 'Old', 'widget.offer_locked': 'Legacy' });
    await Promise.all([
      repository.write('shop-a', 'en', { 'widget.title': '' }, { 'widget.title': 'Old' }),
      repository.write('shop-a', 'en', { 'widget.total': 'Sum' }, {}),
    ]);
    await expect(repository.read('shop-a', 'en')).resolves.toEqual({
      'widget.title': '', 'widget.total': 'Sum', 'widget.offer_locked': 'Legacy',
    });
  });

  it('accepts only one competing first write to a field and rejects the entire stale patch', async () => {
    const repository = new D1TranslationRepository(database, () => 1);
    const writes = await Promise.allSettled(['A', 'B'].map(title =>
      repository.write('shop-a', 'en', { 'widget.title': title }, {})));
    expect(writes.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    const winner = await repository.read('shop-a', 'en');
    expect(writes.find(result => result.status === 'rejected')).toMatchObject({ reason: { translations: winner } });
    await expect(repository.write('shop-a', 'en', { 'widget.title': 'Stale', 'widget.total': 'Sum' }, {}))
      .rejects.toMatchObject({ translations: winner });
    await expect(repository.read('shop-a', 'en')).resolves.toEqual(winner);
    await repository.write('shop-a', 'fr', { 'widget.title': 'Autre' }, {});
    await expect(repository.read('shop-a', 'fr')).resolves.toEqual({ 'widget.title': 'Autre' });
  });

  it('retains unrecognized stored text without exposing it to the public or accepting it in a patch', async () => {
    const repository = new D1TranslationRepository(database);
    await database.prepare('INSERT INTO quantity_breaks_translations (shop_handle, locale, copy_json, updated_at) VALUES (?, ?, ?, ?)')
      .bind('shop-a', 'fr', '{"widget.retired":"Legacy"}', '2026-10-28T00:00:00.000Z').run();
    await repository.write('shop-a', 'fr', { 'widget.title': 'Titre' }, {});
    await expect(repository.read('shop-a', 'fr')).resolves.toEqual({ 'widget.title': 'Titre' });
    const raw = await database.prepare('SELECT copy_json FROM quantity_breaks_translations WHERE shop_handle = ? AND locale = ?')
      .bind('shop-a', 'fr').first<string>('copy_json');
    expect(JSON.parse(raw!)).toEqual({ 'widget.retired': 'Legacy', 'widget.title': 'Titre' });
    await expect(repository.write('shop-a', 'fr', { 'widget.retired': 'Edit' }, {})).rejects.toThrow('Unknown translation key');
  });

  it('rejects malformed persisted copy instead of returning non-string public data', async () => {
    await database.prepare(`INSERT INTO quantity_breaks_translations (shop_handle, locale, copy_json, updated_at)
      VALUES (?, ?, ?, ?)`).bind('shop-a', 'en', JSON.stringify({ 'widget.title': 42 }), '2026-10-28T00:00:00.000Z').run();

    await expect(new D1TranslationRepository(database).read('shop-a', 'en')).rejects.toThrow('Stored translation data is invalid');
  });
});
