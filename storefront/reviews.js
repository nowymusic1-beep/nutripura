/* Opiniones reales de Berberina Nutre Pure en Mercado Libre, copiadas tal como aparecen
   (revisadas el 22 de noviembre de 2026; las dos con fotos, del 7 de diciembre de 2026). Se muestran en
   cualquier elemento [data-ml-reviews]. La primera va destacada y con su texto íntegro a pedido de Fader.
   Está también en advertorial-berberina-higado.html: cambiar ambas a la vez. */
(()=>{'use strict';
const SUMMARY = { rating:'4,4', count:110, sold:'+1.000' };
const LINK = 'https://meli.la/2fnYbhz';
const REVIEWS = [
  { photos:['b1','b2','b3'], stars:5, date:'nov. 2026', text:'Efectos: Baja el azucar en sangre. Sabor: Levemente sabor a berries. Muy muy buena, es natural y mejor que la metformina tradicional.' },
  { photos:['a1','a2','a3','a4'], stars:5, date:'nov. 2026', text:'Efectos: muy bueno el producto. Disolución: funciona perfecto. Lo recomiendo 100%.' },
  { stars:5, date:'jul. 2026', text:'Excelente mi papá notó mejoría desde el primer uso.' },
  { stars:5, date:'jun. 2026', text:'Efectos: lo estoy empezando a utilizar. Sabor: diluido en agua sin sabor fuerte. Buena presentación. Se ve de buena calidad.' },
  { stars:4, date:'ago. 2026', text:'Hasta hoy, va bien tomandolo. En el segundo frasco esperando ver resultados tambien en sangre.' },
  { stars:5, date:'jul. 2026', text:'Sabor: dulzor a frambuesa es agradable su sabor. Disolución: lo agite antes de consumirlo, me lo tomé con un poco de agua le agregué 5 gotas para probar. Lo he consumido recientemente aún no sé el resultado, espero que me haga bien 👍.' },
  { stars:5, date:'jun. 2026', text:'Efectos: primera vez que la tomo. Disolución: agitar antes. Rico sabor es fácil de tomar.' },
  { stars:5, date:'sep. 2026', text:'Tiene sabor a gelatina de frambuesa, es como espeso. El gotario dificulta sacar hasta la última gota. Dura muy poco. Pero creo que es buena. No pude seguir comprando porque se agotó.' },
  { stars:5, date:'may. 2026', text:'Disolución: perfecta. Efectos: energía.' },
  { stars:5, date:'jul. 2026', text:'Es bueno pero no hace milagros.' },
  { stars:5, date:'ago. 2026', text:'Buen producto lo recomiendo.' }
];
// Mercado Libre no da un enlace a cada opinión: se abre la lista con todas. Dejar todos los parámetros: sin device_id_variant
// a Fader le dio error; con el enlace completo le abrió en su iPhone (1 ene 2027). No lleva referido.
const LIST = 'https://www.mercadolibre.cl/noindex/catalog/reviews/MLC79496892?noIndex=true&amp;access=view_all&amp;modal=true&amp;controlled=true&amp;show_fae=true&amp;brandId=83793770&amp;domain_id=MLC-SUPPLEMENTS&amp;category_id=MLC435304&amp;vpp-view-type=pdp&amp;source_platform=%2Fweb%2Fmobile&amp;device_id_variant=6ac2ae7a-ebb7-434a-a201-52c8f3bb9f0d&amp;reviews_backend=content&amp;denounce_item_id=MLC2466915455';
const SOURCE = '<a class="mlr-source" href="' + LIST + '" target="_blank" rel="nofollow noopener noreferrer" data-track="Opinión: Ver en Mercado Libre">Ver en Mercado Libre ↗</a>';
const esc = t => String(t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stars = n => '<span class="mlr-stars" aria-label="' + n + ' de 5 estrellas">' + '★'.repeat(n) + '<span aria-hidden="true">' + '★'.repeat(5 - n) + '</span></span>';
document.querySelectorAll('[data-ml-reviews]').forEach(root => {
  root.innerHTML =
    '<div class="mlr-head"><strong>' + SUMMARY.rating + '</strong><div><span class="mlr-stars" aria-hidden="true">★★★★★</span>' +
    '<p>' + SUMMARY.count + ' opiniones · ' + SUMMARY.sold + ' vendidos</p></div></div>' +
    '<ul class="mlr-list">' + REVIEWS.map(r => '<li' + (r.photos ? ' class="has-photos"' : '') + '>' + (r.photos ? '<div class="mlr-photos">' + r.photos.map((f, i) => '<img src="/img/opiniones/' + f + '.webp" alt="Foto ' + (i + 1) + ' subida por el comprador" loading="lazy" width="358" height="358">').join('') + '</div>' : '') + stars(r.stars) + '<p>' + esc(r.text) + '</p><small>' + (r.photos ? 'Fotos del comprador · ' : '') + 'Comprador en Mercado Libre · ' + r.date + '</small>' + SOURCE + '</li>').join('') + '</ul>' +
    '<a class="mlr-all" href="' + LINK + '" target="_blank" rel="noopener">Ver todas las opiniones en Mercado Libre ↗</a>';
});
})();
