// Netlify dispara esta función cuando un envío de formulario queda verificado.
// El visitante ya fue a /gracias-lista.html y el envío ya está en Netlify Forms.
// Aquí solo se copia lista-regenerativa a la lista 6 de Brevo (Newsletter SPICe Agro).
// Env vars: BREVO_API_KEY
const lista = require("../lib/lista-brevo");

exports.handler = async (event) => {
  return lista.handleSubmission(event);
};

exports._internal = lista;
