'use strict';

const byId = id => document.getElementById(id);
function onCheckoutHosts(type, handler) { ['checkout-body', 'ship-body'].forEach(id => byId(id).addEventListener(type, handler)); }
const money = value => Number.isFinite(value) ? '$' + new Intl.NumberFormat('es-CL').format(value) : '…';
const isBottle = name => name === 'berberina' || name === 'magnesio';
const asset = name => 'img/' + name + (isBottle(name) ? '.png' : '.webp');
const pics = {
  hero: 'Pareja junto a los frascos Nutre Pure',
  berberina: 'Frasco original de Berberina Nutre Pure',
  magnesio: 'Frasco original de Magnesium Complex Nutre Pure',
  'berberina-escena': 'Berberina Nutre Pure en una escena botánica',
  'magnesio-escena': 'Magnesium Complex Nutre Pure con hojas y limas',
  botanical: 'Berberina Nutre Pure junto a una taza de té',
  ritual: 'Magnesium Complex Nutre Pure junto a agua con limón',
  duo: 'Berberina y Magnesium Complex Nutre Pure'
};
// Enlaces a las publicaciones de Mercado Libre. Reemplázalos por tus enlaces de referido.
const MERCADO_LIBRE_LINKS = {
  berberina: 'https://meli.la/2fnYbhz',
  magnesio: 'https://meli.la/1xmrdwc'
};
// Berberina tiene un enlace de referido según la cantidad: 1 unidad o 2 unidades (desde 2 en el carrito).
const MERCADO_LIBRE_BY_QUANTITY = { berberina: { 1: 'https://meli.la/2fnYbhz', 2: 'https://meli.la/2tQJ1Xe' } };
const mercadoLibreLink = id => { const byQty = MERCADO_LIBRE_BY_QUANTITY[id]; return byQty ? ((cart[id] || 0) >= 2 ? byQty[2] : byQty[1]) : MERCADO_LIBRE_LINKS[id]; };
const products = [
  { id:'berberina', title:'Berberina Nutre Pure', price:null, tag:'BERBERINA', main:'berberina',
    slides:['berberina'], size:'60 ml',
    pitch:'Fórmula 7 en 1 con berberina, canela de Ceilán, cromo, melón amargo, cúrcuma, ginseng y glucomanano.',
    rating:{ value:'4,4', count:110 },
    notes:['7 componentes en una sola fórmula líquida','Unas gotas en agua, con suave sabor a frambuesa'] },
  { id:'magnesio', title:'Magnesium Complex Nutre Pure', price:null, tag:'MAGNESIO', main:'magnesio',
    slides:['magnesio'], size:'50 ml',
    pitch:'Tres formas de magnesio (glicinato, citrato y malato) con vitamina B6, zinc, potasio y minerales traza.',
    notes:['El magnesio contribuye a disminuir el cansancio','Y al funcionamiento normal de músculos y sistema nervioso'] },
  // Producto oculto para probar pagos reales. Se abre con https://www.nutricionpura.cl/?prueba o tocando 5 veces el logo
  { id:'prueba', hidden:true, title:'Pago de prueba', price:1000, tag:'PRUEBA', main:'magnesio', slides:['magnesio'], size:'', pitch:'', notes:[] }
];
const isTestOrder = () => cart.prueba > 0;
let activePromotions = {};
const webPrice = product => Number.isInteger(product.price) ? (activePromotions[product.id]?.[1] ?? (product.price - Math.round(product.price * .1))) : null;
const CROSS_SELL = {
  berberina: { offer:'magnesio', title:'¿Sumas el magnesio a tu rutina?',
    text:'Magnesium Complex combina 3 formas de magnesio con vitamina B6, zinc y potasio. El magnesio contribuye a disminuir el cansancio y al funcionamiento normal de los músculos.' },
  magnesio: { offer:'berberina', title:'¿Completas tu rutina con berberina?',
    text:'Berberina Nutre Pure reúne 7 componentes en una fórmula líquida: berberina, canela de Ceilán, cromo, melón amargo, cúrcuma, ginseng y glucomanano.' }
};
const PAYMENT_METHODS = ['Tarjeta de crédito','Tarjeta de débito','Transferencia'];
const PAY_LOGOS = [['khipu','Khipu'],['transferencias','Transferencia bancaria']];
const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const save = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Continue in the current session. */ }
};
const META_PIXEL_ID = '1089358126319120';
let marketingConsent = (() => {
  try { return localStorage.getItem('np-marketing-consent') || 'unknown'; } catch { return 'unknown'; }
})();
const visibleProductIds = new Set();
const viewedProductIds = new Set();
function newMetaEventId() {
  return window.crypto?.randomUUID?.() || 'np-' + Date.now() + '-' + Math.random().toString(36).slice(2);
}
function loadMetaPixel() {
  if (window.npMetaPixelLoaded) return;
  window.npMetaPixelLoaded = true;
  !function(f,b,e,v,n,t,s)
  {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};
  if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
  n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];
  s.parentNode.insertBefore(t,s)}(window, document,'script',
  'https://connect.facebook.net/en_US/fbevents.js');
  window.fbq('init', META_PIXEL_ID, metaUserData());
  window.fbq('track', 'PageView');
}
// Coincidencias avanzadas manuales: el píxel aplica SHA-256 a em/ph antes de enviarlos.
function metaUserData() {
  let l = null;
  try { l = lead(); } catch { /* lead aún no definido */ }
  if (!l) return {};
  const data = {};
  const email = String(l.email || '').trim().toLowerCase();
  const phone = String(l.phone || '').replace(/\D/g, '').replace(/^56/, '');
  if (email) data.em = email;
  if (phone) data.ph = '56' + phone;
  return data;
}
function refreshMetaAdvancedMatching() {
  if (marketingConsent !== 'granted' || typeof window.fbq !== 'function') return;
  const data = metaUserData();
  if (data.em || data.ph) window.fbq('init', META_PIXEL_ID, data);
}
const NP_EVENTOS = { ViewContent: 'ver_producto', AddToCart: 'agregar_carrito', InitiateCheckout: 'iniciar_pago', Purchase: 'compra' };
function trackMeta(eventName, data, eventId) {
  // Seguimiento propio y anónimo (Supabase): no depende del consentimiento de marketing de Meta.
  if (window.npTrack && NP_EVENTOS[eventName]) {
    window.npTrack(NP_EVENTOS[eventName], {
      producto: Array.isArray(data?.content_ids) ? data.content_ids.join(',') : null,
      valor: data?.value ?? null,
      once: eventName === 'ViewContent' || eventName === 'Purchase'
    });
  }
  if (marketingConsent !== 'granted' || typeof window.fbq !== 'function') return;
  if (eventId) window.fbq('track', eventName, data, { eventID: eventId });
  else window.fbq('track', eventName, data);
}
function getMetaCookie(name) {
  const entry = document.cookie.split('; ').find(cookie => cookie.startsWith(name + '='));
  if (!entry) return null;
  try { return decodeURIComponent(entry.slice(name.length + 1)); } catch { return null; }
}
function setMarketingConsent(accepted) {
  marketingConsent = accepted ? 'granted' : 'denied';
  try { localStorage.setItem('np-marketing-consent', marketingConsent); } catch (error) {
    console.warn('No se pudo guardar la preferencia de cookies.', error);
  }
  byId('marketing-consent').hidden = true;
  if (accepted) {
    loadMetaPixel();
    visibleProductIds.forEach(trackProductView);
  } else if (typeof window.fbq === 'function') {
    window.fbq('consent', 'revoke');
  }
}
const storedCart = read('np-nutre-pure-cart', {});
let webDiscount = read('np-web-discount', false) === true;
// Cupón canjeado en el carrito ({codigo, porcentaje}); reemplaza al 10 % web y se valida de nuevo al pagar.
let coupon = (c => c && typeof c.codigo === 'string' && Number.isInteger(c.porcentaje) ? c : null)(read('np-coupon', null));
function setCoupon(c) { coupon = c; save('np-coupon', c); }
// Al cargar (y si el pago avisa que el total cambió) se vuelve a consultar el cupón guardado: puede haber cambiado de % o estar inactivo.
function revalidateCoupon() {
  if (!coupon) return;
  const code = coupon.codigo;
  fetch('/api/prices?cupon=' + encodeURIComponent(code), { cache: 'no-store' })
    .then(r => r.json().then(d => ({ status: r.status, d })))
    .then(({ status, d }) => {
      if (!coupon || coupon.codigo !== code) return;
      if (status === 404) setCoupon(null);
      else if (status === 200 && d.codigo === code && Number.isInteger(d.porcentaje)) { if (d.porcentaje === coupon.porcentaje) return; setCoupon({ codigo: code, porcentaje: d.porcentaje }); }
      else return;
      if (typeof renderCart !== 'function') return;
      renderCart();
      // Si el pago estaba abierto, se vuelve al carrito para que vea el total nuevo antes de pagar.
      if (byId('checkout')?.open) {
        openDialog('cart');
        const note = document.createElement('p'); note.className = 'coupon-error'; note.setAttribute('role', 'alert');
        note.textContent = coupon ? 'El descuento de tu cupón cambió; revisa el nuevo total.' : 'Tu cupón ya no está activo; revisa el nuevo total.';
        byId('cart-body').prepend(note);
      }
    }).catch(() => {});
}
revalidateCoupon();
let animateDiscount = false;
let cart = Object.fromEntries(products.map(({id}) => [id, Math.min(99, Math.max(0, Math.trunc(Number(storedCart?.[id])) || 0))]));
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const SHIPPING_FEE = 2000;
const FREE_SHIPPING_UNITS = 2;
const cartUnits = () => Object.values(cart).reduce((sum, value) => sum + value, 0);
const shippingFor = units => units >= FREE_SHIPPING_UNITS ? 0 : SHIPPING_FEE;
function selectProduct(id, scroll = false) {
  if (!products.some(product => product.id === id)) return;
  document.body.dataset.product = id;
  document.querySelectorAll('[data-select-product]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.selectProduct === id)));
  if (scroll) document.getElementById(id)?.scrollIntoView({ behavior: motion.matches ? 'instant' : 'smooth', block: 'start' });
}

function trackProductView(id) {
  if (viewedProductIds.has(id)) return;
  const product = products.find(item => item.id === id);
  if (!product || !Number.isInteger(product.price)) return;
  trackMeta('ViewContent', {
    content_ids: [id],
    content_type: 'product',
    value: product.price - Math.round(product.price * .1),
    currency: 'CLP'
  }, newMetaEventId());
  if (marketingConsent === 'granted' && typeof window.fbq === 'function') viewedProductIds.add(id);
}
function photoMarkup(name, extra = '') {
  return '<img loading="lazy"' + (isBottle(name) ? ' class="bottle-image"' : '') + ' src="' + asset(name) + '" alt="' + pics[name] + '"' + extra + '>';
}
byId('products').innerHTML = products.filter(product => !product.hidden).map(product => {
  const slides = product.slides;
  const rating = product.rating
    ? `<a class="product-rating" href="#opiniones"><span aria-hidden="true">★★★★★</span> ${product.rating.value} · ${product.rating.count} opiniones en Mercado Libre</a>`
    : '<p class="product-rating is-new">Nuevo en la tienda</p>';
  return `<article class="product" id="${product.id}">
    <div class="gallery" tabindex="0" aria-label="Galería de ${product.tag}">
      ${slides.map((name, i) => `<button data-photo="${name}" class="${i === 0 ? 'product-packshot' : ''}" aria-label="${i === 0 ? 'Ver página del producto' : 'Ampliar imagen ' + (i + 1)}">${photoMarkup(name)}</button>`).join('')}
      <span class="product-badge">−10 % web</span>
    </div>
    <div class="product-body">
      <span class="tag">${product.tag} · ${product.size}</span><h3><a class="product-link" href="/producto/${product.id}">${product.title}</a></h3>${rating}
      <p class="product-pitch">${product.pitch}</p>
      <ul>${product.notes.map(note => '<li>' + note + '</li>').join('')}</ul>
      <div class="product-buy">
        <p class="product-price"><del>${money(product.price)}</del> <strong>${money(webPrice(product))}</strong></p>
        <div class="np-packs" data-packs="${product.id}" hidden></div><p class="product-gift">Incluye <b>2 libros digitales de regalo</b></p>
        <p class="views-note" data-views="${product.id}" hidden></p>
        <button class="pill buy-now" data-add="${product.id}">Comprar ahora</button>
        <p class="shipping-price shipping-columns"><span>Despacho a todo Chile <strong>${money(SHIPPING_FEE)}</strong></span><b>Envío gratis desde 2 unidades</b></p>
      </div>
      <div class="pay-methods" aria-label="Medios de pago">
        <p><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>Pago seguro</p>
        <ul class="np-pay-logos" aria-label="Medios de pago aceptados">${PAY_LOGOS.map(([file, alt]) => '<li data-khipu-logo hidden><img src="/img/pagos/' + file + '.svg" alt="' + alt + '" loading="lazy"></li>').join('')}<li data-mp-logo hidden><img src="/img/pagos/tarjetas.svg" alt="Tarjetas de crédito y débito" loading="lazy"></li><li data-mp-logo hidden><img src="/img/pagos/mercado-pago.svg" alt="Mercado Pago" loading="lazy"></li></ul>
      </div>
    </div>
  </article>`;
}).join('');

const productObserver = new IntersectionObserver(entries => entries.forEach(entry => {
  if (!entry.isIntersecting) return;
  const id = entry.target.id;
  visibleProductIds.add(id);
  trackProductView(id);
}), { threshold:.45 });
document.querySelectorAll('.product').forEach(product => {
  productObserver.observe(product);
  const gallery = product.querySelector('.gallery');
  const thumbs = [...product.querySelectorAll('[data-slide]')];
  function select(index) {
    const current = Math.min(thumbs.length - 1, Math.max(0, index));
    gallery.scrollTo({ left:current * gallery.clientWidth, behavior:motion.matches ? 'instant' : 'smooth' });
  }
  thumbs.forEach((button, i) => button.addEventListener('click', () => select(i)));
  gallery.addEventListener('scroll', () => {
    const active = Math.round(gallery.scrollLeft / gallery.clientWidth);
    thumbs.forEach((button, i) => button.setAttribute('aria-current', String(i === active)));
  }, { passive:true });
  gallery.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    select(Math.round(gallery.scrollLeft / gallery.clientWidth) + (event.key === 'ArrowRight' ? 1 : -1));
  });
});

function totals() {
  const active = products.filter(p => cart[p.id] > 0);
  const subtotal = active.reduce((amount, item) => amount + cart[item.id] * item.price, 0);
  if (isTestOrder()) return { subtotal, savings:0, shipping:0, total:subtotal, lines:{} };
  // Packs con unidades mezcladas (1 Berberina + 1 Magnesio = pack de 2): cada producto paga su parte del pack de N. Igual que lib/flow-utils.js.
  const units = active.reduce((s, p) => s + cart[p.id], 0);
  const packReady = active.every(p => Number.isInteger(activePromotions[p.id]?.[units]));
  // Si no hay pack para el total mezclado, cada producto conserva su propio pack.
  const promoOf = p => packReady ? Math.round(activePromotions[p.id][units] * cart[p.id] / units) : activePromotions[p.id]?.[cart[p.id]];
  const packUnits = p => packReady ? units : cart[p.id];
  // Los packs desde 2 unidades valen siempre el precio del admin; el 10 % (y el precio de 1 unidad) se activa con el botón.
  const packOn = p => Number.isInteger(promoOf(p)) && (packUnits(p) >= 2 || (webDiscount && !coupon));
  const regular = active.filter(p => !Number.isInteger(promoOf(p))).reduce((s, p) => s + p.price * cart[p.id], 0);
  if (coupon) {
    // Con cupón: packs desde 2 unidades y luego el % del cupón sobre el total de productos. Igual que lib/flow-utils.js.
    const after = p => packOn(p) ? promoOf(p) : p.price * cart[p.id];
    const base = active.reduce((s, p) => s + after(p), 0);
    let off = Math.round(base * coupon.porcentaje / 100);
    const savings = subtotal - base + off, lines = {};
    active.forEach((p, i) => { const cut = i === active.length - 1 ? off : Math.min(off, Math.round(after(p) * coupon.porcentaje / 100)); off -= cut; lines[p.id] = { from: p.price * cart[p.id], to: after(p) - cut }; });
    const shipping = shippingFor(cartUnits());
    return { subtotal, savings, shipping, total: subtotal - savings + shipping, lines };
  }
  const savings = (webDiscount ? Math.round(regular * .1) : 0) + active.filter(packOn).reduce((s, p) => s + p.price * cart[p.id] - promoOf(p), 0);
  // Valor de cada línea (cuadra con el total aunque el 10 % se redondee en conjunto).
  const lines = {};
  let left = Math.round(regular * .1);
  const plain = active.filter(p => !Number.isInteger(promoOf(p)));
  for (const p of active) {
    const from = p.price * cart[p.id];
    if (packOn(p)) { lines[p.id] = { from, to: promoOf(p) }; continue; }
    if (Number.isInteger(promoOf(p))) { lines[p.id] = { from, to: from }; continue; }
    const last = p === plain[plain.length - 1];
    const off = last ? left : Math.min(left, Math.round(from * .1)); left -= off;
    lines[p.id] = { from, to: webDiscount ? from - off : from };
  }
  const shipping = shippingFor(cartUnits());
  return { subtotal, savings, shipping, total:subtotal - savings + shipping, lines };
}
const offBadge = (from, to) => from > to ? '<em class="off-badge">−' + Math.round((from - to) / from * 100) + ' %</em>' : '';
const TRUCK_ICON = '<svg class="ship-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 6h11v10H2z"/><path d="M13 9h4.5l3.5 3.5V16h-8z"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/></svg>';
function breakdown(amounts, animate) {
  const num = (value, from, prefix) => '<span class="amt"' + (animate ? ' data-anim-from="' + from + '" data-anim-to="' + value + '" data-anim-prefix="' + (prefix || '') + '"' : '') + '>' + (prefix || '') + money(animate ? from : value) + '</span>';
  return '<div class="cart-breakdown">' +
    '<p class="total"><span>Subtotal</span>' + num(amounts.subtotal, amounts.subtotal) + '</p>' +
    (isTestOrder() ? '' : '<p class="total ship-row"><span>' + TRUCK_ICON + 'Envío a todo Chile</span><span>' + (amounts.shipping ? money(amounts.shipping) : '<b class="free-ship">¡Gratis!</b>') + '</span></p>') +
    (amounts.savings > 0 && !isTestOrder() ? '<p class="total discount-row"><span>' + (coupon ? 'Cupón ' + coupon.codigo + ' ' : webDiscount ? 'Descuento compra web ' : 'Descuento pack ') + offBadge(amounts.subtotal, amounts.subtotal - amounts.savings) + '</span>' + num(amounts.savings, 0, '−') + '</p>' : '') +
    '<p class="total grand"><strong>Total a pagar</strong><strong class="amt"' + (animate ? ' data-anim-from="' + (amounts.total + amounts.savings) + '" data-anim-to="' + amounts.total + '"' : '') + '>' + money(animate ? amounts.total + amounts.savings : amounts.total) + '</strong></p></div>';
}
function runDiscountAnimation(root) {
  root.querySelectorAll('[data-anim-to]').forEach(el => {
    const from = Number(el.dataset.animFrom), to = Number(el.dataset.animTo), prefix = el.dataset.animPrefix || '';
    const start = performance.now(), duration = 1100;
    el.classList.add('counting');
    const step = now => {
      const t = Math.min(1, (now - start) / duration), eased = 1 - Math.pow(1 - t, 3);
      el.textContent = prefix + money(Math.round(from + (to - from) * eased));
      if (t < 1) requestAnimationFrame(step); else { el.classList.remove('counting'); el.classList.add('counted'); }
    };
    requestAnimationFrame(step);
  });
}
const LEAD_KEY = 'np-lead';
let memoryLead = null;
function lead() { const v = memoryLead || read(LEAD_KEY, null); return v && v.email ? v : null; }
function leadForm(after) {
  byId('cart-actions').hidden = true;
  byId('cart-body').innerHTML = '<form class="np-lead" id="np-lead-form" novalidate><p class="eyebrow">AÑO NUEVO · COMPRA WEB</p><h3>Comienza este año con tu 10&nbsp;% de descuento</h3>' +
    '<p class="np-lead-sub">Déjanos tu correo para aplicar el descuento.</p>' +
    '<label>Correo electrónico<input name="email" type="email" autocomplete="email" inputmode="email" placeholder="tucorreo@email.com" required></label>' +
    '<p class="np-lead-error" role="alert" hidden></p>' +
    '<button class="pill wide" type="submit">APLICAR DESCUENTO</button>' +
    '<small>Usaremos tu correo para tu pedido y para contactarte sobre tu compra y ofertas de Nutrición Pura.</small>' +
    '<button type="button" class="back-cart" id="np-lead-back">← Volver al carrito</button></form>';
  const form = byId('np-lead-form');
  form.elements.email.focus();
  form.addEventListener('submit', event => {
    event.preventDefault();
    const email = form.elements.email.value.trim();
    const error = fieldError.email(email);
    const box = form.querySelector('.np-lead-error');
    if (error) { box.textContent = error; box.hidden = false; return; }
    memoryLead = { email };
    save(LEAD_KEY, memoryLead);
    refreshMetaAdvancedMatching();
    try { fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true, body: JSON.stringify({ lead: Object.assign({ email, pagina: location.pathname }, window.npIds ? window.npIds() : {}) }) }).catch(() => {}); } catch {}
    after();
  });
  byId('np-lead-back').addEventListener('click', () => renderCart());
}
// Canjear cupón: se valida con /api/prices?cupon= y queda guardado en este dispositivo.
document.addEventListener('submit', event => {
  const form = event.target;
  if (form.id !== 'coupon-form') return;
  event.preventDefault();
  const code = form.elements.coupon.value.trim().toUpperCase(), box = form.querySelector('.coupon-error'), btn = form.querySelector('button');
  const fail = msg => { box.textContent = msg; box.hidden = false; btn.disabled = false; btn.textContent = 'Canjear'; form.elements.coupon.focus(); };
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) { fail('Ingresa un código de cupón válido.'); return; }
  btn.disabled = true; btn.textContent = 'Revisando…'; box.hidden = true;
  fetch('/api/prices?cupon=' + encodeURIComponent(code), { cache: 'no-store' })
    .then(r => r.json().then(d => ({ ok: r.ok, d })))
    .then(({ ok, d }) => {
      if (!ok || !d.codigo || !Number.isInteger(d.porcentaje)) { fail(d.error || 'El cupón no es válido.'); return; }
      setCoupon({ codigo: d.codigo, porcentaje: d.porcentaje });
      animateDiscount = true; renderCart('#continue-checkout');
    })
    .catch(() => fail('No pudimos revisar el cupón. Inténtalo de nuevo.'));
});
function applyWebDiscount() {
  if (webDiscount) return;
  if (!lead()) { leadForm(applyWebDiscount); return; }
  webDiscount = true;
  save('np-web-discount', true);
  animateDiscount = true;
  renderCart('#continue-checkout');
}
const SALE_ICON = '<svg class="sale-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5" fill="currentColor"/><path d="M9 15l6-6"/></svg>';
const LOCK_GLOW = '<svg class="glow-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
function conditionsNote() {
  if (isTestOrder()) return '';
  return '<p class="cart-conditions">* El 10 % de descuento se aplica solo al subtotal de los productos, no al envío. Envío a todo Chile: ' + money(SHIPPING_FEE) + ', gratis desde ' + FREE_SHIPPING_UNITS + ' unidades; si no llegas al envío gratis, el envío se paga completo.</p>';
}
function shippingBar() {
  if (isTestOrder()) return '';
  const units = cartUnits(), left = FREE_SHIPPING_UNITS - units;
  const pct = Math.min(100, Math.round(units / FREE_SHIPPING_UNITS * 100));
  const msg = left > 0
    ? 'Te falta' + (left === 1 ? ' <b>1 unidad</b>' : 'n <b>' + left + ' unidades</b>') + ' para el <b>envío gratis</b>'
    : '🎉 ¡Tienes <b>envío gratis</b>!';
  return '<div class="ship-progress' + (left <= 0 ? ' done' : units === 2 ? ' mid' : ' low') + '" role="progressbar" aria-valuemin="0" aria-valuemax="' + FREE_SHIPPING_UNITS + '" aria-valuenow="' + Math.min(units, FREE_SHIPPING_UNITS) + '"><p>' + msg + '</p><div class="ship-track"><span style="width:' + pct + '%"></span></div></div>';
}
// Barra fija: con un producto en pantalla muestra ese producto y su botón compra directo; si no, lleva al catálogo.
let dockProduct = '';
const dock = document.querySelector('.duo-dock');
const dockDefault = dock && { images: dock.querySelector('.duo-dock-images').innerHTML, copy: dock.querySelector('.duo-dock-copy').innerHTML };
function renderDock() {
  if (!dock) return;
  const product = products.find(item => item.id === dockProduct);
  dock.classList.toggle('is-product', !!product);
  dock.querySelector('.duo-shipping').textContent = product && cartUnits() < FREE_SHIPPING_UNITS ? 'Envío gratis desde 2' : 'Envío gratis';
  if (!product) {
    dock.querySelector('.duo-dock-images').innerHTML = dockDefault.images;
    dock.querySelector('.duo-dock-copy').innerHTML = dockDefault.copy;
    return;
  }
  const units = cart[product.id] || 0;
  // Con el otro producto también en el carrito, el precio depende del pack mezclado: se ve en el carrito.
  const price = cartUnits() > units ? 0 : units > 1 ? activePromotions[product.id]?.[units] : activePromotions[product.id]?.[1] ?? webPrice(product);
  dock.querySelector('.duo-dock-images').innerHTML = '<img src="' + asset(product.main) + '" alt="">';
  dock.querySelector('.duo-dock-copy').innerHTML = '<strong>' + product.title + '</strong><span>' + (units > 1 ? units + ' unidades' : '1 unidad') + (price ? ' · <b>' + money(price) + '</b>' : '') + '</span>';
}
if (dock) {
  dock.querySelector('.pill').addEventListener('click', event => {
    if (!dockProduct) return;
    event.preventDefault();
    if (cart[dockProduct] > 0) openDialog('cart'); else addToCart(dockProduct);
  });
  // Cuenta como «en pantalla» la tarjeta que cruza la mitad de la ventana.
  const dockObserver = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) dockProduct = target.id;
      else if (dockProduct === target.id) dockProduct = '';
    }
    // En pantallas anchas las dos tarjetas van lado a lado y la barra no elige una.
    if (matchMedia('(min-width:900px)').matches) dockProduct = '';
    renderDock();
  }, { rootMargin: '-50% 0px -50% 0px' });
  document.querySelectorAll('#products .product').forEach(card => dockObserver.observe(card));
}
function syncPackSelection(){document.querySelectorAll('.np-pack[data-pack]').forEach(b=>{const on=String(cart[b.dataset.pack]||'')===b.dataset.quantity;b.classList.toggle('is-selected',on);b.setAttribute('aria-pressed',on)})}
function renderCart(focusControl) {
  syncPackSelection();
  renderDock();
  const count = Object.values(cart).reduce((sum, value) => sum + value, 0);
  const badge = byId('cart-count');
  badge.textContent = count;
  badge.hidden = !count;
  badge.closest("button").dataset.cartFill = !count ? "empty" : count === 1 ? "leaf" : count <= 4 ? "half" : "full";
  byId('cart-actions').hidden = !count;
  if (count) byId('cart-payment-logos').innerHTML = paymentLogos(mpEnabled);
  if (!count) {
    if (webDiscount) { webDiscount = false; save('np-web-discount', false); }
    byId('cart-body').innerHTML = '<p>Tu carrito está vacío.</p><a class="pill wide" href="#catalogo">VER CATÁLOGO</a>';
  } else {
    const amounts = totals();
    const animate = animateDiscount && (webDiscount || !!coupon);
    animateDiscount = false;
    const linePrice = item => {
      const l = amounts.lines[item.id] || { from: cart[item.id] * item.price, to: cart[item.id] * item.price };
      if (l.from === l.to) return '<span class="line-price"><span class="amt">' + money(l.from) + '</span></span>';
      return '<span class="line-price"><span class="line-old">' + offBadge(l.from, l.to) + '<s>' + money(l.from) + '</s></span><span class="amt"' + (animate ? ' data-anim-from="' + l.from + '" data-anim-to="' + l.to + '"' : '') + '>' + money(animate ? l.from : l.to) + '</span></span>';
    };
    const extra = (() => { if (webDiscount) return 0; webDiscount = true; const t = totals().savings; webDiscount = false; return t - amounts.savings; })();
    const couponBox = isTestOrder() ? '' : coupon
      ? '<div class="coupon-applied"><span>✓ Cupón <b>' + coupon.codigo + '</b> aplicado (−' + coupon.porcentaje + ' %)</span><button type="button" class="coupon-remove" id="coupon-remove">Quitar</button></div>'
      : '<form class="coupon-form" id="coupon-form" novalidate><label for="coupon-code">¿Tienes un cupón?</label><div><input id="coupon-code" name="coupon" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="30" placeholder="Código del cupón"><button type="submit">Canjear</button></div><p class="coupon-error" role="alert" hidden></p></form>';
    const discountBox = isTestOrder() || coupon || (!webDiscount && extra <= 0) ? '' : webDiscount
      ? '<p class="web-discount-applied">✓ Descuento compra web aplicado</p>'
      : '<button type="button" class="pill wide web-discount-btn" id="apply-web-discount">' + SALE_ICON + '<span>Aplicar 10% dcto.*</span></button>';
    const topActions = '';
    byId('cart-body').innerHTML = topActions + products.filter(item => cart[item.id]).map(item => `
      <div class="cart-line"><a class="cart-photo" href="/producto/${item.id}" aria-label="Ver ${item.title}">${photoMarkup(item.main)}</a><div><strong>${item.title}</strong>
      <div class="qty"><button data-qty="${item.id}" data-delta="-1" aria-label="Quitar una unidad de ${item.title}">−</button><span>${cart[item.id]}</span><button data-qty="${item.id}" data-delta="1" ${cart[item.id] >= 99 ? "disabled" : ""} aria-label="Agregar una unidad de ${item.title}">+</button></div></div><div class="line-right">${linePrice(item)}<button type="button" class="cart-remove" data-remove="${item.id}" aria-label="Eliminar ${item.title} del carrito"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg></button></div></div>`).join('') +
      crossSell() + giftSummary() + breakdown(amounts, animate) + shippingBar() + couponBox + discountBox + conditionsNote();
    if (animate) runDiscountAnimation(byId('cart-body'));
  }
  if (focusControl) (byId('cart-body').querySelector(focusControl) || byId('cart').querySelector('[data-close]')).focus();
  document.dispatchEvent(new Event('np:carrito')); // transiciones.js anima la diferencia
}
function crossSell() {
  const inCart = products.filter(item => cart[item.id] > 0).map(item => item.id);
  if (inCart.length !== 1 || !CROSS_SELL[inCart[0]]) return '';
  const pitch = CROSS_SELL[inCart[0]];
  const offer = products.find(item => item.id === pitch.offer);
  return '<div class="cross-sell"><a href="/producto/' + offer.id + '" aria-label="Ver ' + offer.title + '">' + photoMarkup(offer.main) + '</a><div><strong>' + pitch.title + '</strong><span class="cross-sell-price"><b>' + money(webDiscount ? webPrice(offer) : offer.price) + '</b></span></div>' +
    '<button class="pill" data-add="' + offer.id + '" data-cross-sell>+ Agregar</button></div>';
}
function addToCart(id) {
  const product = products.find(item => item.id === id);
  if (!product) return;
  selectProduct(id);
  changeQuantity(id, 1);
  trackMeta('AddToCart', {
    content_ids: [product.id],
    content_type: 'product',
    value: webPrice(product),
    currency: 'CLP'
  }, newMetaEventId());
  openDialog('cart');
}
function addDuoToCart() {
  const added = products.filter(item =>
    (item.id === 'berberina' || item.id === 'magnesio') && cart[item.id] < 99
  );
  for (const item of added) cart[item.id] += 1;
  save('np-nutre-pure-cart', cart);
  renderCart();
  if (added.length) trackMeta('AddToCart', {
    content_ids: added.map(item => item.id),
    content_type: 'product',
    value: added.reduce((total, item) => total + webPrice(item), 0),
    currency: 'CLP'
  }, newMetaEventId());
  openDialog('cart');
}
function changeQuantity(id, delta) {
  if (!Object.hasOwn(cart, id)) return;
  cart[id] = Math.min(99, Math.max(0, cart[id] + delta));
  save('np-nutre-pure-cart', cart);
  renderCart(byId('cart').open ? '[data-qty="' + id + '"][data-delta="' + delta + '"]' : undefined);
}
function openDialog(id) {
  const panel = byId(id);
  const current = document.querySelector('dialog[open]');
  if (current && current !== panel) current.close();
  if (!panel.open) panel.showModal();
}
const giftBooks = [
  {title:'El regreso a lo natural',file:'el-regreso-a-lo-natural',img:1},
  {title:'Nutrición Pura · Una marca para acompañarte',file:'nutricion-pura-una-marca-para-acompanarte',img:3}
];
function giftSummary() {
  return '<div class="cart-gift"><div class="gift-miniatures">' +
    giftBooks.map(book => '<img src="img/libro-' + book.img + '.webp" alt="' + book.title + '">').join('') +
    '</div><div><strong>2 libros digitales de regalo</strong><p>Colección Nutrición Pura en PDF</p><b>Incluidos · $0</b></div></div>';
}
const REGIONS = CHILE_REGIONS.map(region => region.name);
const CHECKOUT_FIELDS = {
  firstName: { label:'Nombre', autocomplete:'given-name', max:60 },
  lastName: { label:'Apellido', autocomplete:'family-name', max:60 },
  email: { label:'Correo electrónico', type:'email', autocomplete:'email', max:254, hint:'Aquí te llega el comprobante de pago.' },
  rut: { label:'RUT', max:14, placeholder:'12.345.678-5', hint:'Va en tu comprobante y en la etiqueta de envío.' },
  phone: { label:'Celular', type:'tel', autocomplete:'tel-national', max:20, placeholder:'9 1234 5678', hint:'Para coordinar la entrega.' },
  region: { label:'Región', options:REGIONS, autocomplete:'address-level1' },
  comuna: { label:'Comuna', communes:true },
  address: { label:'Calle y número', max:150, placeholder:'Empieza a escribir y elige tu dirección', hint:'Te sugerimos direcciones de Chile mientras escribes.', lookup:true },
  unit: { label:'Depto, casa u oficina', autocomplete:'address-line2', max:60, optional:true },
  notes: { label:'Indicaciones para el despacho', max:200, optional:true, textarea:true, placeholder:'Ej.: dejar en conserjería' }
};
// Mismo cálculo que normalizeRut en lib/flow-utils.js: 12.345.678-5 si el dígito verificador calza, o ''.
function formatRut(value) {
  const clean = value.replace(/[\s.\u2010-\u2015-]/g, '').toUpperCase();
  if (!/^[1-9]\d{6,7}[\dK]$/.test(clean)) return '';
  const body = clean.slice(0, -1);
  const rest = 11 - [...body].reverse().reduce((total, digit, i) => total + Number(digit) * (2 + (i % 6)), 0) % 11;
  if (clean.at(-1) !== (rest === 11 ? '0' : rest === 10 ? 'K' : String(rest))) return '';
  return body.replace(/\B(?=(\d{3})+$)/g, '.') + '-' + clean.at(-1);
}
const fieldError = {
  email: value => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) ? '' : 'Ingresa un correo válido.',
  firstName: value => /^\p{L}[\p{L}\s'.-]*$/u.test(value) ? '' : 'Ingresa tu nombre.',
  lastName: value => /^\p{L}[\p{L}\s'.-]*$/u.test(value) ? '' : 'Ingresa tu apellido.',
  rut: value => formatRut(value) ? '' : 'Ingresa un RUT válido, por ejemplo 12.345.678-5.',
  phone: value => /^9\d{8}$/.test(value.replace(/\D/g, '').replace(/^56/, '')) ? '' : 'Ingresa un celular chileno de 9 dígitos, por ejemplo 9 1234 5678.',
  region: value => REGIONS.includes(value) ? '' : 'Elige tu región.',
  comuna: (value, form) => CHILE_REGIONS.find(region => region.name === form.elements.region.value)?.communes.includes(value) ? '' : 'Elige tu comuna.',
  address: value => value.trim().length >= 4 && /\d/.test(value) ? '' : 'Ingresa la calle y el número.'
};
const rememberedKey='np-checkout-customer';
function rememberedCustomer(){
  const saved=read(rememberedKey,null);
  if(saved&&saved.consent===true&&Number.isFinite(saved.expiresAt)&&saved.expiresAt>Date.now())return saved;
  if(saved)forgetCustomer();
  return null;
}
function forgetCustomer(){try{localStorage.removeItem(rememberedKey);}catch{}}
function fieldMarkup(name) {
  const field = CHECKOUT_FIELDS[name];
  const saved = name==='email' ? (rememberedCustomer()?.email || '') : '';
  const value = String(saved).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const common = ' id="co-' + name + '" name="' + name + '"' + (field.autocomplete ? ' autocomplete="' + field.autocomplete + '"' : '') + (field.optional ? '' : ' required') + ' aria-describedby="co-' + name + '-msg"';
  let control;
  if (field.communes) control = '<select' + common + ' disabled>' + communeOptions('', '') + '</select>';
  else if (field.lookup) control = '<div class="address-lookup"><input' + common + ' type="text" autocomplete="off" maxlength="' + field.max + '" value="' + value + '" placeholder="' + field.placeholder + '" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="address-suggestions">' +
    '<ul id="address-suggestions" class="address-suggestions" role="listbox" aria-label="Direcciones sugeridas" hidden></ul></div><p id="address-status" class="address-status" role="status" aria-live="polite" hidden></p>';
  else if (field.options) control = '<select' + common + '><option value="">Elige tu región</option>' + field.options.map(option => '<option' + (option === saved ? ' selected' : '') + '>' + option + '</option>').join('') + '</select>';
  else if (field.textarea) control = '<textarea' + common + ' maxlength="' + field.max + '" rows="2"' + (field.placeholder ? ' placeholder="' + field.placeholder + '"' : '') + '>' + value + '</textarea>';
  else control = '<input' + common + ' type="' + (field.type || 'text') + '" maxlength="' + field.max + '" value="' + value + '"' + (field.placeholder ? ' placeholder="' + field.placeholder + '"' : '') + '>';
  return '<div class="field field-' + name + '"><label for="co-' + name + '">' + field.label + (field.optional ? ' <small>(opcional)</small>' : '') + '</label>' + control +
    '<p class="field-msg" id="co-' + name + '-msg">' + (field.hint || '') + '</p></div>';
}
let mpEnabled = false;
// Flow está oculto, no eliminado: solo aparece si FLOW_ENABLED=true en Vercel.
let flowEnabled = false;
// Khipu rechaza los cobros sobre el tope de la cuenta: solo se ofrece si el total cabe (o si no hay otro medio de pago).
let khipuMax = 5000;
const khipuFits = () => totals().total <= khipuMax || !(mpEnabled || flowEnabled);
const khipuForSale = () => khipuMax >= 21000 || !mpEnabled;
const showKhipuLogos = () => document.querySelectorAll('[data-khipu-logo]').forEach(logo => { logo.hidden = !khipuForSale(); });
fetch('/api/khipu/create').then(r=>r.json()).then(r=>{if(Number.isInteger(r.max))khipuMax=r.max;const logos=byId('cart-payment-logos');if(logos)logos.innerHTML=paymentLogos(mpEnabled);showKhipuLogos();}).catch(()=>{});
fetch('/api/flow/create').then(r=>r.json()).then(r=>{flowEnabled=r.enabled===true;}).catch(()=>{});
fetch('/api/mercadopago/create').then(r=>r.json()).then(r=>{mpEnabled=r.enabled===true;const logos=byId('cart-payment-logos');if(logos)logos.innerHTML=paymentLogos(mpEnabled);const option=byId('mp-option');if(option)option.hidden=!mpEnabled;document.querySelectorAll('[data-mp-logo]').forEach(logo=>{logo.hidden=!mpEnabled;});showKhipuLogos();}).catch(()=>{});
const ICON = {
  user: '<svg class="legend-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6"/></svg>',
  pin: '<svg class="legend-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  lock: '<svg class="legend-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
};
const FLOW_LOGOS = [["webpay.svg","Webpay Transbank"],["onepay.svg","Onepay Transbank"],["machbank.svg","MACHBANK de Bci"],["servipag.svg","Servipag"],["khipu.svg","Khipu"],["tarjetas.svg","Tarjetas de crédito y débito"],["transferencias.svg","Transferencia bancaria"]];
const KHIPU_LOGOS = [["khipu.svg","Khipu"],["transferencias.svg","Transferencia bancaria"]];
const paymentLogo = (file, name) => '<img src="/img/pagos/' + file + '" alt="' + name + '">';
// Las tarjetas se pagan con Mercado Pago: su logo solo aparece si está activo.
const paymentLogos = (includeMercadoPago = false) => '<ul class="np-pay-logos" aria-label="Medios de pago">' + [...(khipuForSale() ? KHIPU_LOGOS : []), ...(includeMercadoPago ? [["mercado-pago.svg","Mercado Pago"],["tarjetas.svg","Tarjetas de crédito y débito"]] : [])].map(([file, name]) => '<li>' + paymentLogo(file, name) + '</li>').join('') + '</ul>';
const securityIcon = path => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
const TRUST_BADGES = [
  ['Seguridad', securityIcon('<path d="M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10Z"/><path d="m9 12 2 2 4-4"/>')],
  ['HTTPS', ICON.lock],
  ['SSL/TLS', securityIcon('<path d="M14 3H5v18h14V8Zm0 0v5h5M8 15l3 3 5-5"/>')],
  ['Compra segura', securityIcon('<path d="M5 8h14l2 13H3L5 8Zm4 0V6a3 3 0 0 1 6 0v2m-6 7 2 2 4-4"/>')]
];
const trustBadges = () => '<ul class="np-trust-icons">' + TRUST_BADGES.map(([name, icon]) => '<li>' + icon + '<span>' + name + '</span></li>').join('') + '</ul>';
const footerSecurity = byId('np-footer-security');
if (footerSecurity) footerSecurity.innerHTML = trustBadges();

const PAY_PROVIDERS = {
  khipu: { name: 'Khipu', logo: 'khipu.svg', note: 'Transferencia desde tu banco, en el sitio seguro de Khipu.' },
  flow: { name: 'Flow', logo: 'flow.svg', note: 'Pagas en el sitio seguro de Flow; verás los medios activos.' },
  mercadopago: { name: 'Mercado Pago', logo: 'mercado-pago.svg', methods: ['Tarjeta de crédito o débito', 'Dinero en cuenta Mercado Pago', 'Cuotas sin tarjeta'], note: 'Puedes pagar con tu cuenta o como invitado.' }
};
// Con Khipu, los datos de despacho se piden después del pago (paso 4).
const SHIP_AFTER_PAY = provider => provider !== 'mercadopago';
function stepsMarkup(current, provider = 'mercadopago') {
  const steps = SHIP_AFTER_PAY(provider) ? ['Carrito', 'Medio de pago', 'Pago', 'Envío'] : ['Carrito', 'Medio de pago', 'Envío'];
  return '<ol class="np-checkout-steps" aria-label="Pasos de compra">' + steps.map((label, i) => '<li' + (i + 1 === current ? ' aria-current="step"' : '') + '>' + (i + 1) + ' · ' + label + '</li>').join('') + '</ol>';
}
// Apple Pay y Google Pay se pagan dentro de Flow (requiere FlowPay activo en la cuenta de Flow).
// Si Flow no los tiene activos, cambia esta bandera a false para ocultar los botones.
const FLOW_WALLETS = true;
function walletButtons() {
  if (!FLOW_WALLETS || !flowEnabled) return '';
  const ua = navigator.userAgent || '';
  const wallets = [];
  if (typeof window.ApplePaySession !== 'undefined') wallets.push(['Apple Pay', 'apple']);
  if (/Android/i.test(ua) || (/Chrome\//.test(ua) && !/Edg\/|OPR\//.test(ua))) wallets.push(['Google Pay', 'google']);
  if (!wallets.length) return '';
  return '<div class="pay-wallets">' + wallets.map(([name, key]) => '<button type="button" class="pay-wallet pay-wallet-' + key + '" data-provider="flow" data-wallet="' + key + '" aria-label="Pagar con ' + name + '">Pagar con ' + name + '</button>').join('') + '</div><p class="pay-hint">Eliges tu billetera en la pantalla segura de Flow.</p>';
}
function paymentChoice() {
  const cards = Object.entries(PAY_PROVIDERS).filter(([id]) => id === 'khipu' ? khipuFits() : id === 'flow' ? flowEnabled : mpEnabled).map(([id, p]) =>
    '<button type="button" class="pay-card" data-provider="' + id + '"><span class="pay-brand pay-brand-' + id + '" aria-hidden="true">' + paymentLogo(p.logo, '') + '</span>' +
    '<span class="pay-info"><strong>' + p.name + '</strong>' + (id !== 'mercadopago' ? '<span class="pay-inline-logos">' + (id === 'flow' ? FLOW_LOGOS : KHIPU_LOGOS).map(([file, name]) => paymentLogo(file, name)).join('') + '</span>' : '<span class="pay-chips">' + p.methods.map(m => '<em>' + m + '</em>').join('') + '</span>') + '<small>' + p.note + '</small></span><span class="pay-go" aria-hidden="true">→</span></button>').join('');
  return stepsMarkup(2) + '<section class="np-pay-choice" aria-labelledby="pay-choice-title"><h3 id="pay-choice-title">Elige tu medio de pago</h3>' + walletButtons() + '<div class="pay-options">' + cards + '</div><p class="pay-hint">' + (mpEnabled ? 'Después de elegir, completas tus datos.' : 'Solo te pedimos tu correo para pagar. La dirección de envío la completas después del pago.') + '</p></section>';
}
function checkoutForm(provider = 'khipu') {
  const p = PAY_PROVIDERS[provider] || PAY_PROVIDERS.khipu;
  const saved = rememberedCustomer();
  if (SHIP_AFTER_PAY(provider)) return stepsMarkup(3, provider) + '<div class="ship-top"><span>' + ICON.lock + 'Pagas con <b>' + p.name + '</b><span class="pay-brand pay-brand-' + provider + '" aria-hidden="true">' + paymentLogo(p.logo, '') + '</span></span><span class="ship-total">Total ' + money(totals().total) + '</span></div>' +
    '<form class="checkout-form" id="flow-checkout-form" novalidate><input type="hidden" name="provider" value="' + provider + '">' +
    '<div id="np-data-stage"><fieldset class="np-card"><legend>' + ICON.user + 'Tu correo</legend>' + fieldMarkup('email') + '</fieldset>' +
    '<p class="checkout-note np-ship-later">' + TRUCK_ICON + '<span>Después de pagar te pedimos la dirección de envío. Toma menos de un minuto.</span></p>' +
    '<button class="pill wide pay-glow" type="submit">' + LOCK_GLOW + '<span>PAGAR CON ' + p.name.toUpperCase() + ' →</span></button><button class="back-cart" type="button" id="ship-back">← Cambiar medio de pago</button></div>' +
    '<p class="checkout-error" id="checkout-error" role="alert" hidden></p></form>';
  return stepsMarkup(3) + '<div class="ship-top"><span>' + ICON.lock + 'Pagas con <b>' + p.name + '</b><span class="pay-brand pay-brand-' + provider + '" aria-hidden="true">' + paymentLogo(p.logo, '') + '</span></span><span class="ship-total">Total ' + money(totals().total) + '</span></div>' +
    '<form class="checkout-form" id="flow-checkout-form" novalidate><input type="hidden" name="provider" value="' + provider + '">' +
    '<div id="np-data-stage"><fieldset class="np-card"><legend>' + ICON.user + 'Datos de contacto</legend>' + fieldMarkup('email') + (saved ? '<div class="np-account"><button type="button" class="back-cart" id="np-use-saved">Usar datos guardados en este dispositivo</button><button type="button" class="back-cart" id="np-forget-saved">Olvidar datos guardados</button></div>' : '') + '<div class="field-row">' + fieldMarkup('firstName') + fieldMarkup('lastName') + '</div>' + fieldMarkup('rut') + fieldMarkup('phone') + '</fieldset>' +
    '<fieldset class="np-card"><legend>' + TRUCK_ICON + 'Datos de despacho</legend>' + fieldMarkup('address') + '<div class="field-row">' + fieldMarkup('region') + fieldMarkup('comuna') + '</div>' + fieldMarkup('unit') + fieldMarkup('notes') + '<figure id="np-map-preview" hidden><img id="np-map-img" alt="Ubicación aproximada de la dirección seleccionada" loading="lazy"><figcaption>Ubicación aproximada. Confirma la calle y el número.</figcaption></figure><a id="np-map-link" target="_blank" rel="noopener noreferrer" hidden>Ver dirección en el mapa ↗</a></fieldset>' +
    '<label class="np-remember"><input type="checkbox" name="remember"> Recordar mis datos en este dispositivo durante 30 días (opcional)</label>' +
    '<p class="checkout-note">Los libros digitales estarán disponibles al confirmar el pago.</p><button class="pill wide pay-glow" type="submit">' + LOCK_GLOW + '<span>PAGAR CON ' + p.name.toUpperCase() + ' →</span></button><button class="back-cart" type="button" id="ship-back">← Cambiar medio de pago</button></div>' +
    '<p class="checkout-error" id="checkout-error" role="alert" hidden></p></form>';
}
function shippingForm() {
  return '<form class="checkout-form np-after-pay" id="flow-checkout-form" data-mode="shipping" novalidate>' +
    '<fieldset class="np-card"><legend>' + ICON.user + '¿Quién recibe?</legend><div class="field-row">' + fieldMarkup('firstName') + fieldMarkup('lastName') + '</div>' + fieldMarkup('rut') + fieldMarkup('phone') + '</fieldset>' +
    '<fieldset class="np-card"><legend>' + TRUCK_ICON + 'Dirección de envío</legend>' + fieldMarkup('address') + '<div class="field-row">' + fieldMarkup('region') + fieldMarkup('comuna') + '</div>' + fieldMarkup('unit') + fieldMarkup('notes') + '<figure id="np-map-preview" hidden><img id="np-map-img" alt="Ubicación aproximada de la dirección seleccionada" loading="lazy"><figcaption>Ubicación aproximada. Confirma la calle y el número.</figcaption></figure><a id="np-map-link" target="_blank" rel="noopener noreferrer" hidden>Ver dirección en el mapa ↗</a></fieldset>' +
    '<label class="np-remember"><input type="checkbox" name="remember"> Recordar mis datos en este dispositivo durante 30 días (opcional)</label>' +
    '<button class="pill wide pay-glow" type="submit">' + TRUCK_ICON + '<span>GUARDAR DATOS DE ENVÍO</span></button>' +
    '<p class="checkout-error" id="checkout-error" role="alert" hidden></p></form>';
}
// Completa el formulario de envío con lo que el cliente ya dejó en este dispositivo.
// Solo si el correo del pedido coincide con el guardado, para no mostrar datos de otra persona que usó el mismo equipo.
function prefillShipping(form, orderEmail) {
  const email = String(orderEmail || '').trim().toLowerCase();
  const saved = rememberedCustomer();
  const l = lead();
  if (email && saved && saved.email.toLowerCase() === email) {
    for (const name of ['firstName','lastName','rut','phone','region','address','unit']) if (typeof saved[name] === 'string') form.elements[name].value = saved[name];
    syncCommunes(form, saved.comuna || '');
    form.elements.remember.checked = true;
  } else if (email && l?.phone && l.email.trim().toLowerCase() === email) form.elements.phone.value = l.phone;
  resetAddressState(); refreshCheckoutMap(form);
}
function useSavedCustomer(form, announce) {
  const saved = rememberedCustomer();
  const error = byId('checkout-error');
  if (!form.elements.firstName) return false;
  if (!saved || saved.email.toLowerCase() !== form.elements.email.value.trim().toLowerCase()) {
    if (announce) { error.textContent = 'Ingresa el correo asociado a los datos guardados en este dispositivo.'; error.hidden = false; form.elements.email.focus(); }
    return false;
  }
  for (const name of ['firstName','lastName','rut','phone','region','address','unit','notes']) if (typeof saved[name] === 'string') form.elements[name].value = saved[name];
  syncCommunes(form, saved.comuna || '');
  form.elements.remember.checked = true;
  resetAddressState(); refreshCheckoutMap(form); error.hidden = true;
  return true;
}
function openShipping(provider) {
  byId('ship-body').innerHTML = checkoutForm(provider);
  byId('ship-title').textContent = SHIP_AFTER_PAY(provider) ? 'Pagar tu pedido' : 'Datos de envío';
  openDialog('ship');
  const form = byId('flow-checkout-form');
  refreshCheckoutMap(form);
  if (!useSavedCustomer(form, false)) {
    const l = lead();
    if (l && !form.elements.firstName) { form.elements.email.value = l.email; form.querySelector('button[type=submit]').focus(); }
    else if (l) { form.elements.email.value = l.email; form.elements.phone.value = l.phone || ''; useSavedCustomer(form, false); form.elements.firstName.focus(); }
    else form.elements.email.focus();
  }
}
function setCheckoutStage() {}
function refreshCheckoutMap(form) {
  if(!form.elements.address)return;
  const address=form.elements.address.value.trim(), commune=form.elements.comuna.value, region=form.elements.region.value;
  const link=byId('np-map-link'); if(!link)return;
  link.hidden=!(address&&commune&&region);
  const preview=byId('np-map-preview'),img=byId('np-map-img');
  const point=typeof addressLookup!=='undefined'&&addressLookup.state;
  const valid=point&&point.status==='verified'&&point.input===address&&point.commune===commune&&point.region===region&&Number.isFinite(point.lat)&&Number.isFinite(point.lon);
  if(preview&&img){preview.hidden=!valid;if(valid){const src='/api/address/map?lat='+encodeURIComponent(point.lat)+'&lon='+encodeURIComponent(point.lon);if(img.getAttribute('src')!==src)img.src=src;}else img.removeAttribute('src');}
  if(!link.hidden)link.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([address,commune,region,'Chile'].join(', '));
}
onCheckoutHosts('change',event=>{const form=event.target.form;if(event.target.name==='rut')event.target.value=formatRut(event.target.value)||event.target.value;if(form?.id==='flow-checkout-form')refreshCheckoutMap(form);});
onCheckoutHosts('click',async event=>{
  const button=event.target.closest('button');if(!button)return;
  const form=button.form;if(form?.id!=='flow-checkout-form')return;
  if(button.id==='np-use-saved'){useSavedCustomer(form,true);return;}
  if(false){
    const saved=rememberedCustomer();
    if(!saved||saved.email.toLowerCase()!==form.elements.email.value.trim().toLowerCase()){byId('checkout-error').textContent='Ingresa el correo asociado a los datos guardados en este dispositivo.';byId('checkout-error').hidden=false;form.elements.email.focus();return;}
    for(const name of ['firstName','lastName','rut','phone','region','address','unit','notes'])if(typeof saved[name]==='string')form.elements[name].value=saved[name];
    syncCommunes(form,saved.comuna||'');form.elements.remember.checked=true;resetAddressState();refreshCheckoutMap(form);byId('checkout-error').hidden=true;return;
  }
  if(button.id==='np-forget-saved'){forgetCustomer();form.elements.remember.checked=false;for(const name of ['firstName','lastName','rut','phone','region','address','unit','notes'])form.elements[name].value='';syncCommunes(form,'');form.elements.email.value='';resetAddressState();refreshCheckoutMap(form);button.parentElement.remove();form.elements.email.focus();return;}
  if(button.id==='np-edit'){setCheckoutStage(false);byId('checkout-error').hidden=true;form.elements.email.focus();return;}
  if(button.id!=='np-continue'||button.disabled)return;
  const error=byId('checkout-error'),invalid=validateCheckout(form);
  if(invalid){error.textContent='Revisa los campos marcados para continuar.';error.hidden=false;invalid.focus();return;}
  button.disabled=true;
  try{
    const ok=await verifyAddress(form);
    if(!ok){error.textContent='Revisa tu dirección para continuar.';error.hidden=false;form.elements.address.focus();return;}
    const again=validateCheckout(form);if(again){error.textContent='Revisa los campos marcados.';error.hidden=false;again.focus();return;}
    const review=byId('np-pay-review');review.replaceChildren();
    for(const value of ['Entrega a '+form.elements.firstName.value+' '+form.elements.lastName.value,form.elements.email.value,[form.elements.address.value,form.elements.unit.value,form.elements.comuna.value,form.elements.region.value].filter(Boolean).join(', '),'Total a pagar: '+money(totals().total)]){const p=document.createElement('p');p.textContent=value;review.append(p);}
    error.hidden=true;setCheckoutStage(true);form.elements.provider[0]?.focus();
  }finally{button.disabled=false;}
});
function showFieldError(form, name, message) {
  const control = form.elements[name];
  const msg = byId('co-' + name + '-msg');
  if (!control || !msg) return;
  control.setAttribute('aria-invalid', String(Boolean(message)));
  msg.textContent = message || CHECKOUT_FIELDS[name].hint || '';
  msg.classList.toggle('is-error', Boolean(message));
}
function validateCheckout(form) {
  let first = null;
  Object.keys(fieldError).filter(name => form.elements[name]).forEach(name => {
    const message = fieldError[name](form.elements[name].value.trim(), form);
    showFieldError(form, name, message);
    if (message && !first) first = form.elements[name];
  });
  return first;
}
onCheckoutHosts('change', event => {
  if(event.target.name==='provider'){event.target.form.querySelector('button[type=submit]').textContent=event.target.value==='mercadopago'?'PAGAR CON MERCADO PAGO':'PAGAR CON KHIPU';return;}
  const form = event.target.form;
  if (!form || form.id !== 'flow-checkout-form' || !fieldError[event.target.name]) return;
  if (event.target.getAttribute('aria-invalid') !== null || event.target.value) showFieldError(form, event.target.name, fieldError[event.target.name](event.target.value.trim(), form));
});
function choosePurchaseChannel(){
  if(isTestOrder()){checkout();return;}
  const ids=products.filter(p=>cart[p.id]>0&&MERCADO_LIBRE_LINKS[p.id]);
  if(!ids.length)return;
  const was=webDiscount; if(!coupon)webDiscount=true; const deal=totals(); webDiscount=was;
  const dealOff=coupon?'−'+coupon.porcentaje+' %':'−10 %', dealName=coupon?'Cupón '+coupon.codigo:'Compra web';
  const short=p=>p.id==='magnesio'?'Magnesio':'Berberina';
  byId('cart-actions').hidden = true;
  byId('cart-body').innerHTML='<div class="np-channel"><p class="eyebrow">ELIGE DÓNDE COMPRAR</p>'+
    '<button type="button" class="np-web-choice" id="np-shop-direct"><span class="np-wordmark">NUTRICIÓN<b> PURA</b></span>'+
    '<span class="np-web-deal"><em class="off-badge big">'+dealOff+'</em><span>'+dealName+'</span></span>'+
    '<span class="np-perks np-perks-yes"><span>'+(coupon?coupon.porcentaje+' % con tu cupón':'10 % de descuento web')+'</span><span>Envío gratis desde 2 unidades</span><span>Tu carrito actual, listo para pagar</span><span>2 libros digitales de regalo</span></span>'+
    '<span class="np-web-total"><span>Pagas</span><b>'+money(deal.total)+'</b><small>Ahorras '+money(deal.savings)+'</small></span>'+
    '<span class="np-web-go pay-glow">'+LOCK_GLOW+'<span>COMPRAR ACÁ →</span></span></button>'+
    '<section class="np-marketplace" aria-labelledby="np-ml-title"><h3 id="np-ml-title">Compra en Mercado Libre</h3><img src="/img/pagos/mercado-libre.webp" alt="Mercado Libre"><ul class="np-perks np-perks-no" aria-label="Lo que no incluye"><li>Sin 10 % de descuento web</li><li>Sin envío gratis de la web</li><li>No lleva tu carrito actual: lo armas de nuevo allá</li><li>Sin los 2 libros de regalo</li></ul><button type="button" class="np-ml-choice np-ml-single" id="np-ml-buy">Comprar usando link de referido ↗</button>' +
    '<p class="np-ml-links-note">Según tu compra se abrirá ' + (ids.length > 1 ? '<b>1 link por producto (2 links en total)</b>: uno para Berberina y otro para Magnesio' : '<b>1 link</b>, el de ' + ids[0].title) + ', en una ventana nueva de Mercado Libre.</p>'+
    '<div class="np-ml-warn" id="np-ml-warn" hidden><p><b>Ojo:</b> en Mercado Libre <b>no aplica el 10% dcto.</b> ni los 2 libros de regalo, y tendrás que armar tu carrito de nuevo allá (no se puede traspasar desde acá).</p><div class="np-ml-warn-btns"><button type="button" class="pill" id="np-ml-go">Continuar</button><button type="button" class="back-cart" id="np-ml-cancel">Cancelar</button></div><p class="np-ml-fallback" id="np-ml-fallback" hidden></p></div>'+
    '<a class="np-protected" href="https://www.mercadolibre.cl/compra-protegida" target="_blank" rel="noopener noreferrer">Condiciones de Compra Protegida ↗</a></section>'+
    '<div class="np-pay-zone"><div class="np-secure">' + trustBadges() + '<p>El pago web se completa en ' + [khipuForSale() && 'Khipu', mpEnabled && 'Mercado Pago'].filter(Boolean).join(' o ') + '.</p></div>' + paymentLogos(mpEnabled) + '<p class="np-channel-note">Despacho a todo Chile</p></div>'+
    '<button type="button" class="back-cart" id="np-channel-back">← Volver al carrito</button></div>';
  byId('np-shop-direct').focus();
}
function checkout() {
  if (!Object.values(cart).some(quantity => quantity > 0)) return;
  const amounts = totals();
  byId('checkout-body').innerHTML = '<div class="checkout-welcome"><p class="eyebrow">UN MOMENTO PARA TI</p><h3>Tu bienestar empieza aquí.</h3><p>Revisa lo que elegiste y los regalos que te acompañan.</p></div><div class="checkout-items">' +
    products.filter(item => cart[item.id]).map(item => '<div class="checkout-item">' + photoMarkup(item.main) + '<div><strong>' + item.title + '</strong><small>' + cart[item.id] + ' × ' + money(item.price) + '</small></div>' + (() => { const l = amounts.lines[item.id]; return l ? '<span class="line-price"><span class="line-old">' + offBadge(l.from, l.to) + (l.to < l.from ? '<s>' + money(l.from) + '</s>' : '') + '</span><span class="amt">' + money(l.to) + '</span></span>' : ''; })() + '</div>').join('') + '</div>' +
    giftSummary() + breakdown(amounts, false) + '<p class="checkout-note">' + (isTestOrder() ? 'Pago de prueba: sin despacho.' : (amounts.shipping ? 'El total incluye el despacho de ' + money(amounts.shipping) + '.' : 'Tu despacho es gratis.')) + '</p>' +
    paymentChoice() + '<button class="back-cart" id="back-cart">← Volver al carrito</button>';
  openDialog('checkout');
}
byId('checkout-body').addEventListener('click', event => {
  const card = event.target.closest('[data-provider]');
  if (card) openShipping(card.dataset.provider);
});
byId('ship-body').addEventListener('click', event => {
  if (event.target.closest('#ship-back')) checkout();
});
byId('ship-body').addEventListener('change', event => {
  if (event.target.name === 'email') useSavedCustomer(event.target.form, false);
});
byId('consent-accept').addEventListener('click', () => setMarketingConsent(true));
byId('consent-reject').addEventListener('click', () => setMarketingConsent(false));
byId('manage-consent').addEventListener('click', () => { byId('marketing-consent').hidden = false; });
if (marketingConsent === 'granted') {
  loadMetaPixel();
} else if (marketingConsent !== 'denied') {
  byId('marketing-consent').hidden = false;
}
document.addEventListener('click', event => {
  const button = event.target.closest('button');
  const link = event.target.closest('dialog a[href^="#"]');
  if (link) link.closest('dialog').close();
  if (!button) {
    if (event.target instanceof HTMLDialogElement) {
      const rect = event.target.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) event.target.close();
    }
    return;
  }
  if (button.dataset.selectProduct) selectProduct(button.dataset.selectProduct, true);
  if ('close' in button.dataset) button.closest('dialog').close();
  if (button.dataset.open) openDialog(button.dataset.open);
  if(button.dataset.pack){const id=button.dataset.pack,q=Number(button.dataset.quantity);if(Object.hasOwn(cart,id)&&Number.isInteger(activePromotions[id]?.[q])){cart[id]=q;save('np-nutre-pure-cart',cart);renderCart();openDialog('cart');}return;}
  if (button.hasAttribute('data-add-duo')) { addDuoToCart(); return; }
  if (button.dataset.add) addToCart(button.dataset.add);
  if (button.dataset.remove) { changeQuantity(button.dataset.remove, -99); return; }
  if (button.dataset.qty) changeQuantity(button.dataset.qty, Number(button.dataset.delta));
  if (button.dataset.photo && button.classList.contains('product-packshot')) { location.href = '/producto/' + button.closest('.product').id; return; }
  if (button.dataset.photo) {
    const photo = byId('full-photo');
    photo.src = asset(button.dataset.photo);
    photo.alt = pics[button.dataset.photo];
    photo.classList.toggle('bottle-image', isBottle(button.dataset.photo));
    openDialog('photo');
  }
  if (button.id === 'apply-web-discount') applyWebDiscount();
  if (button.id === 'continue-checkout') choosePurchaseChannel();
  if (button.id === 'coupon-remove') { setCoupon(null); renderCart('#coupon-code'); }
  if (button.id === 'np-shop-direct') {if(coupon){renderCart();checkout();return;}if(!webDiscount&&!lead()){leadForm(()=>{webDiscount=true;save('np-web-discount',true);animateDiscount=false;renderCart();checkout();});return;}if(!webDiscount){webDiscount=true;save('np-web-discount',true);}renderCart();checkout();}
  if (button.id === 'np-ml-buy') {byId('np-ml-warn').hidden=false;button.hidden=true;byId('np-ml-go').focus();return;}
  if (button.id === 'np-ml-cancel') {byId('np-ml-warn').hidden=true;byId('np-ml-buy').hidden=false;return;}
  if (button.id === 'np-ml-go') {
    const urls=products.filter(p=>cart[p.id]>0&&MERCADO_LIBRE_LINKS[p.id]).map(p=>[p,mercadoLibreLink(p.id)]);
    const blocked=urls.filter(([,u])=>!(w=>{if(w)w.opener=null;return w})(window.open(u,'_blank')));
    if(blocked.length){const f=byId('np-ml-fallback');f.hidden=false;f.innerHTML='Tu navegador bloqueó una ventana. Ábrela aquí: '+blocked.map(([p,u])=>'<a href="'+u+'" target="_blank" rel="sponsored noopener">'+p.title+'</a>').join(' · ');}
    return;
  }
  if (button.id === 'np-channel-back') {renderCart();byId('continue-checkout')?.focus();}
  if (button.id === 'back-cart') openDialog('cart');
});
onCheckoutHosts('submit', async event => {
  if (event.target.id !== 'flow-checkout-form') return;
  event.preventDefault();
  if (event.target.dataset.mode === 'shipping') { submitShipping(event.target); return; }
  if (!Object.values(cart).some(quantity => quantity > 0)) return;
  const form = event.target;
  const submitButton = form.querySelector('button[type="submit"]');
  const error = byId('checkout-error');
  const invalid = validateCheckout(form);
  if (invalid) {
    error.textContent = 'Revisa los campos marcados para continuar.';
    error.hidden = false;
    setCheckoutStage(false);
    invalid.focus();
    return;
  }
  if (submitButton.disabled) return;
  submitButton.disabled = true;
  const addressOk = !form.elements.address || await verifyAddress(form);
  submitButton.disabled = false;
  if (!addressOk) {
    error.textContent = 'Revisa tu dirección para continuar.';
    error.hidden = false;
    setCheckoutStage(false);
    form.elements.address.focus();
    return;
  }
  const value = name => form.elements[name].value.trim();
  const customer = form.elements.address ? Object.fromEntries(['firstName','lastName','rut','phone','region','comuna','address','unit','notes'].map(name => [name, value(name)])) : null;
  if(!customer){}
  else if(form.elements.remember.checked && !isTestOrder()) save(rememberedKey, { ...customer, notes:'', email: value('email').toLowerCase(), consent:true, expiresAt:Date.now()+30*86400000 });
  else if(!form.elements.remember.checked) forgetCustomer();
  const eventId = newMetaEventId();
  const orderItems = products.filter(item => cart[item.id] > 0).map(item => ({ id: item.id, quantity: cart[item.id] }));
  const orderTotal = totals().total;
  trackMeta('InitiateCheckout', {
    content_ids: orderItems.map(item => item.id),
    contents: orderItems,
    content_type: 'product',
    value: orderTotal,
    currency: 'CLP'
  }, eventId);
  submitButton.disabled = true;
  const chosen = form.elements.provider.value;
  const provider = (chosen === 'mercadopago' && mpEnabled) || (chosen === 'flow' && flowEnabled) ? chosen : 'khipu';
  const providerName = PAY_PROVIDERS[provider].name.toUpperCase();
  submitButton.textContent = 'CONECTANDO CON '+providerName+'…';
  error.hidden = true;
  fetch('/api/'+provider+'/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: value('email'),
      ...(customer ? { customer } : {}),
      items: orderItems,
      expectedTotal: orderTotal,
      webDiscount: coupon ? false : webDiscount,
      ...(coupon && !isTestOrder() ? { coupon: coupon.codigo } : {}),
      marketingConsent: marketingConsent === 'granted' && !isTestOrder(),
      eventId,
      fbp: marketingConsent === 'granted' ? getMetaCookie('_fbp') : null,
      fbc: marketingConsent === 'granted' ? getMetaCookie('_fbc') : null
    })
  }).then(async response => {
    const result = await response.json();
    if (!response.ok) {
      // Cupón desactivado o cambiado: se quita y se vuelve al carrito con el total nuevo antes de reintentar.
      if (result.code === 'PRICE_CHANGED') revalidateCoupon();
      if (result.code === 'COUPON_INVALID') {
        setCoupon(null); renderCart(); openDialog('cart');
        const note = document.createElement('p'); note.className = 'coupon-error'; note.setAttribute('role', 'alert');
        note.textContent = 'Tu cupón ya no está activo; revisa el nuevo total.';
        byId('cart-body').prepend(note);
        submitButton.disabled = false; submitButton.textContent = 'PAGAR CON ' + providerName;
        return;
      }
      if (result.field) { setCheckoutStage(false); showFieldError(form, result.field, result.error); }
      throw new Error(result.error || 'No pudimos iniciar el pago.');
    }
    const checkoutUrl = new URL(result.checkoutUrl);
    if (!(provider==='flow' ? checkoutUrl.origin==='https://www.flow.cl' : provider==='khipu' ? checkoutUrl.protocol==='https:'&&/(^|\.)khipu\.com$/.test(checkoutUrl.hostname) : ['https://www.mercadopago.cl','https://www.mercadopago.com','https://mercadopago.cl','https://mercadopago.com'].includes(checkoutUrl.origin))) throw new Error('La pasarela devolvió una dirección de pago no válida.');
    window.location.assign(checkoutUrl);
  }).catch(reason => {
    error.textContent = reason.message || 'No pudimos iniciar el pago. Inténtalo nuevamente.';
    error.hidden = false;
    submitButton.disabled = false;
    submitButton.textContent = 'PAGAR CON '+providerName;
  });
});
// Acceso oculto: 5 toques seguidos al logo (en menos de 3 s) dejan el producto de prueba listo para pagar.
(function secretTestProduct(){
  let taps = 0, timer = 0;
  document.addEventListener('click', event => {
    if (!event.target.closest || !event.target.closest('a.brand')) return;
    taps += 1;
    clearTimeout(timer);
    timer = setTimeout(() => { taps = 0; }, 3000);
    if (taps < 5) return;
    taps = 0;
    event.preventDefault();
    Object.keys(cart).forEach(key => { cart[key] = key === 'prueba' ? 1 : 0; });
    save('np-nutre-pure-cart', cart);
    renderCart();
    checkout();
  });
})();
if (new URLSearchParams(window.location.search).has('prueba') || window.location.pathname === '/prueba') {
  Object.keys(cart).forEach(key => { cart[key] = key === 'prueba' ? 1 : 0; });
  save('np-nutre-pure-cart', cart);
  renderCart();
  // Espera a que cargue address-search.js, que arma los campos de región y comuna.
  window.addEventListener('DOMContentLoaded', checkout);
} else {
  if (cart.prueba) { cart.prueba = 0; save('np-nutre-pure-cart', cart); }
  renderCart();
}

const escapeName = text => String(text).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
let returnToken = '';
let returnProvider = 'khipu';
// Comprobante imprimible del pedido pagado; se abre en otra pestaña con el diálogo de impresión listo.
const receiptButton = ref => ref ? '<a class="pill wide np-receipt" target="_blank" rel="noopener" href="/comprobante#' + encodeURIComponent(ref) + '">🖨 IMPRIMIR COMPROBANTE</a>' : '';
// Pedido pagado al que le falta la dirección: si el cliente cierra la página, se le vuelve a pedir en su próxima visita.
const PENDING_SHIP_KEY = 'np-envio-pendiente';
// La referencia puede ser el token del pago o el enlace firmado del correo ("envio:<id>.<firma>").
const shipRefBody = () => returnToken.startsWith('envio:') ? { envio: returnToken.slice(6) } : { token: returnToken };
function pendingShipping() {
  const v = read(PENDING_SHIP_KEY, null);
  if (v && typeof v.token === 'string' && v.token && v.token.length <= 512 && v.expiresAt > Date.now()) return v.token;
  if (v) clearPendingShipping();
  return '';
}
// Quita del carrito guardado las unidades ya pagadas, conservando lo que se agregó después.
function reconcileCart(items) {
  for (const item of items || []) if (Object.hasOwn(cart, item.id)) cart[item.id] = Math.max(0, (cart[item.id] || 0) - (Number(item.quantity) || 0));
  save('np-nutre-pure-cart', cart); renderCart();
}
// reconciled: el carrito de este navegador ya no tiene lo pagado en este pedido. Si no se indica, se conserva el valor guardado.
// orderId: id del pedido (lo devuelve el servidor); sirve para no mezclar pedidos al abrir un correo antiguo.
function rememberPendingShipping(token, reconciled, orderId) {
  const prev = read(PENDING_SHIP_KEY, null);
  const same = prev && (prev.token === token || (orderId && prev.orderId === orderId));
  save(PENDING_SHIP_KEY, { token, expiresAt: Date.now() + 30 * 864e5, reconciled: reconciled ?? (same && prev.reconciled === true), orderId: orderId || (same ? prev.orderId : undefined) });
}
const pendingNeedsReconcile = () => Boolean(pendingShipping()) && read(PENDING_SHIP_KEY, null)?.reconciled !== true;
function clearPendingShipping() { try { localStorage.removeItem(PENDING_SHIP_KEY); } catch {} }
async function checkPaymentReturn() {
  const params = new URLSearchParams(window.location.search);
  // El cliente volvió desde Khipu sin pagar: no se creó ninguna compra y su carrito sigue igual.
  if (params.get('khipu') === 'cancel') {
    history.replaceState(null, '', window.location.pathname + window.location.hash);
    openDialog('checkout');
    byId('checkout-body').innerHTML = '<div class="checkout-note" role="status">No terminaste el pago y no se hizo ningún cobro. Tu carrito sigue guardado.</div><button class="pill wide" type="button" id="back-cart">VOLVER AL CARRITO</button>';
    return;
  }
  returnProvider = params.get('mp') === 'return' ? 'mercadopago' : 'khipu';
  returnToken = returnProvider==='mercadopago' ? (params.get('mp_token') || '') : (params.get('token') || '');
  const envio = params.get('envio');
  if (envio && envio.length <= 80) {
    returnProvider = 'khipu';
    // Si este navegador inició el pago y no volvió de la pasarela, su carrito aún tiene lo comprado.
    // Solo se ajusta el carrito si el pedido pendiente de este navegador es el mismo del correo.
    const pend = pendingShipping() ? read(PENDING_SHIP_KEY, null) : null;
    linkMatchesPending = !pend || pend.orderId === envio.split('.')[0];
    unreconciledPayment = Boolean(pend) && pend.orderId === envio.split('.')[0] && pend.reconciled !== true;
    returnToken = 'envio:' + envio;
    history.replaceState(null, '', window.location.pathname + window.location.hash);
    await openShippingLink();
    return;
  }
  if (!returnToken && params.get('khipu') !== 'return' && params.get('flow') !== 'return') {
    returnToken = pendingShipping();
    if (returnToken) await refreshPaymentStatus(true);
    return;
  }
  // Se guarda antes de verificar: si el pago tarda en confirmarse o la página se cierra, el envío se puede pedir después.
  if (returnToken && returnProvider === 'khipu') rememberPendingShipping(returnToken, false);
  openDialog('checkout');
  byId('checkout-body').innerHTML = '<p class="checkout-note" role="status">Estamos verificando tu pago…</p>';
  if (returnToken) {
    history.replaceState(null, '', window.location.pathname + window.location.hash);
    await refreshPaymentStatus();
  } else {
    byId('checkout-body').innerHTML = '<div class="checkout-error" role="alert">No recibimos el identificador de pago. Si ya pagaste, vuelve a intentarlo en unos instantes o contáctanos.</div>';
  }
}
// silent: revisión en una visita posterior; solo abre el formulario si el pedido está pagado y le falta la dirección.
// quiet: repetición automática mientras el banco confirma; no borra el mensaje que el cliente está leyendo.
let pollCount = 0, pollTimer = 0;
async function refreshPaymentStatus(silent = false, quiet = false) {
  const body = byId('checkout-body');
  clearTimeout(pollTimer);
  if (!silent && !quiet) pollCount = 0;
  if (!silent && !quiet) body.innerHTML = '<p class="checkout-note" role="status">Estamos verificando tu pago…</p>';
  try {
    const response = await fetch('/api/'+returnProvider+'/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(shipRefBody())
    });
    const result = await response.json();
    if (silent) {
      if (response.status === 404 || (response.ok && result.status !== 'pending' && !(result.status === 'paid' && result.shippingPending))) clearPendingShipping();
      if (!response.ok || result.status !== 'paid' || !result.shippingPending) return;
      // El pago se confirmó después de la primera visita: se quitan del carrito las unidades ya pagadas (se conserva lo nuevo).
      if (pendingNeedsReconcile()) reconcileCart(result.items);
      rememberPendingShipping(returnToken, true, result.orderId);
      openDialog('checkout');
      showShippingStep(body, result);
      return;
    }
    if (!response.ok) throw new Error(result.error || 'No pudimos verificar el pago.');
    if (result.status === 'paid') {
      trackMeta('Purchase', {
        content_ids: (result.items || []).map(item => item.id),
        contents: result.items || [],
        content_type: 'product',
        value: result.amount,
        currency: result.currency || 'CLP'
      }, result.eventId);
      Object.keys(cart).forEach(key => { cart[key] = 0; });
      if (returnProvider === 'khipu') rememberPendingShipping(returnToken, true, result.orderId);
      save('np-nutre-pure-cart', cart);
      renderCart();
      const gifts = '<div class="gift-delivery"><div class="gift-miniatures">' + giftBooks.map(book => '<img src="img/libro-' + book.img + '.webp" alt="' + book.title + '">').join('') + '</div><h3>Tus dos libros de regalo</h3><details class="gift-fallback" open><summary>Descarga la colección en PDF</summary>' + giftBooks.map(book => '<a href="regalos/' + book.file + '.pdf" download>' + book.title + ' ↓</a>').join('') + '</details></div>';
      if (result.shippingPending && returnProvider === 'khipu') { showShippingStep(body, result); return; }
      clearPendingShipping();
      body.innerHTML = '<div class="checkout-success"><span class="success-mark" aria-hidden="true">✓</span><p class="eyebrow">PAGO CONFIRMADO</p><h3>' + (result.firstName ? '¡Gracias, ' + escapeName(result.firstName) + '!' : 'Gracias por elegir Nutrición Pura.') + '</h3><p>Tu pago fue confirmado. Aquí puedes descargar tus dos libros de regalo.</p></div>' + receiptButton(result.receipt) + gifts + '<a class="pill wide" href="#catalogo">VOLVER AL CATÁLOGO</a>';
    } else if (result.status === 'pending') {
      if (returnProvider === 'khipu') rememberPendingShipping(returnToken, undefined, result.orderId);
      body.innerHTML = '<div class="checkout-note" role="status">' + (returnProvider === 'khipu' ? 'Estamos esperando que tu banco confirme la transferencia. Esta página se actualiza sola; si tarda, te avisaremos por correo.' : 'La pasarela todavía no confirma el pago. Tus libros estarán disponibles cuando se confirme.') + '</div><button class="pill wide" id="verify-flow-payment">VERIFICAR NUEVAMENTE</button><a class="pill wide" href="#catalogo">VOLVER AL CATÁLOGO</a>';
      // Hasta 12 reintentos cada 5 s, solo con la ventana abierta.
      if (returnProvider === 'khipu' && pollCount < 12) { pollCount += 1; pollTimer = setTimeout(() => { if (byId('checkout').open && byId('verify-flow-payment')) refreshPaymentStatus(false, true); }, 5000); }
    } else {
      if (returnProvider === 'khipu') clearPendingShipping();
      body.innerHTML = '<div class="checkout-note" role="status">El pago no fue confirmado. No se registró una compra pagada.</div><a class="pill wide" href="#catalogo">VOLVER AL CATÁLOGO</a>';
    }
  } catch (error) {
    body.innerHTML = '<div class="checkout-error" role="alert"></div><button class="pill wide" id="verify-flow-payment">INTENTAR VERIFICAR DE NUEVO</button>';
    body.querySelector('[role="alert"]').textContent = error.message || 'No pudimos verificar el pago.';
  }
}
byId('checkout-body').addEventListener('click', event => {
  if (event.target.id === 'verify-flow-payment') refreshPaymentStatus();
});
let shippingEmail = '';
function showShippingStep(body, result, remember = true) {
  shippingEmail = String(result.email || '').trim().toLowerCase();
  if (remember) rememberPendingShipping(returnToken, undefined, result.orderId);
  byId('checkout-title').textContent = 'Datos de envío';
  body.innerHTML = stepsMarkup(4, 'khipu') + '<div class="checkout-success"><span class="success-mark" aria-hidden="true">✓</span><p class="eyebrow">PAGO CONFIRMADO</p><h3>¡Gracias por tu compra!</h3><p><strong>Último paso:</strong> dinos dónde enviamos tu pedido.</p></div>' + shippingForm();
  const form = byId('flow-checkout-form');
  prefillShipping(form, result.email);
  (form.elements.firstName.value ? form.elements.address : form.elements.firstName).focus();
}
// Abierto desde el correo "Falta tu dirección de envío".
let unreconciledPayment = false, linkMatchesPending = true;
async function openShippingLink() {
  const body = byId('checkout-body');
  openDialog('checkout');
  byId('checkout-title').textContent = 'Datos de envío';
  body.innerHTML = '<p class="checkout-note" role="status">Abriendo tu pedido…</p>';
  try {
    const response = await fetch('/api/khipu/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(shipRefBody()) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'No pudimos abrir tu pedido.');
    if (result.status === 'paid' && unreconciledPayment) { reconcileCart(result.items); unreconciledPayment = false; }
    if (result.status === 'paid' && linkMatchesPending) rememberPendingShipping(returnToken, true, result.orderId);
    if (result.status === 'paid' && result.shippingPending) { showShippingStep(body, result, linkMatchesPending); return; }
    if (linkMatchesPending) clearPendingShipping();
    body.innerHTML = result.status === 'paid'
      ? '<div class="checkout-success"><span class="success-mark" aria-hidden="true">✓</span><p class="eyebrow">ENVÍO REGISTRADO</p><h3>Ya tenemos tus datos de envío.</h3><p>Si necesitas cambiar algo, escríbenos por WhatsApp.</p></div>' + receiptButton(result.receipt) + '<a class="pill wide" href="#catalogo">VOLVER AL CATÁLOGO</a>'
      : '<div class="checkout-note" role="status">Este pedido no tiene un pago confirmado.</div><a class="pill wide" href="#catalogo">VOLVER AL CATÁLOGO</a>';
  } catch (error) {
    body.innerHTML = '<div class="checkout-error" role="alert"></div><a class="pill wide" href="#catalogo">VOLVER AL CATÁLOGO</a>';
    body.querySelector('[role="alert"]').textContent = error.message;
  }
}
async function submitShipping(form) {
  const error = byId('checkout-error');
  const button = form.querySelector('button[type="submit"]');
  if (button.disabled) return;
  const invalid = validateCheckout(form);
  if (invalid) { error.textContent = 'Revisa los campos marcados para continuar.'; error.hidden = false; invalid.focus(); return; }
  button.disabled = true;
  const label = button.querySelector('span');
  try {
    if (!await verifyAddress(form)) { error.textContent = 'Revisa tu dirección para continuar.'; error.hidden = false; form.elements.address.focus(); return; }
    const value = name => form.elements[name].value.trim();
    const customer = Object.fromEntries(['firstName','lastName','rut','phone','region','comuna','address','unit','notes'].map(name => [name, value(name)]));
    label.textContent = 'GUARDANDO…'; error.hidden = true;
    const response = await fetch('/api/khipu/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...shipRefBody(), customer }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { if (result.field) showFieldError(form, result.field, result.error); throw new Error(result.error || 'No pudimos guardar tus datos de envío.'); }
    if (form.elements.remember.checked && shippingEmail) save(rememberedKey, { ...customer, notes: '', email: shippingEmail, consent: true, expiresAt: Date.now() + 30 * 864e5 });
    else forgetCustomer();
    if (linkMatchesPending) clearPendingShipping();
    const body = byId('checkout-body');
    body.innerHTML = '<div class="checkout-success"><span class="success-mark" aria-hidden="true">✓</span><p class="eyebrow">ENVÍO REGISTRADO</p><h3>¡Listo, ' + escapeName(customer.firstName) + '!</h3><p>Enviaremos tu pedido a:</p><p class="np-ship-summary"></p></div>';
    body.querySelector('.np-ship-summary').textContent = [customer.address, customer.unit, customer.comuna, customer.region].filter(Boolean).join(', ');
    body.insertAdjacentHTML('beforeend', receiptButton(result.receipt) + '<div class="gift-delivery"><div class="gift-miniatures">' + giftBooks.map(book => '<img src="img/libro-' + book.img + '.webp" alt="' + book.title + '">').join('') + '</div><h3>Tus dos libros de regalo</h3><details class="gift-fallback" open><summary>Descarga la colección en PDF</summary>' + giftBooks.map(book => '<a href="regalos/' + book.file + '.pdf" download>' + book.title + ' ↓</a>').join('') + '</details></div><a class="pill wide" href="#catalogo">VOLVER AL CATÁLOGO</a>');
  } catch (reason) {
    error.textContent = reason.message || 'No pudimos guardar tus datos de envío.'; error.hidden = false;
  } finally {
    button.disabled = false;
    if (label.isConnected) label.textContent = 'GUARDAR DATOS DE ENVÍO';
  }
}
checkPaymentReturn();

const observer = new IntersectionObserver(entries => entries.forEach(entry => {
  if (!entry.isIntersecting) return;
  observer.unobserve(entry.target);
  const number = Number(entry.target.dataset.count);
  const suffix = entry.target.dataset.suffix || '';
  const prefix = entry.target.dataset.prefix || '';
  const duration = Number(entry.target.dataset.duration) || 2200;
  const start = performance.now();
  function animate(now) {
    const progress = motion.matches ? 1 : Math.min((now - start) / duration, 1);
    entry.target.textContent = prefix + new Intl.NumberFormat('es-CL').format(Math.round(number * (1 - (1 - progress) ** 2))) + suffix;
    if (progress < 1) requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
}), { threshold:.7 });
document.querySelectorAll('[data-count]').forEach(element => observer.observe(element));

window.addEventListener('DOMContentLoaded', () => {
  const request = new URL(location.href);
  if (request.searchParams.get('comprar') !== 'duo') return;
  request.searchParams.delete('comprar');
  history.replaceState(null, '', request.pathname + request.search + request.hash);
  addDuoToCart();
});
window.addEventListener('DOMContentLoaded',()=>{const requested=new URLSearchParams(location.search).get('producto');if(['berberina','magnesio'].includes(requested)){const buy=new URLSearchParams(location.search).get('comprar')==='1';selectProduct(requested,!buy);trackProductView(requested);if(buy){history.replaceState(null,'',location.pathname+'?producto='+requested+location.hash);addToCart(requested);}}});

function applyStorePrices(prices,promotions={}){activePromotions=promotions;for(const p of products){if(p.id==='prueba')continue;const n=prices[p.id];if(!Number.isInteger(n)||n<1000||n>1000000)throw Error("Precio inválido");p.price=n;const box=byId(p.id)?.querySelector('.product-price');if(box){box.classList.remove('price-counting');box.querySelector('del').textContent=money(n);box.querySelector('strong').textContent=money(webPrice(p));}}renderPackOffers();renderCart();}
fetch('/api/prices',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Precios no disponibles');return r.json()}).then(d=>{applyStorePrices(d.prices,d.promotions);const viewed=new URLSearchParams(location.search).get('producto');if(['berberina','magnesio'].includes(viewed))trackProductView(viewed);const q=Number(new URLSearchParams(location.search).get("pack"));const id=new URLSearchParams(location.search).get("producto");if(Object.hasOwn(cart,id)&&Number.isInteger(activePromotions[id]?.[q])){cart[id]=q;save("np-nutre-pure-cart",cart);renderCart();openDialog("cart");}}).catch(()=>{});

// Muestra OFERTA desde dos unidades mientras el pack ahorre frente a comprar unidades por separado.
document.querySelectorAll('[data-promo-until]').forEach(el=>{if(Date.now()>=Date.parse(el.dataset.promoUntil))el.hidden=true});
// Pack que se destaca como «Más comprado» (pedido de Fader, 29 dic 2026). Igual en live-prices.js.
const TOP_PACK='2';
function renderPackOffers(){document.querySelectorAll('[data-packs]').forEach(box=>{const id=box.dataset.packs,p=products.find(p=>p.id===id),packs=Object.entries(activePromotions[id]||{}).sort((a,b)=>Number(a[0])-Number(b[0]));box.hidden=!packs.length;if(!packs.length){box.replaceChildren();return}const best=packs.reduce((a,b)=>b[1]/b[0]<a[1]/a[0]?b:a)[0];const current=String(cart[id]||'');const VISIBLE=4;const items=packs.map(([q,n],i)=>{const reference=Number(q)===1?p.price:(activePromotions[id]?.[1]??webPrice(p));const offerPercent=Math.max(0,Math.round((1-n/(reference*q))*100));const top=q===TOP_PACK;const flags=(q===best&&packs.length>1?'<em class="np-pack-flag">MEJOR PRECIO</em>':Number(q)>=2?'<em class="np-pack-flag soft">ENVÍO GRATIS</em>':'');return '<button type="button" data-pack="'+id+'" data-quantity="'+q+'" class="np-pack'+(q===current?' is-selected':'')+(q===best?' is-best':'')+(top?' is-top':'')+(i>=VISIBLE?' is-extra':'')+'" style="--i:'+i+'" aria-pressed="'+(q===current)+'">'+(top?'<em class="np-pack-top">Más comprado</em>':'')+'<span class="np-pack-main"><b>'+q+' <span>'+(q==='1'?'unidad':'unidades')+'</span></b>'+(offerPercent>0?'<em class="np-pack-tag"><span class="np-pack-tag-word">OFERTA </span>−'+offerPercent+'%</em>':'')+'</span><span class="np-pack-price"><b>'+money(n)+'</b><small>'+money(Math.round(n/q))+' c/u</small></span>'+flags+'</button>'}).join('');const more=packs.length>VISIBLE?'<button type="button" class="np-pack-more" aria-expanded="false">Ver packs de '+packs[VISIBLE][0]+' a '+packs[packs.length-1][0]+' unidades <span aria-hidden="true">↓</span></button>':'';box.innerHTML='<h4>Compra más, paga menos por unidad</h4>'+'<div class="np-pack-list">'+items+'</div>'+more;box.classList.toggle('is-open',packs.slice(VISIBLE).some(([q])=>q===current));const btn=box.querySelector('.np-pack-more');if(btn){const sync=()=>{const open=box.classList.contains('is-open');btn.setAttribute('aria-expanded',open);btn.firstChild.textContent=open?'Ver menos packs ':'Ver packs de '+packs[VISIBLE][0]+' a '+packs[packs.length-1][0]+' unidades ';};sync();btn.addEventListener('click',()=>{box.classList.toggle('is-open');sync()})}});}

// Contador real: personas distintas que vieron el producto en las últimas 24 h (solo si son 5 o más).
fetch('/api/track?vistas=1').then(r => r.ok ? r.json() : {}).then(v => {
  document.querySelectorAll('[data-views]').forEach(el => {
    const n = Number(v[el.dataset.views]);
    if (n >= 5) { el.textContent = '👀 ' + n + ' personas vieron este producto hoy'; el.hidden = false; }
  });
}).catch(() => {});
// Popup de bienvenida con 10 %: se abre en cada visita al inicio (pedido del 8 dic 2026), sin límite de frecuencia.
(function(){
  const box=byId('discount'),form=byId('wp-form');
  if(!box||!form)return;
  const done=()=>{byId('wp-form-box').hidden=true;byId('wp-done').hidden=false;};
  if(lead())done();
  form.addEventListener('submit',e=>{
    e.preventDefault();
    const email=form.elements.email.value.trim();
    const error=fieldError.email(email);
    const err=form.querySelector('.wp-err');
    if(error){err.textContent=error;err.hidden=false;return;}
    err.hidden=true;
    memoryLead={email};save(LEAD_KEY,memoryLead);refreshMetaAdvancedMatching();
    try{fetch('/api/track',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,body:JSON.stringify({lead:Object.assign({email,pagina:location.pathname,origen:'popup'},window.npIds?window.npIds():{})})}).catch(()=>{});}catch{}
    const finish=()=>{done();window.npPremio?.();};
    if(window.npLlenar)window.npLlenar(form.querySelector('button'),finish);else finish(); // efectos.js
  });
  const params=new URLSearchParams(location.search);
  if(params.has('carrito')){history.replaceState(null,'',location.pathname+location.hash);openDialog('cart');return;}
  if(['envio','token','mp_token','pack'].some(k=>params.has(k)))return;
  setTimeout(()=>{if(!document.querySelector('dialog[open]'))openDialog('discount');},900);
})();
