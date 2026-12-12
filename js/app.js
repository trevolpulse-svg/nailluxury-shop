// NailLuxury front-end. Data lives in /data/*.json, edit those files, not this one.
const CONFIG = {
  showPrices: false,   // true only for prices you verified (set price + priceCheckedAt in products.json)
  showRatings: false,  // ratings/reviews are unverified; keep off unless taken from Amazon
};
let PRODUCTS = [], CATEGORIES = [], ARTICLES = [];

async function loadData() {
  const get = (f) => fetch('data/' + f, { cache: 'no-cache' }).then(r => r.json());
  [PRODUCTS, CATEGORIES, ARTICLES] = await Promise.all([get('products.json'), get('categories.json'), get('articles.json')]);
}

function priceHtml(p) {
  if (!CONFIG.showPrices || p.price == null) return '';
  const d = p.priceCheckedAt ? ` <small>as of ${p.priceCheckedAt}</small>` : '';
  return `<div class="product-price"><span class="price-current">$${Number(p.price).toFixed(2)}</span>${d}</div>`;
}

function ratingHtml(p) {
  const u = p.unverified || {};
  if (!u.rating) return '';
  return `<div class="product-rating"><span class="stars">${'★'.repeat(Math.floor(u.rating))}${'☆'.repeat(5 - Math.floor(u.rating))}</span><span class="rating-count">(${(u.reviews||0).toLocaleString()})</span></div>`;
}

function updateCounts() {
  const el = document.getElementById('productCount');
  if (el) el.textContent = PRODUCTS.length;
}

function observeFades() {
  if (!('IntersectionObserver' in window)) { document.querySelectorAll('.fade-in').forEach(el => el.classList.add('visible')); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold: 0.1 });
  document.querySelectorAll('.fade-in').forEach(el => io.observe(el));
}

        // RENDER FUNCTIONS
        function renderCategories() {
            const grid = document.getElementById('categoriesGrid');
            const footerList = document.getElementById('footerCategories');
            
            grid.innerHTML = CATEGORIES.map(cat => `
                <a href="${cat.url}" target="_blank" rel="nofollow noopener sponsored" class="category-card fade-in">
                    <div class="category-icon"><img src="${cat.icon}" alt="${cat.name}"></div>
                    <h3>${cat.name}</h3>
                    <p>${cat.description}</p>
                </a>
            `).join('');
            
            footerList.innerHTML = CATEGORIES.map(cat => `
                <li><a href="${cat.url}" rel="nofollow noopener sponsored">${cat.name}</a></li>
            `).join('');
        }

        function renderProducts(filter = 'all') {
            const grid = document.getElementById('productsGrid');
            const filtered = filter === 'all' ? PRODUCTS : PRODUCTS.filter(p => p.category === filter);
            
            grid.innerHTML = filtered.map(product => `
                <div class="product-card fade-in visible">
                    ${product.badge ? `<span class="product-badge ${product.badge}">${getBadgeText(product.badge)}</span>` : ''}
                    <div class="product-image">
                        <img src="${product.image}" alt="${product.name}" loading="lazy" onerror="this.parentElement.innerHTML='💅'">
                    </div>
                    <div class="product-info">
                        <span class="product-category">${getCategoryName(product.category)}</span>
                        <h3 class="product-name">${product.name}</h3>
                        ${CONFIG.showRatings ? ratingHtml(product) : ''}
                        ${priceHtml(product)}
                        <a href="${product.affiliateUrl}" class="product-cta" target="_blank" rel="nofollow noopener sponsored">Check Price on Amazon →</a>
                    </div>
                </div>
            `).join('');
        }

        function renderBlog() {
            const grid = document.getElementById('blogGrid');
            grid.innerHTML = ARTICLES.filter(a => a.published !== false).map(post => `
                <div class="blog-card fade-in" onclick="openArticle(${post.id})">
                    <div class="blog-image"><img src="${post.image}" alt="${post.title}" onerror="this.parentElement.innerHTML='📸'"></div>
                    <div class="blog-content">
                        <span class="blog-tag">${post.tag}</span>
                        <h3>${post.title}</h3>
                        <p>${post.readTime} read</p>
                    </div>
                </div>
            `).join('');
        }

        function openArticle(id) {
            const article = ARTICLES.find(a => a.id === id);
            if (article) {
                document.getElementById('articleBody').innerHTML = `
                    <h1>${article.title}</h1>
                    <p style="color:var(--gray);margin-bottom:2rem;">${article.readTime} read</p>
                    <div class="article-body">${article.content}</div>
                `;
                document.getElementById('articleModal').classList.add('active');
                document.body.style.overflow = 'hidden';
            }
        }

        function closeArticle() {
            document.getElementById('articleModal').classList.remove('active');
            document.body.style.overflow = 'auto';
        }

        function getBadgeText(badge) {
            return { 'bestseller': 'Best Seller', 'choice': "Amazon's Choice", 'new': 'New' }[badge] || badge;
        }

        function getCategoryName(cat) {
            return { 'gel-polish': 'Gel Polish', 'care': 'Nail Care', 'tools': 'Tools', 'nail-art': 'Nail Art' }[cat] || cat;
        }

        function filterProducts(category) {
            document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
            event.target.classList.add('active');
            renderProducts(category);
        }

        function closeExitPopup() {
            document.getElementById('exitPopup').classList.remove('active');
            localStorage.setItem('exitPopupShown', 'true');
        }

        let exitShown = false;
        document.addEventListener('mouseleave', function(e) {
            if (e.clientY < 0 && !exitShown && !localStorage.getItem('exitPopupShown')) {
                document.getElementById('exitPopup').classList.add('active');
                exitShown = true;
            }
        });

        
        window.addEventListener('scroll', () => {
            const header = document.getElementById('header');
            const scrollTop = document.getElementById('scrollTop');
            if (window.scrollY > 50) header.classList.add('scrolled'); else header.classList.remove('scrolled');
            if (window.scrollY > 500) scrollTop.classList.add('visible'); else scrollTop.classList.remove('visible');
        });

        function toggleMenu() {
            const nav = document.getElementById('nav');
            nav.style.display = nav.style.display === 'flex' ? 'none' : 'flex';
        }

        document.querySelectorAll('a[href^="#"]').forEach(anchor => {
            anchor.addEventListener('click', function(e) {
                const href = this.getAttribute('href');
                if (href !== '#') {
                    e.preventDefault();
                    const target = document.querySelector(href);
                    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            });
        });

        document.getElementById('articleModal').addEventListener('click', function(e) {
            if (e.target === this) closeArticle();
        });

        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape') closeArticle();
        });

        loadData().then(() => { renderCategories(); renderProducts(); renderBlog(); updateCounts(); observeFades(); });
