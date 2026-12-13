// Protected analytics endpoint. Requires ?key=... matching ADMIN_STATS_KEY
// (set in Site configuration -> Environment variables), so stats aren't public.
import { store } from './_blobs.mjs';

const EVENTS = ['visit', 'chat_open', 'chat_message', 'checklist_request'];
const DAYS_BACK = 14;

function lastNDays(n) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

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
    const stats = store('stats');
    const days = lastNDays(DAYS_BACK);

    const totals = {};
    const byDay = {};
    for (const day of days) byDay[day] = {};

    for (const event of EVENTS) {
      totals[event] = parseInt((await stats.get(`${event}:total`, { type: 'text' })) || '0', 10);
      for (const day of days) {
        byDay[day][event] = parseInt((await stats.get(`${event}:${day}`, { type: 'text' })) || '0', 10);
      }
    }

    const subscribersTotal = parseInt((await stats.get('subscribers_total', { type: 'text' })) || '0', 10);
    const byDaySubs = {};
    for (const day of days) byDaySubs[day] = parseInt((await stats.get(`subscribers:${day}`, { type: 'text' })) || '0', 10);

    return new Response(
      JSON.stringify({ totals, subscribersTotal, byDay, byDaySubs, days }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (e) {
    console.error('stats: failed', e);
    return new Response(JSON.stringify({ error: 'Failed to load stats' }), { status: 500 });
  }
};
