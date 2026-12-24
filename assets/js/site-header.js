/* Menú del header único: hamburguesa, dropdown de Huerto Rentable y página activa. */
(function (factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document !== "undefined") {
    var start = function () { api.mount(document); api.mountSocial(document); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
  }
})(function () {
  var NARROW = "(max-width: 1100px)";
  var COARSE = "(hover: none), (pointer: coarse)";

  function isTapMode(match) {
    return !!(match(NARROW) || match(COARSE));
  }

  /**
   * Primer toque en touch/móvil abre. El segundo toque (o el clic de escritorio) navega.
   * @returns {{preventDefault: boolean, open: boolean, navigate: boolean}}
   */
  function onParentClick(tapMode, isOpen) {
    if (!tapMode) return { preventDefault: false, open: isOpen, navigate: true };
    if (!isOpen) return { preventDefault: true, open: true, navigate: false };
    return { preventDefault: false, open: true, navigate: true };
  }

  function mount(doc) {
    var header = doc.getElementById("site-header");
    if (!header || header.getAttribute("data-sh-ready") === "1") return;
    header.setAttribute("data-sh-ready", "1");

    var toggle = header.querySelector(".sh-toggle");
    var menu = doc.getElementById("site-nav-menu");
    var dd = doc.getElementById("hr-nav-dd");
    var link = doc.getElementById("hr-nav-link");

    function tapMode() {
      var view = doc.defaultView || window;
      return isTapMode(function (q) { return view.matchMedia(q).matches; });
    }

    function setExpanded(open) {
      if (link) link.setAttribute("aria-expanded", open ? "true" : "false");
    }

    function closeDrawer() {
      if (!menu || !toggle) return;
      menu.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Abrir menú");
    }

    function openDrawer() {
      if (!menu || !toggle) return;
      menu.classList.add("is-open");
      toggle.setAttribute("aria-expanded", "true");
      toggle.setAttribute("aria-label", "Cerrar menú");
    }

    if (toggle && menu) {
      toggle.addEventListener("click", function () {
        if (menu.classList.contains("is-open")) closeDrawer();
        else openDrawer();
      });
      menu.querySelectorAll("a").forEach(function (a) {
        if (a === link) return;
        a.addEventListener("click", closeDrawer);
      });
    }

    if (dd && link) {
      function syncHoverExpanded() {
        if (dd.classList.contains("is-dismissed")) {
          setExpanded(false);
          return;
        }
        var open = dd.classList.contains("is-open") || dd.matches(":hover") || dd.matches(":focus-within");
        setExpanded(open);
      }

      link.addEventListener("click", function (e) {
        var next = onParentClick(tapMode(), dd.classList.contains("is-open"));
        if (next.preventDefault) e.preventDefault();
        dd.classList.toggle("is-open", next.open);
        if (next.open) dd.classList.remove("is-dismissed");
        setExpanded(next.open);
        if (next.navigate) closeDrawer();
      });

      dd.addEventListener("mouseenter", function () {
        dd.classList.remove("is-dismissed");
        syncHoverExpanded();
      });
      dd.addEventListener("mouseleave", function () {
        dd.classList.remove("is-dismissed");
        if (!tapMode()) dd.classList.remove("is-open");
        syncHoverExpanded();
      });
      dd.addEventListener("focusin", syncHoverExpanded);
      dd.addEventListener("focusout", function () {
        setTimeout(function () {
          if (!dd.contains(doc.activeElement)) dd.classList.remove("is-dismissed");
          syncHoverExpanded();
        }, 0);
      });

      doc.addEventListener("pointerdown", function (e) {
        if (!dd.contains(e.target)) {
          dd.classList.remove("is-open");
          dd.classList.add("is-dismissed");
          setExpanded(false);
        }
      });

      doc.addEventListener("keydown", function (e) {
        if (e.key !== "Escape") return;
        var drawerOpen = menu && menu.classList.contains("is-open");
        var ddOpen = dd.classList.contains("is-open") || dd.matches(":hover") || dd.matches(":focus-within");
        if (!drawerOpen && !ddOpen) return;
        dd.classList.remove("is-open");
        dd.classList.add("is-dismissed");
        setExpanded(false);
        closeDrawer();
        if (dd.contains(doc.activeElement)) link.focus();
      });
    }

    function pageKey(p) {
      if (!p) return "/";
      if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
      if (p.endsWith("/index.html")) p = p.slice(0, -"/index.html".length) || "/";
      if (p.endsWith(".html")) p = p.slice(0, -".html".length);
      return p || "/";
    }
    var path = pageKey((doc.location && doc.location.pathname) || "/");
    var hrFamily = {
      "/huerto-rentable": true,
      "/huerto-rentable-35": true,
      "/huerto-rentable-55": true,
      "/spice-partner": true,
      "/huerto-rentable-35-info": true,
      "/proyectos": true
    };
    header.querySelectorAll(".sh-links a").forEach(function (a) {
      var href = a.getAttribute("href") || "";
      if (href.charAt(0) !== "/") return;
      var hrefKey = pageKey(href);
      var hit = hrefKey === path || (a === link && hrFamily[path]);
      if (!hit) return;
      a.classList.add("sh-current");
      if (a !== link || hrefKey === path) a.setAttribute("aria-current", "page");
    });
  }

  function socialLink(href, label, name, svg) {
    return '<a href="' + href + '" target="_blank" rel="noopener noreferrer" aria-label="' + label + '">' + svg + "<span>" + name + "</span></a>";
  }

  function socialMarkup() {
    var wa = '<svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M16 3C9.4 3 4 8.4 4 15c0 2.1.6 4.2 1.6 6L4 29l8.2-1.6c1.7.9 3.7 1.4 5.8 1.4 6.6 0 12-5.4 12-12S22.6 3 16 3zm0 21.8c-1.8 0-3.6-.5-5.1-1.4l-.4-.2-4.8 1 1-4.7-.2-.4c-1-1.6-1.5-3.4-1.5-5.3C5 9.5 9.5 5 16 5s11 4.5 11 10-4.9 9.8-11 9.8zm5.5-7.4c-.3-.2-1.8-.9-2-1-.3-.1-.5-.2-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-1.8-.9-3-1.6-4.2-3.6-.3-.5.3-.5.8-1.6.1-.2.1-.4 0-.5 0-.2-.7-1.7-1-2.3-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.2.2 2.1 3.3 5.2 4.6 1.9.8 2.7.9 3.6.8.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.2-.3-.3-.6-.4z"/></svg>';
    var ig = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none"/></svg>';
    var yt = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M23 12.2s0-3.2-.4-4.6c-.2-.9-.9-1.6-1.8-1.8C18.2 5.4 12 5.4 12 5.4s-6.2 0-8.8.4c-.9.2-1.6.9-1.8 1.8C1 9 1 12.2 1 12.2s0 3.2.4 4.6c.2.9.9 1.6 1.8 1.8 2.6.4 8.8.4 8.8.4s6.2 0 8.8-.4c.9-.2 1.6-.9 1.8-1.8.4-1.4.4-4.6.4-4.6zM9.8 15.5v-6.6l6.2 3.3-6.2 3.3z"/></svg>';
    var fb = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M14.5 8.5V6.8c0-.7.5-1.3 1.3-1.3H17V3h-2.2C12.2 3 11 4.6 11 6.8v1.7H9v2.7h2V21h3.5v-9.8h2.3l.4-2.7h-2.7z"/></svg>';
    var tt = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M14.2 3h2.3c.2 1.7 1.2 3.2 2.8 4v2.4c-1.1-.1-2.1-.5-3-1.1v6.2c0 3.2-2.6 5.7-5.8 5.5-2.8-.2-5-2.6-4.9-5.4.1-2.8 2.4-5 5.2-5 .3 0 .6 0 .9.1v2.5c-.3-.1-.6-.2-.9-.2-1.5 0-2.7 1.3-2.6 2.8.1 1.4 1.3 2.5 2.7 2.5 1.5 0 2.7-1.2 2.7-2.7V3z"/></svg>';
    var li = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M4.98 3.5C4.98 4.88 3.88 6 2.5 6S0 4.88 0 3.5 1.12 1 2.5 1s2.48 1.12 2.48 2.5zM.5 8.5h4V23h-4V8.5zM8.5 8.5h3.8v2h.05c.53-1 1.84-2.05 3.79-2.05 4.05 0 4.8 2.67 4.8 6.14V23h-4v-6.6c0-1.57-.03-3.6-2.19-3.6-2.2 0-2.53 1.71-2.53 3.48V23h-4V8.5z"/></svg>';
    return (
      '<nav class="site-social" aria-label="Redes y contacto de SPICe">' +
        socialLink("https://wa.me/56971540665", "WhatsApp de SPICe Agro, +56 9 7154 0665", "WhatsApp", wa) +
        socialLink("https://www.instagram.com/spicelab.chile/", "Instagram de SPICe, spicelab.chile", "Instagram", ig) +
        socialLink("https://www.youtube.com/@SPICe-Chile", "YouTube de SPICe Chile", "YouTube", yt) +
        socialLink("https://www.facebook.com/profile.php?id=61575461287919", "Facebook de SPICe Lab", "Facebook", fb) +
        socialLink("https://www.tiktok.com/@spice.lab.chile", "TikTok de SPICe Lab, spice.lab.chile", "TikTok", tt) +
        socialLink("https://www.linkedin.com/company/south-pacific-isotope-centre/", "LinkedIn de SPICe Lab, Centro de Isótopos del Pacífico Sur", "LinkedIn", li) +
      "</nav>"
    );
  }

  function ensureSocialStyle(doc) {
    if (doc.getElementById("site-social-style")) return;
    var style = doc.createElement("style");
    style.id = "site-social-style";
    style.textContent =
      ".site-social{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:flex-start;height:auto;margin:1.15rem 0 0}" +
      ".site-social a{display:inline-flex;align-items:center;gap:8px;min-width:44px;min-height:44px;padding:8px 14px;border-radius:999px;border:1px solid rgba(25,31,57,.16);background:#fffbdc;color:#191f39;font:600 .92rem/1 'Hanken Grotesk',system-ui,sans-serif;text-decoration:none}" +
      ".site-social a:hover{border-color:#317286;color:#317286}" +
      ".site-social a:focus-visible{outline:3px solid rgba(203,152,49,.55);outline-offset:2px}" +
      ".site-social svg{flex:none}" +
      ".site-social--on-dark{margin-top:1.35rem}" +
      ".site-social-bar{padding:1.1rem 0 1.4rem;border-top:1px solid rgba(29,34,51,.12)}" +
      ".site-social-bar .wrap,.site-social-bar{max-width:1160px;margin-left:auto;margin-right:auto;padding-left:clamp(1.25rem,5vw,2.5rem);padding-right:clamp(1.25rem,5vw,2.5rem)}";
    doc.head.appendChild(style);
  }

  function mountSocial(doc) {
    if (!doc || !doc.body || doc.body.getAttribute("data-site-social") === "1") return;
    doc.body.setAttribute("data-site-social", "1");
    ensureSocialStyle(doc);
    if (doc.querySelector("footer .site-social")) return;
    var footer = doc.querySelector("footer");
    var wrap = footer && (footer.querySelector(".wrap") || footer);
    if (footer && wrap) {
      var legal = wrap.querySelector(".legal, .foot-legal");
      var holder = doc.createElement("div");
      holder.innerHTML = socialMarkup();
      var nav = holder.firstChild;
      if (legal) wrap.insertBefore(nav, legal);
      else wrap.appendChild(nav);
      return;
    }
    var bar = doc.createElement("div");
    bar.className = "site-social-bar";
    bar.innerHTML = socialMarkup();
    doc.body.appendChild(bar);
  }

  return {
    NARROW: NARROW,
    COARSE: COARSE,
    isTapMode: isTapMode,
    onParentClick: onParentClick,
    mount: mount,
    mountSocial: mountSocial
  };
});
