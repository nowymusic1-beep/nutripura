// Video de Año Nuevo en la portada y en el diálogo de bienvenida: siempre parte solo, sin tocar nada.
// iPhone en modo de bajo consumo bloquea el inicio automático de cualquier <video>; en ese caso
// se muestra la misma escena como imagen animada, que sí se mueve sola.
(() => {
  const videos = Array.from(document.querySelectorAll('[data-ny-video]'));
  if (!videos.length) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const small = window.matchMedia('(max-width: 680px)');
  const dialog = document.getElementById('discount');
  const visible = new Map(videos.map(video => [video, true]));
  const animated = new Set();
  const waiting = new Set();
  const inDialog = video => Boolean(dialog && dialog.contains(video));
  // La portada sigue corriendo detrás del diálogo: así ya está en marcha cuando se cierra.
  const wanted = video => (!inDialog(video) || dialog.open) && visible.get(video) && !document.hidden && !reduced.matches;
  const pick = (video, name) => (small.matches && video.dataset[name + 'Movil']) || video.dataset[name];

  function showAnimated(video) {
    if (animated.has(video)) return;
    animated.add(video);
    const image = video.parentElement.querySelector('img');
    const loader = new Image();
    loader.onload = () => {
      if (image.parentElement.tagName === 'PICTURE') image.parentElement.querySelectorAll('source').forEach(source => source.remove());
      image.src = loader.src;
      video.pause();
      video.classList.remove('is-ready');
    };
    loader.onerror = () => animated.delete(video);
    loader.src = pick(video, 'anim');
  }

  function start(video) {
    if (animated.has(video) || waiting.has(video) || !video.paused) return;
    if (!video.src) {
      video.muted = true;
      video.src = pick(video, 'src');
    }
    waiting.add(video);
    const attempt = video.play();
    if (!attempt) { waiting.delete(video); return; }
    attempt.then(() => {
      waiting.delete(video);
      if (!wanted(video)) video.pause();
    }, error => {
      waiting.delete(video);
      // AbortError es solo una pausa a mitad de carga; lo demás es que el navegador no lo deja partir.
      if (error.name !== 'AbortError') showAnimated(video);
    });
  }

  function update() {
    for (const video of videos) {
      if (wanted(video)) start(video);
      else if (!video.paused && !waiting.has(video)) video.pause();
    }
  }

  for (const video of videos) {
    video.addEventListener('playing', () => { if (!animated.has(video)) video.classList.add('is-ready'); });
    video.addEventListener('pause', () => setTimeout(update, 60)); // si el sistema lo pausa, retoma solo
    video.addEventListener('error', () => { video.classList.remove('is-ready'); showAnimated(video); });
  }
  if (dialog) {
    new MutationObserver(update).observe(dialog, {attributes: true, attributeFilter: ['open']});
    dialog.addEventListener('close', update);
  }
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) visible.set(entry.target, entry.isIntersecting);
      update();
    });
    videos.filter(video => !inDialog(video)).forEach(video => observer.observe(video));
  }
  document.addEventListener('visibilitychange', update);
  window.addEventListener('pageshow', update);
  document.addEventListener('click', update); // cerrar el diálogo cuenta como toque: iPhone deja partir ahí
  if (reduced.addEventListener) reduced.addEventListener('change', update);
  update();
})();
