/* Opiniones reales de Berberina Nutre Pure en Mercado Libre, copiadas tal como aparecen
   (revisadas el 22 de noviembre de 2026). Se muestran en cualquier elemento [data-ml-reviews]. */
(()=>{'use strict';
const SUMMARY = { rating:'4,4', count:110, sold:'+1.000' };
const LINK = 'https://meli.la/2apy1KR';
const REVIEWS = [
  { img:'/img/berberina-escena.webp', alt:'Frasco de Berberina Nutre Pure', stars:5, date:'jul. 2026', text:'Excelente mi papá notó mejoría desde el primer uso.' },
  { img:'/img/berberina.png', alt:'Frasco de Berberina Nutre Pure', stars:5, date:'jun. 2026', text:'Efectos: lo estoy empezando a utilizar. Sabor: diluido en agua sin sabor fuerte. Buena presentación. Se ve de buena calidad.' },
  { img:'/img/botanical.webp', alt:'Berberina Nutre Pure junto a una taza de té', stars:4, date:'ago. 2026', text:'Hasta hoy, va bien tomandolo. En el segundo frasco esperando ver resultados tambien en sangre.' },
  { img:'/img/ingredientes/0.webp', alt:'Agracejo, planta de origen de la berberina', stars:5, date:'jul. 2026', text:'Sabor: dulzor a frambuesa es agradable su sabor. Disolución: lo agite antes de consumirlo, me lo tomé con un poco de agua le agregué 5 gotas para probar. Lo he consumido recientemente aún no sé el resultado, espero que me haga bien 👍.' },
  { img:'/img/berberina-escena.webp', alt:'Frasco de Berberina Nutre Pure', stars:5, date:'jun. 2026', text:'Efectos: primera vez que la tomo. Disolución: agitar antes. Rico sabor es fácil de tomar.' },
  { img:'/img/ingredientes/1.webp', alt:'Canela de Ceilán, uno de sus componentes', stars:5, date:'sep. 2026', text:'Tiene sabor a gelatina de frambuesa, es como espeso. El gotario dificulta sacar hasta la última gota. Dura muy poco. Pero creo que es buena. No pude seguir comprando porque se agotó.' },
  { img:'/img/berberina.png', alt:'Frasco de Berberina Nutre Pure', stars:5, date:'may. 2026', text:'Disolución: perfecta. Efectos: energía.' },
  { img:'/img/ingredientes/4.webp', alt:'Cúrcuma, uno de sus componentes', stars:5, date:'jul. 2026', text:'Es bueno pero no hace milagros.' },
  { img:'/img/botanical.webp', alt:'Berberina Nutre Pure junto a una taza de té', stars:5, date:'ago. 2026', text:'Buen producto lo recomiendo.' }
];
const esc = t => String(t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stars = n => '<span class="mlr-stars" aria-label="' + n + ' de 5 estrellas">' + '★'.repeat(n) + '<span aria-hidden="true">' + '★'.repeat(5 - n) + '</span></span>';
document.querySelectorAll('[data-ml-reviews]').forEach(root => {
  root.innerHTML =
    '<div class="mlr-head"><strong>' + SUMMARY.rating + '</strong><div><span class="mlr-stars" aria-hidden="true">★★★★★</span>' +
    '<p>' + SUMMARY.count + ' opiniones · ' + SUMMARY.sold + ' vendidos</p></div></div>' +
    '<ul class="mlr-list">' + REVIEWS.map(r => '<li><img src="' + r.img + '" alt="' + esc(r.alt) + '" loading="lazy" width="300" height="170">' + stars(r.stars) + '<p>' + esc(r.text) + '</p><small>Comprador verificado en Mercado Libre · ' + r.date + '</small></li>').join('') + '</ul>' +
    '<a class="mlr-all" href="' + LINK + '" target="_blank" rel="noopener">Ver todas las opiniones en Mercado Libre ↗</a>';
});
})();
