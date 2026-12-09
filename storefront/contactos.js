const socials = {
  instagram:['Ir a Instagram','<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>'],
  tiktok:['Ir a TikTok','<path d="M14 3v12a4 4 0 1 1-4-4m4-8c1 4 3 6 6 6"/>'],
  facebook:['Ir a Facebook','<path d="M14 22V12h4l.5-4H14V6c0-1 .5-2 2-2h2V1h-3c-3 0-5 2-5 5v2H7v4h3v10"/>'],
  email:['Enviar correo','<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 7 9 7 9-7"/>'],
  whatsapp:['Ir a WhatsApp','<path d="M3 21l1.5-5A8.7 8.7 0 1 1 8 20Zm6-12c0 4 2 6 6 7m-6-7 1 2m5 5 1-1"/>']
};
fetch('/api/prices?section=contact-links').then(response => response.ok ? response.json() : {}).then(({contacts = {}}) => {
  document.querySelectorAll('[data-contact-group]').forEach(group => {
    const target=group.querySelector('[data-social-links]');
    for (const [id,[label,icon]] of Object.entries(socials)) {
      if (!contacts[id]) continue;
      const link=document.createElement('a');
      link.className='social-link';
      link.href=contacts[id];
      link.setAttribute('aria-label',label);
      if (id!=='email') { link.target='_blank'; link.rel='noopener noreferrer'; }
      link.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+icon+'</svg>';
      const tooltip=document.createElement('span');
      tooltip.className='social-tooltip';
      tooltip.setAttribute('aria-hidden','true');
      tooltip.textContent=label;
      link.append(tooltip);
      target.append(link);
    }
    group.hidden=!target.childElementCount;
  });
}).catch(() => {});
