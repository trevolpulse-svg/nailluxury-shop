// Protected endpoint: lists individual subscribers (email, signup date, status).
// Requires ?key=... matching ADMIN_STATS_KEY, same as stats.mjs.
import { store } from './_blobs.mjs';

export default async (req) => {
  const url = new URL(req.url);
  const key = url.searchParams.get('key');
  const expected = process.env.ADMIN_STATS_KEY;

  if (!expected) {
    return new Response(JSON.stringify({ error: 'ADMIN_STATS_KEY is not set in Netlify environment variables.' }), { status: 500 });
  }
  if (!key || key !== expected) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const subscribers = store('subscribers');
    const { blobs } = await subscribers.list();
    const rows = [];
    for (const b of blobs) {
      const rec = await subscribers.get(b.key, { type: 'json' });
      if (rec && rec.email) {
        rows.push({
          email: rec.email,
          subscribedAt: rec.subscribedAt || null,
          unsubscribed: Boolean(rec.unsubscribed),
          unsubscribedAt: rec.unsubscribedAt || null,
        });
      }
    }
    rows.sort((a, b) => String(b.subscribedAt).localeCompare(String(a.subscribedAt)));

    return new Response(JSON.stringify({ subscribers: rows }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch (e) {
    console.error('subscribers: failed', e);
    return new Response(JSON.stringify({ error: 'Failed to load subscribers' }), { status: 500 });
  }
};
