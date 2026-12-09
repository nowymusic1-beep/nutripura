document.querySelectorAll('[data-carousel]').forEach(carousel => {
  const track = carousel.querySelector('.slide-track');
  const cards = Array.from(track.children);
  const previous = carousel.querySelector('[data-slide-prev]');
  const next = carousel.querySelector('[data-slide-next]');
  const count = carousel.querySelector('[data-slide-count]');
  const weeks = document.createElement('div');
  weeks.className = 'week-pages';
  weeks.setAttribute('role','group');
  weeks.setAttribute('aria-label','Elegir semana');
  const buttons = cards.map((_,index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = index + 1;
    button.setAttribute('aria-label','Semana ' + (index + 1));
    button.addEventListener('click', () => show(index));
    weeks.append(button);
    return button;
  });
  track.after(weeks);
  let active = 0;

  function show(index) {
    if (!cards[index]) return;
    active = index;
    cards.forEach((card, position) => { card.hidden = position !== active; });
    buttons.forEach((button, position) => button.setAttribute('aria-pressed', String(position === active)));
    previous.disabled = !active;
    next.disabled = active === cards.length - 1;
    count.textContent = (active + 1) + ' de ' + cards.length;
  }

  previous.addEventListener('click', () => show(active - 1));
  next.addEventListener('click', () => show(active + 1));
  track.addEventListener('keydown', event => {
    if (event.target !== track || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    show(active + (event.key === 'ArrowRight' ? 1 : -1));
  });

  show(0);
});
