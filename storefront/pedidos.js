'use strict';
// Consulta de pedidos: el cliente pide un enlace por correo y ese enlace (#acceso=…) muestra sus compras.
(() => {
  const $ = id => document.getElementById(id);
  const money = n => '$' + new Intl.NumberFormat('es-CL').format(n);
  const date = s => new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago', dateStyle: 'long' }).format(new Date(s));
  const STATES = { paid: 'Pagado', pending: 'Pago pendiente', refunded: 'Reembolsado' };
  const el = (tag, className, text) => { const e = document.createElement(tag); if (className) e.className = className; if (text !== undefined) e.textContent = text; return e; };
  const post = async (action, body) => {
    const response = await fetch('/api/pedidos/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'No pudimos completar la consulta. Inténtalo nuevamente.');
    return result;
  };
  const show = id => ['ask', 'sent', 'orders'].forEach(name => { $(name).hidden = name !== id; });
  const showError = message => { $('ask-error').textContent = message; $('ask-error').hidden = !message; };

  function line(label, value, className) {
    const li = el('li', className);
    li.append(el('span', '', label), el('span', '', value));
    return li;
  }
  function card(order) {
    const box = el('article', 'card'), head = el('div', 'head'), title = el('div');
    title.append(el('h2', '', 'Pedido ' + order.numero), el('span', 'soft', date(order.fecha) + ' · ' + order.medio));
    head.append(title, el('span', 'state ' + order.estado, STATES[order.estado] || order.estado));
    const lines = el('ul', 'lines');
    order.productos.forEach(item => lines.append(line(item.quantity + ' × ' + item.name, money(item.unitPrice * item.quantity))));
    if (order.descuento > 0) lines.append(line('Descuento', '−' + money(order.descuento)));
    lines.append(line('Despacho', order.despacho > 0 ? money(order.despacho) : 'Gratis'), line('Total', money(order.total), 'total'));
    box.append(head, lines);
    if (order.direccion) box.append(el('p', 'soft', 'Enviamos a: ' + order.direccion));
    const actions = el('div', 'actions');
    if (order.completarEnvio) { const a = el('a', 'btn', 'Completar dirección de envío'); a.href = order.completarEnvio; actions.append(a); }
    if (order.boleta) { const a = el('a', 'btn alt', 'Imprimir comprobante'); a.href = '/comprobante#' + encodeURIComponent(order.boleta); a.target = '_blank'; a.rel = 'noopener'; actions.append(a); }
    if (actions.childElementCount) box.append(actions);
    return box;
  }
  async function loadOrders(acceso) {
    show('orders');
    $('orders-list').replaceChildren();
    $('orders-status').textContent = 'Cargando tus pedidos…';
    try {
      const { email, pedidos } = await post('lista', { acceso });
      $('orders-status').textContent = pedidos.length ? 'Compras hechas con ' + email + ':' : 'No hay pedidos con ' + email + '.';
      $('orders-list').replaceChildren(...pedidos.map(card));
    } catch (error) {
      show('ask');
      showError(error.message);
    }
  }

  $('ask-form').addEventListener('submit', async event => {
    event.preventDefault();
    const email = $('email').value.trim(), button = event.target.querySelector('button');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showError('Ingresa un correo electrónico válido.'); $('email').focus(); return; }
    showError('');
    button.disabled = true;
    try { await post('acceso', { email }); $('sent-email').textContent = email; show('sent'); }
    catch (error) { showError(error.message); }
    finally { button.disabled = false; }
  });
  $('again').addEventListener('click', () => { show('ask'); $('email').focus(); });

  const start = () => {
    const acceso = new URLSearchParams(location.hash.slice(1)).get('acceso');
    if (acceso) loadOrders(acceso);
  };
  addEventListener('hashchange', start);
  start();
})();
