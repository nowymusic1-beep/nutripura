/* Seguimiento propio y anónimo: visitas, origen del tráfico, clics y embudo.
   No guarda correo, nombre ni IP. Se envía a /api/track y queda en Supabase (np_eventos). */
(function () {
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;
  var s = document.createElement("script");
  s.async = true;
  s.src = "https://www.googletagmanager.com/gtag/js?id=AW-18607396223";
  document.head.appendChild(s);
  gtag("js", new Date());
  gtag("config", "AW-18607396223");
})();




(function () {
  "use strict";
  var ENDPOINT = "/api/track";
  var queue = [], timer = null, sent = new Set();

  function uid() {
    try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return "np-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function store(area, key, make) {
    try { var v = window[area].getItem(key); if (!v && make) { v = make(); window[area].setItem(key, v); } return v; }
    catch (e) { return make ? make() : null; }
  }
  var visitor = store("localStorage", "np-vid", uid);
  var session = store("sessionStorage", "np-sid", uid);

  function platformFrom(host, params) {
    if (params.get("fbclid") || /facebook|instagram|^l\.instagram|fb\.com|meta/.test(host)) return /instagram/.test(host) ? "instagram" : "meta";
    if (params.get("ttclid") || /tiktok/.test(host)) return "tiktok";
    if (params.get("gclid") || /google\./.test(host)) return "google";
    if (/mercadolibre|mercadolivre|meli\.la/.test(host)) return "mercadolibre";
    if (/whatsapp|wa\.me/.test(host)) return "whatsapp";
    if (/youtube|youtu\.be/.test(host)) return "youtube";
    if (!host) return "directo";
    return "otro";
  }
  function detectSource() {
    var params = new URLSearchParams(location.search), ref = "";
    try { ref = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : ""; } catch (e) {}
    if (ref === location.hostname.replace(/^www\./, "")) ref = "";
    var utmSource = (params.get("utm_source") || "").toLowerCase();
    var hasSignal = utmSource || params.get("fbclid") || params.get("ttclid") || params.get("gclid") || ref;
    var host = utmSource || ref;
    var plat = platformFrom(host, params);
    if (plat === "otro" && /^(facebook|fb|ig|instagram|meta)/.test(utmSource)) plat = /ig|instagram/.test(utmSource) ? "instagram" : "meta";
    if (plat === "otro" && /^(newsletter|email|mail)/.test(utmSource)) plat = "email";
    return hasSignal ? {
      origen: (utmSource || ref || "directo").slice(0, 80),
      medio: (params.get("utm_medium") || (ref ? "referral" : params.get("fbclid") || params.get("ttclid") || params.get("gclid") ? "cpc" : "")).slice(0, 80) || null,
      plataforma: plat,
      campana: (params.get("utm_campaign") || "").slice(0, 120) || null,
      contenido: (params.get("utm_content") || "").slice(0, 120) || null,
      termino: (params.get("utm_term") || "").slice(0, 120) || null,
      referrer: ref || null
    } : null;
  }
  // La atribución queda fija por sesión: la primera visita con señal manda; sin señal es "directo".
  var src;
  try { src = JSON.parse(sessionStorage.getItem("np-src") || "null"); } catch (e) {}
  var fresh = detectSource();
  if (!src || (fresh && src.plataforma === "directo")) {
    src = fresh || src || { origen: "directo", medio: null, plataforma: "directo", campana: null, contenido: null, termino: null, referrer: null };
    try { sessionStorage.setItem("np-src", JSON.stringify(src)); } catch (e) {}
  }

  var vw = window.innerWidth || 0;
  var device = vw < 768 ? "movil" : vw < 1100 ? "tablet" : "escritorio";

  function flush(useBeacon) {
    clearTimeout(timer); timer = null;
    if (!queue.length) return;
    var batch = queue.splice(0, 20), payload = JSON.stringify({ events: batch });
    try {
      if (useBeacon && navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([payload], { type: "application/json" }))) return;
      fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: payload, keepalive: true }).catch(function () {});
    } catch (e) {}
    if (queue.length) flush(useBeacon);
  }
  function track(tipo, data) {
    data = data || {};
    var key = data.once ? tipo + "|" + (data.producto || "") + "|" + (data.elemento || "") + "|" + location.pathname : null;
    if (key) { if (sent.has(key)) return; sent.add(key); }
    queue.push({
      tipo: tipo, session_id: session, visitor_id: visitor,
      pagina: location.pathname + (location.search ? "?" + location.search.slice(1, 120) : ""),
      producto: data.producto || null, elemento: data.elemento || null,
      valor: data.valor == null ? null : data.valor, detalle: data.detalle || null,
      origen: src.origen, medio: src.medio, plataforma: src.plataforma, campana: src.campana,
      contenido: src.contenido, termino: src.termino, referrer: src.referrer, dispositivo: device
    });
    if (queue.length >= 10) flush(false); else if (!timer) timer = setTimeout(function () { flush(false); }, 2500);
  }
  window.npTrack = track;
  window.npIds = function () { return { session_id: session, visitor_id: visitor }; };

  track("pagina");

  // Clics: botones, enlaces y elementos con data-track. Clasifica salidas a Mercado Libre y WhatsApp.
  document.addEventListener("click", function (ev) {
    var t = ev.target && ev.target.closest ? ev.target.closest("a,button,[data-track],[data-product],[data-select-product]") : null;
    if (!t) return;
    var href = t.tagName === "A" ? t.href || "" : "", tipo = "click", host = "";
    try { host = href ? new URL(href, location.href).hostname : ""; } catch (e) {}
    if (/mercadolibre|meli\.la/.test(host)) tipo = "click_mercadolibre";
    else if (/wa\.me|whatsapp/.test(host)) tipo = "click_whatsapp";
    else if (host && host !== location.hostname) tipo = "click_salida";
    var label = t.getAttribute("data-track") || t.id || (t.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60) || t.getAttribute("aria-label") || t.tagName.toLowerCase();
    var doc = document.documentElement, h = Math.max(doc.scrollHeight, 1), w = Math.max(doc.clientWidth, 1);
    track(tipo, {
      elemento: label,
      producto: t.getAttribute("data-product") || t.getAttribute("data-select-product") || null,
      detalle: {
        x: Math.round(Math.min(100, Math.max(0, ev.pageX / w * 100)) * 10) / 10,
        y: Math.round(Math.min(100, Math.max(0, ev.pageY / h * 100)) * 10) / 10,
        vw: vw, destino: tipo === "click" ? undefined : (host + new URL(href, location.href).pathname).slice(0, 120)
      }
    });
    if (tipo !== "click") flush(true); // la página puede cerrarse al salir
  }, true);

  // Profundidad de scroll: 25, 50, 75 y 100 %, una vez por página.
  var marks = [25, 50, 75, 100], ticking = false;
  window.addEventListener("scroll", function () {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var d = document.documentElement, total = d.scrollHeight - window.innerHeight;
      var pct = total > 0 ? (window.scrollY / total) * 100 : 100;
      marks.forEach(function (m) { if (pct >= m - 1) track("scroll", { elemento: m + "%", valor: m, once: true }); });
    });
  }, { passive: true });

  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") flush(true); });
  window.addEventListener("pagehide", function () { flush(true); });
})();
