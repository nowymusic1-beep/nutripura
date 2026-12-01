'use strict';
// Número de WhatsApp de la tienda (formato internacional sin +). Vacío = el botón queda oculto.
const WA_NUMBER = '56957153442';
(() => {
  if (!WA_NUMBER) return;
  const url = 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent('Hola, quiero consultar por Nutrición Pura');
  document.querySelectorAll('[data-wa]').forEach(a => { a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.hidden = false; });
})();
