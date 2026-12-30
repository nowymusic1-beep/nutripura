'use strict';
// Comprobante de un pedido pagado. La referencia firmada viene después del "#", así no llega a los registros del servidor.
(async () => {
  const $ = id => document.getElementById(id);
  const money = n => '$' + new Intl.NumberFormat('es-CL').format(n);
  const el = (tag, text, className) => { const e = document.createElement(tag); e.textContent = text; if (className) e.className = className; return e; };
  const line = (label, value, className) => { const li = el('li', '', className); li.append(el('span', label), el('span', value)); $('lines').append(li); };
  const fact = (label, value) => { if (value) $('meta').append(el('dt', label), el('dd', value)); };
  try {
    let ref = '';
    try { ref = decodeURIComponent(location.hash.slice(1)); } catch { /* Referencia mal copiada: el servidor responde que no es válida. */ }
    const response = await fetch('/api/pedidos/boleta', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref }) });
    const order = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(order.error || 'No pudimos cargar el comprobante. Inténtalo nuevamente.');
    fact('Pedido', order.numero);
    fact('Fecha', new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago', dateStyle: 'long', timeStyle: 'short' }).format(new Date(order.fecha)));
    fact('Medio de pago', order.medio);
    fact('Cliente', order.cliente);
    fact('RUT', order.rut);
    fact('Correo', order.email);
    fact('Envío a', order.direccion);
    order.productos.forEach(item => line(item.quantity + ' × ' + item.name, money(item.unitPrice * item.quantity)));
    line('Subtotal', money(order.subtotal));
    if (order.descuento > 0) line('Descuento', '−' + money(order.descuento));
    line('Despacho', order.despacho > 0 ? money(order.despacho) : 'Gratis');
    line('Total pagado', money(order.total), 'total');
    document.title = 'Comprobante ' + order.numero + ' · Nutrición Pura';
    $('status').hidden = true;
    $('receipt').hidden = false;
    $('print').hidden = false;
    $('print').addEventListener('click', () => window.print());
    // Da un momento para que se dibuje la página antes de abrir el diálogo de impresión.
    setTimeout(() => window.print(), 400);
  } catch (error) {
    $('status').textContent = error.message;
  }
})();
