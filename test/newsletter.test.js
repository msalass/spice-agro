"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");

test("el menú lleva a la página de la lista regenerativa", () => {
  const header = fs.readFileSync(path.join(ROOT, "partials/site-header.html"), "utf8");
  assert.match(header, /<a href="\/newsletter\.html">Suscríbete<\/a>/);

  const page = fs.readFileSync(path.join(ROOT, "newsletter.html"), "utf8");
  assert.match(page, /<form name="lista-regenerativa"[^>]*action="\/gracias-lista.html"/);
  assert.match(page, /data-netlify="true"/);
  assert.match(page, /netlify-honeypot="bot-field"/);
  assert.match(page, /name="form-name" value="lista-regenerativa"/);
  assert.match(page, /name="nombre"/);
  assert.match(page, /name="email"/);
  assert.match(page, /name="region"/);
  assert.match(page, /name="bot-field"/);
  assert.match(page, /href="\/assets\/css\/site-header\.css\?v=20261224a"/);
  assert.match(page, /src="\/assets\/js\/site-header\.js\?v=20261224a"/);
  assert.doesNotMatch(page, /\$\s*\d/);

  const ciencia = fs.readFileSync(path.join(ROOT, "la-ciencia/que-es-cic-del-suelo.html"), "utf8");
  assert.match(ciencia, /href="\/newsletter\.html">Suscríbete/);

  const toml = fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8");
  assert.match(toml, /from = "\/newsletter"/);
  assert.match(toml, /to = "\/newsletter\.html"/);
});
