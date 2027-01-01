/* Transiciones de la tienda (inicio y fichas), pedidas por Fader el 1 ene 2027.
   Modo oscuro con barrido, odómetro, texto que se descifra, tarjeta que se levanta, abanico de fotos,
   avisos apilados, deslizar para eliminar, check que se dibuja, opiniones con profundidad y borrado que se pliega.
   El carrito se actualiza siempre primero (app.js) y aquí solo se anima el resultado: una animación
   nunca cambia ni retrasa una compra. Con «Reducir movimiento» todo queda quieto y funciona igual. */
(() => {
  'use strict';
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const byId = id => document.getElementById(id);
  const make = (tag, className, html) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (html) node.innerHTML = html;
    return node;
  };

  /* 1. Modo oscuro: el color nuevo se abre como un círculo desde el botón. theme.js lo repone al cargar. */
  const header = document.querySelector('body > header');
  if (header) {
    const toggle = make('button', 'icon tr-modo',
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">' +
      '<path class="tr-luna" d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z" stroke-linejoin="round"/>' +
      '<g class="tr-sol"><circle cx="12" cy="12" r="4"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400"/></g></svg>');
    toggle.type = 'button';
    const label = () => {
      const dark = root.classList.contains('np-oscuro');
      toggle.setAttribute('aria-pressed', dark);
      toggle.setAttribute('aria-label', dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
    };
    toggle.addEventListener('click', () => {
      const change = () => {
        const dark = root.classList.toggle('np-oscuro');
        try { if (dark) localStorage.setItem('np-oscuro', '1'); else localStorage.removeItem('np-oscuro'); } catch {}
        label();
      };
      if (!document.startViewTransition || reduced.matches) { change(); return; }
      const box = toggle.getBoundingClientRect();
      const x = box.left + box.width / 2, y = box.top + box.height / 2;
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      root.classList.add('tr-barrido');
      const transition = document.startViewTransition(change);
      transition.ready.then(() => root.animate(
        { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'] },
        { duration: 620, easing: 'cubic-bezier(.45,0,.2,1)', pseudoElement: '::view-transition-new(root)' }
      )).catch(() => {});
      transition.finished.finally(() => root.classList.remove('tr-barrido'));
    });
    label();
    header.append(toggle);
  }

  /* 2. Odómetro: las cifras ruedan por encima del texto real, que no se mueve ni cambia de ancho. */
  function odometer(el, before, after) {
    if (reduced.matches || before === after || !/\d/.test(after)) return;
    const old = before.replace(/\D/g, '').padStart(after.replace(/\D/g, '').length, '0').slice(-after.replace(/\D/g, '').length);
    const text = make('span', 'tr-odo-texto'), wheel = make('span', 'tr-odo');
    text.textContent = after;
    wheel.setAttribute('aria-hidden', 'true');
    let n = 0;
    for (const char of after) {
      if (!/\d/.test(char)) { const fixed = make('span'); fixed.textContent = char; wheel.append(fixed); continue; }
      const column = make('span', 'tr-odo-c', '<i>0</i><i>1</i><i>2</i><i>3</i><i>4</i><i>5</i><i>6</i><i>7</i><i>8</i><i>9</i>');
      column.style.setProperty('--de', -old[n]);
      column.style.setProperty('--a', -char);
      column.style.setProperty('--espera', n * 45 + 'ms');
      const slot = make('span', 'tr-odo-v'); slot.append(column); wheel.append(slot);
      n++;
    }
    el.classList.add('tr-rodando');
    el.replaceChildren(text, wheel);
    setTimeout(() => {
      if (wheel.parentNode !== el) return;
      el.textContent = after;
      el.classList.remove('tr-rodando');
    }, 640 + n * 45);
  }
  window.npOdometro = odometer;

  /* 3. Texto que se descifra: una sola vez, al entrar el título en pantalla. Cada palabra conserva su ancho. */
  const LETTERS = 'ABCDEFGHJKLMNPRSTUVXYZ';
  function decode(title) {
    const original = Array.from(title.childNodes), words = [];
    const copy = title.cloneNode(true);
    const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) if (walker.currentNode.textContent.trim() && !walker.currentNode.parentElement.closest('em,svg')) texts.push(walker.currentNode);
    if (!texts.length || !original.length) return;
    title.setAttribute('aria-label', title.textContent.trim());
    for (const node of texts) {
      const fragment = document.createDocumentFragment();
      for (const piece of node.textContent.split(/(\s+)/)) {
        if (!piece.trim()) { fragment.append(piece); continue; }
        const word = make('span', 'tr-palabra'); word.textContent = piece; fragment.append(word); words.push([word, piece]);
      }
      node.replaceWith(fragment);
    }
    const widths = words.map(([word]) => word.getBoundingClientRect().width);
    words.forEach(([word], i) => { word.style.width = widths[i] + 'px'; });
    const total = words.reduce((sum, [, piece]) => sum + piece.length, 0), start = performance.now();
    let last = 0;
    const draw = now => {
      const progress = Math.min(1, (now - start) / 850);
      if (now - last > 45 || progress === 1) {
        last = now;
        let seen = 0;
        for (const [word, piece] of words) {
          let out = '';
          for (const char of piece) out += seen++ < progress * total || !/[\p{L}\d]/u.test(char) ? char : LETTERS[Math.random() * LETTERS.length | 0];
          word.textContent = out;
        }
      }
      if (progress < 1) { requestAnimationFrame(draw); return; }
      title.replaceChildren(...copy.childNodes);
      title.removeAttribute('aria-label');
    };
    requestAnimationFrame(draw);
  }
  if ('IntersectionObserver' in window && !reduced.matches) {
    const titles = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      titles.unobserve(target);
      decode(target);
    }), { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.nb-reviews h2,.duo-wellbeing h2,.component-orbits h2,.nb-packs > h2,.nb-books h2,.nb-faq h2,.ficha-reviews h2,.detail-plan > h2').forEach(title => titles.observe(title));
  }

  /* 4, 5 y 9. Opiniones: abanico de fotos reales, tarjeta que se levanta al tomarla y carrusel con profundidad. */
  document.querySelectorAll('.mlr-list').forEach(list => {
    const photos = ['b1', 'a1', 'b2', 'a2', 'a3'];
    const fan = make('div', 'tr-abanico', photos.map((name, i) => '<button type="button" style="--i:' + (i - 2) + '" aria-label="Ampliar foto ' + (i + 1) + ' de un comprador"><img src="/img/opiniones/' + name + '.webp" alt="" width="62" height="62" decoding="async"></button>').join('') + '<span>Fotos de compradores</span>');
    list.before(fan);
    fan.addEventListener('click', event => {
      const photo = event.target.closest('button'), dialog = byId('photo'), full = byId('full-photo');
      if (!photo || !dialog || !full) return;
      full.src = photo.firstElementChild.src; full.alt = 'Foto subida por un comprador'; full.className = '';
      dialog.showModal();
    });
    if (!('IntersectionObserver' in window) || reduced.matches) fan.classList.add('abierto');
    else new IntersectionObserver((entries, observer) => {
      if (entries[0].isIntersecting) { fan.classList.add('abierto'); observer.disconnect(); }
    }, { threshold: .9 }).observe(fan);

    const cards = Array.from(list.children);
    let frame = 0;
    const depth = () => {
      frame = 0;
      if (reduced.matches) { cards.forEach(card => { card.style.transform = card.style.opacity = ''; }); return; }
      const step = cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : 1;
      const end = list.scrollWidth - list.clientWidth;
      // Al llegar al final la última tarjeta no alcanza el borde izquierdo: se adelanta el foco para que nunca quede hundida.
      const reach = end > 0 ? (cards.length - 1) * step * Math.min(1, list.scrollLeft / end) : 0;
      const focus = Math.max(list.scrollLeft, list.scrollLeft + (reach - list.scrollLeft) * Math.max(0, 1 - (end - list.scrollLeft) / step));
      cards.forEach((card, i) => {
        const d = Math.max(-1, Math.min(2, (i * step - focus) / step));
        const far = Math.abs(d);
        card.style.transform = far < .01 ? '' : 'perspective(900px) translateX(' + (-d * 9) + 'px) rotateY(' + (-d * 11) + 'deg) scale(' + (1 - far * .07) + ')';
        card.style.opacity = far < .01 ? '' : 1 - far * .2;
      });
    };
    list.addEventListener('scroll', () => { frame ||= requestAnimationFrame(depth); }, { passive: true });
    addEventListener('resize', () => { frame ||= requestAnimationFrame(depth); });
    reduced.addEventListener('change', depth);
    list.classList.add('tr-profundo');
    depth();

    let held = null, startX = 0, startLeft = 0, dragged = false;
    const drop = () => { held?.classList.remove('tr-levantada'); list.classList.remove('tr-arrastrando'); held = null; };
    const lift = event => { drop(); held = event.target.closest('.mlr-list > li'); held?.classList.add('tr-levantada'); };
    list.addEventListener('touchstart', lift, { passive: true });
    list.addEventListener('touchend', drop); list.addEventListener('touchcancel', drop);
    list.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'mouse' || event.button) return;
      lift(event); dragged = false; startX = event.clientX; startLeft = list.scrollLeft;
    });
    addEventListener('pointermove', event => {
      if (!held || event.pointerType !== 'mouse') return;
      if (Math.abs(event.clientX - startX) > 4) { dragged = true; list.classList.add('tr-arrastrando'); }
      list.scrollLeft = startLeft - (event.clientX - startX);
    });
    addEventListener('pointerup', event => { if (event.pointerType === 'mouse') drop(); });
    // Soltar el arrastre encima de un enlace no debe abrirlo ni contarse como clic (track.js escucha en document: aquí va en window, que recibe antes).
    addEventListener('click', event => { if (dragged && list.contains(event.target)) { event.preventDefault(); event.stopPropagation(); } dragged = false; }, true);
    list.addEventListener('dragstart', event => event.preventDefault());
  });

  /* 8. Check que se dibuja: cambia el «✓» escrito por un trazo. Si algo falla, queda el «✓» de siempre. */
  const CHECK = '<svg class="tr-check" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.500" pathLength="1"/><path d="m7 12.500 3.500 3.500 6.500-7.500" pathLength="1"/></svg>';
  let celebrate = false;
  function drawChecks(scope) {
    scope.querySelectorAll('.success-mark,.wp-ok,.coupon-applied > span,.web-discount-applied').forEach(el => {
      const first = el.firstChild;
      if (!first || first.nodeType !== 3 || !first.textContent.startsWith('✓')) return;
      first.textContent = first.textContent.slice(1).trimStart();
      el.insertAdjacentHTML('afterbegin', CHECK);
      // En el carrito se vuelve a pintar todo con cada cambio: solo se dibuja cuando el descuento es nuevo.
      if (el.closest('#cart') && !celebrate) el.classList.add('tr-quieto');
    });
  }
  const watched = ['checkout-body', 'ship-body'].map(byId).filter(Boolean);
  const checks = new MutationObserver(() => watched.forEach(drawChecks));
  watched.forEach(host => { drawChecks(host); checks.observe(host, { childList: true, subtree: true }); });
  if (byId('wp-done')) drawChecks(byId('wp-done'));

  /* De aquí en adelante, solo el inicio: el carrito no existe en las fichas. */
  const panel = byId('cart'), body = byId('cart-body');
  if (!panel || !body || typeof renderCart !== 'function') return;

  /* 6. Avisos apilados. Dentro del carrito cuando está abierto (un diálogo tapa todo lo demás). */
  const stack = make('div', 'tr-avisos');
  stack.setAttribute('role', 'status');
  const place = () => {
    if (panel.open) { if (stack.parentNode !== panel) panel.insertBefore(stack, byId('cart-actions')); }
    else if (stack.parentNode !== document.body) document.body.append(stack);
  };
  const arrange = () => Array.from(stack.children).filter(item => !item.classList.contains('sale')).reverse()
    .forEach((item, i) => { item.style.setProperty('--n', i); item.classList.toggle('oculto', i > 2); });
  function dismiss(item) {
    if (item.classList.contains('sale')) return;
    item.classList.add('sale'); item.inert = true; arrange();
    setTimeout(() => item.remove(), reduced.matches ? 0 : 260);
  }
  function toast(text, undo) {
    place();
    const item = make('div', 'tr-aviso', undo ? '' : CHECK), copy = make('span');
    copy.textContent = text; item.append(copy);
    if (undo) {
      const button = make('button'); button.type = 'button'; button.textContent = 'Deshacer';
      button.addEventListener('click', () => { dismiss(item); undo(); });
      item.append(button);
    }
    stack.append(item); arrange();
    setTimeout(() => dismiss(item), undo ? 6500 : 3200);
    return item;
  }
  panel.addEventListener('close', place);

  /* 2, 7 y 10. Cambios del carrito: se compara con lo que había y se anima solo la diferencia. */
  const figures = () => {
    const found = new Map();
    body.querySelectorAll('.cart-line').forEach(line => {
      const id = line.querySelector('[data-remove]').dataset.remove;
      found.set(id + ':precio', line.querySelector('.line-price .amt'));
      found.set(id + ':cantidad', line.querySelector('.qty span'));
    });
    body.querySelectorAll('.cart-breakdown .amt').forEach(el => found.set(el.closest('p').className, el));
    found.set('contador', byId('cart-count'));
    return found;
  };
  const snapshot = () => ({
    units: { ...cart }, total: Object.values(cart).reduce((sum, n) => sum + n, 0), web: webDiscount, coupon: coupon?.codigo || '',
    lines: new Map(Array.from(body.querySelectorAll('.cart-line'), line => [line.querySelector('[data-remove]').dataset.remove, line])),
    texts: new Map(Array.from(figures(), ([key, el]) => [key, el.dataset.animTo ? '' : el.textContent]))
  });
  const nameOf = id => products.find(product => product.id === id)?.title || 'Producto';
  let last = snapshot();
  const undoable = new Map();

  function collapse(line, id) {
    if (reduced.matches || !panel.open || !line) return;
    const order = products.map(product => product.id);
    const next = Array.from(body.querySelectorAll('.cart-line')).find(other => order.indexOf(other.querySelector('[data-remove]').dataset.remove) > order.indexOf(id));
    const previous = Array.from(body.querySelectorAll('.cart-line')).pop();
    line.inert = true; line.setAttribute('aria-hidden', 'true'); line.classList.add('tr-plegando');
    line.querySelectorAll('[data-remove],[data-qty]').forEach(button => { button.disabled = true; });
    if (next) next.before(line); else if (previous) previous.after(line); else body.prepend(line);
    const style = getComputedStyle(line), height = line.offsetHeight;
    const shift = new DOMMatrixReadOnly(style.transform).m41;
    line.classList.remove('cart-line'); line.classList.add('tr-linea-ida');
    line.animate([
      { height: height + 'px', paddingTop: style.paddingTop, paddingBottom: style.paddingBottom, opacity: 1, transform: 'translateX(' + shift + 'px)' },
      { height: height + 'px', paddingTop: style.paddingTop, paddingBottom: style.paddingBottom, opacity: 0, transform: 'translateX(-70%)', offset: .45 },
      { height: 0, paddingTop: 0, paddingBottom: 0, opacity: 0, transform: 'translateX(-70%)' }
    ], { duration: 420, easing: 'cubic-bezier(.4,0,.2,1)' }).finished.finally(() => line.remove());
  }

  document.addEventListener('np:carrito', () => {
    const now = snapshot();
    celebrate = now.coupon !== last.coupon || (now.web && !last.web);
    drawChecks(body);
    if (panel.open) figures().forEach((el, key) => {
      const before = last.texts.get(key);
      if (before && !el.dataset.animTo) odometer(el, before, el.textContent);
    });
    body.querySelectorAll('.cart-line').forEach(addSwipeButton);
    const messages = [];
    for (const id of Object.keys(now.units)) {
      const was = last.units[id] || 0, is = now.units[id];
      if (was && !is) {
        collapse(last.lines.get(id), id);
        const web = last.web;
        messages.push(() => undoable.set(id, toast(nameOf(id) + ' eliminado', () => {
          if (web && !webDiscount) { webDiscount = true; save('np-web-discount', true); }
          if (was > cart[id]) changeQuantity(id, was - cart[id]);
        })));
      }
      if (!was && is) {
        // Si volvió al carrito, el «Deshacer» anterior ya no corresponde.
        if (undoable.has(id)) { dismiss(undoable.get(id)); undoable.delete(id); }
        messages.push(() => toast(nameOf(id) + ' en tu carrito'));
      }
    }
    if (last.total < FREE_SHIPPING_UNITS && now.total >= FREE_SHIPPING_UNITS && !isTestOrder()) messages.push(() => toast('Envío gratis activado'));
    if (now.coupon && now.coupon !== last.coupon) messages.push(() => toast('Cupón ' + now.coupon + ' aplicado'));
    last = now;
    // Un momento después: quien agrega un producto abre el carrito recién al terminar de pintarlo.
    messages.forEach((show, i) => setTimeout(show, 80 + i * 420));
  });

  /* 7. Deslizar una línea hacia la izquierda para eliminarla. El basurero sigue siendo la forma visible. */
  function addSwipeButton(line) {
    if (line.querySelector('.tr-borrar')) return;
    const button = make('button', 'tr-borrar', 'Eliminar');
    button.type = 'button'; button.tabIndex = -1; button.setAttribute('aria-hidden', 'true');
    button.dataset.remove = line.querySelector('[data-remove]').dataset.remove;
    line.append(button);
  }
  body.querySelectorAll('.cart-line').forEach(addSwipeButton);
  const OPEN = 88;
  let swipe = null, suppress = 0;
  const settle = (line, x) => { line.classList.remove('tr-deslizando'); line.style.transform = x ? 'translateX(' + x + 'px)' : ''; line.dataset.corrida = x ? '1' : ''; };
  const closeOthers = except => body.querySelectorAll('.cart-line[data-corrida="1"]').forEach(line => { if (line !== except) settle(line, 0); });
  body.addEventListener('pointerdown', event => {
    const line = event.target.closest('.cart-line');
    closeOthers(line);
    if (!line || event.button || event.target.closest('.tr-borrar')) return;
    swipe = { line, x: event.clientX, y: event.clientY, from: line.dataset.corrida ? -OPEN : 0, at: event.timeStamp, move: 0, active: false, id: event.pointerId };
  });
  body.addEventListener('pointermove', event => {
    if (!swipe || event.pointerId !== swipe.id) return;
    const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
    if (!swipe.active) {
      if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      swipe.active = true; swipe.line.classList.add('tr-deslizando');
      try { body.setPointerCapture(event.pointerId); } catch {}
    }
    swipe.move = Math.min(0, swipe.from + dx);
    swipe.line.style.transform = 'translateX(' + swipe.move + 'px)';
    swipe.line.classList.toggle('tr-suelta', swipe.move < -swipe.line.offsetWidth * .5);
  });
  const release = event => {
    if (!swipe || event.pointerId !== swipe.id) return;
    const { line, active, move, at, from } = swipe; swipe = null;
    if (!active) return;
    suppress = event.timeStamp;
    line.classList.remove('tr-deslizando');
    if (!line.isConnected) return;
    const quick = from === 0 && event.timeStamp - at < 220 && move < -110;
    if (event.type === 'pointerup' && (quick || move < -line.offsetWidth * .5)) { changeQuantity(line.querySelector('[data-remove]').dataset.remove, -99); return; }
    settle(line, event.type === 'pointerup' && move < -OPEN / 2 ? -OPEN : 0);
  };
  body.addEventListener('pointerup', release);
  body.addEventListener('pointercancel', release);
  // Deslizar no debe contar como un toque en la foto o en los botones de cantidad.
  body.addEventListener('click', event => { if (suppress && event.timeStamp - suppress < 60) { event.preventDefault(); event.stopPropagation(); } suppress = 0; }, true);
  body.addEventListener('dragstart', event => { if (event.target.closest('.cart-line')) event.preventDefault(); });

  // La primera vez que se abre el carrito en un celular, la línea se asoma para mostrar que se puede deslizar.
  let hinted = false;
  new MutationObserver(() => {
    if (!panel.open) return;
    place();
    const line = body.querySelector('.cart-line');
    if (hinted || !line || reduced.matches || !matchMedia('(pointer:coarse)').matches) return;
    hinted = true;
    try { if (localStorage.getItem('np-desliza')) return; localStorage.setItem('np-desliza', '1'); } catch {}
    setTimeout(() => { body.querySelector('.cart-line')?.animate([{ transform: 'none' }, { transform: 'translateX(-46px)', offset: .45 }, { transform: 'none' }], { duration: 900, easing: 'ease-in-out' }); }, 900);
  }).observe(panel, { attributes: true, attributeFilter: ['open'] });
})();
