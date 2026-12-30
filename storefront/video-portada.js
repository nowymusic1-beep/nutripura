// Video de Año Nuevo en la portada y en el diálogo de bienvenida.
// La foto fija queda debajo: se ve mientras carga, con ahorro de datos, con movimiento reducido
// o si el celular no permite reproducir solo (modo de bajo consumo en iPhone).
(() => {
  const videos = Array.from(document.querySelectorAll('[data-ny-video]'));
  if (!videos.length) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  const dialog = document.getElementById('discount');
  const visible = new Map(videos.map(video => [video, true]));

  function update() {
    for (const video of videos) {
      const inDialog = Boolean(dialog && dialog.contains(video));
      // Nunca corren los dos a la vez: con el diálogo abierto, la portada espera.
      const turn = Boolean(dialog && dialog.open) === inDialog;
      if (turn && visible.get(video) && !document.hidden && !reduced.matches && !saveData) {
        if (!video.src) {
          const small = video.dataset.srcMovil && window.matchMedia('(max-width: 680px)').matches;
          video.muted = true;
          video.src = small ? video.dataset.srcMovil : video.dataset.src;
        }
        if (video.paused) video.play().catch(() => {});
      } else if (!video.paused) video.pause();
    }
  }

  for (const video of videos) {
    video.addEventListener('playing', () => video.classList.add('is-ready'));
    video.addEventListener('error', () => video.classList.remove('is-ready'));
  }
  if (dialog) new MutationObserver(update).observe(dialog, {attributes: true, attributeFilter: ['open']});
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) visible.set(entry.target, entry.isIntersecting);
      update();
    });
    videos.filter(video => !(dialog && dialog.contains(video))).forEach(video => observer.observe(video));
  }
  document.addEventListener('visibilitychange', update);
  document.addEventListener('pointerup', update, {passive: true});
  if (reduced.addEventListener) reduced.addEventListener('change', update);
  update();
})();
