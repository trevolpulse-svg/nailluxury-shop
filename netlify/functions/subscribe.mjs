// Handles the "Free Nail Care Checklist" signup form.
// Stores the email in Netlify Blobs (so you have a subscriber list) and returns the
// checklist content itself, built only from the real product catalog - no invented
// specs or prices. The front end shows this inside the chat widget immediately.
//
// Note: this does NOT send an email. Netlify Blobs can store data but can't send mail.
// If you want an actual "check your inbox" experience, this function is the place to
// call an email provider (e.g. Resend, Postmark) once you have an API key for one -
// ask and this can be wired in without changing the front end.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { store, increment, today } from './_blobs.mjs';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  // One or two per category for variety, favoring ones with a listed price.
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
    const key = email;
    const already = await subscribers.get(key);
    if (!already) {
      await subscribers.setJSON(key, { email, subscribedAt: new Date().toISOString(), source: 'checklist-form' });
      await increment('stats', 'subscribers_total');
      await increment('stats', `subscribers:${today()}`);
    }
  } catch (e) {
    console.error('subscribe: failed to store email', e);
    // Still return the checklist - a storage hiccup shouldn't block the user from getting value.
  }

  return new Response(
    JSON.stringify({ ok: true, checklist: { routineSteps: ROUTINE_STEPS, products: pickTopProducts(10) } }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};
