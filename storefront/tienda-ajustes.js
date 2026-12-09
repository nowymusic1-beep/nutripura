/* Motion that follows the current prices and respects reduced-motion preferences. */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const title = document.querySelector('#hero-title');
  const parts = Array.from(title.querySelectorAll('[data-type-part]'));
  if (!reduced.matches) {
    let delay = 70;
    for (const part of parts) {
      const fragment = document.createDocumentFragment();
      for (const letter of part.textContent) {
        const glyph = document.createElement('span');
        glyph.textContent = letter;
        glyph.style.setProperty('--write-delay', delay + 'ms');
        fragment.append(glyph);
        delay += 45;
      }
      part.replaceChildren(fragment);
    }
  }

  const prices = Array.from(document.querySelectorAll('#catalogo .product-price'));
  const number = new Intl.NumberFormat('es-CL', {style:'currency',currency:'CLP'});
  if ('IntersectionObserver' in window && !reduced.matches) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const price = entry.target;
        observer.unobserve(price);
        const sale = price.querySelector('strong');
        if (!sale) continue;
        const target = Number(sale.textContent.replace(/\D/g,''));
        if (!target || reduced.matches) continue;
        price.classList.add('price-counting');
        sale.textContent = number.format(0);
        const started = performance.now();
        function draw(now) {
          if (reduced.matches) {
            if (price.classList.contains('price-counting')) sale.textContent = number.format(target);
            price.classList.remove('price-counting');
            return;
          }
          if (!price.classList.contains('price-counting')) return;
          const progress = Math.min(1, (now - started - 370) / 720);
          const amount = target * (1 - Math.pow(1 - Math.max(0,progress),3));
          sale.textContent = number.format(Math.round(amount));
          if (progress < 1) requestAnimationFrame(draw);
          else price.classList.remove('price-counting');
        }
        requestAnimationFrame(draw);
      }
    }, {threshold:.75});
    prices.forEach(price => observer.observe(price));
  }

  if ('IntersectionObserver' in window) {
    const videos = new IntersectionObserver(entries => {
      for (const {target, isIntersecting} of entries) {
        if (isIntersecting && !reduced.matches && !target.dataset.played) {
          target.dataset.played = 'true';
          target.play().catch(() => {});
        }
        if (!isIntersecting && !target.paused) {
          target.pause();
          delete target.dataset.played;
        }
      }
    }, {threshold:.55});
    document.querySelectorAll('[data-river-video]').forEach(video => videos.observe(video));
    reduced.addEventListener('change', () => {
      if (reduced.matches) document.querySelectorAll('[data-river-video]').forEach(video => video.pause());
    });
  }
})();
