(() => {
  const art = document.querySelector('.hero-art');
  const canvas = art?.querySelector('canvas');
  const context = canvas?.getContext('2d');
  if (!context || !window.IntersectionObserver || !window.ResizeObserver) return;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const flakes = Array.from({ length: 45 }, (_, index) => ({
    x: Math.random(),
    y: Math.random(),
    depth: (index % 3) / 2,
    phase: Math.random() * Math.PI * 2,
  }));
  const lights = [[.83,.18],[.94,.32],[.77,.56],[.23,.40],[.95,.70]];
  let width = 0;
  let height = 0;
  let frame = 0;
  let elapsed = 0;
  let previous = 0;
  let visible = false;

  function draw(now) {
    elapsed += Math.min((now - (previous || now)) / 1000, .05);
    previous = now;
    context.clearRect(0, 0, width, height);
    for (const [index, [u,v]] of lights.entries()) {
      const x = u * width;
      const y = v * height;
      const radius = 12 + 8 * (1 + Math.sin(elapsed * 1.4 + index * 1.6));
      const halo = context.createRadialGradient(x,y,0,x,y,radius);
      halo.addColorStop(0,'rgba(255,204,104,.15)');
      halo.addColorStop(1,'rgba(255,181,68,0)');
      context.fillStyle = halo;
      context.fillRect(x-radius,y-radius,radius*2,radius*2);
    }
    const count = width < 540 ? 24 : flakes.length;
    for (const flake of flakes.slice(0,count)) {
      const { depth, phase } = flake;
      const y = ((flake.y * (height + 24) + elapsed * (11 + depth * 21)) % (height + 24)) - 12;
      const x = ((flake.x * width + elapsed * (4 + depth * 7) + 11 * Math.sin(elapsed * .75 + phase)) % width + width) % width;
      const edge = Math.min(1,Math.max(0,y/34),Math.max(0,(height-y)/28));
      const radius = .65 + depth * 1.8;
      const keepLabelClear = x > width * .39 && x < width * .62 && y > height * .4 && y < height * .82;
      context.globalAlpha = edge * (.26 + depth * .37) * (keepLabelClear ? .19 : 1);
      context.fillStyle = '#fff4e1';
      context.shadowColor = '#fbe8c6';
      context.shadowBlur = depth * 4;
      context.beginPath();
      context.ellipse(x,y,radius,radius*.84,phase,0,Math.PI*2);
      context.fill();
    }
    context.shadowBlur = 0;
    context.globalAlpha = 1;
    frame = requestAnimationFrame(draw);
  }

  function sync() {
    if (visible && !document.hidden && !reducedMotion.matches && width && height) {
      if (!frame) frame = requestAnimationFrame(draw);
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
      if (reducedMotion.matches) context.clearRect(0,0,width,height);
    }
  }

  new ResizeObserver(([entry]) => {
    ({ width,height } = entry.contentRect);
    const density = Math.min(devicePixelRatio || 1,2);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    context.setTransform(density,0,0,density,0,0);
    sync();
  }).observe(art);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(art);
  reducedMotion.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
})();
