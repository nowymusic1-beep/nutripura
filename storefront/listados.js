// Listados con íconos, como el de la portada: entran uno a uno al llegar a la pantalla y luego se iluminan por turnos.
// El texto vive en cada página; aquí solo se agrega el ícono. Sin JavaScript queda el listado normal.
(() => {
  'use strict';
  const ICONS = {
    truck: '<path d="M2 6h12v10H2zM14 10h4l4 3.500V16h-8z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
    tag: '<path d="M20 12l-8.500 8.500L3 12V3h9z"/><path d="M7.500 7.500h.01"/>',
    down: '<path d="M3 6l7 7 4-4 7 8"/><path d="M21 11v6h-6"/>',
    drop: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/><path d="M9.500 14.500a2.500 2.500 0 0 0 2.500 2.500"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12.500l9 5 9-5"/><path d="M3 17l9 5 9-5"/>',
    bolt: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>',
    pulse: '<path d="M2 12h5l2.500-7 5 14 2.500-7h5"/>',
    chart: '<path d="M4 4v16h16"/><path d="M7 15l4-5 3 3 5-7"/>',
    plate: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.500"/>',
    moon: '<path d="M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z"/>',
    heart: '<path d="M12 20S3.500 15 3.500 8.800A4.600 4.600 0 0 1 12 6.300a4.600 4.600 0 0 1 8.500 2.500C20.500 15 12 20 12 20z"/>',
    leaf: '<path d="M5 19C4 10 10 4 20 4c0 10-6 16-15 15z"/><path d="M5 19l8-8"/>',
    book: '<path d="M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zM12 6v14"/>',
    star: '<path d="M12 3l2.700 5.600 6.100.9-4.400 4.300 1 6.100L12 17l-5.400 2.900 1-6.100L3.200 9.500l6.100-.9z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    shake: '<rect x="8" y="7" width="8" height="14" rx="2"/><path d="M10 7V3h4v4M4 11v6M20 11v6"/>',
    glass: '<path d="M6 3h12l-1.500 18h-9zM7 11h10"/>'
  };
  const LISTS = [
    ['.wellbeing-list', ['chart', 'pulse', 'bolt']],
    ['.catalog-checks', ['tag', 'down', 'truck']],
    ['#berberina .product-body > ul, .ficha[data-ficha="berberina"] .ficha-info > ul', ['layers', 'drop']],
    ['#magnesio .product-body > ul, .ficha[data-ficha="magnesio"] .ficha-info > ul', ['bolt', 'pulse']],
    ['.checks:not(.compact)', ['plate', 'moon', 'heart', 'chart']],
    ['.checks.compact', ['tag', 'book', 'truck']],
    ['.benefits', ['star', 'chart', 'plate', 'sun', 'leaf', 'bolt']],
    ['.steps', ['shake', 'drop', 'glass']],
    ['.trust-list', ['tag', 'book', 'truck']]
  ];
  const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';

  // Advertoriales: la línea «10 % · libros · despacho» pasa a ser un listado.
  document.querySelectorAll('.short-offer .trust').forEach(line => {
    const parts = line.textContent.split(' · ');
    if (parts.length !== 3) return;
    const list = document.createElement('ul');
    list.className = 'trust-list';
    parts.forEach(part => {
      const item = document.createElement('li');
      item.textContent = part.charAt(0).toUpperCase() + part.slice(1);
      list.append(item);
    });
    line.replaceWith(list);
  });

  const seen = 'IntersectionObserver' in window ? new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('is-in');
    seen.unobserve(entry.target);
  }), {rootMargin: '0px 0px -8% 0px'}) : null;

  LISTS.forEach(([selector, icons]) => document.querySelectorAll(selector).forEach(list => {
    const items = Array.from(list.children);
    list.classList.add('np-list');
    list.style.setProperty('--n', items.length);
    items.forEach((item, index) => {
      const dot = document.createElement('i');
      dot.innerHTML = icon(icons[index % icons.length]);
      const text = document.createElement('div');
      text.append(...item.childNodes);
      item.append(dot, text);
      item.style.setProperty('--i', index);
      // Cada punto aparece cuando se ve: así un listado largo no termina antes de llegar a él.
      if (seen) seen.observe(item); else item.classList.add('is-in');
    });
  }));
})();
