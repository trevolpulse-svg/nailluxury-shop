// Shared helper: Netlify Blobs is Netlify's built-in key-value storage.
// It works automatically on deployed Netlify Functions, no extra setup or database needed.
import { getStore } from '@netlify/blobs';

export function store(name) {
  return getStore(name);
}

// Best-effort "increment": blobs has no atomic counter, so this does a read-then-write.
// Fine for a small/medium site; under heavy concurrent traffic a few increments could be
// missed, which is an acceptable trade-off for simple analytics (not billing-grade data).
export async function increment(storeName, key, by = 1) {
  const s = getStore(storeName);
  const current = (await s.get(key, { type: 'text' })) || '0';
  const next = (parseInt(current, 10) || 0) + by;
  await s.set(key, String(next));
  return next;
}

export function today() {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD, UTC
}
