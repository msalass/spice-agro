// Sets data-region on /press from the visitor's country.
// LATAM sees the Mercado Libre slot; every other country sees Lemon Squeezy.
// ?compra=latam or ?compra=world overrides geo so the two paths can be reviewed.
const LATAM = new Set([
  "AR", "BO", "BR", "CL", "CO", "CR", "CU", "DO", "EC", "SV",
  "GT", "HN", "HT", "MX", "NI", "PA", "PE", "PR", "PY", "UY", "VE"
]);

export default async (req, context) => {
  const response = await context.next();
  const type = response.headers.get("content-type") || "";
  if (!type.includes("text/html")) return response;

  const url = new URL(req.url);
  const override = url.searchParams.get("compra");
  const country = (context.geo && context.geo.country && context.geo.country.code) || "";
  let region = "unknown";
  if (override === "latam" || override === "world") region = override;
  else if (LATAM.has(country)) region = "latam";
  else if (country) region = "world";

  const html = await response.text();
  const needle = '<html lang="es">';
  if (!html.includes(needle)) {
    return new Response(html, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers
    });
  }
  const next = html.replace(
    needle,
    `<html lang="es" data-region="${region}" data-country="${country}">`
  );
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  return new Response(next, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
};

export const config = {
  path: ["/press", "/press.html"]
};
