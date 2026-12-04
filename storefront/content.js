/* Aplica los textos y colores editados desde /?editar. Nunca debe romper la página. */
(function(){
 "use strict";
 var SECS=[["offer",".offer"],["envio",".ship-bar"],["cabecera","body > header"],["hero",".hero"],["cinta",".marquee.dark"],["beneficios",".perks"],["problema","#problema"],["razones","#por-que"],["orbita-berberina","#componentes-berberina"],["orbita-magnesio","#componentes-magnesio"],["catalogo","#catalogo"],["opiniones","#opiniones"],["libros","#libros-regalo"],["preguntas","#preguntas"],["pie",".np-footer"]];
 var NAMES={offer:"Barra superior (10 % de descuento)",envio:"Barra de despacho",cabecera:"Cabecera con el logo",hero:"Portada (10 % OFF)",cinta:"Cinta verde oscuro",beneficios:"Beneficios (4 íconos)",problema:"¿Te suena familiar?",razones:"5 razones",
  "orbita-berberina":"Componentes de berberina","orbita-magnesio":"Componentes de magnesio",catalogo:"Elige tu fórmula",opiniones:"Opiniones",libros:"Libros de regalo",preguntas:"Preguntas frecuentes",pie:"Pie de página"};
 var EXCLUDE="script,style,noscript,svg,dialog,textarea,input,select,.brand,#products,#ml-summary,#ml-reviews,#ml-all-reviews,.orbit,#np-footer-security,.np-pay-logos,.manage-consent,[data-wa],#cart-count,[data-no-edit]";
 var MAX=800;
 var data={texts:{},colors:{}},applied={},ready=false,loaded=false;

 function root(sec){for(var i=0;i<SECS.length;i++)if(SECS[i][0]===sec)return document.querySelector(SECS[i][1]);return null}
 function keyOf(sec,node){
  var r=root(sec),p=node.parentNode,idx=[];
  while(p&&p!==r){idx.unshift(Array.prototype.indexOf.call(p.parentNode.children,p));p=p.parentNode}
  return sec+"|"+idx.join(".")+"|"+Array.prototype.indexOf.call(node.parentNode.childNodes,node);
 }
 function resolve(key){
  var parts=key.split("|"),r=root(parts[0]);if(!r)return null;
  var el=r,path=parts[1]?parts[1].split("."):[];
  for(var i=0;i<path.length;i++){el=el.children[+path[i]];if(!el)return null}
  var n=el.childNodes[+parts[2]];
  return n&&n.nodeType===3?n:null;
 }
 // Todos los textos editables: [{sec,key,node,core,lead,trail}]
 function textNodes(){
  var out=[];
  SECS.forEach(function(s){
   var r=document.querySelector(s[1]);if(!r)return;
   var w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT),n,list=[];
   while((n=w.nextNode()))list.push(n);
   list.forEach(function(node){
    var raw=node.nodeValue,core=raw.trim();
    if(!core||core.length>MAX)return;
    var p=node.parentElement;if(!p||p.closest(EXCLUDE))return;
    out.push({sec:s[0],key:keyOf(s[0],node),node:node,core:core,lead:raw.match(/^\s*/)[0],trail:raw.match(/\s*$/)[0]});
   });
  });
  return out;
 }
 function applyTexts(){
  Object.keys(data.texts||{}).forEach(function(k){
   if(applied[k])return;
   var v=data.texts[k],n=resolve(k);
   // Solo se aplica si el texto original sigue siendo el mismo (evita pisar cambios del código).
   if(!n||n.nodeValue.trim()!==v.g)return;
   var raw=n.nodeValue;
   n.nodeValue=raw.match(/^\s*/)[0]+v.t+raw.match(/\s*$/)[0];
   applied[k]=1;
  });
 }
 var TEXT_TAGS="h1,h2,h3,h4,p,li,small,b,strong,em,summary,figcaption,span,a,div";
 function applyColors(colors){
  var css="";
  Object.keys(colors||{}).forEach(function(sec){
   var c=colors[sec],el=root(sec),sel=null;
   for(var i=0;i<SECS.length;i++)if(SECS[i][0]===sec)sel=SECS[i][1];
   if(!el||!sel)return;
   if(c.bg){
    css+=sel+"{background:"+c.bg+" !important}";
    // Fondo a todo el ancho aunque la sección tenga un ancho máximo.
    if(getComputedStyle(el).maxWidth!=="none")css+=sel+"{box-shadow:0 0 0 100vmax "+c.bg+";clip-path:inset(0 -100vmax)}";
   }
   if(c.fg){
    css+=sel+","+sel+" :is("+TEXT_TAGS+"):not(.pill):not(.highlight):not(.promo-badge):not(.carrier){color:"+c.fg+" !important}";
   }
  });
  var st=document.getElementById("np-content-style");
  if(!st){st=document.createElement("style");st.id="np-content-style";document.head.appendChild(st)}
  st.textContent=css;
 }
 function applyAll(){
  if(!ready||!loaded)return;
  try{applyTexts();applyColors(data.colors)}catch(e){}
 }
 var editing=/[?&]editar(=|&|$)/.test(location.search);
 function init(){
  ready=true;applyAll();
  if(editing){if(document.readyState==="complete")startEditor();else window.addEventListener("load",startEditor)}
 }
 function startEditor(){
  if(!loaded){return setTimeout(startEditor,100)}
  var s=document.createElement("script");s.src="/editor.js";document.head.appendChild(s);
 }
 window.NPContent={SECS:SECS,NAMES:NAMES,keyOf:keyOf,resolve:resolve,textNodes:textNodes,applyColors:applyColors,get data(){return data},set data(v){data=v}};
 try{
  fetch("/api/content"+(editing?"?fresh=1":""),{cache:editing?"no-store":"default"}).then(function(r){return r.ok?r.json():null}).then(function(j){
   if(j&&j.texts&&j.colors)data=j;
  }).catch(function(){}).then(function(){loaded=true;applyAll()});
 }catch(e){loaded=true}
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
 // Segunda pasada cuando termina de cargar la página (por si otros scripts movieron elementos).
 window.addEventListener("load",function(){setTimeout(applyAll,300)});
})();
