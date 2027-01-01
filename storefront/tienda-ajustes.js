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
        // El precio real queda escrito desde el inicio; las cifras solo ruedan encima (transiciones.js).
        setTimeout(() => {
          price.classList.remove('price-counting');
          const shown = sale.textContent;
          if (Number(shown.replace(/\D/g,'')) === target) window.npOdometro?.(sale, '0', shown);
        }, 390);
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
