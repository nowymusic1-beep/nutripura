// Plan de 5 semanas interactivo: fichas de producto (tarjetas) y guías animadas (casillas en cada semana).
// Los pasos marcados se guardan solo en este dispositivo y son los mismos en la ficha y en la guía.
(() => {
  'use strict';
  const STEPS = {
    berberina: [
      ['Elegí un horario fijo para mis gotas', 'Leí la etiqueta y la dosis', 'Si tomo medicamentos, consulté con mi médico'],
      ['Observé mi apetito en las comidas', 'Anoté mi energía después de almorzar', 'Sumé verduras a mis platos'],
      ['Presté atención a mi digestión', 'Tomé agua durante el día', 'Revisé cómo tolero las gotas'],
      ['Salí a caminar o me moví', 'Tomé agua durante el día', 'Preparé comidas equilibradas'],
      ['Comparé cómo me siento con la semana 1', 'Elegí los hábitos que voy a mantener', 'Revisé cuánto me queda en el frasco']
    ],
    magnesio: [
      ['Elegí un horario fijo para mis gotas', 'Leí la etiqueta y la dosis', 'Si tomo medicamentos, consulté con mi médico'],
      ['Me acosté a una hora similar', 'Bajé las luces antes de dormir', 'Dejé las pantallas un rato antes'],
      ['Hice estiramientos suaves', 'Tomé agua durante el día', 'Comí legumbres, frutos secos u hojas verdes'],
      ['Me tomé pausas cortas para respirar', 'Caminé unos minutos', 'Observé cómo responde mi cuerpo'],
      ['Anoté cómo he dormido', 'Anoté cómo están mis músculos y mi energía', 'Elegí los hábitos que voy a mantener']
    ]
  };
  const WEEKS = 5;
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };

  function plan(product) {
    const key = 'np-plan-' + product;
    const valid = /^[0-4]-[0-2]$/;
    let done;
    const read = () => {
      try { done = new Set((JSON.parse(localStorage.getItem(key)) || []).filter(id => valid.test(id))); } catch { done = done || new Set(); }
    };
    read();
    const listeners = [];
    const api = {
      steps: STEPS[product],
      has: (week, step) => done.has(week + '-' + step),
      count: week => STEPS[product][week].filter((_, step) => done.has(week + '-' + step)).length,
      complete: week => api.count(week) === STEPS[product][week].length,
      total: () => done.size,
      toggle(week, step) {
        const id = week + '-' + step;
        if (!done.delete(id)) done.add(id);
        try { localStorage.setItem(key, JSON.stringify([...done])); } catch {}
        api.refresh();
      },
      refresh: () => listeners.forEach(listener => listener()),
      onChange(listener) { listeners.push(listener); listener(); }
    };
    // Al volver desde la otra página se muestran los pasos marcados allá.
    window.addEventListener('pageshow', event => { if (event.persisted) { read(); api.refresh(); } });
    return api;
  }

  function taskList(state, week) {
    const list = el('ul', 'plan-tasks');
    state.steps[week].forEach((label, step) => {
      const button = el('button', 'plan-task');
      button.type = 'button';
      button.append(el('i'), el('span', '', label));
      button.addEventListener('click', () => state.toggle(week, step));
      state.onChange(() => button.setAttribute('aria-pressed', String(state.has(week, step))));
      const item = el('li');
      item.append(button);
      list.append(item);
    });
    return list;
  }

  function progress(state) {
    const box = el('div', 'plan-progress');
    const label = el('p');
    label.setAttribute('aria-live', 'polite');
    const bar = el('div', 'plan-bar');
    const fill = el('i');
    bar.append(fill);
    box.append(label, bar);
    state.onChange(() => {
      const total = state.total(), all = WEEKS * 3;
      label.textContent = !total ? 'Toca cada paso cuando lo cumplas' : total === all ? '¡Completaste las 5 semanas!' : 'Llevas ' + total + ' de ' + all + ' pasos';
      fill.style.width = total / all * 100 + '%';
    });
    return box;
  }

  // Ficha de producto: una semana a la vez, con pestañas, deslizar y botón para avanzar.
  document.querySelectorAll('[data-plan]').forEach(root => {
    const state = plan(root.dataset.plan);
    const track = root.querySelector('.plan-track');
    const cards = Array.from(track.children);
    const tabs = el('div', 'plan-tabs');
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', 'Elegir semana');
    const buttons = cards.map((card, week) => {
      const tab = el('button', 'plan-tab');
      tab.type = 'button';
      tab.append(el('small', '', 'Sem.'), el('b', '', String(week + 1)));
      tab.addEventListener('click', () => show(week));
      state.onChange(() => {
        tab.classList.toggle('is-done', state.complete(week));
        tab.setAttribute('aria-label', 'Semana ' + (week + 1) + (state.complete(week) ? ', completada' : ''));
      });
      tabs.append(tab);

      const body = card.querySelector('.plan-body');
      body.append(el('p', 'plan-ask', '¿Qué hiciste esta semana?'), taskList(state, week));
      const next = el(week < WEEKS - 1 ? 'button' : 'a', 'plan-next');
      if (week < WEEKS - 1) {
        next.type = 'button';
        next.addEventListener('click', () => { show(week + 1); buttons[week + 1].focus({preventScroll: true}); root.scrollIntoView({block: 'start', behavior: calm.matches ? 'auto' : 'smooth'}); });
        state.onChange(() => { next.textContent = (state.complete(week) ? '¡Listo! Ir a la semana ' : 'Ver semana ') + (week + 2) + ' →'; });
      } else {
        next.textContent = 'Comprar ahora';
        next.href = root.dataset.buy;
      }
      body.append(next);
      return tab;
    });
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    let active = -1;
    function show(week) {
      if (!cards[week] || week === active) return;
      track.dataset.from = week < active ? 'left' : 'right';
      active = week;
      cards.forEach((card, index) => { card.hidden = index !== week; });
      buttons.forEach((tab, index) => tab.setAttribute('aria-pressed', String(index === week)));
    }
    let start = null;
    track.addEventListener('touchstart', event => { start = event.touches.length === 1 ? event.touches[0] : null; }, {passive: true});
    track.addEventListener('touchend', event => {
      if (!start) return;
      const end = event.changedTouches[0], x = end.clientX - start.clientX, y = end.clientY - start.clientY;
      start = null;
      if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.6) show(active + (x < 0 ? 1 : -1));
    }, {passive: true});
    track.before(progress(state), tabs);
    root.classList.add('is-live');
    // Parte en la primera semana con pasos pendientes.
    const pending = cards.findIndex((_, week) => !state.complete(week));
    show(pending < 0 ? WEEKS - 1 : pending);
  });

  // Guías animadas: las mismas casillas dentro de «Tu rutina de bienestar».
  const guide = document.querySelector('[data-plan-guide]');
  if (guide) {
    const state = plan(guide.dataset.planGuide);
    guide.after(progress(state));
    for (let week = 0; week < WEEKS; week++) {
      const routine = document.querySelector('#semana-' + (week + 1) + ' .guide-routine');
      if (routine) routine.append(taskList(state, week));
    }
  }
})();
