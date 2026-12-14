// Weekly email sender. Run by .github/workflows/weekly-email.yml via GitHub Actions.
// Does NOT call an AI model: it reuses the newest article that write-article.mjs already
// validated, plus a couple of real product links - no new place for a fabricated claim
// to slip in. Sends through the site owner's own Gmail account (see _mailer.mjs), and
// reads the subscriber list straight from Netlify Blobs using a site ID + access token,
// since this script runs outside Netlify's own Functions runtime.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getStore } from '@netlify/blobs';
import { mailerConfigured, sendMail, unsubscribeUrl } from '../netlify/functions/_mailer.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_URL = 'https://nailluxury-shop.netlify.app';

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')); } catch { return fallback; }
}
function writeJSON(file, data) {
  fs.writeFileSync(path.join(root, file), JSON.stringify(data, null, 2) + '\n', 'utf8');
}
function stripHtml(html) {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function subscribersStore() {
  const siteID = process.env.NETLIFY_SITE_ID;
  const token = process.env.NETLIFY_AUTH_TOKEN;
  if (!siteID || !token) throw new Error('NETLIFY_SITE_ID / NETLIFY_AUTH_TOKEN are not set.');
  return getStore({ name: 'subscribers', siteID, token });
}

async function listActiveSubscribers() {
  const s = subscribersStore();
  const { blobs } = await s.list();
  const emails = [];
  for (const b of blobs) {
    const rec = await s.get(b.key, { type: 'json' });
    if (rec && rec.email && !rec.unsubscribed) emails.push(rec.email);
  }
  return emails;
}

function digestHtml(latest, picksHtml, email) {
  const excerpt = stripHtml(latest.content).slice(0, 220) + '...';
  return `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#333">
      <h2 style="color:#d4356b">${latest.title}</h2>
      <p>${excerpt}</p>
      <p><a href="${SITE_URL}" style="color:#d4356b;font-weight:bold">Read the full article \u2192</a></p>
      ${picksHtml ? `<p><strong>A couple of picks from the catalog:</strong></p><ul>${picksHtml}</ul>` : ''}
      <p style="font-size:13px;color:#777">Prices are approximate - check Amazon for the current price. As an Amazon Associate, NailLuxury earns from qualifying purchases.</p>
      <p style="font-size:12px;color:#999"><a href="${unsubscribeUrl(SITE_URL, email)}">Unsubscribe</a> - NailLuxury - <a href="${SITE_URL}">${SITE_URL}</a></p>
    </div>`;
}

async function main() {
  const articles = readJSON('data/articles.json', []).filter((a) => a.published !== false);
  const products = readJSON('data/products.json', []);
  const log = readJSON('data/email-log.json', { lastEmailedArticleId: 0 });

  if (!articles.length) { console.log('No articles to send yet.'); return; }
  const latest = articles[articles.length - 1];

  if (latest.id <= log.lastEmailedArticleId) {
    console.log(`No new article since the last email (last sent: #${log.lastEmailedArticleId}). Skipping this week.`);
    return;
  }

  if (!mailerConfigured()) {
    console.error('GMAIL_USER / GMAIL_APP_PASSWORD are not set (add them as GitHub Actions secrets). Not sending.');
    process.exit(1);
  }

  const picks = products.filter((p) => p.price != null).slice(0, 3);
  const picksHtml = picks.map((p) => `<li><a href="${p.affiliateUrl}">${p.name}</a> - \u2248$${Number(p.price).toFixed(2)}</li>`).join('');

  const emails = await listActiveSubscribers();
  if (!emails.length) {
    console.log('No active subscribers yet - nothing to send, but marking this article as "covered".');
    log.lastEmailedArticleId = latest.id;
    writeJSON('data/email-log.json', log);
    return;
  }

  let sent = 0;
  let failed = 0;
  for (const email of emails) {
    try {
      await sendMail({ to: email, subject: `\ud83d\udc85 ${latest.title}`, html: digestHtml(latest, picksHtml, email) });
      sent++;
    } catch (e) {
      failed++;
      console.error(`Failed to email ${email}:`, e.message || e);
    }
    await sleep(300);
  }

  log.lastEmailedArticleId = latest.id;
  writeJSON('data/email-log.json', log);
  console.log(`Weekly email for article #${latest.id} "${latest.title}": sent ${sent}, failed ${failed}, total subscribers ${emails.length}.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
