"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");

test("el menú lleva a la página de la lista regenerativa", () => {
  const header = fs.readFileSync(path.join(ROOT, "partials/site-header.html"), "utf8");
  assert.match(header, /aria-label="Únete a nuestra comunidad"/);
  assert.match(header, /Únete a la comunidad/);
  assert.match(header, /Únete a nuestra comunidad/);
  assert.match(header, /<rect x="3" y="5" width="18" height="14"/);

  const css = fs.readFileSync(path.join(ROOT, "assets/css/site-header.css"), "utf8");
  assert.match(css, /#site-header \.sh-links a\.sh-sub\{/);
  assert.match(css, /#site-header \.sh-links a\.sh-sub:hover/);
  assert.match(css, /#site-header \.sh-links a\.sh-sub svg\{[^}]*width:15px/);
  assert.match(css, /#site-header \.sh-sub-item\{flex-shrink:0\}/);

  const page = fs.readFileSync(path.join(ROOT, "newsletter.html"), "utf8");
  assert.match(page, /<form name="lista-regenerativa"[^>]*action="\/gracias-lista.html"/);
  assert.match(page, /data-netlify="true"/);
  assert.match(page, /netlify-honeypot="bot-field"/);
  assert.match(page, /name="form-name" value="lista-regenerativa"/);
  assert.match(page, /name="nombre"/);
  assert.match(page, /name="email"/);
  assert.match(page, /name="region"/);
  assert.match(page, /name="bot-field"/);
  assert.match(page, /lanco-outdoor-lab-08/);
  assert.match(page, /Artículos nuevos de La ciencia/);
  assert.match(page, /Consejos prácticos para tu huerto/);
  assert.match(page, /Noticias de SPICe Agro/);
  assert.match(page, /Sin spam, puedes darte de baja cuando quieras/);
  assert.match(page, /<title>Únete a la comunidad — SPICe Agro<\/title>/);
  assert.match(page, /Comunidad SPICe Agro/);
  assert.match(page, /<h1>Únete a nuestra comunidad<\/h1>/);
  assert.match(page, /href="\/assets\/css\/site-header\.css\?v=20270101b"/);
  assert.match(page, /src="\/assets\/js\/site-header\.js\?v=20270101b"/);
  assert.doesNotMatch(page, /\$\s*\d/);
  assert.doesNotMatch(page, /suscriptor|testimonio|\d+\s*personas/i);

  const ciencia = fs.readFileSync(path.join(ROOT, "la-ciencia/que-es-cic-del-suelo.html"), "utf8");
  assert.match(ciencia, /href="\/newsletter\.html" aria-label="Únete a nuestra comunidad"/);
  assert.match(ciencia, /Únete a la comunidad/);

  const toml = fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8");
  assert.match(toml, /from = "\/newsletter"/);
  assert.match(toml, /to = "\/newsletter\.html"/);
});
