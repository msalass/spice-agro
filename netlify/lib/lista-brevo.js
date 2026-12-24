// Alta de contactos de la lista regenerativa en Brevo (lista 6).
// Lo usan la función submission-created y el script de backfill.
// No envía correos: solo crea o actualiza el contacto y lo suma a la lista.

const LIST_ID = 6;
const FORM_NAME = "lista-regenerativa";
const BREVO_CONTACTS = "https://api.brevo.com/v3/contacts";

function envGet(name) {
  if (typeof Netlify !== "undefined" && Netlify.env && typeof Netlify.env.get === "function") {
    const fromNetlify = Netlify.env.get(name);
    if (fromNetlify) return fromNetlify;
  }
  return process.env[name] || "";
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function isValidEmail(value) {
  const email = normalizeEmail(value);
  if (!email || email.length > 160) return false;
  // Suficiente para el formulario: un @, dominio con punto, sin espacios.
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function honeypotFilled(data) {
  if (!data || typeof data !== "object") return false;
  const raw = data["bot-field"] != null ? data["bot-field"] : data.bot_field;
  return String(raw || "").trim() !== "";
}

function field(data, names) {
  if (!data || typeof data !== "object") return "";
  for (const name of names) {
    if (data[name] != null && String(data[name]).trim() !== "") return String(data[name]).trim();
  }
  return "";
}

function parseSubmissionEvent(event) {
  let body = event && event.body;
  if (body && event.isBase64Encoded) {
    body = Buffer.from(body, "base64").toString("utf8");
  }
  if (typeof body === "string") {
    try {
      body = JSON.parse(body || "{}");
    } catch (e) {
      return { error: "json inválido" };
    }
  }
  if (!body || typeof body !== "object") return { error: "sin cuerpo" };

  const payload = body.payload && typeof body.payload === "object" ? body.payload : body;
  const data = payload.data && typeof payload.data === "object" ? payload.data : payload;
  const formName = payload.form_name || payload.formName || data["form-name"] || data.form_name || "";
  return { payload, data, formName };
}

function contactPayload(data) {
  const email = normalizeEmail(field(data, ["email", "correo", "Email"]));
  const nombre = field(data, ["nombre", "Nombre", "name", "FIRSTNAME"]);
  const attributes = {};
  if (nombre) attributes.FIRSTNAME = nombre.slice(0, 120);
  return {
    email,
    body: {
      email,
      attributes,
      listIds: [LIST_ID],
      updateEnabled: true
    }
  };
}

function looksLikeIpBlock(status, text) {
  const blob = String(text || "").toLowerCase();
  if (status !== 401 && status !== 403) return false;
  return (
    blob.indexOf("ip") !== -1 ||
    blob.indexOf("unrecognised") !== -1 ||
    blob.indexOf("unrecognized") !== -1 ||
    blob.indexOf("not verified") !== -1 ||
    blob.indexOf("unauthorized") !== -1
  );
}

async function brevoFetch(url, options, fetchImpl) {
  const fetchFn = fetchImpl || fetch;
  const res = await fetchFn(url, options);
  const text = await res.text();
  return { res, text };
}

async function addContactToList(data, opts) {
  opts = opts || {};
  const log = opts.log || console.log;
  const apiKey = opts.apiKey != null ? opts.apiKey : envGet("BREVO_API_KEY");
  const fetchImpl = opts.fetchImpl;

  if (honeypotFilled(data)) {
    log("lista-regenerativa: honeypot bot-field lleno, no se envía a Brevo");
    return { ok: true, skipped: "honeypot" };
  }

  const contact = contactPayload(data);
  if (!isValidEmail(contact.email)) {
    log("lista-regenerativa: correo inválido, no se envía a Brevo:", contact.email || "(vacío)");
    return { ok: true, skipped: "invalid-email" };
  }

  if (!apiKey) {
    log("Brevo: falta BREVO_API_KEY; el envío sigue guardado en Netlify Forms");
    return { ok: false, skipped: "missing-key", email: contact.email };
  }

  const headers = {
    "api-key": apiKey,
    "Content-Type": "application/json",
    accept: "application/json"
  };

  const created = await brevoFetch(BREVO_CONTACTS, {
    method: "POST",
    headers,
    body: JSON.stringify(contact.body)
  }, fetchImpl);

  log("Brevo status:", created.res.status, "para", contact.email, "->", created.text.slice(0, 500));

  if (created.res.ok || created.res.status === 204) {
    return { ok: true, status: created.res.status, email: contact.email, body: created.text };
  }

  if (looksLikeIpBlock(created.res.status, created.text)) {
    log(
      "Brevo rechazó la llamada por IP no autorizada. El envío sigue en Netlify Forms. " +
        "En Brevo: Settings > Security > Authorized IPs. Netlify no tiene IP fija, " +
        "así que hay que desactivar el bloqueo de IPs para las claves API, o el alta no llega a la lista."
    );
  }

  // Contacto duplicado sin updateEnabled, o updateEnabled que no aplicó: actualizar y sumar a la lista.
  const duplicate =
    created.res.status === 400 &&
    /duplicate|already exist|Contact already exist/i.test(created.text);

  if (!duplicate) {
    return { ok: false, status: created.res.status, email: contact.email, body: created.text };
  }

  const encoded = encodeURIComponent(contact.email);
  const updated = await brevoFetch(BREVO_CONTACTS + "/" + encoded, {
    method: "PUT",
    headers,
    body: JSON.stringify({
      attributes: contact.body.attributes,
      listIds: [LIST_ID]
    })
  }, fetchImpl);
  log("Brevo status:", updated.res.status, "para", contact.email, "(update) ->", updated.text.slice(0, 500));

  if (!(updated.res.ok || updated.res.status === 204)) {
    if (looksLikeIpBlock(updated.res.status, updated.text)) {
      log(
        "Brevo rechazó la actualización por IP no autorizada. El envío sigue en Netlify Forms."
      );
    }
    return { ok: false, status: updated.res.status, email: contact.email, body: updated.text };
  }

  const added = await brevoFetch(BREVO_CONTACTS + "/lists/" + LIST_ID + "/contacts/add", {
    method: "POST",
    headers,
    body: JSON.stringify({ emails: [contact.email] })
  }, fetchImpl);
  log("Brevo status:", added.res.status, "para", contact.email, "(lista " + LIST_ID + ") ->", added.text.slice(0, 500));

  // Si ya estaba en la lista, Brevo puede devolver 400; eso no es un error para nosotros.
  const alreadyOnList =
    added.res.status === 400 && /already|duplicate/i.test(added.text);
  if (added.res.ok || added.res.status === 204 || alreadyOnList) {
    return { ok: true, status: added.res.status, email: contact.email, body: added.text, updated: true };
  }

  return { ok: false, status: added.res.status, email: contact.email, body: added.text };
}

async function handleSubmission(event, opts) {
  opts = opts || {};
  const log = opts.log || console.log;
  const parsed = parseSubmissionEvent(event);
  if (parsed.error) {
    log("submission-created: " + parsed.error);
    return { statusCode: 200, body: parsed.error };
  }

  if (parsed.formName && parsed.formName !== FORM_NAME) {
    log("submission-created: se ignora el formulario", parsed.formName);
    return { statusCode: 200, body: "ignored" };
  }
  if (!parsed.formName) {
    log("submission-created: sin form_name, se ignora");
    return { statusCode: 200, body: "ignored" };
  }

  try {
    const result = await addContactToList(parsed.data, opts);
    if (result.skipped) return { statusCode: 200, body: result.skipped };
    if (result.ok) return { statusCode: 200, body: "ok" };
    // El formulario ya quedó en Netlify. 200 evita reintentos agresivos;
    // el fallo queda en el log para el backfill.
    log("lista-regenerativa: Brevo no aceptó el contacto; queda el respaldo en Netlify Forms");
    return { statusCode: 200, body: "brevo-error" };
  } catch (e) {
    log("lista-regenerativa: error al llamar a Brevo:", e && e.message ? e.message : e);
    return { statusCode: 200, body: "brevo-error" };
  }
}

module.exports = {
  LIST_ID,
  FORM_NAME,
  envGet,
  normalizeEmail,
  isValidEmail,
  honeypotFilled,
  parseSubmissionEvent,
  contactPayload,
  looksLikeIpBlock,
  addContactToList,
  handleSubmission
};
