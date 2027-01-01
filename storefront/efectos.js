/* Seis efectos de la tienda (inicio y fichas), elegidos por Fader el 1 ene 2027 desde la muestra.
   Frasco que gira, frasco que vuela al carrito, gotas en el agua, cambio de color por producto,
   botón que se llena y boleto para raspar. Igual que en transiciones.js: la compra se guarda primero
   y la animación va después. Con «Reducir movimiento» la tienda funciona igual, sin animar. */
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const byId = id => document.getElementById(id);
  const make = (tag, className, html) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (html) node.innerHTML = html;
    return node;
  };
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

  /* 1. El frasco de la ficha gira con el dedo o el mouse, y un brillo recorre el vidrio. */
  const shot = document.querySelector('.ficha .gallery .product-packshot'), bottle = shot?.querySelector('img');
  if (shot && !reduced.matches) {
    const gallery = shot.closest('.gallery');
    shot.classList.add('ef-giro');
    const shine = make('i', 'ef-brillo');
    shine.style.setProperty('--frasco', 'url("' + bottle.getAttribute('src') + '")');
    const fit = () => { shine.style.padding = getComputedStyle(bottle).padding; };
    fit(); addEventListener('resize', fit);
    shot.append(shine);
    let rest = 0;
    const tilt = (x, y) => {
      shot.classList.add('ef-vivo');
      shot.style.setProperty('--gy', x * 26 + 'deg'); shot.style.setProperty('--gx', -y * 9 + 'deg'); shot.style.setProperty('--luz', 50 + x * 75 + '%');
      clearTimeout(rest);
    };
    const level = () => { clearTimeout(rest); rest = setTimeout(() => { shot.classList.remove('ef-vivo'); for (const name of ['--gy', '--gx', '--luz']) shot.style.removeProperty(name); }, 120); };
    const follow = point => {
      const box = gallery.getBoundingClientRect();
      tilt(clamp((point.clientX - box.left) / box.width * 2 - 1, -1, 1), clamp((point.clientY - box.top) / box.height * 2 - 1, -1, 1));
    };
    gallery.addEventListener('pointermove', event => { if (event.pointerType === 'mouse') follow(event); });
    gallery.addEventListener('pointerleave', level);
    // touchmove pasivo: sigue llegando mientras la página se desplaza y no bloquea el paso a las otras fotos.
    gallery.addEventListener('touchmove', event => follow(event.touches[0]), { passive: true });
    gallery.addEventListener('touchend', level); gallery.addEventListener('touchcancel', level);
    // Un giro de saludo, para que se note que el frasco se mueve.
    setTimeout(() => shot.classList.add('ef-saludo'), 500);
    shine.addEventListener('animationend', () => shot.classList.remove('ef-saludo'));
  }

  /* 3. Gotas en el agua: al tocar cae una gota, se abre y tiñe el vaso. */
  document.querySelectorAll('[data-gota]').forEach(host => {
    const color = host.dataset.gota === 'magnesio' ? [38, 92, 214] : [192, 24, 60];
    const ink = alpha => 'rgba(' + color.join() + ',' + alpha + ')';
    const canvas = make('canvas'), pen = canvas.getContext('2d');
    if (!pen) return;
    host.setAttribute('role', 'button'); host.tabIndex = 0; host.setAttribute('aria-label', 'Soltar una gota en el vaso de agua');
    host.append(canvas, make('span', '', 'Toca para soltar una gota'));
    let W = 0, H = 0, drops = [], clouds = [], rings = [], tint = 0, running = false, greeted = false;
    const glass = () => ({ x: W / 2 - 62, y: H * .37, w: 124, h: H * .52, s: H * .5 });
    const outline = g => {
      pen.beginPath(); pen.moveTo(g.x, g.y); pen.lineTo(g.x + 11, g.y + g.h - 13);
      pen.quadraticCurveTo(g.x + 13, g.y + g.h, g.x + 26, g.y + g.h); pen.lineTo(g.x + g.w - 26, g.y + g.h);
      pen.quadraticCurveTo(g.x + g.w - 13, g.y + g.h, g.x + g.w - 11, g.y + g.h - 13); pen.lineTo(g.x + g.w, g.y);
    };
    const tip = () => H * .2;
    function paint(now) {
      if (!W) return;
      const g = glass(), cx = W / 2;
      pen.clearRect(0, 0, W, H);
      pen.save(); outline(g); pen.clip();
      pen.globalAlpha = .34; pen.fillStyle = '#bfe6ef'; pen.fillRect(0, g.s, W, H);
      pen.globalAlpha = tint; pen.fillStyle = ink(1); pen.fillRect(0, g.s, W, H);
      for (const cloud of clouds) {
        const e = (now - cloud.at) / 2600;
        for (const puff of cloud.puffs) {
          const r = puff.r * (.3 + 2.6 * Math.sqrt(e)), x = cx + puff.x * (.2 + e * 1.5) + Math.sin(now / 500 + puff.f) * 4, y = g.s + 6 + puff.y * Math.min(1, e * 1.4);
          const fade = pen.createRadialGradient(x, y, 0, x, y, r);
          fade.addColorStop(0, ink(.8)); fade.addColorStop(1, ink(0));
          pen.globalAlpha = Math.max(0, 1 - e) * .8; pen.fillStyle = fade; pen.fillRect(x - r, y - r, 2 * r, 2 * r);
        }
      }
      pen.restore();
      pen.strokeStyle = '#ffffff8c'; pen.lineWidth = 2;
      for (const at of rings) { const e = (now - at) / 900; pen.globalAlpha = Math.max(0, 1 - e); pen.beginPath(); pen.ellipse(cx, g.s, 6 + e * 46, 2 + e * 6, 0, 0, 7); pen.stroke(); }
      pen.globalAlpha = 1;
      pen.strokeStyle = '#ffffff55'; pen.beginPath(); pen.ellipse(cx, g.s, 58, 6, 0, 0, 7); pen.stroke();
      pen.lineWidth = 2.5; pen.strokeStyle = '#ffffffb0'; outline(g); pen.stroke(); pen.beginPath(); pen.ellipse(cx, g.y, 62, 8, 0, 0, 7); pen.stroke();
      pen.lineWidth = 5; pen.strokeStyle = '#ffffff4d'; pen.beginPath(); pen.moveTo(g.x + 15, g.y + 22); pen.lineTo(g.x + 22, g.y + g.h - 30); pen.stroke();
      // Gotero
      const t = tip();
      pen.fillStyle = '#15191a'; pen.fillRect(cx - 13, 0, 26, t - 27);
      pen.fillStyle = '#ffffffb5'; pen.beginPath(); pen.moveTo(cx - 6, t - 27); pen.lineTo(cx - 5, t - 9); pen.lineTo(cx - 2, t); pen.lineTo(cx + 2, t); pen.lineTo(cx + 5, t - 9); pen.lineTo(cx + 6, t - 27); pen.fill();
      pen.fillStyle = ink(1); pen.fillRect(cx - 3.5, t - 22, 7, 13);
      for (const drop of drops) {
        const e = (now - drop.at) / 1000, size = Math.min(1, e / .22) * 6.5;
        drop.y = t + 4 + (e < .22 ? 0 : 700 * (e - .22) ** 2);
        pen.beginPath(); pen.moveTo(cx, drop.y - size * 1.9); pen.bezierCurveTo(cx + size * 1.3, drop.y - size * .2, cx + size, drop.y + size, cx, drop.y + size);
        pen.bezierCurveTo(cx - size, drop.y + size, cx - size * 1.3, drop.y - size * .2, cx, drop.y - size * 1.9); pen.fill();
      }
    }
    function step(now) {
      const g = glass();
      drops = drops.filter(drop => {
        if (!(drop.y >= g.s)) return true;
        rings.push(now);
        clouds.push({ at: now, puffs: Array.from({ length: 10 }, (_, i) => ({ x: (Math.random() - .5) * 58, y: 12 + Math.random() * (g.y + g.h - g.s - 26), r: 8 + Math.random() * 12, f: i })) });
        return false;
      });
      clouds = clouds.filter(cloud => now - cloud.at < 2600); rings = rings.filter(at => now - at < 900);
      if (clouds.length) tint = Math.min(.58, tint + .0009);
      paint(now);
      running = Boolean(W && (drops.length || clouds.length || rings.length));
      if (running) requestAnimationFrame(step);
    }
    const release = () => {
      if (reduced.matches) { tint = tint >= .5 ? 0 : tint + .18; paint(0); return; }
      if (drops.length > 3) return;
      if (tint >= .56) tint = 0;
      drops.push({ at: performance.now() });
      if (!running) { running = true; requestAnimationFrame(step); }
    };
    host.addEventListener('click', release);
    host.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); release(); } });
    new ResizeObserver(() => {
      const scale = Math.min(2, devicePixelRatio || 1);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = W * scale; canvas.height = H * scale; pen.setTransform(scale, 0, 0, scale, 0, 0); paint(performance.now());
    }).observe(canvas);
    if ('IntersectionObserver' in window && !reduced.matches) new IntersectionObserver((entries, observer) => {
      if (!entries[0].isIntersecting || greeted) return;
      greeted = true; observer.disconnect(); release();
    }, { threshold: .7 }).observe(host);
  });

  /* 4. Componentes: un selector tiñe la sección de rojo a azul. Sin JS se ven las dos, una bajo la otra. */
  const orbits = document.querySelector('#beneficios.component-orbits');
  const red = orbits?.querySelector('.berberina-orbit'), blue = orbits?.querySelector('.magnesio-orbit');
  if (red && blue) {
    const picker = make('div', 'ef-selector', '<button type="button" aria-pressed="true">Berberina</button><button type="button" aria-pressed="false">Magnesio</button>');
    picker.setAttribute('role', 'group'); picker.setAttribute('aria-label', 'Elegir producto');
    const buttons = Array.from(picker.children);
    const choose = index => {
      const box = orbits.getBoundingClientRect(), from = buttons[index].getBoundingClientRect();
      orbits.style.setProperty('--ox', from.left + from.width / 2 - box.left + 'px');
      orbits.style.setProperty('--oy', from.top + from.height / 2 - box.top + 'px');
      orbits.classList.toggle('es-magnesio', index === 1);
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
      red.inert = index === 1; blue.inert = index === 0;
      const stage = (index ? blue : red).querySelector('.orbit-bottle');
      if (stage && !reduced.matches) stage.animate([{ scale: .7, rotate: '-14deg' }, { scale: 1.07, rotate: '3deg', offset: .6 }, { scale: 1, rotate: '0deg' }], { duration: 760, easing: 'ease-out' });
    };
    buttons.forEach((button, index) => button.addEventListener('click', () => choose(index)));
    orbits.classList.add('ef-tinte'); orbits.prepend(picker);
    blue.inert = true;
  }

  /* 5. El botón del descuento se llena al apretarlo y termina en un check. Basta un toque normal.
     app.js entrega «finish»: se llama siempre, aunque la animación no corra. */
  window.npLlenar = (button, finish) => {
    if (reduced.matches || !button) { finish(); return; }
    button.classList.add('ef-lleno'); button.disabled = true;
    setTimeout(() => button.classList.add('ef-listo'), 380);
    setTimeout(() => { button.classList.remove('ef-lleno', 'ef-listo'); button.disabled = false; finish(); }, 1000);
  };

  /* 6. Boleto para raspar, después de dejar el correo. Es el mismo 10 % de siempre y se abre solo si nadie raspa. */
  window.npPremio = () => {
    const box = byId('wp-done');
    if (!box || reduced.matches) return;
    const ticket = make('div', 'ef-boleto', '<span>Tu descuento web</span><strong>10 %</strong><span>en Berberina y Magnesio</span><canvas aria-hidden="true"></canvas>');
    const hint = make('p', 'ef-pista', 'Raspa con el dedo para descubrirlo');
    const canvas = ticket.querySelector('canvas'), pen = canvas.getContext('2d');
    if (!pen) return;
    box.classList.add('ef-tapado'); box.prepend(ticket, hint);
    const W = canvas.width = canvas.clientWidth, H = canvas.height = canvas.clientHeight;
    const gold = pen.createLinearGradient(0, 0, W, H);
    gold.addColorStop(0, '#e9bf55'); gold.addColorStop(.5, '#fff0b8'); gold.addColorStop(1, '#d9a52f');
    pen.fillStyle = gold; pen.fillRect(0, 0, W, H);
    pen.fillStyle = '#5f4106'; pen.font = 'italic 800 30px "Barlow Condensed","Arial Narrow",sans-serif'; pen.textAlign = 'center'; pen.fillText('RASPA AQUÍ', W / 2, H / 2 + 10);
    pen.globalCompositeOperation = 'destination-out'; pen.lineWidth = 44; pen.lineCap = 'round';
    let last = null, rubbed = 0, timer = 0;
    const open = () => {
      clearTimeout(timer);
      if (!box.classList.contains('ef-tapado')) return;
      canvas.style.opacity = 0; canvas.style.pointerEvents = 'none';
      box.classList.remove('ef-tapado'); hint.remove();
    };
    timer = setTimeout(open, 7000);
    const at = event => { const r = canvas.getBoundingClientRect(); return [(event.clientX - r.left) * W / r.width, (event.clientY - r.top) * H / r.height]; };
    canvas.addEventListener('pointerdown', event => { last = at(event); clearTimeout(timer); timer = setTimeout(open, 7000); try { canvas.setPointerCapture(event.pointerId); } catch {} });
    canvas.addEventListener('pointermove', event => {
      if (!last) return;
      const point = at(event);
      pen.beginPath(); pen.moveTo(...last); pen.lineTo(...point); pen.stroke();
      rubbed += Math.hypot(point[0] - last[0], point[1] - last[1]); last = point;
      if (rubbed > W * 2.2) open();
    });
    for (const name of ['pointerup', 'pointercancel']) canvas.addEventListener(name, () => { last = null; });
  };

  /* 2. El frasco vuela al carrito. Solo en el inicio: en las fichas no hay carrito. */
  const panel = byId('cart'), body = byId('cart-body');
  if (!panel || !body || typeof addToCart !== 'function') return;
  const canFly = 'popover' in HTMLElement.prototype && !reduced.matches;
  const bottleOf = id => '/img/' + id + '.png';
  let origin = null, units = { ...cart };
  const rectOf = img => {
    const r = img?.getBoundingClientRect();
    return r && r.width && r.bottom > 40 && r.top < innerHeight - 20 ? { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height * .86 } : null;
  };
  // Se anota de dónde sale el frasco antes de que app.js procese el toque.
  document.addEventListener('click', event => {
    const button = event.target.closest('button,a');
    if (!button) return;
    const card = button.closest('.product'), cross = button.closest('.cross-sell'), dock = button.closest('.duo-dock');
    const img = card?.querySelector('.product-packshot img') || cross?.querySelector('img') || dock?.querySelector('img');
    if (img) origin = { at: performance.now(), from: rectOf(img) || rectOf(button) };
  }, true);

  function fly(id, from) {
    const photo = body.querySelector('.cart-line [data-remove="' + id + '"]')?.closest('.cart-line').querySelector('.cart-photo');
    if (!photo || !panel.open) return;
    const box = photo.getBoundingClientRect(), drawer = panel.getBoundingClientRect();
    if (box.top < 0 || box.bottom > innerHeight) return;
    // El carrito viene entrando desde la derecha: se apunta a donde va a quedar.
    const x = box.left - drawer.left + innerWidth - panel.offsetWidth + box.width / 2, y = box.top + box.height / 2;
    const ghost = make('div', 'ef-vuela', '<img src="' + bottleOf(id) + '" alt="">');
    ghost.popover = 'manual'; ghost.setAttribute('aria-hidden', 'true'); ghost.style.height = from.h + 'px';
    document.body.append(ghost);
    try { ghost.showPopover(); } catch { ghost.remove(); return; }
    photo.classList.add('ef-espera');
    const spot = (px, py, rest) => 'translate(' + px + 'px,' + py + 'px) translate(-50%,-50%) ' + rest;
    const arrive = () => {
      ghost.remove();
      const landed = photo.isConnected ? photo : body.querySelector('.cart-line [data-remove="' + id + '"]')?.closest('.cart-line').querySelector('.cart-photo');
      photo.classList.remove('ef-espera');
      landed?.animate([{ scale: 1 }, { scale: 1.25 }, { scale: 1 }], { duration: 340, easing: 'ease-out' });
    };
    ghost.animate([
      { transform: spot(from.x, from.y, 'scale(1)') },
      { transform: spot((from.x + x) / 2, Math.min(from.y, y) - 50, 'scale(.75) rotate(12deg)'), offset: .5 },
      { transform: spot(x, y, 'scale(' + 58 / from.h + ') rotate(0deg)') }
    ], { duration: 680, easing: 'cubic-bezier(.45,0,.3,1)' }).finished.then(arrive, arrive);
  }
  document.addEventListener('np:carrito', () => {
    const added = Object.keys(cart).filter(id => cart[id] > (units[id] || 0) && (id === 'berberina' || id === 'magnesio'));
    units = { ...cart };
    const from = origin && performance.now() - origin.at < 400 ? origin.from : null;
    origin = null;
    if (canFly && from && added.length === 1) setTimeout(() => fly(added[0], from));
  });

  // Mantener apretado el frasco del catálogo lo levanta; se suelta en el carrito. Con mouse basta arrastrar.
  const target = make('div', 'ef-destino', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M2 4h3l3 12h11l3-9H6"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/></svg><b>Suéltalo aquí</b>');
  target.setAttribute('aria-hidden', 'true');
  if (canFly) document.querySelectorAll('#products .product').forEach(card => {
    const source = card.querySelector('.product-packshot'), img = source?.querySelector('img');
    if (!source || !img) return;
    source.classList.add('ef-tomable');
    let drag = null, timer = 0, start = null, block = 0;
    const move = (x, y) => {
      drag.x = x; drag.y = y;
      drag.ghost.style.transform = 'translate(' + x + 'px,' + (y - 46) + 'px) translate(-50%,-50%) scale(1.06) rotate(' + clamp((x - drag.last) * 1.5, -15, 15) + 'deg)';
      drag.last = x;
      const box = target.getBoundingClientRect();
      drag.over = Math.hypot(x - box.left - box.width / 2, y - 30 - box.top - box.height / 2) < 105;
      target.classList.toggle('cerca', drag.over);
    };
    const lift = (x, y) => {
      const from = rectOf(img); if (!from) return;
      const ghost = make('div', 'ef-vuela', '<img src="' + bottleOf(card.id) + '" alt="">');
      from.h = Math.min(from.h, 250);
      ghost.style.height = from.h + 'px'; document.body.append(ghost, target);
      drag = { ghost, from, last: x, over: false }; source.classList.add('ef-levantado'); document.documentElement.classList.add('ef-arrastrando');
      requestAnimationFrame(() => target.classList.add('visible')); move(x, y);
    };
    const drop = accept => {
      clearTimeout(timer); start = null;
      if (!drag) return;
      const { ghost, from, x, y, over } = drag; drag = null; block = performance.now();
      source.classList.remove('ef-levantado'); document.documentElement.classList.remove('ef-arrastrando'); target.classList.remove('visible', 'cerca');
      if (accept && over) { ghost.remove(); origin = { at: performance.now(), from: { x, y: y - 46, h: from.h } }; addToCart(card.id); return; }
      const end = () => ghost.remove();
      ghost.animate([{ transform: ghost.style.transform }, { transform: 'translate(' + from.x + 'px,' + from.y + 'px) translate(-50%,-50%)' }], { duration: 300, easing: 'cubic-bezier(.3,1.3,.5,1)' }).finished.then(end, end);
    };
    source.addEventListener('touchstart', event => {
      if (event.touches.length > 1) { drop(false); return; }
      const { clientX: x, clientY: y } = event.touches[0]; start = { x, y };
      clearTimeout(timer); timer = setTimeout(() => { if (start) lift(start.x, start.y); }, 280);
    }, { passive: true });
    source.addEventListener('touchmove', event => {
      const point = event.touches[0];
      if (drag) { event.preventDefault(); move(point.clientX, point.clientY); return; }
      if (start && Math.hypot(point.clientX - start.x, point.clientY - start.y) > 9) { clearTimeout(timer); start = null; }
    }, { passive: false });
    source.addEventListener('touchend', event => { if (drag) event.preventDefault(); drop(true); });
    source.addEventListener('touchcancel', () => drop(false));
    source.addEventListener('contextmenu', event => { if (drag || start) event.preventDefault(); });
    source.addEventListener('dragstart', event => event.preventDefault());
    source.addEventListener('pointerdown', event => { if (event.pointerType === 'mouse' && !event.button) start = { x: event.clientX, y: event.clientY, mouse: true }; });
    addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse' || (!drag && !start?.mouse)) return;
      if (drag) move(event.clientX, event.clientY);
      else if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) lift(event.clientX, event.clientY);
    });
    addEventListener('pointerup', event => { if (event.pointerType === 'mouse') drop(true); });
    // Soltar el frasco no cuenta como un toque que abre la ficha.
    source.addEventListener('click', event => { if (block && performance.now() - block < 120) { event.preventDefault(); event.stopPropagation(); } block = 0; }, true);
  });
})();
