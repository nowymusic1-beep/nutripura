/* Ingredientes clicables: abre la infografía de cada ingrediente (berberina) y de cada forma de magnesio. */
(()=>{'use strict';
const G={
 ing:[['berberina','Berberina'],['canela','Canela de Ceilán'],['cromo','Cromo'],['melon','Melón amargo'],['curcuma','Cúrcuma'],['ginseng','Panax ginseng'],['glucomanano','Glucomanano']],
 mg:[['glicinato','Glicinato'],['citrato','Citrato'],['malato','Malato'],['cloruro','Cloruro'],['carbonato','Carbonato'],['aspartato','Aspartato'],['taurato','Taurato'],['orotato','Orotato']]
};
const url=(g,k)=>'/img/guia/'+(g==='mg'?'mg':'ing')+'-'+k+'.jpg';
const css=document.createElement('style');
css.textContent='.ing-link{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;text-decoration:underline;text-decoration-color:#5a7a2b;text-underline-offset:3px;text-decoration-thickness:2px}.ing-link:hover,.ing-link:focus-visible{color:#163e30;background:#e3efdf;outline:none}'+
'.guia{max-width:760px;margin:0 auto;padding:8px 18px 36px}.guia h2{font-size:20px;margin:0 0 12px}.guia div{display:flex;flex-wrap:wrap;gap:8px}.guia button{font:700 14px system-ui,sans-serif;color:#163e30;background:#fff;border:1.5px solid #5a7a2b;border-radius:999px;padding:10px 16px;cursor:pointer;min-height:44px}.guia button:hover,.guia button:focus-visible{background:#163e30;color:#fff;outline:none}'+
'#guia-dlg{border:0;background:transparent;padding:0;max-width:none;max-height:none;width:100%;height:100%;overflow:hidden}#guia-dlg::backdrop{background:rgba(10,18,36,.88)}#guia-dlg figure{margin:0;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:12px}#guia-dlg img{max-width:min(560px,100%);max-height:calc(100% - 64px);object-fit:contain;border-radius:12px}#guia-dlg .bar{display:flex;gap:10px}#guia-dlg .bar button{font:700 15px system-ui,sans-serif;border:0;border-radius:20px;padding:10px 18px;background:#fff;color:#163e30;cursor:pointer}';
document.head.appendChild(css);
const dlg=document.createElement('dialog');dlg.id='guia-dlg';dlg.setAttribute('aria-label','Información del ingrediente');
dlg.innerHTML='<figure><img alt=""><div class="bar"><button type="button" data-p>‹ Anterior</button><button type="button" data-c>Cerrar</button><button type="button" data-n>Siguiente ›</button></div></figure>';
document.body.appendChild(dlg);
let g='ing',i=0;
function open(grp,idx){const L=G[grp];g=grp;i=(idx+L.length)%L.length;const im=dlg.querySelector('img');im.src=url(g,L[i][0]);im.alt=L[i][1];if(!dlg.open)dlg.showModal()}
dlg.querySelector('[data-c]').onclick=()=>dlg.close();
dlg.querySelector('[data-p]').onclick=()=>open(g,i-1);
dlg.querySelector('[data-n]').onclick=()=>open(g,i+1);
dlg.addEventListener('click',e=>{if(e.target===dlg||e.target.tagName==='FIGURE')dlg.close()});
dlg.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')open(g,i-1);if(e.key==='ArrowRight')open(g,i+1)});
const norm=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const alias={berberina:'berberina',canela:'canela',cromo:'cromo','melon amargo':'melon',curcuma:'curcuma',ginseng:'ginseng',glucomanano:'glucomanano'};
document.querySelectorAll('.nb-benefits small').forEach(el=>{
 el.innerHTML=el.innerHTML.replace(/(berberina|canela|cromo|melón amargo|cúrcuma|ginseng|glucomanano)/gi,m=>{const k=alias[norm(m)];return k?'<button type="button" class="ing-link" data-g="ing" data-k="'+k+'">'+m+'</button>':m});
});
document.addEventListener('click',e=>{const b=e.target.closest('.ing-link');if(!b)return;const k=b.dataset.k,grp=b.dataset.g;open(grp,G[grp].findIndex(x=>x[0]===k))});
document.querySelectorAll('[data-guia]').forEach(box=>{
 const grp=box.dataset.guia;box.className='guia';
 box.innerHTML='<h2>'+(grp==='mg'?'Formas de magnesio':'Ingredientes de la fórmula')+'</h2><div>'+G[grp].map((x,n)=>'<button type="button" data-n="'+n+'">'+x[1]+'</button>').join('')+'</div>';
 box.addEventListener('click',e=>{const b=e.target.closest('button[data-n]');if(b)open(grp,+b.dataset.n)});
});
})();
