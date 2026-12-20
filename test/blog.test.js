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
    assert.equal(sources.length, 96);
    assert.equal(pages.length, 96);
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
      assert.match(html, /"@type":"BreadcrumbList"/);
      assert.match(html, /"inLanguage":"es-CL"/);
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

  it("el sitemap y el RSS cubren los artículos", function () {
    const sitemap = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
    const feed = fs.readFileSync(path.join(ARTICLES, "feed.xml"), "utf8");
    assert.equal((sitemap.match(/<loc>/g) || []).length, 11 + sources.length);
    assert.equal((feed.match(/<item>/g) || []).length, sources.length);
    for (const name of sources) {
      const slug = name.replace(/\.md$/, "");
      assert.match(sitemap, new RegExp("/la-ciencia/" + slug + "\\.html"));
      assert.match(feed, new RegExp("/la-ciencia/" + slug + "\\.html"));
    }
  });
});
