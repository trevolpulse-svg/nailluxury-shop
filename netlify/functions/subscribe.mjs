// Handles the "Free Nail Care Checklist" signup form.
// - Always stores the email in Netlify Blobs (your own subscriber list + stats).
// - Always returns the checklist so the chat widget can show it immediately.
// - If Gmail is configured (GMAIL_USER + GMAIL_APP_PASSWORD), also sends a real
//   welcome email with the checklist, from your own Gmail account. If it isn't
//   configured yet, this degrades gracefully: no email is sent, but the site
//   keeps working and the chat still delivers the checklist.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { store, increment, today } from './_blobs.mjs';
import { mailerConfigured, sendMail, unsubscribeUrl } from './_mailer.mjs';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SITE_URL = 'https://nailluxury-shop.netlify.app';

let PRODUCTS = [];
try {
  PRODUCTS = JSON.parse(readFileSync(path.join(moduleDir, '../../data/products.json'), 'utf8'));
} catch (e) {
  console.error('Could not load products.json', e);
}

const ROUTINE_STEPS = [
  'Remove old polish and gently push back cuticles - don\u2019t cut them.',
  'Shape nails with a fine-grit file, filing in one direction.',
  'Buff the nail surface lightly so polish and treatments grip better.',
  'Apply a strengthening or nourishing base coat and let it dry fully.',
  'Apply your polish or gel in thin coats, curing/drying between layers.',
  'Finish with a top coat for shine and to help it last longer.',
  'Moisturize cuticles with oil daily - this single habit makes the biggest difference.',
];

function pickTopProducts(n = 10) {
  const byCat = {};
  for (const p of PRODUCTS) (byCat[p.category] ||= []).push(p);
  const picks = [];
  const cats = Object.keys(byCat);
  let i = 0;
  while (picks.length < n && picks.length < PRODUCTS.length) {
    const cat = cats[i % cats.length];
    const list = byCat[cat];
    if (list && list.length) picks.push(list.shift());
    i++;
    if (cats.every((c) => !byCat[c].length)) break;
  }
  return picks.slice(0, n).map((p) => ({ name: p.name, price: p.price, url: p.affiliateUrl }));
}

function checklistEmailHtml(checklist, email) {
  const steps = checklist.routineSteps.map((s) => `<li>${s}</li>`).join('');
  const products = checklist.products
    .map((p) => `<li><a href="${p.url}">${p.name}</a>${p.price != null ? ` - \u2248$${Number(p.price).toFixed(2)}` : ''}</li>`)
    .join('');
  return `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#333">
      <h2 style="color:#d4356b">Your free nail care checklist \ud83d\udc85</h2>
      <p>Here's your step-by-step at-home routine:</p>
      <ol>${steps}</ol>
      <p><strong>Top picks to try:</strong></p>
      <ol>${products}</ol>
      <p style="font-size:13px;color:#777">Prices are approximate - check Amazon for the current price. As an Amazon Associate, NailLuxury earns from qualifying purchases.</p>
      <p style="font-size:13px;color:#777">You'll get an email from us roughly once a week with new tips and picks. <a href="${unsubscribeUrl(SITE_URL, email)}">Unsubscribe anytime</a>.</p>
      <p style="font-size:12px;color:#999">NailLuxury - <a href="${SITE_URL}">${SITE_URL}</a></p>
    </div>`;
}

export default async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid request' }), { status: 400 });
  }

  const email = String(body.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return new Response(JSON.stringify({ error: 'Please enter a valid email address.' }), { status: 400 });
  }

  try {
    const subscribers = store('subscribers');
    const existing = await subscribers.get(email, { type: 'json' });
    if (!existing) {
      await subscribers.setJSON(email, { email, subscribedAt: new Date().toISOString(), source: 'checklist-form', unsubscribed: false });
      await increment('stats', 'subscribers_total');
      await increment('stats', `subscribers:${today()}`);
    } else if (existing.unsubscribed) {
      // They're signing up again after unsubscribing - honor the new opt-in.
      await subscribers.setJSON(email, { ...existing, unsubscribed: false, resubscribedAt: new Date().toISOString() });
    }
  } catch (e) {
    console.error('subscribe: failed to store email', e);
    // Still return the checklist - a storage hiccup shouldn't block the user from getting value.
  }

  const checklist = { routineSteps: ROUTINE_STEPS, products: pickTopProducts(10) };
  let emailSent = false;

  if (mailerConfigured()) {
    try {
      await sendMail({ to: email, subject: 'Your free NailLuxury checklist \ud83d\udc85', html: checklistEmailHtml(checklist, email) });
      emailSent = true;
    } catch (e) {
      console.error('subscribe: email send failed', e);
      // Fall through - the chat widget still shows the checklist either way.
    }
  }

  return new Response(
    JSON.stringify({ ok: true, checklist, emailSent }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
