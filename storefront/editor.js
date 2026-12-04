/* Editor visual de textos y colores. Se abre con https://nutricionpura.cl/?editar */
(function(){
 "use strict";
 var NP=window.NPContent;if(!NP||window.__npEditor)return;window.__npEditor=1;
 var TOKEN_KEY="np-edit-token";
 var draft=JSON.parse(JSON.stringify(NP.data));
 var dirtyCount=0,panelOpen=false;

 var css=".npe-ui,.npe-ui *{box-sizing:border-box;font-family:'DM Sans',Arial,sans-serif}"+
 ".npe-t{border-radius:3px}.npe-t:hover{outline:2px dashed #2f8f6b;outline-offset:2px;cursor:text;background:rgba(47,143,107,.12)}"+
 ".npe-t[contenteditable]{outline:2px solid #2f8f6b;outline-offset:2px;background:rgba(255,255,255,.35);cursor:text}"+
 ".npe-t.npe-changed{box-shadow:0 2px 0 #f0a020}"+
 ".npe-bar{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:2147483000;display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 20px);background:#123328;color:#fff;padding:10px 12px;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.35);font-size:13px}"+
 ".npe-bar button{border:0;border-radius:99px;padding:9px 15px;font-size:13px;font-weight:700;cursor:pointer;background:#2c5a47;color:#fff}"+
 ".npe-bar button.npe-save{background:#f0a020;color:#1b1200}.npe-bar button:disabled{opacity:.5;cursor:default}"+
 ".npe-panel{position:fixed;right:12px;bottom:78px;z-index:2147483000;width:min(340px,calc(100vw - 24px));max-height:60vh;overflow:auto;background:#fff;color:#171519;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.35);padding:12px;font-size:13px}"+
 ".npe-panel h4{margin:0 0 8px;font-size:14px}.npe-row{display:grid;grid-template-columns:1fr auto auto auto;gap:8px;align-items:center;padding:7px 0;border-top:1px solid #eee}"+
 ".npe-row a{color:#174334;font-weight:700;cursor:pointer;text-decoration:underline;text-underline-offset:3px}.npe-row label{display:flex;flex-direction:column;align-items:center;font-size:10px;color:#666;gap:2px}"+
 ".npe-row input[type=color]{width:34px;height:26px;border:1px solid #ccc;border-radius:5px;padding:0;background:none;cursor:pointer}.npe-row button{border:0;background:#eee;border-radius:6px;padding:5px 8px;cursor:pointer}"+
 ".npe-toast{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:2147483001;background:#171519;color:#fff;padding:10px 16px;border-radius:10px;font-size:13px;box-shadow:0 6px 20px rgba(0,0,0,.35);max-width:calc(100vw - 24px)}"+
 ".npe-modal{position:fixed;inset:0;z-index:2147483002;background:rgba(0,0,0,.55);display:grid;place-items:center;padding:16px}"+
 ".npe-card{background:#fff;color:#171519;border-radius:14px;padding:20px;width:min(360px,100%);display:grid;gap:10px}"+
 ".npe-card h3{margin:0;font-size:18px}.npe-card p{margin:0;font-size:13px;color:#555}.npe-card input,.npe-card textarea{width:100%;padding:10px;border:1px solid #ccc;border-radius:8px;font-size:15px}"+
 ".npe-card button{border:0;border-radius:99px;padding:11px;font-size:14px;font-weight:700;background:#174334;color:#fff;cursor:pointer}.npe-card .npe-err{color:#b00020;font-size:12px;min-height:14px}"+
 ".npe-pop{position:absolute;z-index:2147483000;background:#fff;color:#171519;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.4);padding:10px;display:grid;gap:8px;width:min(340px,calc(100vw - 20px))}"+
 ".npe-pop textarea{width:100%;padding:8px;border:1px solid #ccc;border-radius:8px;font-size:14px;resize:vertical}.npe-pop div{display:flex;gap:8px;justify-content:flex-end}"+
 ".npe-pop button{border:0;border-radius:99px;padding:8px 14px;font-weight:700;cursor:pointer;background:#174334;color:#fff}.npe-pop button.npe-x{background:#eee;color:#171519}";
 var st=document.createElement("style");st.textContent=css;document.head.appendChild(st);

 function el(tag,attrs,kids){var e=document.createElement(tag);Object.keys(attrs||{}).forEach(function(k){if(k==="class")e.className=attrs[k];else if(k==="text")e.textContent=attrs[k];else e.setAttribute(k,attrs[k])});(kids||[]).forEach(function(c){e.appendChild(c)});return e}
 function toast(msg,ms){var t=el("div",{class:"npe-ui npe-toast",text:msg});document.body.appendChild(t);setTimeout(function(){t.remove()},ms||3200)}
 function getToken(){try{return sessionStorage.getItem(TOKEN_KEY)}catch(e){return null}}
 function setToken(t){try{t?sessionStorage.setItem(TOKEN_KEY,t):sessionStorage.removeItem(TOKEN_KEY)}catch(e){}}

 // ---- Acceso (misma cuenta del panel /admin) ----
 function login(){
  return new Promise(function(resolve){
   var u=el("input",{type:"text",placeholder:"Usuario",autocomplete:"username"});
   var p=el("input",{type:"password",placeholder:"Contraseña",autocomplete:"current-password"});
   var err=el("div",{class:"npe-err"});
   var b=el("button",{text:"Entrar al editor"});
   var card=el("div",{class:"npe-card"},[el("h3",{text:"Editor de la página"}),el("p",{text:"Entra con el mismo usuario y contraseña del panel de administración."}),u,p,err,b]);
   var m=el("div",{class:"npe-ui npe-modal"},[card]);document.body.appendChild(m);u.focus();
   function go(){
    b.disabled=true;err.textContent="";
    fetch("/api/admin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:u.value.trim(),password:p.value})})
     .then(function(r){return r.json().then(function(j){return {ok:r.ok,j:j}})})
     .then(function(x){if(x.ok&&x.j.token){setToken(x.j.token);m.remove();resolve()}else{err.textContent=x.j.error||"No se pudo entrar";b.disabled=false}})
     .catch(function(){err.textContent="Sin conexión. Inténtalo de nuevo.";b.disabled=false});
   }
   b.onclick=go;p.onkeydown=function(e){if(e.key==="Enter")go()};
  });
 }

 // ---- Estado de cambios ----
 var bar,saveBtn,countEl;
 function recount(){
  dirtyCount=0;
  var a=NP.data.texts||{},b=draft.texts||{};
  var keys={};Object.keys(a).concat(Object.keys(b)).forEach(function(k){keys[k]=1});
  Object.keys(keys).forEach(function(k){if(!a[k]||!b[k]||a[k].t!==b[k].t)dirtyCount++});
  var ca=NP.data.colors||{},cb=draft.colors||{},ck={};Object.keys(ca).concat(Object.keys(cb)).forEach(function(k){ck[k]=1});
  Object.keys(ck).forEach(function(k){if(JSON.stringify(ca[k]||null)!==JSON.stringify(cb[k]||null))dirtyCount++});
  countEl.textContent=dirtyCount?dirtyCount+(dirtyCount===1?" cambio sin guardar":" cambios sin guardar"):"Sin cambios";
  saveBtn.disabled=!dirtyCount;
 }
 window.addEventListener("beforeunload",function(e){if(dirtyCount){e.preventDefault();e.returnValue=""}});

 // ---- Textos ----
 function setText(span,value){
  var k=span.dataset.k,g=span.dataset.g;
  value=value.replace(/[\r\n\t]+/g," ").replace(/ {2,}/g," ").trim();
  if(!value){span.textContent=currentValue(k,g);toast("El texto no puede quedar vacío.");return}
  if(value.length>800){value=value.slice(0,800);toast("Texto recortado a 800 caracteres.")}
  span.textContent=value;
  if(value===g)delete draft.texts[k];else draft.texts[k]={g:g,t:value};
  span.classList.toggle("npe-changed",value!==(NP.data.texts[k]?NP.data.texts[k].t:g));
  recount();
 }
 function currentValue(k,g){return draft.texts[k]?draft.texts[k].t:g}
 var pop=null;
 function closePop(){if(pop){pop.remove();pop=null}}
 function openPop(span){
  closePop();
  var ta=el("textarea",{rows:span.textContent.length>70?4:2});ta.value=span.textContent;
  var ok=el("button",{text:"Aplicar"}),no=el("button",{class:"npe-x",text:"Cancelar"});
  pop=el("div",{class:"npe-ui npe-pop"},[ta,el("div",{},[no,ok])]);
  var r=span.getBoundingClientRect();
  pop.style.top=(window.scrollY+r.bottom+8)+"px";pop.style.left=Math.max(10,Math.min(window.scrollX+r.left,window.scrollX+document.documentElement.clientWidth-350))+"px";
  document.body.appendChild(pop);ta.focus();ta.select();
  ok.onclick=function(){setText(span,ta.value);closePop()};no.onclick=closePop;
  ta.onkeydown=function(e){if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();ok.click()}if(e.key==="Escape")closePop()};
 }
 function startInline(span){
  if(span.isContentEditable)return;
  try{span.contentEditable="plaintext-only"}catch(e){span.contentEditable="true"}
  span.focus();
  span.onkeydown=function(e){if(e.key==="Enter"){e.preventDefault();span.blur()}if(e.key==="Escape"){span.textContent=currentValue(span.dataset.k,span.dataset.g);span.blur()}};
  span.onpaste=function(e){e.preventDefault();var t=(e.clipboardData||window.clipboardData).getData("text/plain").replace(/[\r\n]+/g," ");document.execCommand("insertText",false,t)};
  span.onblur=function(){span.removeAttribute("contenteditable");span.onkeydown=span.onpaste=span.onblur=null;setText(span,span.textContent)};
 }
 function wrapAll(){
  var items=NP.textNodes(); // las claves se calculan antes de tocar el DOM
  items.forEach(function(it){
   var node=it.node,parent=node.parentNode;if(!parent)return;
   var span=el("span",{class:"npe-t"});span.textContent=it.core;
   span.dataset.k=it.key;
   span.dataset.g=NP.data.texts[it.key]?NP.data.texts[it.key].g:it.core;
   parent.insertBefore(span,node);
   if(it.lead)parent.insertBefore(document.createTextNode(it.lead),span);
   if(it.trail)parent.insertBefore(document.createTextNode(it.trail),node);
   parent.removeChild(node);
   if(span.parentElement.closest("a,button,summary,label"))span.dataset.pop="1";
  });
 }

 // ---- Colores ----
 function rgbToHex(c){var m=c.match(/\d+(\.\d+)?/g);if(!m||m.length<3)return "#ffffff";if(m.length>3&&parseFloat(m[3])===0)return "#ffffff";return "#"+m.slice(0,3).map(function(v){return ("0"+Math.round(+v).toString(16)).slice(-2)}).join("")}
 function buildPanel(){
  var panel=el("div",{class:"npe-ui npe-panel"},[el("h4",{text:"Colores de cada sección"})]);
  NP.SECS.forEach(function(s){
   var sec=s[0],node=document.querySelector(s[1]);if(!node)return;
   var cs=getComputedStyle(node),saved=draft.colors[sec]||{};
   var bg=el("input",{type:"color"}),fg=el("input",{type:"color"});
   bg.value=saved.bg||rgbToHex(cs.backgroundColor);fg.value=saved.fg||rgbToHex(cs.color);
   function upd(){
    var c=draft.colors[sec]||{};
    if(bg.dataset.on)c.bg=bg.value;if(fg.dataset.on)c.fg=fg.value;
    if(c.bg||c.fg)draft.colors[sec]=c;else delete draft.colors[sec];
    NP.applyColors(draft.colors);recount();
   }
   if(saved.bg)bg.dataset.on=1;if(saved.fg)fg.dataset.on=1;
   bg.oninput=function(){bg.dataset.on=1;upd()};fg.oninput=function(){fg.dataset.on=1;upd()};
   var reset=el("button",{text:"↺",title:"Volver al color original"});
   reset.onclick=function(){delete draft.colors[sec];delete bg.dataset.on;delete fg.dataset.on;NP.applyColors(draft.colors);
    // Color original: se vuelve a leer sin la regla de esta sección.
    bg.value=rgbToHex(getComputedStyle(node).backgroundColor);fg.value=rgbToHex(getComputedStyle(node).color);recount()};
   var name=el("a",{text:NP.NAMES[sec]||sec});name.onclick=function(){node.scrollIntoView({behavior:"smooth",block:"center"})};
   panel.appendChild(el("div",{class:"npe-row"},[name,el("label",{text:"Fondo"},[bg]),el("label",{text:"Texto"},[fg]),reset]));
  });
  return panel;
 }

 // ---- Guardar ----
 function save(){
  saveBtn.disabled=true;saveBtn.textContent="Guardando…";
  fetch("/api/content",{method:"PUT",headers:{"Content-Type":"application/json",Authorization:"Bearer "+getToken()},body:JSON.stringify(draft)})
   .then(function(r){return r.json().then(function(j){return {r:r,j:j}})})
   .then(function(x){
    if(x.r.status===401){setToken(null);toast("Tu sesión venció. Entra de nuevo y vuelve a guardar.");return login().then(function(){saveBtn.textContent="Guardar cambios";recount()})}
    if(!x.r.ok){toast(x.j.error||"No se pudo guardar.");saveBtn.textContent="Guardar cambios";recount();return}
    NP.data=JSON.parse(JSON.stringify(draft));
    document.querySelectorAll(".npe-changed").forEach(function(s){s.classList.remove("npe-changed")});
    saveBtn.textContent="Guardar cambios";recount();
    toast("Guardado. Los visitantes lo verán en menos de 1 minuto.",4500);
   })
   .catch(function(){toast("Sin conexión. No se guardó.");saveBtn.textContent="Guardar cambios";recount()});
 }

 function start(){
  document.querySelectorAll("details").forEach(function(d){d.open=true});
  wrapAll();
  var panel=buildPanel();
  saveBtn=el("button",{class:"npe-save",text:"Guardar cambios"});
  countEl=el("span",{text:"Sin cambios"});
  var colorsBtn=el("button",{text:"🎨 Colores"}),discard=el("button",{text:"Descartar"}),exit=el("button",{text:"Salir"});
  bar=el("div",{class:"npe-ui npe-bar"},[el("span",{text:"Haz clic en un texto para editarlo ·"}),countEl,colorsBtn,discard,saveBtn,exit]);
  document.body.appendChild(bar);
  colorsBtn.onclick=function(){panelOpen=!panelOpen;if(panelOpen)document.body.appendChild(panel);else panel.remove()};
  saveBtn.onclick=save;
  discard.onclick=function(){if(!dirtyCount||confirm("¿Descartar los cambios sin guardar?")){dirtyCount=0;location.reload()}};
  exit.onclick=function(){if(!dirtyCount||confirm("Hay cambios sin guardar. ¿Salir igual?")){dirtyCount=0;location.href=location.pathname}};
  // Dentro del editor, ningún enlace ni botón de la tienda debe activarse.
  document.addEventListener("click",function(e){
   if(e.target.closest(".npe-ui"))return;
   var t=e.target.closest(".npe-t");
   e.preventDefault();e.stopPropagation();
   if(pop&&!e.target.closest(".npe-pop"))closePop();
   if(!t)return;
   if(t.dataset.pop)openPop(t);else startInline(t);
  },true);
  document.addEventListener("submit",function(e){if(!e.target.closest(".npe-ui"))e.preventDefault()},true);
  recount();
  toast("Modo edición activo. Haz clic en cualquier texto.",3500);
 }

 (getToken()?Promise.resolve():login()).then(start);
})();
