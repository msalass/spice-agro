#!/usr/bin/env node
/**
 * Genera el blog estático «La ciencia» desde content/la-ciencia/*.md
 *
 *   node scripts/build-blog.mjs
 *
 * Escribe:
 *   la-ciencia/<slug>.html
 *   la-ciencia.html
 *   la-ciencia/feed.xml
 *   sitemap.xml
 *   index.html (bloque de últimos artículos)
 *   _redirects (301 de /la-ciencia/<slug> a la URL canónica .html)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT = path.join(ROOT, "content", "la-ciencia");
const OUT_DIR = path.join(ROOT, "la-ciencia");
const SITE = "https://agro.spicelab.cl";
const ORG_ID = SITE + "/#org";
const PERSON_ID = SITE + "/#author";
const AUTHOR_NAME = "Dr. Marcos Salas-Saavedra";
const AUTHOR_JOB = "PhD en Geoquímica, Fundador de SPICe Lab";
const AUTHOR_IMAGE = "/assets/images/marcos-salas-profile.webp";
const AUTHOR_TEAM_URL = "https://www.spicelab.cl/equipo/";
const AUTHOR_SCHOLAR_URL = "https://scholar.google.com/citations?user=skWigjoAAAAJ";

const HOME_LATEST_COUNT = 4;
const HOME_START = "<!-- HOME-CIENCIA:START -->";
const HOME_END = "<!-- HOME-CIENCIA:END -->";

const STATIC_SITEMAP = [
  { loc: SITE + "/", lastmod: "2026-12-27", changefreq: "weekly", priority: "1.0" },
  { loc: SITE + "/huerto-rentable.html", lastmod: "2026-09-17", changefreq: "weekly", priority: "0.9" },
  { loc: SITE + "/huerto-rentable-35.html", lastmod: "2026-09-17", changefreq: "weekly", priority: "0.8" },
  { loc: SITE + "/huerto-rentable-55.html", lastmod: "2026-09-17", changefreq: "weekly", priority: "0.8" },
  { loc: SITE + "/spice-partner.html", lastmod: "2026-09-17", changefreq: "weekly", priority: "0.8" },
  { loc: SITE + "/academia.html", lastmod: "2026-09-17", changefreq: "weekly", priority: "0.8" },
  { loc: SITE + "/seminario-suelo-vivo.html", lastmod: "2026-09-17", changefreq: "weekly", priority: "0.7" },
  { loc: SITE + "/herramientas.html", lastmod: "2026-09-17", changefreq: "monthly", priority: "0.5" },
  { loc: SITE + "/la-ciencia.html", lastmod: null, changefreq: "weekly", priority: "0.8" },
  { loc: SITE + "/proyectos.html", lastmod: "2026-10-04", changefreq: "monthly", priority: "0.7" },
  { loc: SITE + "/analisis-de-suelo.html", lastmod: "2026-09-17", changefreq: "monthly", priority: "0.9" },
  { loc: SITE + "/newsletter.html", lastmod: "2026-12-24", changefreq: "monthly", priority: "0.6" },
];

const FORBIDDEN = [
  /trysoro\.com/i,
  /afocirmbqdxnkyescnev\.supabase\.co/i,
  /app\.trysoro\.com/i,
];

const PRICE_PATTERNS = [
  /an[aá]lisis de suelo[\s\S]{0,120}\$\s*\d/i,
  /\$\s*\d[\d.\s]*\s*(?:CLP|pesos)?[\s\S]{0,80}an[aá]lisis de suelo/i,
  /valor(?:es)? del an[aá]lisis/i,
];

function read(file) {
  return fs.readFileSync(file, "utf8");
}

function write(file, contents) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeXml(value) {
  return escapeHtml(value).replace(/'/g, "&apos;");
}

function unquoteYaml(value) {
  const trimmed = String(value).trim();
  if (!trimmed) return "";
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return JSON.parse(trimmed);
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  return trimmed;
}

function parseFaqBlock(lines, start, file) {
  const faq = [];
  let i = start;
  let current = null;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      i += 1;
      continue;
    }
    if (/^[A-Za-z0-9_-]+:/.test(line) && !/^\s/.test(line)) break;
    const itemQ = trimmed.match(/^-\s+q:\s*(.*)$/);
    if (itemQ) {
      if (current) faq.push(current);
      current = { q: unquoteYaml(itemQ[1]), a: "" };
      i += 1;
      continue;
    }
    const qLine = trimmed.match(/^q:\s*(.*)$/);
    if (qLine && current) {
      current.q = unquoteYaml(qLine[1]);
      i += 1;
      continue;
    }
    const aLine = trimmed.match(/^a:\s*(.*)$/);
    if (aLine && current) {
      current.a = unquoteYaml(aLine[1]);
      i += 1;
      continue;
    }
    throw new Error("FAQ inválida en " + file + ": " + trimmed);
  }
  if (current) faq.push(current);
  for (const item of faq) {
    if (!item.q || !item.a) throw new Error("Cada FAQ necesita q y a en " + file);
  }
  return { faq, next: i };
}

function parseTags(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  return String(value)
    .replace(/^\[/, "")
    .replace(/\]$/, "")
    .split(",")
    .map((item) => unquoteYaml(item))
    .filter(Boolean);
}

function parseFrontmatter(raw, file) {
  if (!raw.startsWith("---\n")) {
    throw new Error("Falta frontmatter YAML en " + file);
  }
  const end = raw.indexOf("\n---\n", 4);
  if (end < 0) throw new Error("Frontmatter sin cierre en " + file);
  const fm = {};
  const lines = raw.slice(4, end).split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      i += 1;
      continue;
    }
    if (trimmed === "faq:") {
      const parsed = parseFaqBlock(lines, i + 1, file);
      fm.faq = parsed.faq;
      i = parsed.next;
      continue;
    }
    if (trimmed.startsWith("faq:")) {
      throw new Error("faq debe ser una lista YAML en " + file);
    }
    const colon = trimmed.indexOf(":");
    if (colon < 1) {
      i += 1;
      continue;
    }
    const key = trimmed.slice(0, colon).trim();
    fm[key] = unquoteYaml(trimmed.slice(colon + 1));
    i += 1;
  }
  if (fm.tags) fm.tags = parseTags(fm.tags);
  return { fm, body: raw.slice(end + 5) };
}

function rewriteLinks(text) {
  return String(text)
    .replace(
      /https?:\/\/agro\.spicelab\.cl\/la-ciencia\.html\?post=([a-z0-9-]+)/gi,
      "/la-ciencia/$1.html"
    )
    .replace(/\/la-ciencia\.html\?post=([a-z0-9-]+)/gi, "/la-ciencia/$1.html")
    .replace(
      /https?:\/\/agro\.spicelab\.cl(\/[^\s)"']*)/gi,
      "$1"
    )
    .replace(
      /\/la-ciencia\/([a-z0-9]+(?:-[a-z0-9]+)*)(?!\.html)(?![a-z0-9._-])/g,
      "/la-ciencia/$1.html"
    );
}

function inlineMarkdown(text) {
  let html = escapeHtml(text);
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, function (_, label, href) {
    const safeHref = rewriteLinks(href).replace(/"/g, "");
    return '<a href="' + safeHref + '">' + label + "</a>";
  });
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  return html;
}

function markdownToHtml(markdown) {
  const lines = rewriteLinks(markdown).replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;

  function flushParagraph(buf) {
    const text = buf.join(" ").trim();
    if (text) out.push("<p>" + inlineMarkdown(text) + "</p>");
    buf.length = 0;
  }

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    if (/^###\s+/.test(line)) {
      out.push("<h3>" + inlineMarkdown(line.replace(/^###\s+/, "")) + "</h3>");
      i += 1;
      continue;
    }
    if (/^##\s+/.test(line)) {
      out.push("<h2>" + inlineMarkdown(line.replace(/^##\s+/, "")) + "</h2>");
      i += 1;
      continue;
    }
    if (/^#\s+/.test(line)) {
      i += 1;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quote = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quote.push(lines[i].replace(/^>\s?/, ""));
        i += 1;
      }
      out.push("<blockquote><p>" + inlineMarkdown(quote.join(" ")) + "</p></blockquote>");
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
        items.push("<li>" + inlineMarkdown(lines[i].replace(/^[-*]\s+/, "")) + "</li>");
        i += 1;
      }
      out.push("<ul>" + items.join("") + "</ul>");
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push("<li>" + inlineMarkdown(lines[i].replace(/^\d+\.\s+/, "")) + "</li>");
        i += 1;
      }
      out.push("<ol>" + items.join("") + "</ol>");
      continue;
    }
    const para = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^#{1,3}\s+/.test(lines[i]) &&
      !/^>\s?/.test(lines[i]) &&
      !/^[-*]\s+/.test(lines[i]) &&
      !/^\d+\.\s+/.test(lines[i])
    ) {
      para.push(lines[i].trim());
      i += 1;
    }
    flushParagraph(para);
  }
  return out.join("\n");
}

function wordsOf(markdown) {
  return markdown
    .replace(/[#>*`\[\]()!-]/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
}

function readingMinutes(words) {
  return Math.max(1, Math.round(words / 200));
}

function santiagoParts(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) throw new Error("Fecha inválida: " + iso);
  const fmt = new Intl.DateTimeFormat("es-CL", {
    timeZone: "America/Santiago",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  return { display: fmt.format(date), ymd, iso: date.toISOString() };
}

function tokens(text) {
  return new Set(
    String(text)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3)
  );
}

function relatedArticles(current, all) {
  const mine = tokens(current.title + " " + current.description);
  return all
    .filter((item) => item.slug !== current.slug)
    .map((item) => {
      const other = tokens(item.title + " " + item.description);
      let score = 0;
      for (const word of mine) if (other.has(word)) score += 1;
      return { item, score, date: item.date };
    })
    .sort((a, b) => b.score - a.score || (a.date < b.date ? 1 : -1))
    .slice(0, 4)
    .map((row) => row.item);
}

function loadPosts() {
  const files = fs
    .readdirSync(CONTENT)
    .filter((name) => name.endsWith(".md"))
    .sort();
  const posts = files.map((name) => {
    const file = path.join(CONTENT, name);
    const { fm, body } = parseFrontmatter(read(file), name);
    const slug = fm.slug || name.replace(/\.md$/, "");
    if (slug + ".md" !== name) {
      throw new Error("El slug no coincide con el archivo: " + name);
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new Error("Slug inválido: " + slug);
    }
    for (const key of ["title", "date", "description", "image"]) {
      if (!fm[key]) throw new Error("Falta " + key + " en " + name);
    }
    const imageRel = fm.image.startsWith("/") ? fm.image.slice(1) : fm.image;
    const imageAbs = path.join(ROOT, imageRel);
    if (!fs.existsSync(imageAbs)) {
      throw new Error("No existe la imagen " + fm.image + " de " + slug);
    }
    const dates = santiagoParts(fm.date);
    const words = wordsOf(body);
    return {
      slug,
      title: fm.title,
      description: fm.description,
      date: fm.date,
      dateDisplay: dates.display,
      dateYmd: dates.ymd,
      dateIso: dates.iso,
      image: fm.image.startsWith("/") ? fm.image : "/" + fm.image,
      imageAlt: fm.image_alt || fm.title,
      tags: Array.isArray(fm.tags) ? fm.tags : parseTags(fm.tags),
      faq: Array.isArray(fm.faq) ? fm.faq : [],
      bodyMd: body,
      bodyHtml: markdownToHtml(body),
      words,
      minutes: readingMinutes(words),
      url: SITE + "/la-ciencia/" + slug + ".html",
      path: "/la-ciencia/" + slug + ".html",
    };
  });
  posts.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug.localeCompare(b.slug)));
  return posts;
}

function trackingHead() {
  return `<!-- Meta Pixel -->
<script>
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init','2201948253880575');
fbq('track','PageView');
</script>
<noscript><img height="1" width="1" style="display:none"
src="https://www.facebook.com/tr?id=2201948253880575&ev=PageView&noscript=1"/></noscript>
<!-- End Meta Pixel -->

<!-- Google Tag Manager -->
<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','GTM-PP99D648');</script>
<!-- End Google Tag Manager -->

<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=AW-18018765001"></script>
<script>
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', 'AW-18018765001');
</script>`;
}

function faviconAndFonts() {
  return `<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E%3Cg fill='none' stroke='%23317286' stroke-width='2.3' stroke-linecap='round'%3E%3Cpath d='M24,17.54c-3.5-6.8-8.5-9.78-12.2-10.2,0,3.57,3.6,8.16,12.2,10.2Z'/%3E%3Cpath d='M24,16.4c3.5-6.8,8.5-9.78,12.2-10.2,0,3.57-3.6,8.16-12.2,10.2Z'/%3E%3Cpath d='M24,11.41v11.79'/%3E%3C/g%3E%3Cpath fill='none' stroke='%23cb9831' stroke-width='2.3' stroke-linecap='round' d='M11,23.2h26'/%3E%3Ccircle cx='23.98' cy='29.87' r='2.6' fill='%23cb9831'/%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,600;1,9..144,600&family=Hanken+Grotesk:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/css/styles.css">
<link rel="stylesheet" href="/assets/css/la-ciencia.css?v=20261220a">
<link rel="alternate" type="application/rss+xml" title="La ciencia del suelo — SPICe Agro" href="${SITE}/la-ciencia/feed.xml">
<link rel="stylesheet" href="/assets/css/site-header.css?v=20270101b">
<script src="/assets/js/site-header.js?v=20270101b" defer></script>`;
}

function markSprite() {
  return `<svg style="position:absolute;width:0;height:0" aria-hidden="true">
  <symbol id="mark" viewBox="0 0 48 48">
    <g fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M24,17.54c-3.5-6.8-8.5-9.78-12.2-10.2,0,3.57,3.6,8.16,12.2,10.2Z"/>
      <path d="M24,16.4c3.5-6.8,8.5-9.78,12.2-10.2,0,3.57-3.6,8.16-12.2,10.2Z"/>
      <path d="M24,11.41v11.79"/>
    </g>
    <path fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" d="M11,23.2h26"/>
    <g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M23.98,24.13v5.74"/><path d="M23.17,29.87l-8.39,.5"/><path d="M23.98,29.87l8.18,.25"/>
      <path d="M24.03,31.38l-.1,6.51"/><path d="M23.84,37.9l-6,2.5"/><path d="M23.84,37.9l6.5,2"/><path d="M35.31,37.3l-4.94,2.6"/>
    </g>
    <circle cx="23.98" cy="29.87" r="2.6" fill="currentColor" stroke="none"/><circle cx="14.94" cy="30.29" r="2.1" fill="currentColor" stroke="none"/>
    <circle cx="32.56" cy="30.12" r="2.1" fill="currentColor" stroke="none"/><circle cx="23.84" cy="37.9" r="2.4" fill="currentColor" stroke="none"/>
    <circle cx="17.84" cy="40.4" r="1.9" fill="currentColor" stroke="none"/><circle cx="30.34" cy="39.9" r="1.9" fill="currentColor" stroke="none"/>
  </symbol>
</svg>`;
}

function headerPartial() {
  return read(path.join(ROOT, "partials", "site-header.html")).replace(/\s+$/, "");
}

function newsletterAndCta() {
  return `  <section class="lista-band" id="lista" aria-label="Lista de correo">
    <div class="wrap">
      <div class="lista-form lista-form--card lista-form--ciencia">
        <h2 class="lista-form__heading">Si te interesa la agricultura regenerativa en Chile, déjanos tu correo.</h2>
        <p class="lista-form__sub">Te escribimos cuando hay un artículo, un seminario o algo útil para tu huerto. Sin spam.</p>
        <form name="lista-regenerativa" method="POST" action="/gracias-lista.html" data-netlify="true" netlify-honeypot="bot-field">
          <input type="hidden" name="form-name" value="lista-regenerativa">
          <p class="lista-form__hp" hidden aria-hidden="true" style="display:none">
            <label>No llenar este campo <input type="text" name="bot-field" tabindex="-1" autocomplete="off"></label>
          </p>
          <label>
            Nombre
            <input type="text" name="nombre" required autocomplete="name" maxlength="120">
          </label>
          <label>
            Correo
            <input type="email" name="email" required autocomplete="email" maxlength="160">
          </label>
          <label>
            Región
            <select name="region" required>
              <option value="" disabled selected>Elige tu región</option>
              <option value="Arica y Parinacota">Arica y Parinacota</option>
              <option value="Tarapacá">Tarapacá</option>
              <option value="Antofagasta">Antofagasta</option>
              <option value="Atacama">Atacama</option>
              <option value="Coquimbo">Coquimbo</option>
              <option value="Valparaíso">Valparaíso</option>
              <option value="Metropolitana">Metropolitana</option>
              <option value="O’Higgins">O’Higgins</option>
              <option value="Maule">Maule</option>
              <option value="Ñuble">Ñuble</option>
              <option value="Biobío">Biobío</option>
              <option value="La Araucanía">La Araucanía</option>
              <option value="Los Ríos">Los Ríos</option>
              <option value="Los Lagos">Los Lagos</option>
              <option value="Aysén">Aysén</option>
              <option value="Magallanes">Magallanes</option>
              <option value="Vivo fuera de Chile">Vivo fuera de Chile</option>
            </select>
          </label>
          <button type="submit" class="btn ochre">Quiero que me escriban</button>
          <p class="lista-form__fine">Usamos tu correo solo para escribirte desde SPICe Agro.</p>
        </form>
      </div>
    </div>
  </section>

  <section class="cta-band">
    <div class="wrap">
      <span class="mono eyebrow eyebrow--cream">Siguiente paso</span>
      <h2>De leer la ciencia a aplicarla en tu huerto</h2>
      <p>Los programas de SPICe Agro toman estos mismos principios y los convierten en un plan concreto para tu suelo, tu clima y tu escala.</p>
      <div class="actions">
        <a class="btn ochre" href="/huerto-rentable.html">Ver programas &rsaquo;</a>
        <a class="btn ghost-light" href="/academia.html">Ir a la Academia</a>
      </div>
    </div>
  </section>`;
}

function footer() {
  return `<footer>
  <div class="wrap">
    <div class="foot">
      <div class="foot-brand">
        <a class="brand" href="/" aria-label="SPICe Agro inicio">
          <svg viewBox="0 0 48 48" width="32" height="32" aria-hidden="true"><use href="#mark" style="color:var(--ochre)"/></svg>
          <div class="brand-text"><span class="brand-wm">SPICe <span>Agro</span></span></div>
        </a>
        <p>Ciencia geoquímica aplicada a la agricultura regenerativa. Una rama de SPICe Lab.</p>
        <span class="by">&#8599; <a href="https://www.spicelab.cl" style="color:inherit">spicelab.cl</a></span>
      </div>
      <div class="foot-cols">
        <div class="foot-col">
          <h4>Programas</h4>
          <a href="/huerto-rentable.html">Huerto Rentable</a>
          <a href="/academia.html">Academia</a>
          <a href="/seminario-suelo-vivo.html">Suelo Vivo</a>
        </div>
        <div class="foot-col">
          <h4>SPICe Agro</h4>
          <a href="/analisis-de-suelo.html">Análisis de suelo</a>
          <a href="/herramientas.html">Herramientas</a>
          <a href="/la-ciencia.html">La ciencia</a>
        </div>
        <div class="foot-col">
          <h4>Empresa</h4>
          <a href="https://www.spicelab.cl/">SPICe Lab</a>
          <a href="mailto:contact@spicelab.cl">Contacto</a>
        </div>
      </div>
    </div>
    <div class="legal">
      <span>&copy; <span id="yr">2026</span> South Pacific Isotope Centre SpA &middot; RUT 78.237.797-3 &middot; Lanco, Regi&oacute;n de Los R&iacute;os, Chile</span>
      <span>SPICe Agro &middot; del laboratorio al huerto</span>
    </div>
  </div>
</footer>
<script>
(function(){"use strict";
var yr=document.getElementById("yr");if(yr)yr.textContent=new Date().getFullYear();
})();
</script>
<script src="/spice-widget.js" defer data-site="agro"></script>`;
}

function gtmNoscript() {
  return `<!-- Google Tag Manager (noscript) -->
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-PP99D648"
height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
<!-- End Google Tag Manager (noscript) -->`;
}

function orgJson() {
  return {
    "@type": "Organization",
    "@id": ORG_ID,
    name: "SPICe Agro",
    url: SITE + "/",
    parentOrganization: {
      "@type": "Organization",
      name: "South Pacific Isotope Centre SpA",
      url: "https://www.spicelab.cl",
    },
  };
}

function personJson() {
  return {
    "@type": "Person",
    "@id": PERSON_ID,
    name: AUTHOR_NAME,
    jobTitle: AUTHOR_JOB,
    image: SITE + AUTHOR_IMAGE,
    url: AUTHOR_TEAM_URL,
    affiliation: {
      "@type": "Organization",
      name: "South Pacific Isotope Centre SpA",
      alternateName: "SPICe Lab",
      url: "https://www.spicelab.cl",
    },
    worksFor: { "@id": ORG_ID },
    sameAs: [AUTHOR_TEAM_URL, AUTHOR_SCHOLAR_URL, "https://www.spicelab.cl"],
  };
}

function topicText(post) {
  return [post.slug, post.title, post.description, (post.tags || []).join(" ")]
    .join(" ")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function serviceLinksFor(post) {
  const hay = topicText(post);
  const links = [];
  const add = (item) => {
    if (!links.some((link) => link.href === item.href)) links.push(item);
  };

  if (
    /suelo|\bph\b|\bcic\b|fosforo|muestre|analisis|acidez|encal|laboratorio|trumao|andisol|cation|nutrient|compact|drenaje|infiltr|compost|materia organica/.test(
      hay
    )
  ) {
    add({
      href: "/analisis-de-suelo.html",
      label: "Análisis de suelo",
      blurb: "Si necesitas un diagnóstico de tu predio, el equipo muestrea en terreno e interpreta el resultado para tu huerto.",
    });
  }
  if (/huerto|invernadero|rentab|hr35|hr55|cultivo|siembra|rotacion|market garden|biointens|almácigo|almacigo/.test(hay)) {
    add({
      href: "/huerto-rentable.html",
      label: "Huerto Rentable",
      blurb: "El programa lleva estos criterios de suelo, clima y diseño a un invernadero con acompañamiento técnico.",
    });
  }
  if (/suelo vivo|regenerativ|compost|indicador|materia organica|bioinsumo|salud del suelo|lombriz/.test(hay)) {
    add({
      href: "/seminario-suelo-vivo.html",
      label: "Seminario Suelo Vivo",
      blurb: "El seminario profundiza en salud del suelo, materia orgánica y manejo regenerativo en el sur de Chile.",
    });
  }
  if (/academia|curso|aprender|planificacion|registro|calendario|formacion/.test(hay) || links.length === 0) {
    add({
      href: "/academia.html",
      label: "Academia SPICe Agro",
      blurb: "La Academia recorre suelo, nutrición y planificación del huerto en un curso a tu ritmo.",
    });
  }
  if (links.length === 1 && links[0].href !== "/academia.html") {
    add({
      href: "/academia.html",
      label: "Academia SPICe Agro",
      blurb: "La Academia recorre suelo, nutrición y planificación del huerto en un curso a tu ritmo.",
    });
  }
  return links.slice(0, 3);
}

function renderFaq(post) {
  if (!post.faq.length) return "";
  const items = post.faq
    .map(
      (item, index) => `      <details class="article-faq__item"${index === 0 ? " open" : ""}>
        <summary>${escapeHtml(item.q)}</summary>
        <p>${escapeHtml(item.a)}</p>
      </details>`
    )
    .join("\n");
  return `  <section class="article-faq" aria-labelledby="faq-heading">
    <div class="wrap">
      <span class="mono eyebrow">Preguntas frecuentes</span>
      <h2 id="faq-heading">Lo esencial de este artículo</h2>
${items}
    </div>
  </section>`;
}

function renderServiceLinks(post) {
  const links = serviceLinksFor(post);
  if (!links.length) return "";
  const items = links
    .map(
      (link) => `        <li>
          <a href="${link.href}">${escapeHtml(link.label)}</a>
          <p>${escapeHtml(link.blurb)}</p>
        </li>`
    )
    .join("\n");
  return `  <aside class="article-services" aria-labelledby="services-heading">
    <div class="wrap">
      <span class="mono eyebrow">Siguiente paso</span>
      <h2 id="services-heading">Llevar esta ciencia a tu huerto</h2>
      <ul>
${items}
      </ul>
    </div>
  </aside>`;
}

function renderAuthorBio() {
  return `  <aside class="author-bio" aria-labelledby="author-bio-name">
    <div class="wrap">
      <div class="author-bio__card">
        <img src="${AUTHOR_IMAGE}" alt="${AUTHOR_NAME}, geoquímico y fundador de SPICe Lab" width="96" height="96" decoding="async">
        <div>
          <span class="mono eyebrow">Autor</span>
          <h2 id="author-bio-name">${AUTHOR_NAME}</h2>
          <p class="author-bio__role">${AUTHOR_JOB}</p>
          <p>Geoquímico formado en la University of Queensland, con postdoctorado en Princeton University. Fundó SPICe Lab (South Pacific Isotope Centre SpA) en Lanco, Región de Los Ríos, y dirige SPICe Agro para llevar esa ciencia del laboratorio al huerto.</p>
          <p class="author-bio__links"><a href="${AUTHOR_TEAM_URL}">Equipo de SPICe Lab</a> · <a href="${AUTHOR_SCHOLAR_URL}">Google Scholar</a></p>
        </div>
      </div>
    </div>
  </aside>`;
}

function faqJson(post) {
  return {
    "@type": "FAQPage",
    "@id": post.url + "#faq",
    url: post.url,
    inLanguage: "es-CL",
    mainEntity: post.faq.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };
}

function renderIndex(posts) {
  const latest = posts[0];
  const title = "La ciencia del suelo — Blog de SPICe Agro";
  const description =
    "Geoquímica aplicada al huerto: artículos sobre suelo vivo, nutrición mineral, materia orgánica y agricultura regenerativa de pequeña escala, escritos por el equipo de SPICe Lab.";
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Blog",
        "@id": SITE + "/la-ciencia.html#blog",
        url: SITE + "/la-ciencia.html",
        name: title,
        description:
          "Geoquímica aplicada al huerto: suelo vivo, nutrición mineral y agricultura regenerativa de pequeña escala.",
        inLanguage: "es-CL",
        publisher: { "@id": ORG_ID },
        blogPost: posts.map((post) => ({
          "@type": "BlogPosting",
          headline: post.title,
          url: post.url,
          datePublished: post.dateIso,
        })),
      },
      orgJson(),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Inicio", item: SITE + "/" },
          { "@type": "ListItem", position: 2, name: "La ciencia", item: SITE + "/la-ciencia.html" },
        ],
      },
    ],
  };

  const cards = posts
    .map((post, index) => {
      const loading = index < 3 ? "eager" : "lazy";
      const search = escapeHtml(
        (post.title + " " + post.description + " " + post.slug).toLowerCase()
      );
      return `        <li data-blog-card data-search="${search}">
          <a class="blog-card" href="${post.path}">
            <img src="${post.image}" alt="${escapeHtml(post.imageAlt)}" width="1536" height="1024" loading="${loading}" decoding="async">
            <div>
              <h2>${escapeHtml(post.title)}</h2>
              <p>${escapeHtml(post.description)}</p>
              <time datetime="${post.dateIso}">${escapeHtml(post.dateDisplay)}</time>
            </div>
          </a>
        </li>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${trackingHead()}

<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">
<meta name="author" content="SPICe Lab">
<link rel="canonical" href="${SITE}/la-ciencia.html">

<meta property="og:type" content="website">
<meta property="og:site_name" content="SPICe Agro">
<meta property="og:locale" content="es_CL">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="Geoquímica aplicada al huerto: suelo vivo, nutrición mineral y agricultura regenerativa de pequeña escala.">
<meta property="og:url" content="${SITE}/la-ciencia.html">
<meta property="og:image" content="${SITE}${latest.image}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="Geoquímica aplicada al huerto: suelo vivo, nutrición mineral y agricultura regenerativa de pequeña escala.">
<meta name="twitter:image" content="${SITE}${latest.image}">

${faviconAndFonts()}

<script type="application/ld+json">
${JSON.stringify(jsonLd)}
</script>
</head>
<body>
${gtmNoscript()}

${markSprite()}
${headerPartial()}

<main>
  <section class="page-head">
    <svg class="topo" viewBox="0 0 1440 500" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true">
      <path d="M-60 120 C 280 60 580 200 880 120 S 1500 40 1500 120"/>
      <path d="M-60 230 C 300 160 600 320 900 230 S 1500 140 1500 230"/>
      <path d="M-60 340 C 320 260 620 420 920 340 S 1500 250 1500 340"/>
    </svg>
    <div class="wrap">
      <svg class="mark" viewBox="0 0 48 48" aria-hidden="true"><use href="#mark"/></svg>
      <span class="mono eyebrow eyebrow--ochre">La ciencia</span>
      <h1>La ciencia detr&aacute;s de <em>tu suelo</em></h1>
      <p class="lead">Geoqu&iacute;mica de SPICe Lab aplicada al huerto. Art&iacute;culos sobre suelo vivo, nutrici&oacute;n mineral, materia org&aacute;nica y agricultura regenerativa de peque&ntilde;a escala &mdash; explicados sin jerga y con datos reales de terreno.</p>
      <div class="actions">
        <a class="btn ochre" href="/seminario-suelo-vivo.html">Ver seminario Suelo Vivo &rsaquo;</a>
        <a class="btn ghost-light" href="/huerto-rentable.html">Conocer Huerto Rentable</a>
      </div>
    </div>
  </section>

  <section class="blog" id="blog" aria-label="Artículos">
    <div class="wrap">
      <div class="blog-toolbar">
        <label>
          Buscar artículos
          <input id="blog-search" type="search" name="q" placeholder="Suelo, riego, invernadero…" autocomplete="off">
        </label>
        <p class="blog-count" id="blog-count">${posts.length} artículos</p>
      </div>
      <ol class="blog-list" id="blog-list">
${cards}
      </ol>
      <p class="blog-empty" id="blog-empty">No hay artículos que coincidan con esa búsqueda. Prueba con otra palabra o revisa el listado completo.</p>
      <p class="blog-note">SPICe Agro &middot; del laboratorio al huerto &middot; <a href="/la-ciencia/feed.xml">RSS</a></p>
    </div>
  </section>

${newsletterAndCta()}
</main>

${footer()}
<script src="/assets/js/la-ciencia.js" defer></script>
</body>
</html>
`;
}

function renderArticle(post, posts) {
  const related = relatedArticles(post, posts);
  const title = post.title + " — SPICe Agro";
  const graph = [
      {
        "@type": "BlogPosting",
        "@id": post.url + "#article",
        headline: post.title,
        description: post.description,
        image: SITE + post.image,
        datePublished: post.dateIso,
        dateModified: post.dateIso,
        inLanguage: "es-CL",
        mainEntityOfPage: post.url,
        author: { "@id": PERSON_ID },
        publisher: { "@id": ORG_ID },
        wordCount: post.words,
      },
      personJson(),
      orgJson(),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Inicio", item: SITE + "/" },
          { "@type": "ListItem", position: 2, name: "La ciencia", item: SITE + "/la-ciencia.html" },
          { "@type": "ListItem", position: 3, name: post.title, item: post.url },
        ],
      },
    ];
  if (post.faq.length) graph.push(faqJson(post));
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": graph,
  };

  const relatedHtml = related
    .map(
      (item) => `        <li>
          <a class="related-card" href="${item.path}">
            <img src="${item.image}" alt="${escapeHtml(item.imageAlt)}" width="1536" height="1024" loading="lazy" decoding="async">
            <div>
              <h3>${escapeHtml(item.title)}</h3>
              <time datetime="${item.dateIso}">${escapeHtml(item.dateDisplay)}</time>
            </div>
          </a>
        </li>`
    )
    .join("\n");

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${trackingHead()}

<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(post.description)}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">
<meta name="author" content="${AUTHOR_NAME}">
<link rel="canonical" href="${post.url}">

<meta property="og:type" content="article">
<meta property="og:site_name" content="SPICe Agro">
<meta property="og:locale" content="es_CL">
<meta property="og:title" content="${escapeHtml(post.title)}">
<meta property="og:description" content="${escapeHtml(post.description)}">
<meta property="og:url" content="${post.url}">
<meta property="og:image" content="${SITE}${post.image}">
<meta property="article:published_time" content="${post.dateIso}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(post.title)}">
<meta name="twitter:description" content="${escapeHtml(post.description)}">
<meta name="twitter:image" content="${SITE}${post.image}">

${faviconAndFonts()}

<script type="application/ld+json">
${JSON.stringify(jsonLd)}
</script>
</head>
<body>
${gtmNoscript()}

${markSprite()}
${headerPartial()}

<main>
  <section class="article-hero">
    <div class="wrap">
      <a class="article-back" href="/la-ciencia.html">&larr; Todos los art&iacute;culos</a>
      <h1>${escapeHtml(post.title)}</h1>
      <p class="article-meta">
        <time datetime="${post.dateIso}">${escapeHtml(post.dateDisplay)}</time>
        <span>${post.minutes} min de lectura</span>
      </p>
    </div>
  </section>

  <div class="article-cover">
    <div class="wrap">
      <img src="${post.image}" alt="${escapeHtml(post.imageAlt)}" width="1536" height="1024" decoding="async" fetchpriority="high">
    </div>
  </div>

  <article class="article-body">
    <div class="wrap">
${post.bodyHtml}
    </div>
  </article>

${renderFaq(post)}
${renderServiceLinks(post)}
${renderAuthorBio()}

  <section class="related" aria-label="Artículos relacionados">
    <div class="wrap">
      <span class="mono eyebrow">Sigue leyendo</span>
      <h2>Artículos relacionados</h2>
      <ul class="related-grid">
${relatedHtml}
      </ul>
    </div>
  </section>

${newsletterAndCta()}
</main>

${footer()}
</body>
</html>
`;
}

function renderFeed(posts) {
  const items = posts
    .map(
      (post) => `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${post.url}</link>
      <guid isPermaLink="true">${post.url}</guid>
      <pubDate>${new Date(post.date).toUTCString()}</pubDate>
      <description>${escapeXml(post.description)}</description>
      <enclosure url="${SITE}${post.image}" type="image/webp" length="${fs.statSync(path.join(ROOT, post.image.slice(1))).size}"/>
    </item>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>La ciencia del suelo — Blog de SPICe Agro</title>
    <link>${SITE}/la-ciencia.html</link>
    <description>Geoquímica aplicada al huerto: suelo vivo, nutrición mineral y agricultura regenerativa de pequeña escala.</description>
    <language>es-cl</language>
    <lastBuildDate>${new Date(posts[0].date).toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

function renderHomeLatest(posts) {
  const latest = posts.slice(0, HOME_LATEST_COUNT);
  const cards = latest
    .map((post, index) => {
      const loading = index === 0 ? "eager" : "lazy";
      return `        <li>
          <a class="home-ciencia-card" href="${post.path}">
            <img src="${post.image}" alt="${escapeHtml(post.imageAlt)}" width="1536" height="1024" loading="${loading}" decoding="async">
            <div>
              <time datetime="${post.dateIso}">${escapeHtml(post.dateDisplay)}</time>
              <h3>${escapeHtml(post.title)}</h3>
              <p>${escapeHtml(post.description)}</p>
            </div>
          </a>
        </li>`;
    })
    .join("\n");

  return `${HOME_START}
<section class="home-ciencia" id="ultimos-articulos" aria-labelledby="ultimos-articulos-titulo">
  <div class="wrap">
    <div class="home-ciencia-head">
      <div>
        <span class="mono eyebrow">La ciencia</span>
        <h2 id="ultimos-articulos-titulo">Últimos artículos de La Ciencia</h2>
        <p>En La Ciencia reunimos lo que medimos en el suelo y en el laboratorio, explicado con calma para el huerto del sur. Por eso dejamos aquí los textos más recientes, para que partas por lo que acabamos de publicar. Además, si quieres seguir el hilo completo, el índice de artículos está a un clic.</p>
      </div>
      <a class="btn" href="/la-ciencia.html">Ver todos los artículos ›</a>
    </div>
    <ul class="home-ciencia-grid">
${cards}
    </ul>
  </div>
</section>
${HOME_END}`;
}

function updateHomepage(posts) {
  const file = path.join(ROOT, "index.html");
  const html = read(file);
  const start = html.indexOf(HOME_START);
  const end = html.indexOf(HOME_END);
  if (start < 0 || end < 0 || end < start) {
    throw new Error("Faltan los marcadores HOME-CIENCIA en index.html");
  }
  const next =
    html.slice(0, start) + renderHomeLatest(posts) + html.slice(end + HOME_END.length);
  assertSafe("index.html", next);
  write(file, next);
}

function renderRedirects(posts) {
  const lines = [
    "# Generado por scripts/build-blog.mjs — no editar a mano.",
    "# /la-ciencia/<slug> responde 301 a la URL canónica .html.",
    "# /la-ciencia/feed.xml y las URL que ya traen .html no pasan por estas reglas.",
    "",
  ];
  for (const post of posts) {
    lines.push("/la-ciencia/" + post.slug + "  /la-ciencia/" + post.slug + ".html  301!");
  }
  lines.push("");
  return lines.join("\n");
}

function renderSitemap(posts) {
  const latest = posts[0].dateYmd;
  const urls = STATIC_SITEMAP.map((entry) => {
    const lastmod = entry.lastmod || latest;
    return `  <url>
    <loc>${entry.loc}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${entry.changefreq}</changefreq>
    <priority>${entry.priority}</priority>
  </url>`;
  });
  for (const post of posts) {
    urls.push(`  <url>
    <loc>${post.url}</loc>
    <lastmod>${post.dateYmd}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`;
}

function assertSafe(label, text) {
  for (const pattern of FORBIDDEN) {
    if (pattern.test(text)) {
      throw new Error("Referencia prohibida en " + label + ": " + pattern);
    }
  }
  for (const pattern of PRICE_PATTERNS) {
    if (pattern.test(text)) {
      throw new Error("Posible precio de análisis de suelo en " + label);
    }
  }
}

function cleanGeneratedArticles(keep) {
  if (!fs.existsSync(OUT_DIR)) return;
  for (const name of fs.readdirSync(OUT_DIR)) {
    if (!name.endsWith(".html")) continue;
    const slug = name.replace(/\.html$/, "");
    if (!keep.has(slug)) fs.unlinkSync(path.join(OUT_DIR, name));
  }
}

function main() {
  const posts = loadPosts();
  if (!posts.length) throw new Error("No hay artículos en content/la-ciencia");
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const keep = new Set(posts.map((post) => post.slug));
  cleanGeneratedArticles(keep);

  const indexHtml = renderIndex(posts);
  assertSafe("la-ciencia.html", indexHtml);
  write(path.join(ROOT, "la-ciencia.html"), indexHtml);

  for (const post of posts) {
    const html = renderArticle(post, posts);
    assertSafe(post.slug, html + post.bodyMd);
    write(path.join(OUT_DIR, post.slug + ".html"), html);
  }

  const feed = renderFeed(posts);
  assertSafe("feed.xml", feed);
  write(path.join(OUT_DIR, "feed.xml"), feed);

  const sitemap = renderSitemap(posts);
  write(path.join(ROOT, "sitemap.xml"), sitemap);

  const redirects = renderRedirects(posts);
  write(path.join(ROOT, "_redirects"), redirects);

  updateHomepage(posts);

  console.log("Blog generado: " + posts.length + " artículos.");
}

main();
