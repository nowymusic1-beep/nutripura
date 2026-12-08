(() => {
const img = document.querySelector('.np-holiday-v2__scene');
const button = document.querySelector('.np-holiday-v2__pause');
if (!img || !button) return;
const poster = img.getAttribute('src');
const gif = img.dataset.animatedSrc;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
let paused = false;
img.addEventListener('error', () => {
  if (img.getAttribute('src') !== poster) img.setAttribute('src', poster);
  button.hidden = true;
});
function render() {
  img.setAttribute('src', paused || reduced.matches ? poster : gif);
  button.hidden = reduced.matches;
  button.textContent = paused ? 'Reanudar animación' : 'Pausar animación';
  button.setAttribute('aria-pressed', String(paused));
}
button.addEventListener('click', () => { paused = !paused; render(); });
if (reduced.addEventListener) reduced.addEventListener('change', render);
else if (reduced.addListener) reduced.addListener(render);
render();
})();
