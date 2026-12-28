/* Menú, foto ampliada y contador del carrito de las fichas. El carrito vive en el inicio (/?carrito=1). */
(() => {
  'use strict';
  document.addEventListener('click', event => {
    const opener = event.target.closest('[data-open]');
    if (opener) { document.getElementById(opener.dataset.open).showModal(); return; }
    const photo = event.target.closest('[data-photo]');
    if (photo) {
      const source = photo.querySelector('img'), full = document.getElementById('full-photo');
      full.src = source.src; full.alt = source.alt; full.className = source.className;
      document.getElementById('photo').showModal();
      return;
    }
    const dialog = event.target.closest('dialog');
    if (dialog && (event.target === dialog || event.target.closest('[data-close], nav a'))) dialog.close();
  });
  const badge = document.getElementById('cart-count');
  const showCount = () => {
    let count = 0;
    try {
      const cart = JSON.parse(localStorage.getItem('np-nutre-pure-cart')) || {};
      count = (Number(cart.berberina) || 0) + (Number(cart.magnesio) || 0);
    } catch {}
    badge.textContent = count; badge.hidden = !count;
    badge.closest('[data-cart-link]').dataset.cartFill = !count ? 'empty' : count === 1 ? 'leaf' : count <= 4 ? 'half' : 'full';
  };
  showCount();
  window.addEventListener('pageshow', showCount);
})();
