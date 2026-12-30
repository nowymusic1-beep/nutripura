// Etiqueta de despacho en PDF: página 1, etiqueta de 10 × 15 cm para pegar en el paquete; página 2, lista de productos.
// El archivo sale siempre idéntico para los mismos datos: Resend rechaza un reintento con la misma clave y distinto contenido.
const TIENDA = "Nutrición Pura";
const REMITENTE = () => process.env.DESPACHO_REMITENTE || "Av. Eduardo Frei Montalva 15600, Colina, Región Metropolitana";
const NOMBRES = { berberina: "Berberina Nutre Pure", magnesio: "Magnesio Nutre Pure", prueba: "Producto de prueba" };

export const numeroPedido = (id) => String(id).slice(0, 8).toUpperCase();
export const tieneDireccion = (order) => Boolean(order?.customer?.address);

export async function crearEtiqueta(order) {
  const [{ PDFDocument, StandardFonts, rgb }, { default: QRCode }, { default: JsBarcode }] =
    await Promise.all([import("pdf-lib"), import("qrcode"), import("jsbarcode")]);
  const c = order.customer, numero = numeroPedido(order.id);
  const fecha = new Date(order.createdAt ?? order.created_at ?? 0);
  const dia = new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "2-digit", month: "2-digit", year: "numeric" }).format(fecha);
  const doc = await PDFDocument.create();
  doc.setTitle(`Etiqueta ${numero}`); doc.setAuthor(TIENDA); doc.setCreationDate(fecha); doc.setModificationDate(fecha);
  const normal = await doc.embedFont(StandardFonts.Helvetica), negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const negro = rgb(0, 0, 0), gris = rgb(.4, .4, .4), blanco = rgb(1, 1, 1);
  // Las fuentes del PDF no traen emojis ni otros alfabetos: esos caracteres se omiten en vez de impedir la etiqueta.
  const permitidos = new Set(normal.getCharacterSet());
  const limpio = (texto) => [...String(texto ?? "").normalize("NFC")].filter((x) => permitidos.has(x.codePointAt(0))).join("").replace(/\s+/g, " ").trim();
  const lineas = (texto, fuente, tam, ancho) => {
    const salida = [];
    let actual = "";
    for (let palabra of limpio(texto).split(" ")) {
      const prueba = actual ? `${actual} ${palabra}` : palabra;
      if (fuente.widthOfTextAtSize(prueba, tam) <= ancho) { actual = prueba; continue; }
      if (actual) salida.push(actual);
      while (fuente.widthOfTextAtSize(palabra, tam) > ancho) {
        let n = palabra.length - 1;
        while (n > 1 && fuente.widthOfTextAtSize(palabra.slice(0, n), tam) > ancho) n--;
        salida.push(palabra.slice(0, n)); palabra = palabra.slice(n);
      }
      actual = palabra;
    }
    return actual ? [...salida, actual] : salida;
  };

  const W = 283.46, H = 425.2, M = 14, util = W - 2 * M;
  const p = doc.addPage([W, H]);
  const centrado = (texto, y, size, font) => p.drawText(texto, { x: (W - font.widthOfTextAtSize(texto, size)) / 2, y, size, font });
  p.drawRectangle({ x: 6, y: 6, width: W - 12, height: H - 12, borderColor: negro, borderWidth: .8 });

  p.drawText(`Remitente: ${TIENDA}`, { x: M, y: H - 25, size: 10, font: negrita });
  let y = H - 37;
  for (const l of lineas(REMITENTE(), normal, 8, util).slice(0, 2)) { p.drawText(l, { x: M, y, size: 8, font: normal }); y -= 10; }
  p.drawRectangle({ x: M, y: H - 80, width: 120, height: 20, color: negro });
  p.drawText(`PEDIDO ${numero}`, { x: M + 7, y: H - 74, size: 10.5, font: negrita, color: blanco });
  p.drawText(`Fecha: ${dia}`, { x: W - M - negrita.widthOfTextAtSize(`Fecha: ${dia}`, 9), y: H - 74, size: 9, font: negrita });

  // Código de barras Code 128 con el número de pedido.
  const codigo = {};
  JsBarcode(codigo, numero, { format: "CODE128" });
  const barras = codigo.encodings.map((e) => e.data).join(""), paso = 1.55, x0 = (W - barras.length * paso) / 2;
  for (const m of barras.matchAll(/1+/g)) p.drawRectangle({ x: x0 + m.index * paso, y: H - 146, width: m[0].length * paso, height: 56, color: negro });
  centrado(numero, H - 159, 10, negrita);

  // Comuna en grande, para ordenar los paquetes de un vistazo.
  const comuna = limpio(c.comuna).toUpperCase();
  let tam = 34;
  while (tam > 12 && negrita.widthOfTextAtSize(comuna, tam) > util) tam--;
  centrado(comuna, H - 200, tam, negrita);
  centrado(limpio(c.region), H - 217, 10, normal);
  p.drawLine({ start: { x: 6, y: H - 230 }, end: { x: W - 6, y: H - 230 }, thickness: .8, color: negro });

  // Destinatario a la izquierda y QR que abre la dirección en el mapa a la derecha.
  const lado = 74, anchoTexto = util - lado - 10;
  const mapa = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([c.address, c.comuna, c.region, "Chile"].filter(Boolean).join(", "));
  const { modules } = QRCode.create(mapa, { errorCorrectionLevel: "L" }), celda = lado / modules.size;
  for (let f = 0; f < modules.size; f++) for (let k = 0; k < modules.size; k++)
    if (modules.get(f, k)) p.drawRectangle({ x: W - M - lado + k * celda, y: H - 242 - (f + 1) * celda, width: celda + .05, height: celda + .05, color: negro });
  p.drawText("Ver en el mapa", { x: W - M - lado + (lado - normal.widthOfTextAtSize("Ver en el mapa", 7)) / 2, y: H - 242 - lado - 10, size: 7, font: normal });

  // Si los datos son muy largos, el texto se achica hasta que todo quepa: nunca se corta la dirección ni la referencia.
  const datos = [
    ["", [c.firstName, c.lastName].filter(Boolean).join(" ")],
    ["RUT", c.rut],
    ["Domicilio", [c.address, c.unit].filter(Boolean).join(", ")],
    ["Ciudad de destino", [c.comuna, c.region].filter(Boolean).join(", ")],
    ["Teléfono", c.phone],
    ["Referencia", c.notes],
  ];
  let trazos;
  for (let escala = 1; escala >= .4; escala -= .05) {
    trazos = []; y = H - 250;
    for (const [titulo, valor] of datos) {
      if (!limpio(valor)) continue;
      const cuerpo = (titulo ? 9.5 : 12) * escala, rotulo = 7 * Math.max(escala, .75);
      if (titulo) { y -= 2 * escala; trazos.push([titulo, { x: M, y, size: rotulo, font: normal, color: gris }]); y -= cuerpo * 1.1; }
      // Bajo el QR el texto puede usar todo el ancho.
      for (const l of lineas(valor, negrita, cuerpo, y < H - 340 ? util : anchoTexto)) { trazos.push([l, { x: M, y, size: cuerpo, font: negrita }]); y -= cuerpo * 1.2; }
    }
    if (y + 9 >= 12) break;
  }
  for (const [texto, opciones] of trazos) p.drawText(texto, opciones);

  // Página 2: control de productos, en tamaño carta.
  const q = doc.addPage([612, 792]);
  q.drawText("Prepara el pedido y marca cada producto al empacarlo.", { x: 40, y: 735, size: 10, font: normal });
  q.drawText(TIENDA, { x: 572 - negrita.widthOfTextAtSize(TIENDA, 12), y: 735, size: 12, font: negrita });
  q.drawRectangle({ x: 40, y: 698, width: 532, height: 22, color: rgb(.55, .55, .55) });
  q.drawText("Identificación", { x: 48, y: 705, size: 10, font: negrita, color: blanco });
  q.drawText("Producto", { x: 262, y: 705, size: 10, font: negrita, color: blanco });
  let izq = 680;
  q.drawText(`Pedido ${numero}`, { x: 48, y: izq, size: 10, font: negrita }); izq -= 14;
  for (const t of [`Fecha: ${dia}`, [c.firstName, c.lastName].filter(Boolean).join(" "), c.rut && `RUT: ${c.rut}`, c.phone])
    for (const l of lineas(t, normal, 9, 195)) { q.drawText(l, { x: 48, y: izq, size: 9, font: normal }); izq -= 13; }
  let der = 680;
  for (const item of Array.isArray(order.items) ? order.items : []) {
    q.drawRectangle({ x: 262, y: der - 3, width: 11, height: 11, borderColor: negro, borderWidth: 1 });
    for (const l of lineas(item.name || NOMBRES[item.id] || item.id, negrita, 10, 285)) { q.drawText(l, { x: 281, y: der, size: 10, font: negrita }); der -= 13; }
    q.drawText(`Cantidad: ${Number(item.quantity) || 0}`, { x: 281, y: der, size: 9, font: normal }); der -= 24;
  }
  const fin = Math.min(izq, der) + 4;
  q.drawLine({ start: { x: 40, y: fin }, end: { x: 572, y: fin }, thickness: .6, color: rgb(.8, .8, .8) });
  return doc.save();
}
