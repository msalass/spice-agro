# Lista regenerativa → Brevo

El formulario `lista-regenerativa` sigue guardando cada envío en Netlify Forms
y el visitante sigue llegando a `/gracias-lista.html`. Además, la función
`submission-created` agrega el correo a la lista 6 de Brevo
(`Newsletter SPICe Agro`).

## Comprobar un deploy preview

1. Abre la URL del deploy preview de este PR.
2. En la home, completa el formulario de la lista con un correo real que
   controles. No llenes el campo oculto.
3. Tienes que llegar a `/gracias-lista.html`.
4. En Netlify: **Forms → lista-regenerativa**. El envío tiene que aparecer.
5. En Netlify: **Functions → submission-created**. El log tiene que mostrar
   `Brevo status:` y el código de respuesta.
6. En Brevo: **Contacts → Lists → Newsletter SPICe Agro**. El correo tiene
   que estar en la lista 6.

`BREVO_API_KEY` ya está en Netlify. Tiene que estar disponible en Functions
también para Deploy Previews.

## Si Brevo rechaza la llamada por IP

Esta cuenta tiene activa la restricción de IP autorizadas. Las Functions de
Netlify salen por IPs que cambian, así que Brevo puede responder 401.

El envío **no se pierde**: queda en Netlify Forms. El log de
`submission-created` muestra el status y el cuerpo de Brevo.

Qué hacer en Brevo (hace falta ser owner o tener el permiso
**SMTP & API – Authorized IPs**):

1. Entra a [Authorized IPs](https://app.brevo.com/security/authorised_ips)
   (Settings → Security → Authorized IPs).
2. En **Blocking unauthorized IP addresses**, en la fila de **API keys**,
   pulsa **Deactivate for API** y confirma.

Netlify no publica una lista fija de IPs de salida, así que autorizar una IP
suelta no alcanza: la siguiente invocación puede salir por otra.

Cuando el bloqueo esté desactivado, vuelve a enviar el formulario o corre el
backfill de abajo.

## Backfill de envíos anteriores

El script `scripts/backfill-lista-brevo.js` lee los envíos de Netlify Forms y
los agrega a la lista 6. Por defecto es un simulacro: no escribe en Brevo.

Este repositorio no trae un token de la API de Netlify. Hay que crear uno en
Netlify (avatar → User settings → Applications → Personal access tokens) y
conocer el Site ID (Site configuration → General → Site details).

```bash
export NETLIFY_AUTH_TOKEN="…"
export NETLIFY_SITE_ID="…"
export BREVO_API_KEY="…"

# Solo lista lo que haría:
node scripts/backfill-lista-brevo.js

# Copia de verdad a Brevo:
node scripts/backfill-lista-brevo.js --apply
```

No envía correos. Un correo que ya existe en Brevo se actualiza y se suma a
la lista 6.
