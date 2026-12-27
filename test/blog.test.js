"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const CONTENT = path.join(ROOT, "content", "la-ciencia");
const ARTICLES = path.join(ROOT, "la-ciencia");

function walk(dir, acc) {
  for (const name of fs.readdirSync(dir)) {
    if (name === ".git" || name === "node_modules") continue;
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

describe("blog La ciencia", function () {
  const sources = fs.readdirSync(CONTENT).filter((name) => name.endsWith(".md"));
  const pages = fs.readdirSync(ARTICLES).filter((name) => name.endsWith(".html"));

  it("tiene una fuente, una página y una portada por artículo", function () {
    assert.equal(sources.length, 101);
    assert.equal(pages.length, 101);
    for (const name of sources) {
      const slug = name.replace(/\.md$/, "");
      assert.ok(fs.existsSync(path.join(ARTICLES, slug + ".html")), slug);
      assert.ok(
        fs.existsSync(path.join(ROOT, "assets", "img", "la-ciencia", slug + "-cover.webp")),
        slug + " cover"
      );
    }
  });

  it("el índice enlaza todos los artículos en HTML estático", function () {
    const index = fs.readFileSync(path.join(ROOT, "la-ciencia.html"), "utf8");
    for (const name of sources) {
      const slug = name.replace(/\.md$/, "");
      assert.match(index, new RegExp('href="/la-ciencia/' + slug + '\\.html"'));
    }
    assert.match(index, /href="\/assets\/css\/la-ciencia\.css\?v=20261220a"/);
    assert.match(index, /lista-regenerativa/);
    assert.match(index, /GTM-PP99D648/);
    assert.doesNotMatch(index, /trysoro|soro-skel|soro-blog/i);
  });

  it("cada artículo trae SEO, tracking y la imagen local", function () {
    for (const name of pages) {
      const html = fs.readFileSync(path.join(ARTICLES, name), "utf8");
      const slug = name.replace(/\.html$/, "");
      assert.match(html, /<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">/);
      assert.match(html, new RegExp('rel="canonical" href="https://agro.spicelab.cl/la-ciencia/' + slug + '\\.html"'));
      assert.match(html, /"@type":"BlogPosting"/);
      assert.match(html, /"@type":"Person"/);
      assert.match(html, /"name":"Dr. Marcos Salas-Saavedra"/);
      assert.match(html, /"jobTitle":"PhD en Geoquímica, Fundador de SPICe Lab"/);
      assert.match(html, /"@type":"BreadcrumbList"/);
      assert.match(html, /"inLanguage":"es-CL"/);
      assert.match(html, /href="\/assets\/css\/la-ciencia\.css\?v=20261220a"/);
      assert.match(html, /class="author-bio"/);
      assert.match(html, /fetchpriority="high"/);
      assert.match(html, /width="1536" height="1024" decoding="async" fetchpriority="high"/);
      assert.match(html, /class="article-services"/);
      assert.match(html, /href="\/analisis-de-suelo.html"|href="\/huerto-rentable.html"|href="\/seminario-suelo-vivo.html"|href="\/academia.html"/);
      assert.match(html, /property="og:type" content="article"/);
      assert.match(html, /name="twitter:card" content="summary_large_image"/);
      assert.match(html, /GTM-PP99D648/);
      assert.match(html, /2201948253880575/);
      assert.match(html, /AW-18018765001/);
      assert.match(html, /spice-widget\.js/);
      const img = "/assets/img/la-ciencia/" + slug + "-cover.webp";
      assert.match(html, new RegExp(img.replace(/\./g, "\\.")));
      assert.ok(fs.existsSync(path.join(ROOT, img.slice(1))), img);
    }
  });

  it("no quedan URLs de Soro ni del storage antiguo", function () {
    const files = walk(ROOT, []).filter((file) =>
      /\.(html|xml|js|css|md|toml|txt)$/.test(file)
    );
    for (const file of files) {
      const text = fs.readFileSync(file, "utf8");
      assert.doesNotMatch(text, /trysoro\.com/i, file);
      assert.doesNotMatch(text, /afocirmbqdxnkyescnev\.supabase\.co/i, file);
    }
  });

  it("los enlaces de servicio no confunden ciclo con CIC", function () {
    const cic = fs.readFileSync(path.join(ARTICLES, "que-es-cic-del-suelo.html"), "utf8");
    const ph = fs.readFileSync(path.join(ARTICLES, "como-medir-ph-del-suelo.html"), "utf8");
    const costos = fs.readFileSync(path.join(ARTICLES, "registrar-costos-produccion-horticola.html"), "utf8");
    const services = (html) => {
      const match = html.match(/<aside class="article-services"[\s\S]*?<\/aside>/);
      assert.ok(match, "article-services");
      return match[0];
    };
    assert.match(services(cic), /href="\/analisis-de-suelo.html"/);
    assert.match(services(ph), /href="\/analisis-de-suelo.html"/);
    assert.doesNotMatch(services(costos), /href="\/analisis-de-suelo.html"/);
  });

  it("los artículos pilar publican FAQ visible y FAQPage", function () {
    const pillars = [
      "compost-maduro-versus-inmaduro",
      "como-medir-ph-del-suelo",
      "que-es-cic-del-suelo",
      "como-muestrear-suelo-de-huerto",
      "indicadores-de-suelo-vivo",
      "por-que-analizar-fosforo-disponible-suelo",
    ];
    for (const slug of pillars) {
      const html = fs.readFileSync(path.join(ARTICLES, slug + ".html"), "utf8");
      assert.match(html, /class="article-faq"/);
      assert.match(html, /"@type":"FAQPage"/);
      const json = html.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/);
      assert.ok(json, slug + " json-ld");
      const data = JSON.parse(json[1]);
      const faq = data["@graph"].find((node) => node["@type"] === "FAQPage");
      assert.ok(faq, slug + " FAQPage");
      assert.ok(faq.mainEntity.length >= 2 && faq.mainEntity.length <= 3, slug + " faq count");
    }
  });

  it("llms.txt describe SPICe Agro y no publica precios de análisis", function () {
    const llms = fs.readFileSync(path.join(ROOT, "llms.txt"), "utf8");
    assert.match(llms, /^# SPICe Agro/m);
    assert.match(llms, /agro\.spicelab\.cl/);
    assert.match(llms, /South Pacific Isotope Centre SpA/);
    assert.match(llms, /Los Ríos/);
    for (const page of [
      "analisis-de-suelo.html",
      "huerto-rentable.html",
      "huerto-rentable-35.html",
      "huerto-rentable-55.html",
      "seminario-suelo-vivo.html",
      "academia.html",
      "la-ciencia.html",
      "la-ciencia/feed.xml",
    ]) {
      assert.match(llms, new RegExp(page.replace(/\./g, "\\.")));
    }
    assert.doesNotMatch(llms, /\$\s*\d/);
    assert.doesNotMatch(llms, /valor(?:es)? del an[aá]lisis/i);
  });

  it("el blog generado no publica precios de análisis de suelo", function () {
    const files = [
      path.join(ROOT, "la-ciencia.html"),
      path.join(ROOT, "llms.txt"),
      path.join(ARTICLES, "feed.xml"),
      ...pages.map((name) => path.join(ARTICLES, name)),
    ];
    const patterns = [
      /an[aá]lisis de suelo[\s\S]{0,120}\$\s*\d/i,
      /\$\s*\d[\d.\s]*\s*(?:CLP|pesos)?[\s\S]{0,80}an[aá]lisis de suelo/i,
      /valor(?:es)? del an[aá]lisis/i,
    ];
    for (const file of files) {
      const text = fs.readFileSync(file, "utf8");
      for (const pattern of patterns) {
        assert.doesNotMatch(text, pattern, file);
      }
    }
  });

  it("el sitemap y el RSS cubren los artículos", function () {
    const sitemap = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
    const feed = fs.readFileSync(path.join(ARTICLES, "feed.xml"), "utf8");
    assert.equal((sitemap.match(/<loc>/g) || []).length, 12 + sources.length);
    assert.equal((feed.match(/<item>/g) || []).length, sources.length);
    for (const name of sources) {
      const slug = name.replace(/\.md$/, "");
      assert.match(sitemap, new RegExp("/la-ciencia/" + slug + "\\.html"));
      assert.match(feed, new RegExp("/la-ciencia/" + slug + "\\.html"));
    }
  });

  it("los enlaces internos de artículos usan la URL canónica .html", function () {
    const index = fs.readFileSync(path.join(ROOT, "la-ciencia.html"), "utf8");
    const home = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    const extensionless = /href="\/la-ciencia\/[a-z0-9-]+"/;
    assert.doesNotMatch(index, extensionless);
    assert.doesNotMatch(home, extensionless);
    assert.match(index, /href="\/la-ciencia\/feed\.xml"/);
    for (const name of pages) {
      const html = fs.readFileSync(path.join(ARTICLES, name), "utf8");
      assert.match(html, /class="article-back" href="\/la-ciencia\.html"/);
      assert.doesNotMatch(html, extensionless, name);
      const related = html.match(/<ul class="related-grid">[\s\S]*?<\/ul>/);
      assert.ok(related, name + " related");
      const hrefs = related[0].match(/href="\/la-ciencia\/[^"]+"/g) || [];
      assert.equal(hrefs.length, 4, name + " related count");
      for (const href of hrefs) {
        assert.match(href, /\.html"$/, name + " " + href);
      }
    }
  });

  it("la portada muestra los últimos artículos con URL .html", function () {
    const home = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    const dated = sources.map((name) => {
      const raw = fs.readFileSync(path.join(CONTENT, name), "utf8");
      const date = (raw.match(/^date:\s*"([^"]+)"/m) || [])[1];
      return { slug: name.replace(/\.md$/, ""), date };
    });
    dated.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug.localeCompare(b.slug)));
    assert.match(home, /Últimos artículos de La Ciencia/);
    assert.match(home, /href="\/la-ciencia\.html">Ver todos los artículos/);
    const block = home.match(/<!-- HOME-CIENCIA:START -->[\s\S]*?<!-- HOME-CIENCIA:END -->/);
    assert.ok(block, "bloque HOME-CIENCIA");
    const hrefs = block[0].match(/href="\/la-ciencia\/[^"]+"/g) || [];
    assert.equal(hrefs.length, 4);
    for (let i = 0; i < 4; i += 1) {
      assert.equal(hrefs[i], 'href="/la-ciencia/' + dated[i].slug + '.html"');
    }
  });

  it("redirige las URL de artículo sin .html y no toca el RSS", function () {
    const redirects = fs.readFileSync(path.join(ROOT, "_redirects"), "utf8");
    const toml = fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8");
    assert.match(toml, /pretty_urls\s*=\s*false/);
    assert.match(toml, /from = "\/la-ciencia\.html"[\s\S]*query = \{post = ":post"\}/);
    assert.match(toml, /from = "\/la-ciencia"[\s\S]*to = "\/la-ciencia\.html"/);
    assert.doesNotMatch(redirects, /^\/la-ciencia\/feed\.xml\b/m);
    assert.doesNotMatch(redirects, /\/la-ciencia\/[a-z0-9-]+\.html\s+\/la-ciencia\//);
    for (const name of sources) {
      const slug = name.replace(/\.md$/, "");
      assert.match(
        redirects,
        new RegExp(
          "^/la-ciencia/" + slug + "  /la-ciencia/" + slug + "\\.html  301!$",
          "m"
        )
      );
    }
  });
});
