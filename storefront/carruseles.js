document.querySelectorAll('[data-carousel]').forEach(carousel => {
  const track = carousel.querySelector('.slide-track');
  const cards = Array.from(track.children);
  const previous = carousel.querySelector('[data-slide-prev]');
  const next = carousel.querySelector('[data-slide-next]');
  const count = carousel.querySelector('[data-slide-count]');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let active = 0;

  function showActive(index) {
    active = index;
    cards.forEach((card, position) => card.classList.toggle('is-active', position === index));
    previous.disabled = index === 0;
    next.disabled = index === cards.length - 1;
    const label = (index + 1) + ' de ' + cards.length;
    if (count.textContent !== label) count.textContent = label;
  }

  function centerCard(index) {
    const card = cards[index];
    if (!card) return;
    const left = track.scrollLeft + card.getBoundingClientRect().left
      - track.getBoundingClientRect().left - (track.clientWidth - card.offsetWidth) / 2;
    track.scrollTo({ left, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    showActive(index);
  }

  previous.addEventListener('click', () => centerCard(active - 1));
  next.addEventListener('click', () => centerCard(active + 1));
  track.addEventListener('scroll', () => {
    const trackMiddle = track.getBoundingClientRect().left + track.clientWidth / 2;
    const distance = card => {
      const box = card.getBoundingClientRect();
      return Math.abs(trackMiddle - box.left - box.width / 2);
    };
    const centered = cards.reduce((best, card) => distance(card) < distance(best) ? card : best);
    showActive(cards.indexOf(centered));
  }, { passive: true });

  track.addEventListener('keydown', event => {
    if (event.target !== track || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    centerCard(active + (event.key === 'ArrowRight' ? 1 : -1));
  });
  track.addEventListener('focusin', event => {
    const index = cards.findIndex(card => card.contains(event.target));
    if (index !== -1) centerCard(index);
  });

  showActive(0);
});

document.querySelectorAll('[data-ingredient-picker]').forEach(picker => {
  const options = Array.from(picker.querySelectorAll('[data-ingredient-index]'));
  const displays = Array.from(picker.querySelectorAll('.ingredient-display'));

  picker.addEventListener('click', event => {
    const option = event.target.closest('[data-ingredient-index]');
    if (!option || option.getAttribute('aria-pressed') === 'true') return;
    const selected = Number(option.dataset.ingredientIndex);
    options.forEach((button, index) => button.setAttribute('aria-pressed', String(index === selected)));
    displays.forEach((panel, index) => { panel.hidden = index !== selected; });
  });

  function previewIngredient(event) {
    const button = event.target.closest('.ing-link');
    const display = button?.closest('.ingredient-display');
    if (display) display.style.setProperty('--ingredient-photo', "url('/img/guia/" + button.dataset.g + '-' + button.dataset.k + ".jpg')");
  }
  picker.addEventListener('focusin', previewIngredient);
  picker.addEventListener('pointerover', previewIngredient);
});
