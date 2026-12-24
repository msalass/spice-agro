#!/usr/bin/env node
// Copia a Brevo (lista 6) los envíos ya guardados de lista-regenerativa.
// NO se ejecuta solo. Por defecto es simulacro: no escribe en Brevo.
//
// Necesita:
//   NETLIFY_AUTH_TOKEN  token personal de Netlify (User settings > Applications)
//   NETLIFY_SITE_ID     id del sitio spice-agro (Site configuration > General)
//   BREVO_API_KEY       la misma clave que ya usa Netlify
//
// Uso:
//   node scripts/backfill-lista-brevo.js
//   node scripts/backfill-lista-brevo.js --apply
//
// El token de Netlify no está en este repositorio. No lo subas al git.
// Este script no envía correos.

"use strict";

const lista = require("../netlify/lib/lista-brevo");

const FORM_NAME = lista.FORM_NAME;
const API = "https://api.netlify.com/api/v1";

function usage() {
  console.log("Simulacro (no escribe): node scripts/backfill-lista-brevo.js");
  console.log("Escritura real:         node scripts/backfill-lista-brevo.js --apply");
  console.log("Variables: NETLIFY_AUTH_TOKEN, NETLIFY_SITE_ID, BREVO_API_KEY");
}

function nextLink(header) {
  if (!header) return "";
  const parts = String(header).split(",");
  for (const part of parts) {
    const m = /<([^>]+)>\s*;\s*rel="next"/.exec(part);
    if (m) return m[1];
  }
  return "";
}

async function netlifyGet(url, token) {
  const res = await fetch(url, {
    headers: { Authorization: "Bearer " + token, Accept: "application/json" }
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error("Netlify " + res.status + " " + url + " -> " + text.slice(0, 300));
  }
  return { json: text ? JSON.parse(text) : [], link: res.headers.get("link") };
}

async function listAll(firstUrl, token) {
  const out = [];
  let url = firstUrl;
  while (url) {
    const page = await netlifyGet(url, token);
    const rows = Array.isArray(page.json) ? page.json : [];
    out.push.apply(out, rows);
    url = nextLink(page.link);
  }
  return out;
}

function submissionData(row) {
  if (row && row.data && typeof row.data === "object") return row.data;
  return row || {};
}

async function main(argv) {
  const apply = argv.indexOf("--apply") !== -1;
  if (argv.indexOf("--help") !== -1 || argv.indexOf("-h") !== -1) {
    usage();
    return 0;
  }

  const token = process.env.NETLIFY_AUTH_TOKEN || "";
  const siteId = process.env.NETLIFY_SITE_ID || "";
  const brevoKey = process.env.BREVO_API_KEY || "";

  if (!token || !siteId) {
    console.error("Faltan NETLIFY_AUTH_TOKEN y/o NETLIFY_SITE_ID.");
    usage();
    return 1;
  }
  if (apply && !brevoKey) {
    console.error("Para --apply hace falta BREVO_API_KEY.");
    return 1;
  }

  const forms = await listAll(API + "/sites/" + encodeURIComponent(siteId) + "/forms", token);
  const form = forms.find((f) => f && f.name === FORM_NAME);
  if (!form) {
    console.error("No está el formulario " + FORM_NAME + " en el sitio " + siteId);
    return 1;
  }

  const submissions = await listAll(
    API + "/forms/" + encodeURIComponent(form.id) + "/submissions?per_page=100",
    token
  );

  console.log(
    (apply ? "APLICAR" : "SIMULACRO") +
      ": " +
      submissions.length +
      " envíos verificados de " +
      FORM_NAME
  );

  let ready = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of submissions) {
    const data = submissionData(row);
    if (lista.honeypotFilled(data)) {
      skipped += 1;
      console.log("omitido honeypot", row.id || "");
      continue;
    }
    const email = lista.normalizeEmail(data.email || data.correo || "");
    if (!lista.isValidEmail(email)) {
      skipped += 1;
      console.log("omitido correo inválido", email || "(vacío)");
      continue;
    }
    ready += 1;
    if (!apply) {
      console.log("enviaría", email);
      continue;
    }
    const result = await lista.addContactToList(data, { apiKey: brevoKey });
    if (!result.ok) {
      failed += 1;
      console.log("falló", email, result.status || "", (result.body || "").slice(0, 200));
    }
  }

  console.log("listos:", ready, "omitidos:", skipped, "fallidos:", failed);
  if (!apply) console.log("Nada se escribió en Brevo. Repite con --apply cuando quieras copiarlos.");
  return failed ? 1 : 0;
}

if (require.main === module) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (err) => {
      console.error(err && err.message ? err.message : err);
      process.exit(1);
    }
  );
}

module.exports = { nextLink, submissionData, main };
