// Runs on Netlify at deploy time: generates product pages (p/) and sitemap.xml from data/*.json. No dependencies.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://nailluxury-shop.netlify.app';
const read = (f, fallback) => { try { return JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); } catch { return fallback; } };
const products = read('data/products.json', []);
const asins = read('data/asins.json', {});
const CAT = { 'gel-polish': 'Gel Polish', care: 'Nail Care', tools: 'Tools', 'nail-art': 'Nail Art' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const slug = (p) => p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '-' + p.id;
const MIN_DESC = 120; // pages with a shorter description stay noindex and out of the sitemap

fs.rmSync(path.join(root, 'p'), { recursive: true, force: true });
fs.mkdirSync(path.join(root, 'p'), { recursive: true });
const indexable = [];

for (const p of products) {
  const desc = (p.description || '').trim();
  const ok = desc.length >= MIN_DESC;
  const s = slug(p);
  if (ok) indexable.push(s);
  const price = p.price != null ? `<p class="price-note" style="text-align:left">Approx. price: ${p.priceApprox ? '≈' : ''}$${Number(p.price).toFixed(2)}. Prices change often; check Amazon for the current price.</p>` : '';
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(p.name)} | NailLuxury</title>
<meta name="description" content="${esc(desc.slice(0, 155) || p.name + ' - picked by NailLuxury.')}">
<link rel="canonical" href="${SITE}/p/${s}.html">
${ok ? '' : '<meta name="robots" content="noindex">'}
<link rel="icon" href="../images/favicon.jpg">
<link rel="stylesheet" href="../css/style.css"></head>
<body><main class="section" style="max-width:900px;margin:0 auto;padding:2rem 1rem">
<p><a href="../index.html#products">&larr; All products</a></p>
<span class="product-category">${esc(CAT[p.category] || p.category)}</span>
<h1>${esc(p.name)}</h1>
<img src="../${esc(p.image)}" alt="${esc(p.name)}" style="max-width:360px;width:100%;border-radius:12px">
${desc ? `<p>${esc(desc)}</p>` : ''}
${price}
<p><a class="btn btn-primary" href="${esc(p.affiliateUrl)}" target="_blank" rel="nofollow noopener sponsored">Check Price on Amazon &rarr;</a></p>
<p class="price-note" style="text-align:left">Affiliate disclosure: as an Amazon Associate, NailLuxury earns from qualifying purchases.${asins[p.id]?.asin ? ' ASIN: ' + esc(asins[p.id].asin) + '.' : ''}</p>
</main></body></html>
`;
  fs.writeFileSync(path.join(root, 'p', s + '.html'), html);
}

const urls = [SITE + '/', ...indexable.map((s) => `${SITE}/p/${s}.html`)];
fs.writeFileSync(path.join(root, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log(`Built ${products.length} product pages (${indexable.length} indexable), sitemap with ${urls.length} URLs.`);
