# Publicar un artículo en La ciencia

El blog vive en este repositorio. Cada artículo es un Markdown con frontmatter; un solo comando regenera las páginas HTML, el índice, el sitemap y el RSS.

## Comando

```bash
node scripts/build-blog.mjs
```

Eso escribe:

- `la-ciencia/<slug>.html` — página del artículo
- `la-ciencia.html` — índice con los enlaces canónicos `.html`
- `la-ciencia/feed.xml` — RSS
- `sitemap.xml`
- `index.html` — bloque «Últimos artículos de La Ciencia» en la portada
- `_redirects` — 301 de `/la-ciencia/<slug>` a `/la-ciencia/<slug>.html`

`/llms.txt` vive en la raíz del sitio y resume SPICe Agro, las páginas principales y los artículos pilar para buscadores con IA.

Netlify ejecuta el mismo comando en cada deploy.

## Artículo nuevo

1. Crea `content/la-ciencia/<slug>.md` con este frontmatter:

```md
---
title: "Título del artículo"
slug: "titulo-del-articulo"
date: "2026-12-20T15:00:00.000Z"
description: "Resumen de una o dos frases para SEO y el índice."
image: "/assets/img/la-ciencia/titulo-del-articulo-cover.webp"
image_alt: "Título del artículo"
faq:
  - q: "¿Pregunta frecuente del artículo?"
    a: "Respuesta breve, tomada solo del contenido del artículo."
---

Párrafo de apertura.

## Un subtítulo

Cuerpo en Markdown: párrafos, `##`, `###`, **negrita**, listas y [enlaces](/la-ciencia.html).
```

2. Guarda la portada en `assets/img/la-ciencia/<slug>-cover.webp` (ideal 1536×1024).
3. Ejecuta `node scripts/build-blog.mjs`.
4. Revisa `la-ciencia/<slug>.html` y `la-ciencia.html` en local.
5. Haz commit de el Markdown, la imagen y los HTML generados, y push a `main`.

El `slug` debe coincidir con el nombre del archivo. No publiques precios de análisis de suelo.

El campo `faq` es opcional. Si está presente, el build agrega una sección visible de preguntas frecuentes y un bloque `FAQPage` en el JSON-LD. Cada ítem necesita `q` y `a`.

## URLs antiguas

Los enlaces `https://agro.spicelab.cl/la-ciencia.html?post=<slug>` redirigen con 301 a `/la-ciencia/<slug>.html`. El índice también redirige `?post=` y `#post=` en el navegador.

Las URL sin extensión `/la-ciencia/<slug>` también redirigen con 301 a `/la-ciencia/<slug>.html`. El sitemap, el RSS, las canonical y los enlaces internos usan siempre la versión `.html`. Netlify Pretty URLs queda desactivado en `netlify.toml` para que el deploy no vuelva a quitar esa extensión.
