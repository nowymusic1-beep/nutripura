// Tema visual de la tienda. Por defecto "b" (verde intenso).
// Para probar otro: ?tema=a (clara), ?tema=mezcla, ?tema=original (diseño anterior) o ?tema=b para volver.
// La elección queda guardada en este navegador.
(function(){
  var TEMAS=['b','a','mezcla','original'],DEF='b',KEY='np-tema',t=DEF;
  try{
    var q=new URLSearchParams(location.search).get('tema');
    if(q&&TEMAS.indexOf(q.toLowerCase())>-1){t=q.toLowerCase();if(t===DEF)localStorage.removeItem(KEY);else localStorage.setItem(KEY,t);}
    else{var s=localStorage.getItem(KEY);if(s&&TEMAS.indexOf(s)>-1)t=s;}
  }catch(e){}
  if(t!=='original')document.documentElement.setAttribute('data-tema',t);
})();
