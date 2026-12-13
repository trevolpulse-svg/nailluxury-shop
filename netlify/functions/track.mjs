// Lightweight site analytics: counts events per day in Netlify Blobs.
// No cookies, no personal data - just daily counters per event type.
import { increment, today } from './_blobs.mjs';

const ALLOWED_EVENTS = new Set(['visit', 'chat_open', 'chat_message', 'checklist_request']);

export default async (req) => {
  if (req.method !== 'POST') {
    return new Response(null, { status: 405 });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return new Response(null, { status: 204 }); // fail silently, analytics should never break the page
  }

  const event = String(body.event || '');
  if (!ALLOWED_EVENTS.has(event)) {
    return new Response(null, { status: 204 });
  }

  try {
    await increment('stats', `${event}:${today()}`);
    await increment('stats', `${event}:total`);
  } catch (e) {
    console.error('track: failed to record event', event, e);
  }

  return new Response(null, { status: 204 });
};
