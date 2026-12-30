"use strict";
const $=id=>document.getElementById(id),money=n=>new Intl.NumberFormat("es-CL",{style:"currency",currency:"CLP"}).format(n),day=s=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Santiago",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(s));
let token="",orders=[],prevOrders=null,overview=null,coverage=[],loaded=false,activeTab="summary",healthTimer=null;
const states={paid:"Pagado",pending:"Pendiente",failed:"Fallido",refunded:"Reembolsado",creating:"Creando",initiation_failed:"Inicio fallido"};
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
const clear=id=>$(id).replaceChildren();
function row(parent,values){const tr=el("tr");values.forEach(v=>{const td=el("td");if(v instanceof Node)td.append(v);else td.textContent=v??"—";tr.append(td)});parent.append(tr);}
function isTest(o){return Array.isArray(o.items)&&o.items.some(i=>i.id==="prueba")}
function commercial(){return orders.filter(o=>!isTest(o))}
/* ---------- Pedidos: qué revisar, búsqueda y detalle ---------- */
const HORA_MS=36e5,plain=v=>String(v??"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim(),mailKey=o=>plain(o.email);
const orderNo=o=>String(o.id||"").slice(0,8).toUpperCase(),fullName=o=>[o.customer?.firstName,o.customer?.lastName].filter(Boolean).join(" ");
const PRODUCTS={berberina:"Berberina",magnesio:"Magnesio",prueba:"Producto de prueba"},itemName=i=>i.name||PRODUCTS[i.id]||i.id;
const orderItems=o=>Array.isArray(o.items)?o.items:[],ageHours=o=>(Date.now()-Date.parse(o.created_at))/HORA_MS;
let view="review",lastPaid=new Map();
// Último pago de cada correo: si el cliente ya pagó otro pedido después, el intento fallido no necesita revisión.
function indexPaid(){lastPaid=new Map();for(const o of commercial())if(o.status==="paid"){const k=mailKey(o);if(!lastPaid.has(k)||o.created_at>lastPaid.get(k))lastPaid.set(k,o.created_at)}}
// Motivo por el que un pedido necesita atención, o null. "alta": el cliente ya pagó y está esperando.
function issueOf(o){
 if(isTest(o))return null;
 if(o.status==="paid")return o.customer?.address?null:{level:"alta",title:"Pagó y falta su dirección",help:"No se puede despachar hasta que el cliente complete sus datos. Escríbele o envíale el enlace."};
 if(ageHours(o)>24*7||(lastPaid.get(mailKey(o))||"")>=o.created_at)return null;
 if(o.status==="failed")return{level:"media",title:"Pago rechazado",help:"El cliente intentó pagar y no resultó. Puedes escribirle para ayudarlo con otro medio de pago."};
 if(o.status==="initiation_failed")return{level:"media",title:"El pago no se pudo iniciar",help:"La pasarela no abrió el cobro. Si se repite, revisa «Estado de APIs»."};
 if(o.status==="creating"&&ageHours(o)>.5)return{level:"media",title:"El pedido quedó a medio crear",help:"El cobro nunca llegó a abrirse. Si se repite, revisa «Estado de APIs»."};
 return null;
}
const VIEWS={
 review:{name:"Por revisar",test:o=>!!issueOf(o),empty:"Todo en orden: no hay pedidos por revisar en este periodo."},
 ready:{name:"Con etiqueta",test:o=>o.status==="paid"&&!!o.customer?.address,empty:"No hay pedidos pagados con dirección en este periodo."},
 waiting:{name:"Esperando pago",test:o=>o.status==="pending"||(o.status==="creating"&&!issueOf(o)),empty:"No hay pagos pendientes en este periodo."},
 refunded:{name:"Reembolsados",test:o=>o.status==="refunded",empty:"No hay reembolsos en este periodo."},
 all:{name:"Todos",test:()=>true,empty:"No hay pedidos en este periodo."}
};
const phoneDigits=v=>String(v??"").replace(/\D/g,"");
function matchesOrder(o,q){
 const words=plain(q).replace(/^#/,"").split(/\s+/).filter(Boolean);if(!words.length)return true;
 const c=o.customer||{},hay=plain([o.id,o.email,fullName(o),c.rut,c.rut?.replace(/\./g,""),c.rut?.replace(/[.-]/g,""),c.phone,c.address,c.comuna,c.region,o.provider,o.coupon,states[o.status],...orderItems(o).map(itemName)].filter(Boolean).join(" "));
 const digits=phoneDigits(q);
 return words.every(w=>hay.includes(w))||(digits.length>=6&&/^[\d\s+()-]+$/.test(q.trim())&&phoneDigits(c.phone).includes(digits));
}
function filtered(){
 const q=$("search").value,list=commercial().filter(o=>VIEWS[view].test(o)&&matchesOrder(o,q));
 // Primero quien ya pagó y espera; dentro de cada grupo, lo más reciente.
 return view==="review"?list.sort((a,b)=>(issueOf(a).level==="alta"?0:1)-(issueOf(b).level==="alta"?0:1)||b.created_at.localeCompare(a.created_at)):list;
}
// Despacho: con Khipu (y antes con Flow) la dirección se pide después del pago; un pedido pagado sin dirección queda marcado.
function shipLabel(o){const c=o.customer;if(c&&c.address)return [c.comuna,c.region].filter(Boolean).join(", ");if(isTest(o))return "—";return o.status==="paid"?"⚠ Falta dirección":"—"}
function shipText(o){const c=o.customer;return c&&c.address?[c.firstName+" "+c.lastName,c.rut,c.phone,[c.address,c.unit].filter(Boolean).join(" "),c.comuna,c.region,c.notes].filter(Boolean).join(" · "):""}
// Pedidos de Mercado Pago sin pagar: vuelve a preguntarle a Mercado Pago si el pago fue aprobado.
function verifyButton(o){
 $("verify-payment")?.remove();
 if(o.provider!=="Mercado Pago"||!["pending","failed"].includes(o.status))return;
 const b=el("button","Verificar en Mercado Pago");b.id="verify-payment";b.type="button";$("detail-actions").append(b);
 b.onclick=async()=>{b.disabled=true;b.textContent="Consultando…";try{const r=await fetch("/api/admin?section=verify-payment",{method:"PATCH",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({id:o.id})});const d=await r.json();if(r.status===401){logout();return}if(!r.ok)throw Error(d.error);b.textContent=d.status==="paid"?"Pago aprobado: pedido actualizado":"Mercado Pago no tiene un pago aprobado";if(d.status!==o.status){o.status=d.status;render();showOrder(o)}}catch(e){b.textContent=e.message;b.disabled=false}};
}
// Etiqueta de despacho en PDF, en una pestaña nueva. Se activa cuando el pedido está pagado y tiene dirección.
function labelButton(o){
 const b=el("button","Etiqueta");b.type="button";
 if(o.etiqueta)b.onclick=()=>window.open(o.etiqueta,"_blank","noopener");
 else{b.disabled=true;b.style.opacity=".45";b.style.cursor="not-allowed";b.title=o.status==="paid"?"Falta la dirección del cliente":"El pedido no está pagado"}
 return b;
}
const linkButton=(text,href,cls="secondary")=>{const a=el("a",text);a.className="btn "+cls;a.href=href;a.target="_blank";a.rel="noopener";return a};
function statePill(o){const p=el("span",states[o.status]||o.status);p.className="state-pill "+o.status;return p}
// Contacto con el cliente: abre un borrador en WhatsApp o en el correo; nada se envía solo.
function contactButtons(o,issue){
 const out=[],name=o.customer?.firstName,phone=phoneDigits(o.customer?.phone);
 const text="Hola"+(name?" "+name:"")+", te escribimos de Nutrición Pura por tu pedido "+orderNo(o)+". "+(o.completarEnvio?"Tu pago está confirmado y solo nos falta tu dirección para despacharlo. Complétala aquí: "+o.completarEnvio:issue?"Vimos que hubo un problema con tu pago. ¿Te ayudamos a terminar la compra?":"");
 if(phone)out.push(linkButton("WhatsApp","https://wa.me/"+phone+"?text="+encodeURIComponent(text)));
 if(o.email)out.push(linkButton("Escribir correo","mailto:"+encodeURIComponent(o.email)+"?subject="+encodeURIComponent("Tu pedido "+orderNo(o)+" en Nutrición Pura")+"&body="+encodeURIComponent(text)));
 if(o.completarEnvio){const b=el("button","Copiar enlace de dirección");b.type="button";b.className="secondary";b.onclick=async()=>{try{await navigator.clipboard.writeText(o.completarEnvio);b.textContent="Enlace copiado"}catch{prompt("Copia el enlace:",o.completarEnvio)}};out.push(b)}
 return out;
}
function showOrder(o){
 const box=$("detail-body"),issue=issueOf(o),c=o.customer;box.replaceChildren();
 $("detail-title").textContent="Pedido "+orderNo(o);
 const top=el("p");top.className="detail-top";top.append(statePill(o),el("span",new Date(o.created_at).toLocaleString("es-CL",{timeZone:"America/Santiago",dateStyle:"medium",timeStyle:"short"})+" · "+o.provider));box.append(top);
 if(issue){const a=el("div");a.className="issue-box "+issue.level;a.append(el("b",issue.title),el("p",issue.help));box.append(a)}
 const acts=el("div");acts.className="actions";acts.id="detail-actions";if(o.etiqueta)acts.append(labelButton(o));acts.append(...contactButtons(o,issue));box.append(acts);verifyButton(o);
 const block=(title,rows)=>{const d=el("dl");for(const [k,v] of rows)if(v){const dd=el("dd");if(v instanceof Node)dd.append(v);else dd.textContent=v;d.append(el("dt",k),dd)}box.append(el("h3",title),d)};
 block("Cliente",[["Nombre",fullName(o)],["RUT",c?.rut],["Correo",o.email],["Teléfono",c?.phone]]);
 block("Despacho",c?.address?[["Dirección",[c.address,c.unit].filter(Boolean).join(", ")],["Comuna",[c.comuna,c.region].filter(Boolean).join(", ")],["Referencia",c.notes]]:[["Dirección",o.status==="paid"?"El cliente aún no la completa":"Sin datos"]]);
 const ul=el("ul");ul.className="detail-lines";const line=(a,b,cls)=>{const li=el("li");if(cls)li.className=cls;li.append(el("span",a),el("span",b));ul.append(li)};
 for(const i of orderItems(o))line(num(i.quantity)+" × "+itemName(i),i.unitPrice!=null?money(num(i.unitPrice)*num(i.quantity)):"");
 if(num(o.discount)>0)line("Descuento"+(o.coupon?" ("+o.coupon+")":""),"−"+money(num(o.discount)));
 if(o.subtotal!=null){const ship=num(o.amount)-num(o.subtotal)+num(o.discount);line("Despacho",ship>0?money(ship):"Gratis")}
 line("Total",money(o.amount),"total");box.append(el("h3","Productos"),ul);
 const id=el("small","ID completo: "+o.id);id.className="detail-id";box.append(id);
 if(!$("detail").open)$("detail").showModal();$("detail").scrollTop=0;
}
function renderReview(){
 indexPaid();const list=commercial(),review=list.filter(o=>issueOf(o)),high=review.filter(o=>issueOf(o).level==="alta").length;
 const badge=$("review-badge");badge.textContent=review.length;badge.hidden=!review.length;badge.classList.toggle("alta",high>0);badge.setAttribute("aria-label",review.length+" por revisar");
 const dot=$("menu-dot");dot.hidden=!review.length;
 const strip=$("review-strip");strip.hidden=!review.length;strip.className="review-strip "+(high?"alta":"media");
 if(review.length)$("review-text").textContent=(review.length===1?"1 pedido por revisar":review.length+" pedidos por revisar")+(high?": "+(high===1?"1 cliente ya pagó y falta su dirección":high+" clientes ya pagaron y falta su dirección"):"");
}
function renderOrders(){
 renderReview();clear("order-rows");clear("order-views");
 for(const [key,v] of Object.entries(VIEWS)){const n=commercial().filter(v.test).length,b=el("button",v.name),c=el("span",String(n));b.type="button";b.className=(key===view?"on ":"")+(key==="review"&&n?"alert":"");b.setAttribute("aria-pressed",key===view);b.append(c);b.onclick=()=>{view=key;renderOrders()};$("order-views").append(b)}
 const list=filtered(),q=$("search").value.trim();
 for(const o of list){
  const issue=issueOf(o),tr=el("tr"),cell=(label,...kids)=>{const td=el("td");td.dataset.label=label;td.append(...kids);tr.append(td);return td};
  if(issue)tr.className="issue "+issue.level;
  const open=el("button",orderNo(o));open.type="button";open.className="link-btn order-no";open.onclick=()=>showOrder(o);
  cell("Pedido",open,el("small",day(o.created_at)));
  const who=fullName(o);cell("Cliente",el("span",who||o.email||"—"),...(who?[el("small",o.email)]:[]));
  cell("Estado",statePill(o),el("small",issue?issue.title:o.provider));
  cell("Despacho",shipLabel(o));cell("Total",money(o.amount));
  const see=el("button","Ver");see.type="button";see.className="secondary";see.setAttribute("aria-label","Ver pedido "+orderNo(o));see.onclick=()=>showOrder(o);
  const acts=el("div");acts.className="row-actions";acts.append(labelButton(o),see);cell("Acciones",acts);
  $("order-rows").append(tr);
 }
 $("orders-table").hidden=!list.length;const empty=$("orders-empty");empty.hidden=!!list.length;clear("orders-empty");
 if(!list.length){
  const elsewhere=q&&view!=="all"?commercial().filter(o=>matchesOrder(o,q)).length:0;
  empty.append(el("p",!loaded?"Cargando pedidos…":q?"Sin resultados para «"+q+"» en "+VIEWS[view].name+".":VIEWS[view].empty));
  if(elsewhere){const b=el("button","Ver "+elsewhere+" en Todos");b.type="button";b.className="secondary";b.onclick=()=>{view="all";renderOrders()};empty.append(b)}
 }
}
function openOrders(v,q=""){view=v;$("search").value=q;goTab("orders");renderOrders()}
const chartIds=["metrics","overview-metrics","overview-platforms","overview-coupons","chart","providers","client-rows","orders-chart","profit-chart","products-chart","packs-chart","status-chart","customers-chart","ticket-chart"];
const num=v=>Number.isFinite(Number(v))?Number(v):0;

/* ---------- Rango de fechas ---------- */
const todayStr=()=>day(Date.now());
const addDays=(ymd,n)=>{const d=new Date(ymd+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const spanDays=r=>Math.round((new Date(r.to+"T12:00:00Z")-new Date(r.from+"T12:00:00Z"))/864e5)+1;
const qs=r=>"from="+r.from+"&to="+r.to;
const shortDate=ymd=>{const [,m,d]=ymd.split("-");return d+"-"+m};
const range={preset:"30",from:"",to:""};
function currentRange(){
 if(range.preset==="custom"&&/^\d{4}-\d{2}-\d{2}$/.test(range.from)&&/^\d{4}-\d{2}-\d{2}$/.test(range.to)&&range.from<=range.to)return{from:range.from,to:range.to};
 const n=Number(range.preset)||30,to=todayStr();return{from:addDays(to,-(n-1)),to};
}
const prevRange=r=>{const n=spanDays(r);return{from:addDays(r.from,-n),to:addDays(r.from,-1)}};
function rangeLabel(){const r=currentRange();return r.from===r.to?shortDate(r.from):shortDate(r.from)+" → "+shortDate(r.to)+" · "+spanDays(r)+" días"}
function syncRangeUi(){
 document.querySelectorAll("[data-range]").forEach(b=>b.classList.toggle("on",b.dataset.range===range.preset));
 $("custom-range").hidden=range.preset!=="custom";
 $("range-label").textContent=rangeLabel();
}
function reloadActive(){
 if(activeTab==="health")return loadHealth();
 if(activeTab==="traffic")loadTraffic();
 return load();
}
document.querySelectorAll("[data-range]").forEach(b=>b.onclick=()=>{
 range.preset=b.dataset.range;
 if(range.preset==="custom"){const r=currentRange();$("from").value=range.from||r.from;$("to").value=range.to||r.to;$("from").max=$("to").max=todayStr();syncRangeUi();return}
 syncRangeUi();reloadActive();
});
$("apply-range").onclick=()=>{
 const f=$("from").value,t=$("to").value,max=todayStr();
 if(!f||!t||f>t||t>max){$("notice").textContent="Elige un rango válido: la fecha inicial no puede ser posterior a la final ni futura.";return}
 if(spanDays({from:f,to:t})>366){$("notice").textContent="El rango máximo es de 366 días.";return}
 range.from=f;range.to=t;range.preset="custom";syncRangeUi();reloadActive();
};

/* ---------- Utilidades de gráficos ---------- */
function pageLabel(raw){let u;try{u=new URL(raw||"/","https://x.cl")}catch{return "Otra página"}const path=u.pathname.replace(/\/+$/,"")||"/",prod=u.searchParams.get("producto"),name=t=>String(t||"").replace(/[-_]+/g," ").replace(/^./,c=>c.toUpperCase());const prods={berberina:"Berberina",magnesio:"Magnesio"};if(path==="/"||path==="/index.html")return prod&&prods[prod]?"Tienda · "+prods[prod]:"Inicio (tienda)";let m=path.match(/^\/producto\/([^/]+)/);if(m)return "Producto · "+(prods[m[1]]||name(m[1]));m=path.match(/^\/advertorial\/([^/]+)/);if(m)return "Advertorial · "+name(m[1]);if(path==="/admin")return "Panel admin";if(path==="/prueba")return "Página de prueba";return name(path.split("/").pop()||path)}
function pageSummary(rows){const map=new Map();for(const r of rows){const k=pageLabel(r.pagina);map.set(k,(map.get(k)||0)+Number(r.vistas||0))}return [...map].sort((a,b)=>b[1]-a[1]).slice(0,12)}
const NET=[[/facebook|^fb$|meta|fbclid/,"Meta","#1877f2","f"],[/instagram|^ig$/,"Instagram","#c13584","IG"],[/tiktok/,"TikTok","#111","TT"],[/google|gclid|adwords/,"Google","#ea4335","G"],[/youtube|youtu\.be/,"YouTube","#e00","YT"],[/mercado\s?libre|mercadolibre|^ml$/,"Mercado Libre","#c9a400","ML"],[/whatsapp|wa\.me|^wa$/,"WhatsApp","#25a244","WA"],[/mercado\s?pago/,"Mercado Pago","#00a0e3","MP"],[/mail|correo/,"Email","#6b7a90","@"],[/directo|direct/,"Directo","#254c39","→"]];
function netLabel(raw,text){const name=String(raw||""),low=name.toLowerCase(),hit=NET.find(n=>n[0].test(low)),row=el("span"),badge=el("i",hit?hit[3]:"🌐"),txt=el("span",text||name);row.className="net-label";badge.className="net-badge";badge.style.background=hit?hit[2]:"#8a938d";badge.setAttribute("aria-hidden","true");row.title=text||name;row.append(badge,txt);return row}
function bars(id,entries,format=String){const root=$(id);root.replaceChildren();if(!entries.length||entries.every(([,v])=>!v)){root.append(el("p","Sin datos en el periodo."));return}const max=Math.max(1,...entries.map(([,v])=>Math.abs(v)));for(const [label,value] of entries){const r=el("div"),track=el("div"),b=el("div");r.className="dash-bar-row";track.className="dash-track";b.className="dash-fill"+(value<0?" negative":"");b.style.width=Math.abs(value)/max*100+"%";track.append(b);const lab=typeof label==="string"?el("span",label):label;if(typeof label==="string")lab.title=label;r.append(lab,track,el("strong",format(value)));root.append(r)}}
const compact=v=>{const a=Math.abs(v),s=v<0?"-":"";return a>=1e6?s+(a/1e6).toFixed(a>=1e7?0:1).replace(".0","")+" M":a>=1e3?s+Math.round(a/1e3)+" mil":s+Math.round(a)};
const NS="http://www.w3.org/2000/svg";
function svgEl(tag,attrs){const e=document.createElementNS(NS,tag);Object.entries(attrs||{}).forEach(([k,v])=>e.setAttribute(k,String(v)));return e}
let gradientSeq=0;
function trend(id,entries,format=money,axis=compact,color="#34794d"){
 const root=$(id);root.replaceChildren();
 if(!entries.length||entries.every(([,v])=>!v)){root.append(el("p","Sin datos en el periodo."));return}
 const w=760,h=260,pl=54,pr=16,pt=14,pb=30,n=entries.length;
 const low=Math.min(0,...entries.map(([,v])=>v)),max=Math.max(1,...entries.map(([,v])=>v)),high=max+(max-low)*.06;
 const y=v=>pt+(high-v)/(high-low)*(h-pt-pb),x=i=>pl+(n===1?(w-pl-pr)/2:i/(n-1)*(w-pl-pr));
 const wrap=el("div");wrap.className="trend-wrap";
 const svg=svgEl("svg",{viewBox:"0 0 "+w+" "+h,role:"img","aria-label":"Gráfico de tendencia; el detalle está disponible debajo"});svg.classList.add("trend-svg");
 const gid="g"+(++gradientSeq),defs=svgEl("defs"),grad=svgEl("linearGradient",{id:gid,x1:0,y1:0,x2:0,y2:1});
 grad.append(svgEl("stop",{offset:"0%","stop-color":color,"stop-opacity":.28}),svgEl("stop",{offset:"100%","stop-color":color,"stop-opacity":0}));defs.append(grad);svg.append(defs);
 for(let i=0;i<=4;i++){const v=low+(high-low)*i/4,yy=y(v);svg.append(svgEl("line",{x1:pl,y1:yy,x2:w-pr,y2:yy,stroke:"#e3ebe4","stroke-dasharray":"3 5"}));const t=svgEl("text",{x:pl-8,y:yy+4,"text-anchor":"end",fill:"#6b8071","font-size":11});t.textContent=axis(v);svg.append(t)}
 const ticks=Math.min(n,6);for(let k=0;k<ticks;k++){const i=ticks===1?0:Math.round(k*(n-1)/(ticks-1)),t=svgEl("text",{x:x(i),y:h-8,"text-anchor":k===0?"start":k===ticks-1?"end":"middle",fill:"#6b8071","font-size":11});t.textContent=shortDate(entries[i][0]);svg.append(t)}
 const pts=entries.map(([,v],i)=>x(i)+","+y(v));
 if(n>1)svg.append(svgEl("polygon",{points:x(0)+","+y(0>low?0:low)+" "+pts.join(" ")+" "+x(n-1)+","+y(0>low?0:low),fill:"url(#"+gid+")"}));
 svg.append(svgEl("polyline",{points:pts.join(" "),fill:"none",stroke:color,"stroke-width":2.5,"stroke-linejoin":"round","stroke-linecap":"round"}));
 if(n<=45)entries.forEach(([,v],i)=>svg.append(svgEl("circle",{cx:x(i),cy:y(v),r:3,fill:"#fff",stroke:color,"stroke-width":2})));
 const guide=svgEl("line",{y1:pt,y2:h-pb,stroke:color,"stroke-opacity":.35,visibility:"hidden"}),dot=svgEl("circle",{r:5.5,fill:color,stroke:"#fff","stroke-width":2,visibility:"hidden"});svg.append(guide,dot);
 const tip=el("div");tip.className="trend-tip";tip.hidden=true;
 const move=ev=>{const rect=svg.getBoundingClientRect(),px=(ev.clientX-rect.left)/rect.width*w;let i=n===1?0:Math.round((px-pl)/(w-pl-pr)*(n-1));i=Math.max(0,Math.min(n-1,i));const [d,v]=entries[i];guide.setAttribute("x1",x(i));guide.setAttribute("x2",x(i));dot.setAttribute("cx",x(i));dot.setAttribute("cy",y(v));guide.setAttribute("visibility","visible");dot.setAttribute("visibility","visible");tip.replaceChildren(el("small",d),el("strong",format(v)));tip.hidden=false;const left=x(i)/w*rect.width;tip.style.left=Math.max(60,Math.min(rect.width-60,left))+"px"};
 svg.addEventListener("pointermove",move);svg.addEventListener("pointerleave",()=>{guide.setAttribute("visibility","hidden");dot.setAttribute("visibility","hidden");tip.hidden=true});
 wrap.append(svg,tip);root.append(wrap);
 const detail=el("details"),summary=el("summary","Ver detalle por día");detail.append(summary);const table=el("table"),body=el("tbody");entries.forEach(([d,v])=>row(body,[d,format(v)]));table.append(body);detail.append(table);root.append(detail);
}

/* ---------- Resumen ---------- */
function summarize(list){
 const real=list.filter(o=>!isTest(o)),paid=real.filter(o=>o.status==="paid"),emails=new Set();let units=0;
 for(const o of paid){emails.add(String(o.email||"").trim().toLowerCase());for(const i of Array.isArray(o.items)?o.items:[])if(["berberina","magnesio"].includes(i.id))units+=num(i.quantity)}
 const total=paid.reduce((s,o)=>s+num(o.amount),0);
 return{total,count:paid.length,ticket:paid.length?total/paid.length:0,units,buyers:emails.size};
}
function delta(cur,prev){
 if(prev==null)return null;
 if(!prev)return cur>0?{text:"nuevo",dir:"up"}:null;
 const p=(cur-prev)/prev*100;if(Math.abs(p)<.05)return{text:"sin cambios",dir:"flat"};
 return{text:(p>0?"▲ ":"▼ ")+Math.abs(p).toFixed(1).replace(".",",")+"%",dir:p>0?"up":"down"};
}
function render(){chartIds.forEach(clear);const real=commercial(),paid=real.filter(o=>o.status==="paid"),total=paid.reduce((s,o)=>s+num(o.amount),0),customers=new Map(),days=new Map(),products=new Map(),packs=new Map(),status=new Map();let units=0,profit=0,profitComplete=true;
const r=currentRange();for(let d=r.from;d<=r.to;d=addDays(d,1))days.set(d,{sales:0,orders:0,profit:0});
for(const o of real){const key=String(o.email||"").trim().toLowerCase();const c=customers.get(key)||{count:0,paid:0,total:0};c.count++;status.set(states[o.status]||o.status,(status.get(states[o.status]||o.status)||0)+1);if(o.status==="paid"){c.paid++;c.total+=num(o.amount);const d=day(o.created_at),v=days.get(d)||{sales:0,orders:0,profit:0};v.sales+=num(o.amount);v.orders++;let q=0;for(const item of Array.isArray(o.items)?o.items:[]){if(!["berberina","magnesio"].includes(item.id))continue;const count=num(item.quantity);q+=count;products.set(item.id,(products.get(item.id)||0)+count)}units+=q;if(q>0)packs.set(q,(packs.get(q)||0)+1);if(q>0&&o.subtotal!=null&&o.discount!=null){const gain=num(o.subtotal)-num(o.discount)-q*8000;profit+=gain;v.profit+=gain}else profitComplete=false;days.set(d,v)}if(key)customers.set(key,c)}
const paidCustomers=[...customers.values()].filter(c=>c.paid>0),repeat=paidCustomers.filter(c=>c.paid>1).length;const partial=coverage.some(s=>s.error||s.partial);
const cur=summarize(orders),prev=prevOrders?summarize(prevOrders):null;
const cards=[["Ingresos pagados",money(total),delta(cur.total,prev?.total)],["Ganancia bruta estimada",profitComplete?money(profit):"Datos incompletos",null],["Pedidos pagados",paid.length,delta(cur.count,prev?.count)],["Ticket promedio",paid.length?money(Math.round(total/paid.length)):"—",delta(cur.ticket,prev?.ticket)],["Unidades vendidas",units,delta(cur.units,prev?.units)],["Clientes compradores",paidCustomers.length,delta(cur.buyers,prev?.buyers)],["Pedidos pendientes",real.filter(o=>o.status==="pending"||o.status==="creating").length,null],["Pagados / pedidos",real.length?Math.round(paid.length/real.length*100)+"%":"—",null]];
for(const [name,value,dl] of cards){const card=el("div");card.className="metric";card.append(el("small",name),el("strong",value));if(dl){const em=el("em",dl.text+" vs periodo anterior");em.className="delta "+dl.dir;card.append(em)}$("metrics").append(card)}$("sales-total").textContent=money(total);
const timeline=[...days].sort(([a],[b])=>a.localeCompare(b));trend("chart",timeline.map(([d,v])=>[d,v.sales]));trend("orders-chart",timeline.map(([d,v])=>[d,v.orders]),String,compact,"#2f6f8f");if(profitComplete)trend("profit-chart",timeline.map(([d,v])=>[d,v.profit]),money,compact,"#7a5ea8");else $("profit-chart").append(el("p","No hay suficiente información para calcular el margen de todos los pedidos."));bars("products-chart",[...products].map(([k,v])=>[k==="berberina"?"Berberina":"Magnesio",v]));bars("packs-chart",[...packs].sort((a,b)=>a[0]-b[0]).map(([q,n])=>[q+" un.",n]));bars("status-chart",[...status]);bars("providers",coverage.filter(s=>!s.error).map(s=>[s.provider,paid.filter(o=>o.provider===s.provider).reduce((a,o)=>a+num(o.amount),0)]),money);for(const s of coverage.filter(s=>s.error))$("providers").append(el("p",s.provider+": no disponible"));bars("customers-chart",[["1 compra",paidCustomers.length-repeat],["2 o más",repeat]]);trend("ticket-chart",timeline.map(([d,v])=>[d,v.orders?Math.round(v.sales/v.orders):0]),money,compact,"#b5762a");for(const [email,c] of customers)row($("client-rows"),[email,c.count,c.paid,money(c.total)]);renderOverview(paid);renderOrders();$("notice").textContent=(partial?"Datos parciales: "+coverage.filter(s=>s.error||s.partial).map(s=>s.provider).join(", ")+". ":"")+"";
}
/* ---------- Panorama: tráfico, contactos y cupones ---------- */
function renderOverview(paid){
 ["overview-metrics","overview-platforms","overview-coupons"].forEach(clear);
 const t=overview?.traffic?.totales,pct=(a,b)=>b?(Math.round(a/b*1000)/10).toString().replace(".",",")+"%":"—";
 const withCoupon=paid.filter(o=>o.coupon),couponTotal=withCoupon.reduce((s,o)=>s+num(o.amount),0);
 const cards=[
  ["Visitas (sesiones)",t?String(t.sesiones??0):"—",t?(t.visitantes??0)+" visitantes únicos":"Tráfico no disponible"],
  ["Conversión web",t?pct(paid.length,t.sesiones):"—",t?paid.length+" pagos / "+(t.sesiones??0)+" sesiones":""],
  ["Contactos nuevos",overview&&overview.leads!=null?String(overview.leads):"—",overview&&overview.leads!=null?"Correos del popup y del 10 %":"No disponible"],
  ["Ventas con cupón",String(withCoupon.length),money(couponTotal)]
 ];
 for(const [name,value,sub] of cards){const c=el("div");c.className="metric";c.append(el("small",name),el("strong",value));if(sub)c.append(el("em",sub));$("overview-metrics").append(c)}
 const plats=overview?.traffic?.plataformas||[];
 if(!overview?.traffic)$("overview-platforms").append(el("p","Tráfico no disponible."));
 else bars("overview-platforms",plats.slice(0,6).map(x=>[netLabel(x.nombre,x.nombre+" · "+x.sesiones+" visitas"),num(x.compras)]));
 const byCode=new Map();for(const o of withCoupon){const v=byCode.get(o.coupon)||{n:0,total:0};v.n++;v.total+=num(o.amount);byCode.set(o.coupon,v)}
 if(!byCode.size){$("overview-coupons").append(el("p",orders.some(o=>"coupon" in o)?"Aún no hay ventas con cupón en el periodo.":"Se empezará a medir con los próximos pedidos."));return}
 bars("overview-coupons",[...byCode].sort((a,b)=>b[1].total-a[1].total).map(([code,v])=>[code+" · "+v.n+(v.n===1?" pedido":" pedidos"),v.total]),money);
}
async function fetchOverview(r){try{const res=await fetch("/api/admin?section=overview&"+qs(r),{headers:{Authorization:"Bearer "+token},cache:"no-store"});return res.ok?await res.json():null}catch{return null}}
async function fetchOrders(r){const res=await fetch("/api/admin?"+qs(r),{headers:{Authorization:"Bearer "+token},cache:"no-store"});const d=await res.json();if(res.status===401){logout();throw Error("Sesión vencida")}if(!res.ok)throw Error(d.error);return d}
async function load(){if(!token)return;loaded=false;$("export").disabled=true;$("notice").textContent="Consultando pedidos…";const r=currentRange();try{const [cur,prev,ov]=await Promise.all([fetchOrders(r),fetchOrders(prevRange(r)).catch(()=>null),fetchOverview(r)]);overview=ov;orders=cur.orders;coverage=cur.coverage;prevOrders=prev?prev.orders:null;loaded=true;render();$("export").disabled=false}catch(e){orders=[];prevOrders=null;coverage=[];chartIds.forEach(clear);renderOrders();$("orders-empty").textContent="No se pudieron cargar los pedidos.";$("sales-total").textContent="";$("notice").textContent=e.message}}
function logout(){forgetToken();token="";orders=[];prevOrders=null;overview=null;coverage=[];loaded=false;stopHealthTimer();$("review-strip").hidden=true;$("review-badge").hidden=true;$("menu-dot").hidden=true;$("global-search").value="";$("search").value="";closeSearch();[...chartIds,"order-rows","order-views","orders-empty","price-rows","promo-rows","traffic-metrics","traffic-funnel","traffic-days","traffic-platforms","traffic-platform-sales","traffic-sources","traffic-campaigns","traffic-clicks","traffic-pages","traffic-devices","traffic-cities","health-services","health-orders","health-env"].forEach(clear);$("sales-total").textContent="";clear("detail-body");if($("detail").open)$("detail").close();$("panel").hidden=true;$("login").hidden=false;$("auth").reset()}
const TOKEN_KEY="np-admin-token";
function saveToken(t){try{localStorage.setItem(TOKEN_KEY,t)}catch{}}
function forgetToken(){try{localStorage.removeItem(TOKEN_KEY)}catch{}}
async function enter(d){token=d.token;saveToken(token);$("auth").reset();$("login").hidden=true;$("panel").hidden=false;syncRangeUi();await load()}
async function googleCredential(resp){$("login-error").textContent="";try{const r=await fetch("/api/admin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({credential:resp.credential})});const d=await r.json();if(!r.ok)throw Error(d.error);await enter(d)}catch(e){$("login-error").textContent=e.message}}
fetch("/api/admin?section=config",{cache:"no-store"}).then(r=>r.ok?r.json():{}).then(c=>{if(!c.passwordLogin)$("auth").hidden=true;if(!c.googleClientId)return;const s=document.createElement("script");s.src="https://accounts.google.com/gsi/client";s.async=true;s.onload=()=>{google.accounts.id.initialize({client_id:c.googleClientId,callback:googleCredential,auto_select:false});google.accounts.id.renderButton($("google-btn"),{theme:"outline",size:"large",text:"signin_with",locale:"es"})};document.head.append(s)}).catch(()=>{});
$("auth").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,b=form.querySelector("button");b.disabled=true;$("login-error").textContent="";try{const r=await fetch("/api/admin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(form)))});const d=await r.json();if(!r.ok)throw Error(d.error);await enter(d)}catch(e){$("login-error").textContent=e.message}finally{b.disabled=false}};
const TABS=["summary","orders","clients","products","promotions","traffic","coupons","leads","emails","contact-links","health"],RANGE_TABS=["summary","orders","clients","traffic"];
const goTab=id=>document.querySelector('[data-tab="'+id+'"]')?.click();
document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{activeTab=b.dataset.tab;for(const id of TABS)$(id).hidden=id!==activeTab;document.querySelectorAll("[data-tab]").forEach(x=>x.classList.toggle("active",x===b));$("heading").textContent={summary:"Resumen de ventas",orders:"Pedidos",clients:"Clientes",products:"Productos y precios",promotions:"Promociones",traffic:"Tráfico y clics",coupons:"Cupones",leads:"Contactos",emails:"Envío de correos","contact-links":"Redes y contacto",health:"Estado de APIs"}[activeTab];$("range").hidden=!RANGE_TABS.includes(activeTab);if(activeTab!=="health")stopHealthTimer();scrollTo(0,0);if(activeTab==="products")loadPrices();if(activeTab==="promotions")loadPromotions();if(activeTab==="traffic")loadTraffic();if(activeTab==="leads")loadLeads();if(activeTab==="emails")loadBulk();if(activeTab==="coupons")loadCoupons();if(activeTab==="contact-links")loadContactLinks();if(activeTab==="health")loadHealth()});
let leadRows=[];
async function loadLeads(){if(!token)return;clear("leads-rows");$("leads-status").textContent="Consultando contactos…";try{const r=await fetch("/api/admin?section=leads",{headers:{Authorization:"Bearer "+token},cache:"no-store"});const d=await r.json();if(r.status===401){logout();return}if(!r.ok)throw Error(d.error);leadRows=d.leads;const bajas=leadRows.filter(l=>l.baja).length;$("leads-status").textContent=leadRows.length?leadRows.length+" contactos"+(bajas?" ("+bajas+" dados de baja)":"")+".":"Aún no hay contactos.";const t=el("table");t.className="table";const h=el("tr");for(const c of["Fecha","Correo","Celular","Correos"])h.append(el("th",c));t.append(h);for(const l of leadRows){const tr=el("tr");tr.append(el("td",new Date(l.created_at).toLocaleString("es-CL",{timeZone:"America/Santiago"})),el("td",l.email),el("td",l.telefono||"—"),el("td",l.baja?"Dado de baja":"Activo"));t.append(tr)}$("leads-rows").append(t)}catch(e){$("leads-status").textContent=e.message}}
/* ---------- Envío de correos ---------- */
const BULK_STATES={pendiente:"Pendiente",cancelado:"Cancelado",enviando:"Enviando…",completado:"Completado",parcial:"Parcial",fallido:"Fallido",enviado:"Enviado"};
const fmtDate=s=>s?new Date(s).toLocaleString("es-CL",{timeZone:"America/Santiago"}):"—";
const pill=e=>{const p=el("span",BULK_STATES[e]||e);p.className="bulk-pill "+e;return p};
let bulkInfo=null,bulkPreview=null;
async function bulkApi(method,body,query=""){const r=await fetch("/api/admin?section=bulk-email"+query,{method,headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,cache:"no-store"});const d=await r.json().catch(()=>({}));if(r.status===401){logout();throw Error("Sesión vencida")}if(!r.ok)throw Error(d.error||"Error "+r.status);return d}
const chosen=()=>[...document.querySelectorAll("#bulk-types input:checked")].map(i=>i.value);
function syncOpen(){const c=chosen();$("bulk-open").disabled=!c.length||!bulkInfo?.listo||!bulkInfo?.resend;$("bulk-open").textContent=c.length?"Continuar con "+c.length+(c.length>1?" tipos":" tipo"):"Elige al menos un tipo"}
async function loadBulk(){
 clear("bulk-types");clear("bulk-log");$("bulk-note").textContent="Calculando destinatarios…";$("bulk-log-status").textContent="";
 try{
  bulkInfo=await bulkApi("GET");
  const notes=[];
  if(!bulkInfo.resend)notes.push("Falta RESEND_API_KEY en Vercel: no se pueden enviar correos.");
  if(!bulkInfo.listo)notes.push("Para enviar falta crear las tablas del log en Supabase (migración 20261213_np_envios_masivos.sql).");
  if(bulkInfo.error)notes.push(bulkInfo.error);
  notes.push(...bulkInfo.avisos);
  if(bulkInfo.bajas)notes.push(bulkInfo.bajas+" personas se dieron de baja y no reciben correos.");
  $("bulk-note").textContent=notes.join(" ");
  for(const t of bulkInfo.tipos){
   const lab=el("label"),cb=el("input"),num=el("span",t.cantidad==null?"—":String(t.cantidad));
   lab.className="bulk-type"+(t.cantidad?"":" vacio");cb.type="checkbox";cb.value=t.id;cb.disabled=!t.cantidad;cb.onchange=syncOpen;num.className="bulk-num";num.title="Personas";
   lab.append(cb,el("b",t.nombre),num,el("small",t.descripcion));$("bulk-types").append(lab)
  }
  syncOpen();renderBulkLog();
 }catch(e){$("bulk-note").textContent=e.message}
}
function renderBulkLog(){
 clear("bulk-log");const rows=bulkInfo?.historial||[];
 if(!bulkInfo?.listo){$("bulk-log-status").textContent="El log se activa al crear las tablas en Supabase.";return}
 $("bulk-log-status").textContent=rows.length?"":"Aún no se ha enviado ningún correo.";if(!rows.length)return;
 const t=el("table"),h=el("tr");for(const c of["Fecha","Enviado por","Tipo","Asunto","Destinatarios","Enviados","Fallidos","Estado","Error",""])h.append(el("th",c));t.append(h);
 for(const r of rows){
  const acts=el("div"),ver=el("button","Ver");ver.onclick=()=>showBulkDetail(r);acts.append(ver);
  if(r.fallidos>0&&r.estado!=="enviando"){const re=el("button","Reintentar fallidos y pendientes");re.className="bulk-secondary";re.onclick=()=>retryBulk(r,re);acts.append(" ",re)}
  const tr=el("tr");tr.append(el("td",fmtDate(r.created_at)),el("td",r.admin||"—"),el("td",(r.prueba?"[Prueba] ":"")+r.tipo_nombre),el("td",r.asunto),el("td",String(r.destinatarios)),el("td",String(r.enviados)),el("td",String(r.fallidos)));
  const st=el("td");st.append(pill(r.estado));const ac=el("td");ac.append(acts);tr.append(st,el("td",r.error||"—"),ac);t.append(tr)
 }
 $("bulk-log").append(t)
}
function openDetail(title,headers,rows,searchable){
 $("bulk-detail-title").textContent=title;const box=$("bulk-detail-rows"),q=$("bulk-detail-search");q.hidden=!searchable;q.value="";
 const draw=()=>{box.replaceChildren();const f=q.value.trim().toLowerCase(),list=f?rows.filter(r=>r.key.includes(f)):rows;if(!list.length){box.append(el("p","Sin registros."));return}const t=el("table"),h=el("tr");for(const c of headers)h.append(el("th",c));t.append(h);for(const r of list.slice(0,2000)){const tr=el("tr");for(const v of r.cells){const td=el("td");if(v instanceof Node)td.append(v);else td.textContent=v??"—";tr.append(td)}t.append(tr)}box.append(t);if(list.length>2000)box.append(el("p","Mostrando 2000 de "+list.length+"."))};
 q.oninput=draw;draw();if(!$("bulk-detail").open)$("bulk-detail").showModal()
}
async function showBulkDetail(r){
 openDetail("Cargando…",[],[],false);
 try{const d=await bulkApi("GET",null,"&envio="+r.id);openDetail((r.prueba?"[Prueba] ":"")+r.tipo_nombre+" · "+r.asunto+" · "+fmtDate(r.created_at),["Correo","Estado","Error","Hora"],d.detalle.map(x=>({key:x.email,cells:[x.email,pill(x.estado),x.error||"—",fmtDate(x.updated_at)]})),true)}
 catch(e){openDetail(e.message,[],[],false)}
}
$("bulk-detail-close").onclick=()=>$("bulk-detail").close();
async function retryBulk(r,btn){
 if(!confirm("¿Reintentar el envío a los "+r.fallidos+" correos que fallaron en «"+r.asunto+"»?"))return;
 btn.disabled=true;btn.textContent="Enviando…";
 try{const d=await bulkApi("PATCH",{reintentar:r.id});const e=d.envios[0];$("bulk-note").textContent="Reintento listo: "+e.enviados+" enviados, "+e.fallidos+" sin enviar."+(e.aviso?" "+e.aviso:"")}
 catch(e){$("bulk-note").textContent=e.message}
 loadBulk()
}
function syncBulkSend(){const n=bulkPreview?.total||0;$("bulk-send").disabled=!$("bulk-check").checked||!n;$("bulk-send").textContent="Enviar "+n+" correos"}
$("bulk-open").onclick=async()=>{
 const tipos=chosen();if(!tipos.length)return;
 $("bulk-open").disabled=true;$("bulk-note").textContent="Preparando la lista…";
 try{bulkPreview=await bulkApi("GET",null,"&tipos="+encodeURIComponent(tipos.join(",")))}catch(e){$("bulk-note").textContent=e.message;syncOpen();return}
 $("bulk-note").textContent="";syncOpen();
 const n=bulkPreview.total,byId=Object.fromEntries(bulkInfo.tipos.map(t=>[t.id,t]));
 $("bulk-count").textContent="Se enviarán "+n+" correos"+(n?", uno por persona":"")+". Este envío no se puede deshacer.";
 clear("bulk-summary");const ul=el("ul");for(const id of tipos)ul.append(el("li",byId[id].nombre+": "+(bulkPreview.porTipo[id]||0)+" correos"+((bulkPreview.porTipo[id]||0)<byId[id].cantidad?" ("+(byId[id].cantidad-(bulkPreview.porTipo[id]||0))+" ya reciben otro tipo elegido)":"")));$("bulk-summary").append(ul);
 clear("bulk-editors");
 for(const id of tipos){const t=byId[id],box=el("div"),sub=el("input"),msg=el("textarea"),l1=el("label","Asunto"),l2=el("label","Mensaje");box.className="bulk-editor";box.dataset.tipo=id;sub.maxLength=150;sub.value=t.asunto;sub.className="bulk-subject";msg.rows=8;msg.maxLength=5000;msg.value=t.mensaje;msg.className="bulk-message";l1.append(sub);l2.append(msg);box.append(el("h3",t.nombre+" · "+(bulkPreview.porTipo[id]||0)+" correos"),l1,l2);$("bulk-editors").append(box)}
 $("bulk-check-text").textContent="Confirmo que quiero enviar "+n+" correos.";
 $("bulk-check").checked=false;$("bulk-error").textContent="";syncBulkSend();$("bulk-dialog").showModal()
};
$("bulk-people").onclick=()=>{
 const p=bulkPreview?.personas||[];
 openDetail("Personas que recibirán el correo ("+p.length+")",["Correo","Recibirá","También está en","Veces que le hemos escrito","Último correo"],p.map(x=>({key:x.email,cells:[x.email,x.tipo_nombre,x.tambien.length?x.tambien.join(", "):"—",String(x.veces),fmtDate(x.ultimo)]})),true)
};
const editorPayload=()=>[...document.querySelectorAll("#bulk-editors .bulk-editor")].map(b=>({id:b.dataset.tipo,asunto:b.querySelector(".bulk-subject").value,mensaje:b.querySelector(".bulk-message").value}));
$("bulk-check").onchange=syncBulkSend;
$("bulk-cancel").onclick=()=>$("bulk-dialog").close();
$("bulk-test-send").onclick=async()=>{
 const b=$("bulk-test-send"),mail=$("bulk-test-email").value.trim();if(!mail){$("bulk-error").textContent="Escribe el correo para la prueba.";return}
 b.disabled=true;$("bulk-error").textContent="Enviando prueba…";
 try{const d=await bulkApi("PATCH",{tipos:editorPayload(),prueba:mail});const ok=d.envios.reduce((n,e)=>n+e.enviados,0);$("bulk-error").textContent=ok?"Prueba enviada a "+mail+" ("+ok+(ok>1?" correos, uno por tipo).":" correo)."):"La prueba falló; revisa el log."}
 catch(e){$("bulk-error").textContent=e.message}
 b.disabled=false
};
$("bulk-send").onclick=async()=>{
 const n=bulkPreview?.total||0;if(!$("bulk-check").checked||!n)return;
 const b=$("bulk-send");b.disabled=true;$("bulk-cancel").disabled=true;b.textContent="Enviando… no cierres esta ventana";$("bulk-error").textContent="";
 try{const d=await bulkApi("PATCH",{tipos:editorPayload(),confirmar:n});$("bulk-dialog").close();const ok=d.envios.reduce((a,e)=>a+e.enviados,0),bad=d.envios.reduce((a,e)=>a+e.fallidos,0);const aviso=d.envios.map(e=>e.aviso).find(Boolean);$("bulk-note").textContent="Envío terminado: "+ok+" enviados"+(bad?", "+bad+" sin enviar (puedes reintentarlos en el log).":".")+(aviso?" "+aviso:"")}
 catch(e){$("bulk-error").textContent=e.message;syncBulkSend()}
 $("bulk-cancel").disabled=false;const note=$("bulk-note").textContent;await loadBulk();if(note.startsWith("Envío terminado"))$("bulk-note").textContent=note+" "+$("bulk-note").textContent
};
$("leads-export").onclick=()=>{const q=v=>'"'+String(v).replace(/"/g,'""').replace(/^[=+\-@]/,"'$&")+'"';const csv=["fecha,correo,celular",...leadRows.map(l=>[l.created_at,l.email,l.telefono].map(q).join(","))].join("\n");const a=el("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="contactos.csv";a.click()};
$("refresh").onclick=reloadActive;$("logout").onclick=logout;$("search").oninput=renderOrders;$("review-go").onclick=()=>openOrders("review");$("close-detail").onclick=()=>$("detail").close();
$("export").onclick=()=>{if(!loaded)return;const csv=v=>'"'+String(v??"").replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')+'"';const lines=[["ID","Fecha","Correo","Pasarela","Estado","Monto","Despacho"],...filtered().map(o=>[o.id,o.created_at,o.email,o.provider,o.status,o.amount,shipText(o)||shipLabel(o)])];const url=URL.createObjectURL(new Blob(["﻿"+lines.map(l=>l.map(csv).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=el("a");a.href=url;a.download="nutricion-pura-pedidos.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};

async function loadPrices(){if(!token)return;clear("price-rows");$("price-status").textContent="Consultando precios…";try{const r=await fetch("/api/admin?section=prices",{headers:{Authorization:"Bearer "+token},cache:"no-store"});const d=await r.json();if(r.status===401){logout();return}if(!r.ok)throw Error(d.error);$("price-status").textContent=d.editable?"Escribe el precio web (lo que paga el cliente); el sistema calcula el precio real.":"Falta activar la tabla de precios en Supabase. Valores actuales sin cambios.";for(const [id,name] of [["berberina","Berberina Nutre Pure"],["magnesio","Magnesium Complex Nutre Pure"]]){const form=el("form"),label=el("label",name+" · precio web (lo que paga el cliente)"),input=el("input"),preview=el("p"),button=el("button","Guardar precio");form.className="price-editor";input.type="number";input.min=1000;input.max=1000000;input.step=1;input.required=true;input.value=d.promotions?.[id]?.[1]??(d.prices[id]-Math.round(d.prices[id]*.1));input.disabled=!d.editable;button.disabled=!d.editable;const baseOf=w=>{const b=Math.round(w/.9);for(const c of [b,b-1,b+1,b-2,b+2])if(c-Math.round(c*.1)===w)return c;return NaN};const update=()=>{const n=Number(input.value),b=baseOf(n);preview.textContent=Number.isFinite(b)?"Precio real calculado: "+money(b)+" · el cliente paga "+money(n)+" al aplicar el 10 % web":"Ingresa un precio web válido"};input.oninput=update;update();label.append(input);form.append(label,preview,button);form.onsubmit=async e=>{e.preventDefault();const webPrice=Number(input.value);if(!Number.isInteger(webPrice)||webPrice<1000||webPrice>1000000||!Number.isFinite(baseOf(webPrice)))return;if(!confirm("¿Cambiar "+name+" a "+money(webPrice)+" web (precio real "+money(baseOf(webPrice))+")?"))return;button.disabled=true;try{const res=await fetch("/api/admin?section=prices",{method:"PATCH",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({id,webPrice,previousPrice:d.prices[id]})});const result=await res.json();if(res.status===401){logout();return}if(!res.ok)throw Error(result.error);await loadPrices();$("price-status").textContent="Precio guardado correctamente."}catch(e){$("price-status").textContent=e.message;button.disabled=false}};$("price-rows").append(form)}}catch(e){$("price-status").textContent=e.message}}

const packSuggestion=[15000,25000,36990,48990,59990,69990,79990];
async function loadPromotions(){if(!token)return;clear("promo-rows");$("promo-status").textContent="Consultando promociones…";try{const r=await fetch("/api/admin?section=promotions",{headers:{Authorization:"Bearer "+token},cache:"no-store"});const d=await r.json();if(r.status===401){logout();return}if(!r.ok)throw Error(d.error);$("promo-status").textContent=d.promoEditable?"Activa y publica los packs. Los importes sugeridos se ajustan al precio de cada producto.":"Falta ejecutar la migración SQL de promociones.";for(const [id,name] of [["berberina","Berberina"],["magnesio","Magnesio"]]){const form=el("form"),controls=[];form.className="price-editor";form.append(el("h3",name));const reference=Math.min(15000,d.prices[id]-Math.round(d.prices[id]*.1));for(let q=1;q<=7;q++){const row=el("div"),check=el("input"),input=el("input"),label=el("label",q+" un."),unit=el("small");row.className="promo-editor-row";check.type="checkbox";check.checked=Object.hasOwn(d.promotions?.[id]||{},q);check.setAttribute("aria-label","Activar pack "+q);input.type="number";input.min=1000;input.max=7000000;input.step=1;input.value=d.promotions?.[id]?.[q]??packSuggestion[q-1];input.setAttribute("aria-label","Precio pack "+q);const preview=()=>{unit.textContent=money(Math.round(Number(input.value)/q))+" / unidad · Ganancia bruta "+money(Number(input.value)-8000*q)};input.oninput=preview;preview();check.disabled=!d.promoEditable;input.disabled=!d.promoEditable;controls.push({q,check,input});row.append(check,label,input,unit);form.append(row)}const save=el("button","Publicar promociones");save.disabled=!d.promoEditable;form.append(save);form.onsubmit=async e=>{e.preventDefault();const promotions=Object.fromEntries(controls.filter(c=>c.check.checked).map(c=>[c.q,Number(c.input.value)]));if(!confirm("¿Publicar promociones de "+name+"?"))return;save.disabled=true;try{const r=await fetch("/api/admin?section=promotions",{method:"PATCH",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({id,promotions})});const d=await r.json();if(r.status===401){logout();return}if(!r.ok)throw Error(d.error);await loadPromotions();$("promo-status").textContent="Promociones publicadas."}catch(e){$("promo-status").textContent=e.message;save.disabled=false}};$("promo-rows").append(form)}}catch(e){$("promo-status").textContent=e.message}}
$("sync-advertorials").onclick=async()=>{const b=$("sync-advertorials");b.disabled=true;try{const r=await fetch("/api/prices",{cache:"no-store"});if(!r.ok)throw Error("No se pudo verificar el catálogo.");const d=await r.json();if(!d.prices||!d.promotions)throw Error("Catálogo no actualizado.");$("promo-status").textContent="Catálogo verificado. Los advertoriales web muestran las promociones guardadas al abrirse."}catch(e){$("promo-status").textContent=e.message}finally{b.disabled=false}};

/* ---------- Tráfico ---------- */
const trafficIds=["traffic-metrics","traffic-funnel","traffic-days","traffic-platforms","traffic-platform-sales","traffic-sources","traffic-campaigns","traffic-clicks","traffic-pages","traffic-devices","traffic-cities"];
async function loadTraffic(){if(!token)return;trafficIds.forEach(clear);$("traffic-status").textContent="Consultando tráfico…";try{const r=await fetch("/api/admin?section=traffic&"+qs(currentRange()),{headers:{Authorization:"Bearer "+token},cache:"no-store"});const d=await r.json();if(r.status===401){logout();return}if(!r.ok)throw Error(d.error);const t=d.totales||{},pct=(a,b)=>b?Math.round(a/b*1000)/10+"%":"—",toToday=currentRange().to!==todayStr();$("traffic-status").textContent=(t.sesiones?"Medición propia y anónima (sin correo ni IP). Una sesión = una visita.":"Aún no hay visitas registradas en este periodo.")+(toToday?" El tráfico se calcula desde la fecha inicial hasta hoy.":"");for(const [name,value] of [["Visitantes únicos",t.visitantes],["Sesiones",t.sesiones],["Páginas vistas",t.paginas_vistas],["Clics registrados",t.clics],["Clics a Mercado Libre",t.clics_mercadolibre],["Conversión a compra",pct(t.compras,t.sesiones)]]){const card=el("div");card.className="metric";card.append(el("small",name),el("strong",String(value??0)));$("traffic-metrics").append(card)}bars("traffic-funnel",[["Sesiones",t.sesiones||0],["Vieron un producto",t.ver_producto||0],["Agregaron al carrito",t.agregar_carrito||0],["Iniciaron el pago",t.iniciar_pago||0],["Compraron",t.compras||0]]);bars("traffic-days",(d.dias||[]).map(x=>[x.dia,x.sesiones]));bars("traffic-platforms",(d.plataformas||[]).map(x=>[netLabel(x.nombre),x.sesiones]));bars("traffic-platform-sales",(d.plataformas||[]).map(x=>[netLabel(x.nombre,x.nombre+" (carrito "+x.carrito+" · ML "+x.mercadolibre+")"),x.compras]));bars("traffic-sources",(d.origenes||[]).map(x=>[netLabel(x.nombre),x.sesiones]));bars("traffic-campaigns",(d.campanas||[]).map(x=>[netLabel(x.nombre,x.nombre+" (compras "+x.compras+")"),x.sesiones]));bars("traffic-clicks",(d.clics||[]).map(x=>[x.elemento+(x.tipo==="click_mercadolibre"?" · ML":""),x.clics]));bars("traffic-pages",pageSummary(d.paginas||[]));bars("traffic-devices",(d.dispositivos||[]).map(x=>[x.nombre,x.sesiones]));bars("traffic-cities",(d.ubicaciones||[]).map(x=>[x.nombre,x.sesiones]))}catch(e){$("traffic-status").textContent=e.message}}

/* ---------- Estado de APIs ---------- */
const STATUS_TEXT={ok:"Operativo",warn:"Atención",down:"Con fallas",off:"No configurado"};
function stopHealthTimer(){if(healthTimer){clearInterval(healthTimer);healthTimer=null}$("health-auto").checked=false}
function timeAgo(iso){if(!iso)return "—";const s=Math.max(0,Math.round((Date.now()-new Date(iso))/1000));if(s<60)return "hace "+s+" s";if(s<3600)return "hace "+Math.round(s/60)+" min";if(s<86400)return "hace "+Math.round(s/3600)+" h";return "hace "+Math.round(s/86400)+" d"}
function renderHealth(d){
 ["health-services","health-orders","health-env"].forEach(clear);
 const worst=d.services.some(s=>s.status==="down")?"down":d.services.some(s=>s.status==="warn")?"warn":"ok";
 const banner=el("div");banner.className="health-banner "+worst;banner.append(el("strong",worst==="ok"?"Todos los servicios responden con normalidad":worst==="warn"?"Hay servicios que requieren atención":"Hay servicios con fallas"),el("small","Última revisión: "+new Date(d.checkedAt).toLocaleTimeString("es-CL",{timeZone:"America/Santiago"})));$("health-services").append(banner);
 for(const s of d.services){const card=el("div"),head=el("div"),dot=el("i"),name=el("strong",s.name),badge=el("span",STATUS_TEXT[s.status]||s.status);card.className="health-card "+s.status;dot.className="dot";badge.className="badge";head.className="health-head";head.append(dot,name,badge);card.append(head,el("p",s.detail||""));if(s.latencyMs!=null)card.append(el("small","Respuesta: "+s.latencyMs+" ms"));$("health-services").append(card)}
 const t=el("table");const h=el("tr");for(const c of ["Pasarela","Ventana","Pedidos","Pagados","Pendientes","Fallidos","Último pago"])h.append(el("th",c));t.append(h);
 for(const [prov,m] of Object.entries(d.orders||{})){if(m.error){const tr=el("tr");tr.append(el("td",prov),el("td","—"));const td=el("td","No disponible");td.colSpan=5;tr.append(td);t.append(tr);continue}for(const [label,key] of [["24 horas","h24"],["7 días","d7"]]){const w=m[key],tr=el("tr");for(const v of [key==="h24"?prov:"",label,w.total,w.paid,w.pending,w.failed,key==="h24"?timeAgo(m.lastPaidAt):""])tr.append(el("td",String(v)));t.append(tr)}}
 $("health-orders").append(t);
 for(const [name,ok] of Object.entries(d.env||{})){const r=el("div"),i=el("i"),n=el("code",name),s=el("span",ok?"definida":"falta");r.className="env-row "+(ok?"ok":"miss");i.className="dot";r.append(i,n,s);$("health-env").append(r)}
 $("health-status").textContent="";
}
async function loadHealth(){
 if(!token)return;$("health-status").textContent="Revisando servicios…";
 try{const r=await fetch("/api/admin?section=health",{headers:{Authorization:"Bearer "+token},cache:"no-store"});const d=await r.json();if(r.status===401){logout();return}if(!r.ok)throw Error(d.error);renderHealth(d)}catch(e){$("health-status").textContent=e.message}
}
$("health-auto").onchange=()=>{if(healthTimer){clearInterval(healthTimer);healthTimer=null}if($("health-auto").checked)healthTimer=setInterval(()=>{if(activeTab==="health")loadHealth()},60000)};
syncRangeUi();

// Menú lateral (botón de 3 líneas)
(function(){const drawer=$("drawer"),scrim=$("scrim"),btn=$("menu-btn");
 const setMenu=open=>{drawer.classList.toggle("open",open);scrim.hidden=!open;btn.setAttribute("aria-expanded",open?"true":"false");document.body.classList.toggle("menu-open",open)};
 btn.onclick=()=>setMenu(!drawer.classList.contains("open"));scrim.onclick=()=>setMenu(false);
 document.addEventListener("keydown",e=>{if(e.key==="Escape")setMenu(false)});
 drawer.addEventListener("click",e=>{if(e.target.closest("[data-tab],a"))setMenu(false)});
 $("logout").addEventListener("click",()=>setMenu(false));
})();
// Restaurar la sesión guardada: abrir en Resumen sin pedir login otra vez
(function(){let t="";try{t=localStorage.getItem(TOKEN_KEY)||""}catch{}
 if(!t)return;token=t;$("login").hidden=true;$("panel").hidden=false;syncRangeUi();load();
})();

async function contactRequest(method, data) {
  const response = await fetch('/api/admin?section=contact-links', {
    method, cache:'no-store', headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:data ? JSON.stringify(data) : undefined
  });
  const result = await response.json();
  if (response.status===401) { logout(); throw Error('Sesión vencida'); }
  if (!response.ok) throw Error(result.error || 'No se pudo actualizar la configuración.');
  return result.contacts;
}
const contactForm = $('contact-links-form');
const contactSubmit = contactForm.querySelector('button');
async function loadContactLinks() {
  contactSubmit.disabled = true;
  $('contact-links-status').textContent = 'Cargando…';
  try {
    const links = await contactRequest('GET');
    for (const input of contactForm.querySelectorAll('input')) input.value = links[input.name] || '';
    contactSubmit.disabled = false;
    $('contact-links-status').textContent = '';
  } catch (error) { $('contact-links-status').textContent = error.message; }
}
contactForm.addEventListener('submit', async event => {
  event.preventDefault();
  contactSubmit.disabled = true;
  try {
    await contactRequest('PATCH', Object.fromEntries(new FormData(contactForm)));
    $('contact-links-status').textContent = 'Contactos guardados.';
  } catch (error) { $('contact-links-status').textContent = error.message; }
  finally { contactSubmit.disabled = false; }
});
// Cupones: lista, alta/edición (PATCH) y activar, desactivar o borrar.
async function couponCall(body){const r=await fetch("/api/admin?section=coupons",body?{method:"PATCH",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)}:{headers:{Authorization:"Bearer "+token},cache:"no-store"});const d=await r.json();if(r.status===401){logout();return null}if(!r.ok)throw Error(d.error);return d.coupons}
function drawCoupons(list){clear("coupons-rows");$("coupons-status").textContent=list.length?list.length+" cupones.":"Aún no hay cupones.";if(!list.length)return;const t=el("table");t.className="table";const h=el("tr");for(const c of["Código","Descuento","Estado",""])h.append(el("th",c));t.append(h);for(const c of list){const tr=el("tr"),acts=el("td"),tog=el("button",c.activo?"Desactivar":"Activar"),del=el("button","Borrar");tog.type=del.type="button";tog.onclick=()=>saveCoupon({codigo:c.codigo,porcentaje:c.porcentaje,activo:!c.activo});del.onclick=()=>{if(confirm("¿Borrar el cupón "+c.codigo+"?"))saveCoupon({codigo:c.codigo,borrar:true})};acts.append(tog," ",del);tr.append(el("td",c.codigo),el("td",c.porcentaje+" %"),el("td",c.activo?"Activo":"Inactivo"),acts);t.append(tr)}$("coupons-rows").append(t)}
async function loadCoupons(){if(!token)return;$("coupons-status").textContent="Consultando cupones…";try{const l=await couponCall();if(l)drawCoupons(l)}catch(e){$("coupons-status").textContent=e.message}}
async function saveCoupon(body){$("coupons-status").textContent="Guardando…";try{const l=await couponCall(body);if(l)drawCoupons(l)}catch(e){$("coupons-status").textContent=e.message}}
$("coupon-form").onsubmit=e=>{e.preventDefault();const f=e.target;saveCoupon({codigo:f.codigo.value.trim().toUpperCase(),porcentaje:Number(f.porcentaje.value),activo:true}).then(()=>f.reset())};

document.querySelectorAll("[data-goto]").forEach(b=>b.onclick=()=>document.querySelector('[data-tab="'+b.dataset.goto+'"]')?.click());
$("bulk-form").onsubmit=e=>e.preventDefault();

/* ---------- Buscador general: secciones, pedidos y clientes ---------- */
const SECTION_WORDS={summary:"resumen ventas ingresos inicio graficos ganancia",orders:"pedidos ordenes compras etiqueta despacho envio error",clients:"clientes compradores",products:"productos precios",promotions:"promociones packs ofertas",traffic:"trafico clics visitas campanas",coupons:"cupones descuento codigo",leads:"contactos suscritos",emails:"envio de correos email masivo","contact-links":"redes contacto instagram whatsapp",health:"estado apis pagos khipu flow mercado pago error"};
function closeSearch(){$("search-results").hidden=true;$("global-search").setAttribute("aria-expanded","false")}
function runSearch(){
 const input=$("global-search"),box=$("search-results"),q=input.value.trim();box.replaceChildren();
 if(q.length<2){closeSearch();return}
 const add=(title,sub,go)=>{const b=el("button");b.type="button";b.append(el("b",title),el("small",sub));b.onclick=()=>{closeSearch();input.value="";go()};box.append(b)};
 const group=t=>{const h=el("small",t);h.className="search-group";box.append(h)};
 const found=commercial().filter(o=>matchesOrder(o,q));
 if(found.length){group("Pedidos");for(const o of found.slice(0,6)){const i=issueOf(o);add(orderNo(o)+" · "+(fullName(o)||o.email),(i?"⚠ "+i.title:states[o.status]||o.status)+" · "+money(o.amount)+" · "+day(o.created_at),()=>showOrder(o))}if(found.length>6)add("Ver los "+found.length+" pedidos","Abrir en la lista",()=>openOrders("all",q))}
 const words=plain(q).split(/\s+/),tabs=[...document.querySelectorAll("[data-tab]")].filter(b=>words.every(w=>plain(b.dataset.name+" "+SECTION_WORDS[b.dataset.tab]).includes(w)));
 if(tabs.length){group("Secciones");for(const b of tabs.slice(0,4))add(b.dataset.name,"Ir a la sección",()=>b.click())}
 if(!box.childElementCount)box.append(el("p",loaded?"Sin resultados. Busca pedidos de: "+rangeLabel()+". Amplía las fechas si es más antiguo.":"Cargando pedidos…"));
 box.hidden=false;input.setAttribute("aria-expanded","true");
}
$("global-search").oninput=runSearch;$("global-search").onfocus=runSearch;
$("search-box").addEventListener("keydown",e=>{
 const items=[...$("search-results").querySelectorAll("button")],i=items.indexOf(document.activeElement);
 if(e.key==="Escape"){closeSearch();$("global-search").focus();closeSearch()}
 else if(e.key==="ArrowDown"&&items.length){e.preventDefault();items[Math.min(i+1,items.length-1)].focus()}
 else if(e.key==="ArrowUp"&&i>=0){e.preventDefault();(items[i-1]||$("global-search")).focus()}
 else if(e.key==="Enter"&&i<0&&items.length){e.preventDefault();items[0].click()}
});
document.addEventListener("pointerdown",e=>{if(!$("search-box").contains(e.target))closeSearch()});
document.addEventListener("keydown",e=>{if(e.key==="/"&&!$("panel").hidden&&!document.querySelector("dialog[open]")&&!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)){e.preventDefault();$("global-search").focus()}});
