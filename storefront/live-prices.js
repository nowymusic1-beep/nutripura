'use strict';fetch('/api/prices',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(({prices,promotions={}})=>{const money=n=>'$'+new Intl.NumberFormat('es-CL').format(n);document.querySelectorAll('[data-combos]').forEach(box=>renderCombos(box,promotions[box.dataset.combos]||{},money));document.querySelectorAll('[data-live-price]').forEach(el=>{const id=el.dataset.livePrice,n=prices[id];if(!Number.isInteger(n))return;el.textContent=money(el.dataset.priceKind==='base'?n:(promotions[id]?.[1]??n-Math.round(n*.1)));});if(!document.body.classList.contains('web')&&!document.body.classList.contains('channel-web'))return;document.querySelectorAll('.offer').forEach(offer=>{const link=offer.querySelector('a[href*="producto="]');if(!link)return;const u=new URL(link.href,location.origin),id=u.searchParams.get('producto'),packs=Object.entries(promotions[id]||{});if(!packs.length)return;const section=document.createElement('section');section.style.cssText='display:grid;gap:8px;margin:18px 0;text-align:left';const title=document.createElement('h3');title.textContent='Compra más, paga menos';section.append(title);const promo=Date.now()<Date.parse('2026-12-08T00:00:00-03:00');if(promo){const u2=document.createElement('p');u2.textContent='⏰ ¡Aprovecha ya! Solo hasta el 7 de diciembre';u2.style.cssText='margin:0;padding:9px 12px;border-radius:10px;background:linear-gradient(180deg,#e2262d,#9a0e14);color:#fff;font-weight:800;text-align:center';section.append(u2)}for(const [q,n] of packs){const a=document.createElement('a');const dest=new URL(u);dest.searchParams.delete('comprar');dest.searchParams.set('pack',q);a.href=dest.href;a.style.cssText='display:block;padding:12px;border:2px solid #a8e0b4;border-radius:16px;color:#0b3122;background:#fff;text-decoration:none;font-weight:bold';a.textContent=q+' '+(q==='1'?'unidad':'unidades')+' · '+money(n)+' ('+money(Math.round(n/q))+' c/u) →';if(promo&&q!=='1'){const tag=document.createElement('span');tag.textContent='OFERTA';tag.style.cssText='display:inline-block;margin-left:8px;padding:2px 7px;border-radius:999px;background:#c8161d;color:#fff;font-size:11px;font-weight:900;vertical-align:middle';a.append(tag)}section.append(a)}offer.append(section)});}).catch(()=>{});

// Packs desde 2 unidades en una grilla compacta para las fichas: <section data-combos="producto" hidden>.
// El % de OFERTA se calcula igual que en el inicio (renderPackOffers en app.js).
function renderCombos(box,promotions,money){
  const id=box.dataset.combos,unit=promotions[1];
  const packs=Object.entries(promotions).filter(([q])=>Number(q)>=2).sort((a,b)=>a[0]-b[0]);
  if(!packs.length)return;
  const title=document.createElement('h2');title.textContent='Compra más, paga menos por unidad';
  const list=document.createElement('div');list.className='ficha-packs';
  for(const [q,n] of packs){
    const a=document.createElement('a');a.href='/?producto='+id+'&pack='+q+'#'+id;
    const off=unit?Math.round((1-n/(unit*q))*100):0;
    const add=(tag,text,cls)=>{const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;a.append(el)};
    if(off>0)add('em','−'+off+'%','np-pack-tag');
    if(q==='2'){a.className='is-top';add('em','Más comprado','np-pack-top')}
    add('span',q+' unidades');add('b',money(n));add('small',money(Math.round(n/q))+' c/u');
    list.append(a);
  }
  const note=document.createElement('p');note.className='np-pack-flag soft';note.textContent='ENVÍO GRATIS EN TODOS LOS PACKS';
  box.replaceChildren(title,list,note);box.hidden=false;
}
