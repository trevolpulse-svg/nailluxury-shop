import { store } from './_blobs.mjs';
import { verifyEmailSig } from './_mailer.mjs';

function page(message) {
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>NailLuxury</title>
    <body style="font-family:system-ui,sans-serif;max-width:480px;margin:4rem auto;text-align:center;color:#333">
      <h2>${message}</h2>
      <p><a href="/" style="color:#d4356b">Back to NailLuxury</a></p>
    </body></html>`,
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

export default async (req) => {
  const url = new URL(req.url);
  const email = (url.searchParams.get('email') || '').trim().toLowerCase();
  const sig = url.searchParams.get('sig') || '';

  if (!email || !verifyEmailSig(email, sig)) {
    return page('This unsubscribe link is invalid or expired.');
  }

  try {
    const subscribers = store('subscribers');
    const existing = await subscribers.get(email, { type: 'json' });
    await subscribers.setJSON(email, {
      ...(existing || { email }),
      unsubscribed: true,
      unsubscribedAt: new Date().toISOString(),
    });
  } catch (e) {
    console.error('unsubscribe: failed to update record', e);
    return page('Something went wrong. Please try again later.');
  }

  return page("You're unsubscribed. You won't receive any more emails from NailLuxury.");
};
