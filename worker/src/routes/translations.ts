import type { Hono } from 'hono';
import { D1TranslationRepository, TranslationConflictError, TranslationDataError } from '../db/translations';
import type { Env } from '../env';
import { requireShoplineSession } from '../auth/session';
import type { AuthContext } from '../auth/session';
import { requireSubscriptionAccess } from './subscription-access';

export function registerTranslationRoutes(app: Hono<{ Bindings: Env; Variables: { auth: AuthContext } }>): void {
  app.get('/api/quantity-breaks/translations/:locale', async (c) => {
    const session = await requireShoplineSession(c.req.raw, c.env);
    if (session instanceof Response) return session;
    c.set('auth', session);
    try {
      const repository = new D1TranslationRepository(c.env.DB);
      const locale = c.req.param('locale');
      // The translation editor needs the exact record for optimistic writes.
      const translations = c.req.query('view') === 'storefront'
        ? await repository.readStorefront(session.handle, locale)
        : await repository.read(session.handle, locale);
      return c.json({ translations });
    } catch {
      return c.json({ error: 'Translation data is unavailable.', requestId: crypto.randomUUID() }, 502);
    }
  });
  app.put('/api/quantity-breaks/translations/:locale', async (c) => {
    const session = await requireShoplineSession(c.req.raw, c.env);
    if (session instanceof Response) return session;
    c.set('auth', session);
    const denied = await requireSubscriptionAccess(c.env.DB, c.env.SHOPLINE_APP_KEY, session.handle);
    if (denied) return denied;
    try {
      const body = await c.req.json<Record<string, string> | { changes: Record<string, string>; expected: Record<string, string> }>();
      const repository = new D1TranslationRepository(c.env.DB);
      const locale = c.req.param('locale');
      if (body && typeof body === 'object' && 'changes' in body) {
        if (typeof body.changes !== 'object' || typeof body.expected !== 'object') {
          return c.json({ error: 'Translation changes and baseline must be objects.' }, 400);
        }
        const translations = await repository.write(session.handle, locale, body.changes, body.expected);
        return c.json({ translations });
      }
      return c.json({ translations: await repository.write(session.handle, locale, body) });
    } catch (error) {
      if (error instanceof TranslationConflictError) return c.json({ error: error.message, translations: error.translations }, 409);
      if (error instanceof TranslationDataError) return c.json({ error: 'Translation data is unavailable.', requestId: crypto.randomUUID() }, 502);
      return c.json({ error: error instanceof Error ? error.message : 'Translation request failed.' }, 400);
    }
  });
}
