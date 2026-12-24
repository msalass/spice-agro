"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const lista = require("../netlify/lib/lista-brevo");
const fn = require("../netlify/functions/submission-created");
const backfill = require("../scripts/backfill-lista-brevo");

function eventFor(data, formName) {
  return {
    body: JSON.stringify({
      payload: {
        form_name: formName || "lista-regenerativa",
        data
      }
    })
  };
}

function mockFetch(script) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options, body: options && options.body ? JSON.parse(options.body) : null });
    const next = script.shift();
    if (!next) throw new Error("fetch inesperado: " + url);
    return {
      ok: next.status >= 200 && next.status < 300,
      status: next.status,
      text: async () => next.body || ""
    };
  };
  return { calls, fetchImpl };
}

test("la función se llama submission-created y usa CommonJS", () => {
  const src = fs.readFileSync(path.join(ROOT, "netlify/functions/submission-created.js"), "utf8");
  assert.match(src, /exports\.handler/);
  assert.match(src, /BREVO_API_KEY/);
  const toml = fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8");
  assert.match(toml, /node_bundler = "esbuild"/);
  assert.match(toml, /directory = "netlify\/functions"/);
});

test("el formulario lista-regenerativa sigue en Netlify Forms y apunta a gracias-lista", () => {
  const pages = ["index.html", "newsletter.html", "la-ciencia.html", "la-ciencia/que-mide-analisis-de-suelo.html"];
  for (const page of pages) {
    const html = fs.readFileSync(path.join(ROOT, page), "utf8");
    assert.match(html, /<form name="lista-regenerativa"[^>]*action="\/gracias-lista.html"/);
    assert.match(html, /data-netlify="true"/);
    assert.match(html, /netlify-honeypot="bot-field"/);
    assert.match(html, /name="email"/);
  }
});

test("valida el correo y respeta el honeypot", () => {
  assert.equal(lista.isValidEmail("Ana@Example.COM"), true);
  assert.equal(lista.normalizeEmail(" Ana@Example.COM "), "ana@example.com");
  assert.equal(lista.isValidEmail("no-es-correo"), false);
  assert.equal(lista.isValidEmail(""), false);
  assert.equal(lista.honeypotFilled({ "bot-field": "spam" }), true);
  assert.equal(lista.honeypotFilled({ "bot-field": "" }), false);
  assert.equal(lista.honeypotFilled({}), false);
});

test("ignora otros formularios y no llama a Brevo", async () => {
  const logs = [];
  const { calls, fetchImpl } = mockFetch([]);
  const res = await lista.handleSubmission(eventFor({ email: "ana@example.com" }, "hr35"), {
    fetchImpl,
    apiKey: "test-key",
    log: (msg) => logs.push(String(msg))
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body, "ignored");
  assert.equal(calls.length, 0);
});

test("un honeypot lleno no llama a Brevo y responde 200", async () => {
  const { calls, fetchImpl } = mockFetch([]);
  const res = await lista.handleSubmission(
    eventFor({ email: "ana@example.com", nombre: "Ana", "bot-field": "http://spam" }),
    { fetchImpl, apiKey: "test-key", log() {} }
  );
  assert.equal(res.statusCode, 200);
  assert.equal(res.body, "honeypot");
  assert.equal(calls.length, 0);
});

test("un correo inválido no llama a Brevo", async () => {
  const { calls, fetchImpl } = mockFetch([]);
  const res = await lista.handleSubmission(eventFor({ email: "malo", nombre: "Ana" }), {
    fetchImpl,
    apiKey: "test-key",
    log() {}
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body, "invalid-email");
  assert.equal(calls.length, 0);
});

test("un alta nueva se manda a la lista 6 con updateEnabled", async () => {
  const { calls, fetchImpl } = mockFetch([{ status: 201, body: "{\"id\":9}" }]);
  const logs = [];
  const res = await lista.handleSubmission(
    eventFor({ email: "Ana@Example.com", nombre: "Ana Pérez", region: "Los Ríos", "bot-field": "" }),
    { fetchImpl, apiKey: "test-key", log: (...args) => logs.push(args.join(" ")) }
  );
  assert.equal(res.statusCode, 200);
  assert.equal(res.body, "ok");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.brevo.com/v3/contacts");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.headers["api-key"], "test-key");
  assert.deepEqual(calls[0].body, {
    email: "ana@example.com",
    attributes: { FIRSTNAME: "Ana Pérez" },
    listIds: [6],
    updateEnabled: true
  });
  assert.match(logs.join("\n"), /Brevo status: 201/);
  assert.doesNotMatch(JSON.stringify(calls[0].body), /smtp\/email/);
});

test("si el contacto ya existe, lo actualiza y lo suma a la lista 6", async () => {
  const { calls, fetchImpl } = mockFetch([
    { status: 400, body: "{\"code\":\"duplicate_parameter\",\"message\":\"Contact already exist\"}" },
    { status: 204, body: "" },
    { status: 201, body: "{\"contacts\":{\"success\":[\"ana@example.com\"]}}" }
  ]);
  const result = await lista.addContactToList(
    { email: "ana@example.com", nombre: "Ana" },
    { fetchImpl, apiKey: "test-key", log() {} }
  );
  assert.equal(result.ok, true);
  assert.equal(calls.length, 3);
  assert.equal(calls[1].options.method, "PUT");
  assert.match(calls[1].url, /\/v3\/contacts\/ana%40example.com$/);
  assert.deepEqual(calls[1].body.listIds, [6]);
  assert.equal(calls[2].url, "https://api.brevo.com/v3/contacts/lists/6/contacts/add");
  assert.deepEqual(calls[2].body, { emails: ["ana@example.com"] });
});

test("si Brevo rechaza por IP, registra status y cuerpo y no rompe el formulario", async () => {
  const body =
    "{\"code\":\"unauthorized\",\"message\":\"We have detected you are using an unrecognised IP address 203.0.113.10\"}";
  const { fetchImpl } = mockFetch([{ status: 401, body }]);
  const logs = [];
  const res = await lista.handleSubmission(eventFor({ email: "ana@example.com", nombre: "Ana" }), {
    fetchImpl,
    apiKey: "test-key",
    log: (...args) => logs.push(args.join(" "))
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body, "brevo-error");
  const text = logs.join("\n");
  assert.match(text, /Brevo status: 401/);
  assert.match(text, /unrecognised IP address/);
  assert.match(text, /Authorized IPs/);
  assert.match(text, /Netlify Forms/);
});

test("sin BREVO_API_KEY el handler responde 200", async () => {
  const prev = process.env.BREVO_API_KEY;
  delete process.env.BREVO_API_KEY;
  try {
    const res = await fn.handler(eventFor({ email: "ana@example.com", nombre: "Ana" }));
    assert.equal(res.statusCode, 200);
  } finally {
    if (prev == null) delete process.env.BREVO_API_KEY;
    else process.env.BREVO_API_KEY = prev;
  }
});

test("el backfill pagina con el header Link y arranca en simulacro", () => {
  assert.equal(
    backfill.nextLink('<https://api.netlify.com/api/v1/forms/1/submissions?page=2>; rel="next"'),
    "https://api.netlify.com/api/v1/forms/1/submissions?page=2"
  );
  const src = fs.readFileSync(path.join(ROOT, "scripts/backfill-lista-brevo.js"), "utf8");
  assert.match(src, /--apply/);
  assert.match(src, /NETLIFY_AUTH_TOKEN/);
  assert.match(src, /NETLIFY_SITE_ID/);
  assert.match(src, /BREVO_API_KEY/);
  assert.doesNotMatch(src, /smtp\/email/);
  const docs = fs.readFileSync(path.join(ROOT, "docs/LISTA_BREVO.md"), "utf8");
  assert.match(docs, /Authorized IPs/);
  assert.match(docs, /--apply/);
});
