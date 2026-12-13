// Weekly article writer. Run by .github/workflows/write-article.yml via GitHub Actions.
// Picks a category, asks OpenRouter for a draft, validates it strictly, and only then
// appends it to data/articles.json (and fills in empty product descriptions it used).
// If anything fails validation, nothing is written and the job exits non-zero.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(moduleDir, '..');
const DEFAULT_MODEL = 'openai/gpt-4o-mini';
const CAT_NAMES = { 'gel-polish': 'Gel Polish', care: 'Nail Care', tools: 'Tools', 'nail-art': 'Nail Art' };
const CAT_TAGS = { 'gel-polish': 'Gel Polish', care: 'Nail Care', tools: 'Tools', 'nail-art': 'Nail Art' };

const BANNED_PHRASES = [
  'tested for', 'we tested', 'our testing', 'hours of testing', 'lab tested', 'lab-tested',
  'clinically proven', 'clinically tested', 'fda approved', 'fda-approved', 'dermatologist recommended',
  'doctor recommended', 'guaranteed', '100% safe', 'money back guarantee', 'cures', 'cure for',
  'studies show', 'proven to', 'scientifically proven',
];
const REQUIRED_DISCLOSURE_HINTS = ['affiliate', 'amazon associate'];
const MIN_CONTENT_LEN = 1200;
const MAX_CONTENT_LEN = 9000;
const MIN_PRODUCT_LINKS = 2;

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')); } catch { return fallback; }
}
function writeJSON(file, data) {
  fs.writeFileSync(path.join(root, file), JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function fail(reason) {
  console.error('ARTICLE REJECTED:', reason);
  process.exit(1);
}

function pickCategoryAndProducts(products, rotation) {
  const cats = Object.keys(CAT_NAMES);
  const nextCat = cats[rotation.index % cats.length];
  const inCat = products.filter((p) => p.category === nextCat);
  // Prefer products that still need a description (also lets the writer improve SEO pages),
  // then fill up with the rest of the category so there's always enough to write about.
  const needsDesc = inCat.filter((p) => !p.description);
  const rest = inCat.filter((p) => p.description);
  const chosen = [...needsDesc, ...rest].slice(0, 6);
  return { category: nextCat, chosen };
}

function buildPrompt(category, chosen) {
  const catalogLines = chosen
    .map((p) => `#${p.id} | ${p.name} | ${p.price != null ? `~$${Number(p.price).toFixed(2)}` : 'price not listed'} | ${p.affiliateUrl}`)
    .join('\n');

  return `You write short, honest blog posts for NailLuxury, an Amazon-affiliate nail-care site. Topic category: "${CAT_NAMES[category]}".

Rules (strict):
- Use ONLY the products listed below. Never invent a product, spec, price, review, test result, or scientific/medical claim.
- Do not claim the site tested, lab-tested, or clinically verified anything. Write like a knowledgeable shopper summarizing options, not a lab report.
- Mention the Amazon affiliate relationship once, naturally, near the top or bottom (e.g. "As an Amazon Associate, NailLuxury earns from qualifying purchases.").
- Every product you mention must use its exact link from the list below, as an HTML <a> tag, e.g. <a href="LINK">Product Name</a>.
- Reference at least ${MIN_PRODUCT_LINKS} different products from the list.
- Content must be HTML fragments only (h2, h3, p, ul/li, div), no <html>/<body> tags, no markdown fences.
- Length: roughly 500-1100 words of HTML.
- Tone: friendly, practical, a few concrete tips a reader can use.

CATALOG (category: ${category}):
${catalogLines}

Respond with ONLY a JSON object, no markdown fences, with this exact shape:
{
  "title": "short article title",
  "content": "HTML fragment as described above",
  "product_descriptions": { "<product id>": "one factual, non-promotional sentence (<=160 chars) about what the product is, for products whose id you want to describe; only include ids from the catalog above" }
}`;
}

async function callOpenRouter(prompt) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) fail('OPENROUTER_API_KEY is not set (add it as a GitHub Actions secret).');

  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'HTTP-Referer': 'https://nailluxury-shop.netlify.app',
      'X-Title': 'NailLuxury Article Writer',
    },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL || DEFAULT_MODEL,
      max_tokens: 2200,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!res.ok) fail(`OpenRouter API error ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) fail('Empty response from the model.');
  return text;
}

function parseModelJSON(text) {
  const cleaned = text.replace(/^```json\s*|^```\s*|```$/gm, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) {
      try { return JSON.parse(m[0]); } catch { /* fall through */ }
    }
    fail('Model output was not valid JSON.');
  }
}

function validate(draft, chosen) {
  if (!draft || typeof draft !== 'object') fail('Draft is not an object.');
  const { title, content, product_descriptions } = draft;

  if (!title || typeof title !== 'string' || title.length < 5 || title.length > 120) fail('Title missing or wrong length.');
  if (!content || typeof content !== 'string') fail('Content missing.');
  if (content.length < MIN_CONTENT_LEN || content.length > MAX_CONTENT_LEN) fail(`Content length ${content.length} out of bounds.`);
  if (/<html|<body|<script/i.test(content)) fail('Content contains disallowed tags.');

  const lower = content.toLowerCase();
  for (const phrase of BANNED_PHRASES) {
    if (lower.includes(phrase)) fail(`Content contains a banned claim: "${phrase}".`);
  }
  if (!REQUIRED_DISCLOSURE_HINTS.some((h) => lower.includes(h))) fail('Content is missing the affiliate disclosure.');

  const validUrls = new Set(chosen.map((p) => p.affiliateUrl));
  const hrefs = [...content.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  if (hrefs.length === 0) fail('Content has no product links.');
  const distinctValid = new Set(hrefs.filter((h) => validUrls.has(h)));
  if (distinctValid.size < MIN_PRODUCT_LINKS) fail(`Only ${distinctValid.size} valid catalog links found, need ${MIN_PRODUCT_LINKS}.`);
  const invalid = hrefs.filter((h) => !validUrls.has(h));
  if (invalid.length) fail(`Content links to a product not in the catalog: ${invalid[0]}`);

  if (product_descriptions && typeof product_descriptions === 'object') {
    const validIds = new Set(chosen.map((p) => String(p.id)));
    for (const [id, desc] of Object.entries(product_descriptions)) {
      if (!validIds.has(String(id))) fail(`Description references unknown product id ${id}.`);
      if (typeof desc !== 'string' || desc.length > 240) fail(`Description for product ${id} is missing or too long.`);
      const dl = desc.toLowerCase();
      for (const phrase of BANNED_PHRASES) {
        if (dl.includes(phrase)) fail(`Description for product ${id} contains a banned claim: "${phrase}".`);
      }
    }
  }
  return draft;
}

function nextId(items) {
  return items.length ? Math.max(...items.map((x) => x.id)) + 1 : 1;
}

function estimateReadTime(html) {
  const words = html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  return `${Math.max(3, Math.round(words / 200))} min`;
}

async function main() {
  const products = readJSON('data/products.json', []);
  const articles = readJSON('data/articles.json', []);
  const rotation = readJSON('data/article-rotation.json', { index: 0 });

  const { category, chosen } = pickCategoryAndProducts(products, rotation);
  if (chosen.length < MIN_PRODUCT_LINKS) fail(`Not enough products in category "${category}" to write about.`);

  const prompt = buildPrompt(category, chosen);
  const raw = await callOpenRouter(prompt);
  const draft = parseModelJSON(raw);
  validate(draft, chosen);

  const id = nextId(articles);
  const bannerImage = chosen[0].image;
  const newArticle = {
    id,
    title: draft.title,
    tag: CAT_TAGS[category],
    readTime: estimateReadTime(draft.content),
    likes: null,
    image: bannerImage,
    content: draft.content,
    published: true,
    date: new Date().toISOString().slice(0, 10),
  };
  articles.push(newArticle);
  writeJSON('data/articles.json', articles);

  if (draft.product_descriptions) {
    let changed = false;
    for (const p of products) {
      const d = draft.product_descriptions[String(p.id)];
      if (d && !p.description) { p.description = d; changed = true; }
    }
    if (changed) writeJSON('data/products.json', products);
  }

  rotation.index = (rotation.index + 1) % Object.keys(CAT_NAMES).length;
  writeJSON('data/article-rotation.json', rotation);

  console.log(`Published article #${id}: "${newArticle.title}" (category: ${category}).`);
}

main().catch((e) => { console.error(e); process.exit(1); });
