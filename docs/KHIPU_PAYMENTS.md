# Pagos con Khipu

Khipu es la pasarela por transferencia del checkout. Mercado Pago sigue disponible para tarjetas.

- `POST /api/khipu/create` valida el carrito, guarda el pedido y crea el cobro (API v3, encabezado `x-api-key`).
- `POST /api/khipu/webhook` recibe el aviso de Khipu. Solo usa el `payment_id`: el estado, el monto y el pedido se consultan a Khipu con la clave.
- `POST /api/khipu/status` devuelve el estado verificado y guarda los datos de envío. También atiende pedidos antiguos de Flow.
- `GET /api/khipu/estado` indica si la clave funciona, sin crear cobros.

Variables en Vercel: `KHIPU_API_KEY` y, opcional, `KHIPU_MAX_CLP` (máximo por cobro que Khipu permite a la cuenta; por defecto 5000). El checkout solo ofrece Khipu si el total no lo supera: al subir el tope en Khipu, define ese valor y vuelve a desplegar. No hay que ejecutar SQL.

## Flow oculto

Flow no se eliminó. Con `FLOW_ENABLED=true` en Vercel y un nuevo despliegue vuelve a aparecer en el checkout. Sus claves deben seguir configuradas: sirven para confirmar pedidos antiguos.

Los pedidos de ambas pasarelas están en `flow_orders`. Los de Khipu llevan `flow_order = khipu:<payment_id>`; el resto son de Flow.

## Consulta de pedidos y comprobante

- `/pedidos`: el cliente escribe su correo y recibe por Resend un enlace firmado que dura 24 horas. Nunca se muestran pedidos solo con escribir un correo.
- `/comprobante#<referencia firmada>`: comprobante imprimible de un pedido pagado. No es una boleta electrónica del SII.
