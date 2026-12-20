/* Índice de La ciencia: redirección de URLs antiguas y filtro en el cliente. */
(function () {
  "use strict";

  function slugFromLegacy() {
    var params = new URLSearchParams(window.location.search);
    var slug = params.get("post");
    if (!slug && window.location.hash.indexOf("#post=") === 0) {
      slug = decodeURIComponent(window.location.hash.slice(6));
    }
    if (!slug) return "";
    slug = String(slug).trim().toLowerCase();
    return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : "";
  }

  var legacy = slugFromLegacy();
  if (legacy) {
    window.location.replace("/la-ciencia/" + legacy + ".html");
    return;
  }

  var input = document.getElementById("blog-search");
  var list = document.getElementById("blog-list");
  var empty = document.getElementById("blog-empty");
  var count = document.getElementById("blog-count");
  if (!input || !list) return;

  var cards = Array.prototype.slice.call(list.querySelectorAll("[data-blog-card]"));
  var total = cards.length;

  function normalize(value) {
    return String(value || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function applyFilter() {
    var q = normalize(input.value).trim();
    var shown = 0;
    cards.forEach(function (card) {
      var hay = normalize(card.getAttribute("data-search") || card.textContent);
      var match = !q || hay.indexOf(q) !== -1;
      card.hidden = !match;
      if (match) shown += 1;
    });
    if (empty) empty.classList.toggle("is-visible", shown === 0);
    if (count) {
      count.textContent = q
        ? shown + " de " + total + " artículos"
        : total + " artículos";
    }
  }

  input.addEventListener("input", applyFilter);
  applyFilter();
})();
