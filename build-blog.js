#!/usr/bin/env node
/**
 * Everyday Bible — static blog generator (zero dependencies).
 *
 * Reads the markdown posts in ../SEO/everyday_bible_blog and produces
 * SEO-optimized static HTML into ./blog, plus sitemap.xml and robots.txt.
 *
 * To rebuild after adding/editing a post:
 *     node build-blog.js
 * then commit and push the landing folder.
 */

const fs = require('fs');
const path = require('path');

const SITE = 'https://everydaybibleapp.com';
const APP_URL = 'https://apps.apple.com/us/app/everydaybible-study-made-easy/id6785305254';
const LAUNCH_DATE = '2026-07-23';

const ROOT = __dirname;
const POSTS_DIR = path.resolve(ROOT, '..', 'SEO', 'everyday_bible_blog');
const BLOG_DIR = path.join(ROOT, 'blog');

/* ---------- tiny markdown parser (covers the subset these posts use) ---------- */

function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function slugify(s) {
  return s
    .toLowerCase()
    .replace(/[’'"“”.,:;!?()]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function inline(text) {
  let t = escapeHtml(text);
  // links [text](url)
  t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  // bold **text**
  t = t.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // inline code `code`
  t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
  return t;
}

function renderBody(lines) {
  const html = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === '') { i++; continue; }
    if (line.trim() === '---') { i++; continue; }

    // headings
    if (line.startsWith('### ')) {
      const txt = line.slice(4);
      html.push(`<h3 id="${slugify(txt)}">${inline(txt)}</h3>`);
      i++; continue;
    }
    if (line.startsWith('## ')) {
      const txt = line.slice(3);
      html.push(`<h2 id="${slugify(txt)}">${inline(txt)}</h2>`);
      i++; continue;
    }

    // blockquote
    if (line.startsWith('> ')) {
      const buf = [];
      while (i < lines.length && lines[i].startsWith('> ')) {
        buf.push(lines[i].slice(2));
        i++;
      }
      html.push(`<blockquote>${inline(buf.join(' '))}</blockquote>`);
      continue;
    }

    // unordered list
    if (/^- /.test(line)) {
      const buf = [];
      while (i < lines.length && /^- /.test(lines[i])) {
        buf.push(`<li>${inline(lines[i].slice(2))}</li>`);
        i++;
      }
      html.push(`<ul>${buf.join('')}</ul>`);
      continue;
    }

    // ordered list
    if (/^\d+\.\s/.test(line)) {
      const buf = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) {
        buf.push(`<li>${inline(lines[i].replace(/^\d+\.\s/, ''))}</li>`);
        i++;
      }
      html.push(`<ol>${buf.join('')}</ol>`);
      continue;
    }

    // paragraph (gather until blank line)
    const buf = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      lines[i].trim() !== '---' &&
      !lines[i].startsWith('#') &&
      !lines[i].startsWith('> ') &&
      !/^- /.test(lines[i]) &&
      !/^\d+\.\s/.test(lines[i])
    ) {
      buf.push(lines[i]);
      i++;
    }
    html.push(`<p>${inline(buf.join(' '))}</p>`);
  }
  return html.join('\n');
}

/* ---------- parse one post file ---------- */

function parsePost(file) {
  const raw = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8');
  const lines = raw.split('\n');

  const titleLine = lines.find(l => l.startsWith('# ')) || '';
  const title = titleLine.replace(/^# /, '').trim();

  const seoLine = lines.find(l => l.includes('**SEO Title:**')) || '';
  const seoTitle = seoLine.replace(/.*\*\*SEO Title:\*\*/, '').trim() || title;

  const descLine = lines.find(l => l.includes('**Meta Description:**')) || '';
  const metaDesc = descLine.replace(/.*\*\*Meta Description:\*\*/, '').trim();

  const kwIdx = lines.findIndex(l => l.includes('Long-Tail Keywords'));
  const descIdx = lines.indexOf(descLine);

  let bodyLines = lines.slice(descIdx + 1, kwIdx === -1 ? undefined : kwIdx);
  // trim trailing separators/blanks
  while (bodyLines.length && (bodyLines[bodyLines.length - 1].trim() === '' || bodyLines[bodyLines.length - 1].trim() === '---')) {
    bodyLines.pop();
  }

  const keywords = [];
  if (kwIdx !== -1) {
    for (let j = kwIdx + 1; j < lines.length; j++) {
      if (/^- /.test(lines[j])) keywords.push(lines[j].slice(2).trim());
    }
  }

  const slug = file.replace(/^\d+-/, '').replace(/\.md$/, '');
  const wordCount = bodyLines.join(' ').split(/\s+/).filter(Boolean).length;
  const readingTime = Math.max(1, Math.round(wordCount / 200));

  return {
    file, slug, title, seoTitle, metaDesc, keywords,
    bodyHtml: renderBody(bodyLines),
    readingTime,
  };
}

/* ---------- shared HTML chunks ---------- */

function head({ title, desc, keywords, canonical, ogType, schema }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="${escapeHtml(desc)}">
    ${keywords ? `<meta name="keywords" content="${escapeHtml(keywords)}">` : ''}
    <meta name="theme-color" content="#034FC0">
    <link rel="canonical" href="${canonical}">

    <meta property="og:type" content="${ogType}">
    <meta property="og:url" content="${canonical}">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(desc)}">
    <meta property="og:site_name" content="Everyday Bible">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeHtml(title)}">
    <meta name="twitter:description" content="${escapeHtml(desc)}">

    <title>${escapeHtml(title)}</title>
    <link rel="icon" type="image/png" href="/assets/favicon.png">
    <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
    <link rel="stylesheet" href="/blog/blog.css">
    ${schema ? `<script type="application/ld+json">${JSON.stringify(schema)}</script>` : ''}
</head>
<body>`;
}

const HEADER = `
    <header>
        <div class="header-content">
            <a href="/" class="logo"><img src="/assets/logo.png" alt="Everyday Bible logo" class="logo-mark"><span>Everyday Bible</span></a>
            <nav class="nav-links">
                <a href="/#features">Features</a>
                <a href="/blog/">Blog</a>
                <a href="/#download">Download</a>
            </nav>
        </div>
    </header>`;

const FOOTER = `
    <footer>
        <div class="footer-links">
            <a href="/">Home</a>
            <a href="/blog/">Blog</a>
            <a href="/terms">Terms of Service</a>
            <a href="/privacy">Privacy Policy</a>
            <a href="mailto:joshrunner85@gmail.com">Contact</a>
        </div>
        <div class="copyright">© 2026 Everyday Bible. All rights reserved.</div>
    </footer>
</body>
</html>`;

function appCta() {
  return `
        <div class="app-cta">
            <h3>Make Bible study simpler</h3>
            <p>Everyday Bible gives you personalized reading plans, guided study guides, and deep word studies—so you always know where to start and how to go deeper.</p>
            <a href="${APP_URL}" class="store-badge-link" target="_blank" rel="noopener noreferrer">
                <img src="https://developer.apple.com/assets/elements/badges/download-on-the-app-store.svg" alt="Download on the App Store" class="store-badge">
            </a>
        </div>`;
}

/* ---------- build ---------- */

function build() {
  const files = fs.readdirSync(POSTS_DIR).filter(f => f.endsWith('.md')).sort();
  const posts = files.map(parsePost);

  fs.mkdirSync(BLOG_DIR, { recursive: true });

  // shared stylesheet
  fs.writeFileSync(path.join(BLOG_DIR, 'blog.css'), BLOG_CSS);

  // individual post pages
  posts.forEach((post, idx) => {
    const canonical = `${SITE}/blog/${post.slug}/`;
    const related = [posts[(idx + 1) % posts.length], posts[(idx + 2) % posts.length]];

    const schema = {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: post.title,
      description: post.metaDesc,
      author: { '@type': 'Organization', name: 'Everyday Bible' },
      publisher: { '@type': 'Organization', name: 'Everyday Bible' },
      datePublished: LAUNCH_DATE,
      dateModified: LAUNCH_DATE,
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
      url: canonical,
    };

    const relatedHtml = related.map(r =>
      `<li><a href="/blog/${r.slug}/">${escapeHtml(r.title)}</a></li>`
    ).join('');

    const page = head({
      title: post.seoTitle,
      desc: post.metaDesc,
      keywords: post.keywords.join(', '),
      canonical,
      ogType: 'article',
      schema,
    }) + HEADER + `
    <article class="post">
        <div class="post-inner">
            <nav class="breadcrumb"><a href="/">Home</a> › <a href="/blog/">Blog</a> › <span>${escapeHtml(post.title)}</span></nav>
            <h1>${escapeHtml(post.title)}</h1>
            <p class="post-meta">${post.readingTime} min read</p>
            <div class="post-body">
${post.bodyHtml}
            </div>
            ${appCta()}
            <div class="related">
                <h3>Keep Reading</h3>
                <ul>${relatedHtml}</ul>
            </div>
        </div>
    </article>` + FOOTER;

    const dir = path.join(BLOG_DIR, post.slug);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), page);
    console.log(`  ✓ /blog/${post.slug}/`);
  });

  // blog index
  const cards = posts.map(p => `
            <a class="post-card" href="/blog/${p.slug}/">
                <h2>${escapeHtml(p.title)}</h2>
                <p>${escapeHtml(p.metaDesc)}</p>
                <span class="read-more">Read article →</span>
            </a>`).join('');

  const indexSchema = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: 'Everyday Bible Blog',
    description: 'Practical guides on how to study the Bible, understand Scripture, and build a lasting Bible study routine.',
    url: `${SITE}/blog/`,
  };

  const indexPage = head({
    title: 'Bible Study Guides & Tips | Everyday Bible Blog',
    desc: 'Practical, beginner-friendly guides on how to study the Bible, understand verses in context, do word studies, and build a Bible study routine that lasts.',
    keywords: 'how to study the Bible, Bible study tips, Bible study methods, understanding Bible verses, Bible reading plan',
    canonical: `${SITE}/blog/`,
    ogType: 'website',
    schema: indexSchema,
  }) + HEADER + `
    <section class="blog-hero">
        <img src="/assets/banner.png" alt="Everyday Bible: Study Made Simple" class="hero-banner">
        <h1>Learn to Study the Bible</h1>
        <p>Practical, no-fluff guides to help you understand Scripture, go deeper, and build a study habit that actually lasts.</p>
    </section>
    <section class="post-list">
        <div class="post-list-inner">${cards}
        </div>
    </section>` + FOOTER;

  fs.writeFileSync(path.join(BLOG_DIR, 'index.html'), indexPage);
  console.log('  ✓ /blog/');

  // sitemap.xml
  const urls = [
    { loc: `${SITE}/`, priority: '1.0' },
    { loc: `${SITE}/blog/`, priority: '0.8' },
    ...posts.map(p => ({ loc: `${SITE}/blog/${p.slug}/`, priority: '0.7' })),
  ];
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${LAUNCH_DATE}</lastmod>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>`;
  fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap);
  console.log('  ✓ /sitemap.xml');

  // robots.txt
  const robots = `User-agent: *
Allow: /

Sitemap: ${SITE}/sitemap.xml`;
  fs.writeFileSync(path.join(ROOT, 'robots.txt'), robots);
  console.log('  ✓ /robots.txt');

  console.log(`\nBuilt ${posts.length} posts + index, sitemap, robots.`);
}

/* ---------- blog stylesheet ---------- */

const BLOG_CSS = `
:root{--navy:#034FC0;--navy-mid:#1A72D8;--gold:#6DB4FF;--gold-light:#A8D0FF;--bg:#F0F5FB;--bg-section:#E0ECF8;--card:#FFFFFF;--text:#001A40;--text2:#3A5A80;--text3:#7A9BBF;--border:#C8DDEF;}
*{margin:0;padding:0;box-sizing:border-box;}
html{scroll-behavior:smooth;}
body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;line-height:1.7;color:var(--text);background:var(--bg);}
header{background:linear-gradient(135deg,var(--navy) 0%,var(--navy-mid) 100%);color:#fff;padding:1rem 2rem;position:sticky;top:0;z-index:1000;box-shadow:0 2px 8px rgba(3,79,192,.15);}
.header-content{max-width:1100px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;}
.logo{font-size:1.4rem;font-weight:700;color:#fff;text-decoration:none;display:flex;align-items:center;gap:.6rem;}
.logo-mark{width:36px;height:36px;border-radius:9px;}
.nav-links{display:flex;gap:2rem;}
.nav-links a{color:#fff;text-decoration:none;font-size:.95rem;font-weight:500;transition:opacity .3s;}
.nav-links a:hover{opacity:.8;}
@media(max-width:600px){.nav-links{gap:1.2rem;}.nav-links a:first-child{display:none;}}

/* blog index */
.blog-hero{max-width:800px;margin:0 auto;padding:3rem 2rem 2rem;text-align:center;}
.hero-banner{display:block;max-width:440px;width:100%;height:auto;margin:0 auto 2rem;border-radius:16px;}
.blog-hero h1{font-size:clamp(2rem,5vw,3rem);color:var(--navy);font-weight:800;margin-bottom:1rem;}
.blog-hero p{font-size:1.15rem;color:var(--text2);max-width:600px;margin:0 auto;}
.post-list{padding:2rem;}
.post-list-inner{max-width:1000px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:1.5rem;}
.post-card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:1.75rem;text-decoration:none;color:inherit;transition:all .3s;display:flex;flex-direction:column;}
.post-card:hover{transform:translateY(-4px);box-shadow:0 8px 24px rgba(3,79,192,.12);border-color:var(--gold);}
.post-card h2{font-size:1.25rem;color:var(--navy);font-weight:700;margin-bottom:.75rem;line-height:1.35;}
.post-card p{color:var(--text2);font-size:.98rem;flex:1;}
.read-more{color:var(--navy-mid);font-weight:700;font-size:.9rem;margin-top:1rem;}

/* article */
.post{padding:2.5rem 2rem 1rem;}
.post-inner{max-width:720px;margin:0 auto;}
.breadcrumb{font-size:.85rem;color:var(--text3);margin-bottom:1.5rem;}
.breadcrumb a{color:var(--navy-mid);text-decoration:none;}
.breadcrumb a:hover{text-decoration:underline;}
.post h1{font-size:clamp(1.9rem,4.5vw,2.6rem);color:var(--navy);font-weight:800;line-height:1.25;margin-bottom:.75rem;}
.post-meta{color:var(--text3);font-size:.9rem;font-weight:600;margin-bottom:2.5rem;text-transform:uppercase;letter-spacing:.5px;}
.post-body h2{font-size:1.6rem;color:var(--navy);font-weight:700;margin:2.5rem 0 1rem;line-height:1.3;}
.post-body h3{font-size:1.25rem;color:var(--text);font-weight:700;margin:1.75rem 0 .75rem;}
.post-body p{margin-bottom:1.25rem;font-size:1.08rem;color:#12294d;}
.post-body ul,.post-body ol{margin:0 0 1.25rem 1.5rem;}
.post-body li{margin-bottom:.6rem;font-size:1.08rem;color:#12294d;}
.post-body blockquote{border-left:4px solid var(--gold);background:var(--bg-section);padding:1rem 1.5rem;margin:1.5rem 0;border-radius:0 8px 8px 0;font-style:italic;color:var(--text2);}
.post-body strong{color:var(--text);font-weight:700;}
.post-body code{background:var(--bg-section);padding:.15rem .4rem;border-radius:5px;font-size:.95em;}
.post-body a{color:var(--navy-mid);}

/* in-article app cta */
.app-cta{background:linear-gradient(135deg,var(--navy) 0%,var(--navy-mid) 100%);color:#fff;border-radius:16px;padding:2.25rem;margin:3rem 0 2rem;text-align:center;}
.app-cta h3{font-size:1.5rem;font-weight:800;margin-bottom:.75rem;}
.app-cta p{opacity:.95;margin-bottom:1.5rem;max-width:480px;margin-left:auto;margin-right:auto;}
.store-badge-link{display:inline-block;transition:transform .3s;}
.store-badge-link:hover{transform:scale(1.05);}
.store-badge{height:54px;width:auto;}

/* related */
.related{border-top:1px solid var(--border);padding-top:2rem;margin-bottom:2rem;}
.related h3{font-size:1.2rem;color:var(--navy);font-weight:700;margin-bottom:1rem;}
.related ul{list-style:none;}
.related li{margin-bottom:.75rem;}
.related a{color:var(--navy-mid);text-decoration:none;font-weight:600;font-size:1.05rem;}
.related a:hover{text-decoration:underline;}

footer{background:var(--text);color:#fff;padding:3rem 2rem;text-align:center;font-size:.9rem;}
.footer-links{margin-bottom:1rem;display:flex;justify-content:center;gap:1.75rem;flex-wrap:wrap;}
.footer-links a{color:var(--gold-light);text-decoration:none;}
.footer-links a:hover{opacity:.8;}
.copyright{opacity:.7;margin-top:1rem;}
`;

build();
