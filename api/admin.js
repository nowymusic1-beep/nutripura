import { normalizeContacts, readContacts } from "../lib/contact-links.js";
import {readPrices,validPrice,DEFAULT_PRICES,validPromotions,baseFromWeb,webOf} from "../lib/storefront-prices.js";
import {normalizarCupon,codigoValido,porcentajeValido} from "../lib/cupones.js";
import {signFlowParams} from "../lib/flow-utils.js";
import {pingKhipu,providerOf} from "../lib/khipu.js";
import {enlaceEnvio,enlaceEtiqueta} from "../lib/envio-correo.js";
import {verifyOrder} from "../lib/mercadopago-handlers.js";
import {createHmac, timingSafeEqual, randomBytes} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
import {adapt} from "../lib/vercel-adapter.js";
import {ejecutar as bulkSend,resumen as bulkSummary,vistaPrevia as bulkPreview,detalle as bulkDetail,tiposDesdeQuery as bulkTypes} from "../lib/envio-masivo.js";

const TZ="America/Santiago";
const YMD=/^\d{4}-\d{2}-\d{2}$/;
// Instante UTC (ms) en que empieza el día "YYYY-MM-DD" en hora de Chile (considera horario de verano).
function localStart(ymd){
 const [y,m,d]=ymd.split("-").map(Number);
 let t=Date.UTC(y,m-1,d,4);
 for(let i=0;i<3;i++){
  const p=Object.fromEntries(new Intl.DateTimeFormat("en-US",{timeZone:TZ,hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"}).formatToParts(t).map(x=>[x.type,x.value]));
  t+=Date.UTC(y,m-1,d,0,0)-Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute);
 }
 return t;
}
const nextDay=ymd=>{const d=new Date(ymd+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10)};
// Rango de consulta: ?from=YYYY-MM-DD&to=YYYY-MM-DD (hora de Chile) o, por compatibilidad, ?days=7|30|90.
function parseRange(url){
 const from=url.searchParams.get("from"),to=url.searchParams.get("to");
 if(from||to){
  if(!YMD.test(from||"")||!YMD.test(to||"")||from>to)return null;
  const since=localStart(from),until=localStart(nextDay(to));
  if(!Number.isFinite(since)||!Number.isFinite(until)||(until-since)/864e5>367||since>Date.now()+864e5)return null;
  return {since:new Date(since).toISOString(),until:new Date(until).toISOString(),days:Math.round((until-since)/864e5)};
 }
 const days=Number(url.searchParams.get("days")||30);
 if(![7,30,90].includes(days))return null;
 return {since:new Date(Date.now()-days*864e5).toISOString(),until:new Date(Date.now()+60000).toISOString(),days};
}

const timed=async fn=>{const t=Date.now();try{const r=await fn();return {...r,latencyMs:Date.now()-t}}catch{return {status:"down",detail:"No se pudo conectar",latencyMs:Date.now()-t}}};
const slow=(ms,limit=2500)=>ms>limit;
async function pingFlow(){
 const key=process.env.FLOW_API_KEY,sec=process.env.FLOW_SECRET_KEY;
 if(!key||!sec)return {status:"off",detail:"Faltan FLOW_API_KEY o FLOW_SECRET_KEY en Production."};
 return timed(async()=>{
  const params={apiKey:key,commerceId:"healthcheck"},body=new URLSearchParams(params);
  body.set("s",signFlowParams(params,sec));
  const t=Date.now(),r=await fetch("https://www.flow.cl/api/payment/getStatusByCommerceId?"+body,{signal:AbortSignal.timeout(6000)});
  const j=await r.json().catch(()=>({})),ms=Date.now()-t,msg=String(j.message||"").slice(0,120);
  const bad=/api\s?key|firma|signature|sign/i.test(msg);
  return {status:bad?"down":slow(ms)?"warn":"ok",detail:bad?"Flow rechazó las credenciales: "+msg:"La API de Flow responde"+(msg?" ("+msg+")":"")+"."};
 });
}
async function pingMercadoPago(){
 if(process.env.MP_ENABLED!=="true"||!process.env.MP_ACCESS_TOKEN)return {status:"off",detail:"Mercado Pago está desactivado (MP_ENABLED)."};
 return timed(async()=>{
  const t=Date.now(),r=await fetch("https://api.mercadopago.com/users/me",{headers:{Authorization:"Bearer "+process.env.MP_ACCESS_TOKEN},signal:AbortSignal.timeout(6000)}),ms=Date.now()-t;
  if(!r.ok)return {status:"down",detail:"Mercado Pago respondió HTTP "+r.status+"; revisa MP_ACCESS_TOKEN."};
  return {status:slow(ms)?"warn":"ok",detail:"La API de Mercado Pago responde y el token es válido."};
 });
}
async function pingMeta(){
 const token=process.env.META_CAPI_ACCESS_TOKEN;
 if(!token)return {status:"off",detail:"Falta META_CAPI_ACCESS_TOKEN: los eventos de compra desde el servidor no se envían."};
 return timed(async()=>{
  // Se valida el token con debug_token (no se consulta el nodo del pixel, que con tokens de la API de conversiones responde código 100).
  const t=Date.now(),r=await fetch("https://graph.facebook.com/debug_token?input_token="+encodeURIComponent(token)+"&access_token="+encodeURIComponent(token),{signal:AbortSignal.timeout(6000)}),ms=Date.now()-t;
  const j=await r.json().catch(()=>({})),d=j.data;
  if(!r.ok||!d)return {status:"warn",detail:"No se pudo validar el token (código "+(j.error?.code??r.status)+"). Los eventos reales pueden seguir funcionando; revisa Administrador de eventos → Probar eventos."};
  if(!d.is_valid)return {status:"down",detail:"El token de Meta no es válido o venció. Genera uno nuevo en el pixel 1089358126319120."};
  const exp=d.expires_at?Math.round((d.expires_at*1000-Date.now())/864e5):null;
  if(exp!==null&&exp<=7)return {status:"warn",detail:"El token de Meta vence en "+Math.max(exp,0)+" días."};
  return {status:slow(ms)?"warn":"ok",detail:"Token de la API de conversiones válido"+(exp===null?" (sin vencimiento)":" (vence en "+exp+" días)")+"."};
 });
}
function bucket(rows,since){
 const w={total:0,paid:0,pending:0,failed:0};
 for(const r of rows){if(r.created_at<since)continue;w.total++;if(r.status==="paid")w.paid++;else if(r.status==="pending"||r.status==="creating")w.pending++;else if(r.status==="failed"||r.status==="initiation_failed")w.failed++}
 return w;
}
async function health(db){
 const checkedAt=new Date().toISOString();
 const sinceDay=new Date(Date.now()-864e5).toISOString(),sinceWeek=new Date(Date.now()-7*864e5).toISOString();
 // flow_orders guarda los pedidos de Khipu y el historial de Flow.
 const tables=[["flow_orders",["Khipu","Flow"]],["mercadopago_orders",["Mercado Pago"]]];
 const [supa,khipu,flow,mp,meta,...orderRes]=await Promise.all([
  timed(async()=>{const t=Date.now(),{error}=await db.from("flow_orders").select("id").limit(1),ms=Date.now()-t;return error?{status:"down",detail:"Supabase respondió con error ("+(error.code||"sin código")+")."}:{status:slow(ms,1500)?"warn":"ok",detail:"Base de datos accesible."}}),
  pingKhipu(),pingFlow(),pingMercadoPago(),pingMeta(),
  ...tables.map(async([table,providers])=>{
   const {data,error}=await db.from(table).select("status,created_at,updated_at,items"+(table==="flow_orders"?",flow_order":"")).gte("created_at",sinceWeek).order("created_at",{ascending:false}).limit(5000);
   if(error)return providers.map(p=>[p,{error:true}]);
   const rows=data.filter(r=>!(Array.isArray(r.items)&&r.items.some(i=>i.id==="prueba")));
   return providers.map(p=>{
    const own=providers.length>1?rows.filter(r=>providerOf(r)===p):rows;
    const lastPaid=own.filter(r=>r.status==="paid").map(r=>r.updated_at||r.created_at).sort().at(-1)||null;
    return [p,{h24:bucket(own,sinceDay),d7:bucket(own,sinceWeek),lastPaidAt:lastPaid}];
   });
  })
 ]);
 const orders=Object.fromEntries(orderRes.flat());
 // Alerta operativa: pagos que no inician o fallan seguido en las últimas 24 h.
 const f=orders.Khipu;let khipuOps=null;
 if(f&&!f.error&&f.h24.total>=3&&f.h24.failed/f.h24.total>=.4)khipuOps={status:"warn",detail:f.h24.failed+" de "+f.h24.total+" pedidos de las últimas 24 h fallaron al iniciar o pagar."};
 const khipuSvc={key:"khipu",name:"Khipu (pagos)",...(khipuOps&&khipu.status==="ok"?{...khipu,...khipuOps}:khipu)};
 const services=[
  {key:"supabase",name:"Supabase (base de datos)",...supa},
  khipuSvc,
  {key:"flow",name:process.env.FLOW_ENABLED==="true"?"Flow":"Flow (oculto; solo pedidos antiguos)",...flow},
  {key:"mp",name:"Mercado Pago",...mp},
  {key:"meta",name:"Meta (pixel y API de conversiones)",...meta},
  {key:"resend",name:"Resend (correos)",status:process.env.RESEND_API_KEY?"ok":"off",detail:process.env.RESEND_API_KEY?"Clave configurada (sin prueba de envío para no generar correos).":"Falta RESEND_API_KEY: no se enviarán correos de carritos abandonados."}
 ];
 const envNames=["KHIPU_API_KEY","FLOW_API_KEY","FLOW_SECRET_KEY","SITE_URL","FLOW_RETURN_URL","FLOW_CONFIRMATION_URL","SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY","META_CAPI_ACCESS_TOKEN","RESEND_API_KEY","MP_ENABLED","MP_ACCESS_TOKEN","MP_WEBHOOK_SECRET","ADMIN_SESSION_SECRET","ADMIN_SHARED_PASSWORD"];
 const env=Object.fromEntries(envNames.map(n=>[n,!!process.env[n]]));
 return {checkedAt,services,orders,env};
}

const SESSION_MS=14*864e5; // la sesión dura 14 días
export async function admin(req,res){
 res.set("Cache-Control","private, no-store, max-age=0");
 res.set("X-Content-Type-Options","nosniff");
 const allowed=new Set(["rokoadmin","ramonadmin"]);
 const password=process.env.ADMIN_SHARED_PASSWORD;
 const secret=process.env.ADMIN_SESSION_SECRET;
 const passOk=!!password&&password.length>=12;
 const googleId=process.env.GOOGLE_CLIENT_ID||"";
 const emails=new Set((process.env.ADMIN_ALLOWED_EMAILS||"").toLowerCase().split(",").map(e=>e.trim()).filter(Boolean));
 const googleOn=!!googleId&&emails.size>0;
 if((!passOk&&!googleOn)||!secret||secret.length<32||!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)return res.status(503).json({error:"Panel pendiente de configuración de acceso."});
 const origin=req.get("origin");
 if(origin&&origin!=="https://www.nutricionpura.cl"&&origin!=="https://nutricionpura.cl")return res.status(403).json({error:"Origen no autorizado"});
 const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
 const mac=(value,key=secret)=>createHmac("sha256",key).update(value).digest("base64url");
 const equal=(a,b)=>timingSafeEqual(Buffer.from(mac(a)),Buffer.from(mac(b)));
 const signKey=secret+":"+mac(password||"");
 try{
 if(req.method==="GET"&&new URL(req.originalUrl,"https://www.nutricionpura.cl").searchParams.get("section")==="config")return res.json({googleClientId:googleOn?googleId:null,passwordLogin:passOk});
 if(req.method==="POST"){
  const body=typeof req.body==="string"?JSON.parse(req.body):req.body;
  if(typeof body?.credential==="string"){
   if(!googleOn||body.credential.length>4096)return res.status(401).json({error:"Acceso no autorizado"});
   let info;try{const r=await fetch("https://oauth2.googleapis.com/tokeninfo?id_token="+encodeURIComponent(body.credential),{signal:AbortSignal.timeout(5000)});if(!r.ok)throw 0;info=await r.json();}catch{await new Promise(r=>setTimeout(r,500));return res.status(401).json({error:"Acceso no autorizado"});}
   const email=String(info.email||"").toLowerCase();
   const valid=info.aud===googleId&&["accounts.google.com","https://accounts.google.com"].includes(info.iss)&&String(info.email_verified)==="true"&&Number(info.exp)*1000>Date.now()&&emails.has(email);
   if(!valid){await new Promise(r=>setTimeout(r,500));return res.status(401).json({error:"Esta cuenta de Google no tiene acceso."});}
   const payload=Buffer.from(JSON.stringify({user:email,exp:Date.now()+SESSION_MS,nonce:randomBytes(16).toString("hex")})).toString("base64url");
   return res.status(200).json({token:payload+"."+mac(payload,signKey)});
  }
  if(!passOk)return res.status(401).json({error:"Acceso no autorizado"});
  const user=body?.username,pass=body?.password;
  if(typeof user!=="string"||typeof pass!=="string"||user.length>64||pass.length>512)return res.status(400).json({error:"Datos inválidos"});
  const matches=equal(pass,password);
  if(!allowed.has(user)||!matches){await new Promise(r=>setTimeout(r,500));return res.status(401).json({error:"Acceso no autorizado"});}
  const payload=Buffer.from(JSON.stringify({user,exp:Date.now()+SESSION_MS,nonce:randomBytes(16).toString("hex")})).toString("base64url");
  return res.status(200).json({token:payload+"."+mac(payload,signKey)});
 }
 if(!["GET","PATCH"].includes(req.method))return res.status(405).json({error:"Método no permitido"});
 const token=(req.get("authorization")||"").match(/^Bearer (\S+)$/)?.[1];
 if(!token||token.length>2048)return res.status(401).json({error:"Inicia sesión"});
 const parts=token.split(".");
 if(parts.length!==2||!equal(parts[1],mac(parts[0],signKey)))return res.status(401).json({error:"Acceso no autorizado"});
 let session;try{session=JSON.parse(Buffer.from(parts[0],"base64url").toString("utf8"));}catch{return res.status(401).json({error:"Acceso no autorizado"});}
 if(!((passOk&&allowed.has(session.user))||(googleOn&&emails.has(session.user)))||!Number.isFinite(session.exp)||session.exp<=Date.now())return res.status(401).json({error:"Sesión vencida"});
 const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,options);
 const url=new URL(req.originalUrl,"https://www.nutricionpura.cl");
 if(url.searchParams.get("section")==="contact-links"){
  if(req.method==="GET"){
   try{return res.json({contacts:await readContacts(db)});}
   catch{return res.status(503).json({error:"Falta habilitar la configuración de contactos en Supabase."});}
  }
  if(!origin)return res.status(403).json({error:"Origen no autorizado"});
  let links;
  try{links=normalizeContacts(typeof req.body==="string"?JSON.parse(req.body):req.body);}
  catch(e){return res.status(400).json({error:e.message});}
  const {error}=await db.from("np_contact_links").upsert({id:1,links});
  if(error)return res.status(503).json({error:"No se pudo guardar la configuración de contactos."});
  return res.json({contacts:links});
 }
 if(url.searchParams.get("section")==="verify-payment"){
  if(req.method!=="PATCH")return res.status(405).json({error:"Método no permitido"});
  if(!origin)return res.status(403).json({error:"Origen no autorizado"});
  const body=typeof req.body==="string"?JSON.parse(req.body):req.body;
  const status=await verifyOrder(body?.id);
  return status?res.json({status}):res.status(404).json({error:"No se encontró el pedido de Mercado Pago."});
 }
 if(url.searchParams.get("section")==="health"){
  if(req.method!=="GET")return res.status(405).json({error:"Método no permitido"});
  return res.json(await health(db));
 }
 if(url.searchParams.get("section")==="traffic"){
  if(req.method!=="GET")return res.status(405).json({error:"Método no permitido"});
  const rg=parseRange(url);
  if(!rg)return res.status(400).json({error:"Periodo inválido"});
  // La función de tráfico recibe días hacia atrás desde hoy: se cubre desde la fecha inicial hasta hoy.
  const d=Math.min(366,Math.max(1,Math.ceil((Date.now()-Date.parse(rg.since))/864e5)));
  const [{data,error},ub]=await Promise.all([db.rpc("np_resumen",{p_dias:d}),db.rpc("np_ubicaciones",{p_dias:d})]);
  if(error)return res.status(503).json({error:"Falta ejecutar la migración de seguimiento en Supabase."});
  return res.json({...data,ubicaciones:ub.data||[]});
 }
 if(url.searchParams.get("section")==="overview"){
  // Resumen general del inicio: tráfico del periodo (np_resumen) y contactos nuevos (np_leads).
  if(req.method!=="GET")return res.status(405).json({error:"Método no permitido"});
  const rg=parseRange(url);
  if(!rg)return res.status(400).json({error:"Periodo inválido"});
  const d=Math.min(366,Math.max(1,Math.ceil((Date.now()-Date.parse(rg.since))/864e5)));
  const [tr,ld]=await Promise.all([
   db.rpc("np_resumen",{p_dias:d}),
   db.from("np_leads").select("created_at",{count:"exact",head:true}).gte("created_at",rg.since).lt("created_at",rg.until)
  ]);
  const t=tr.error?null:tr.data||{};
  return res.json({
   traffic:t?{totales:t.totales||{},plataformas:t.plataformas||[],campanas:t.campanas||[]}:null,
   leads:ld.error?null:ld.count??0
  });
 }
 if(url.searchParams.get("section")==="leads"){
  if(req.method!=="GET")return res.status(405).json({error:"Método no permitido"});
  let r=await db.from("np_leads").select("created_at,email,telefono,baja").order("created_at",{ascending:false}).limit(1000);
  if(r.error)r=await db.from("np_leads").select("created_at,email,telefono").order("created_at",{ascending:false}).limit(1000);
  if(r.error)return res.status(503).json({error:"Falta crear la tabla de contactos en Supabase."});
  return res.json({leads:r.data||[]});
 }
 if(url.searchParams.get("section")==="bulk-email"){
  // Envío de correos por tipo (segmento) y su log.
  try{
   if(req.method==="GET"){
    if(url.searchParams.has("envio")){
     const id=Number(url.searchParams.get("envio"));
     if(!Number.isInteger(id)||id<=0)return res.status(400).json({error:"Envío inválido"});
     const d=await bulkDetail(db,id);return d?res.json({detalle:d}):res.status(503).json({error:"Falta crear las tablas del log de correos en Supabase."});
    }
    if(url.searchParams.has("tipos")){
     const tipos=bulkTypes(url.searchParams.get("tipos"));
     if(!tipos)return res.status(400).json({error:"Tipos inválidos"});
     return res.json(await bulkPreview(db,tipos));
    }
    return res.json(await bulkSummary(db));
   }
   if(!origin)return res.status(403).json({error:"Origen no autorizado"});
   if(req.method!=="PATCH")return res.status(405).json({error:"Método no permitido"});
   const body=typeof req.body==="string"?JSON.parse(req.body):req.body;
   const out=await bulkSend(db,body,session.user);return res.status(out.status).json(out.body);
  }catch(e){return res.status(e.status||502).json({error:e.status?e.message:"No se pudo completar la operación de correos."});}
 }
 if(url.searchParams.get("section")==="coupons"){
  const list=async()=>{const {data,error}=await db.from("np_cupones").select("codigo,porcentaje,activo,created_at").order("created_at",{ascending:false});if(error)return null;return data||[];};
  if(req.method==="GET"){const c=await list();return c?res.json({coupons:c}):res.status(503).json({error:"Falta crear la tabla de cupones en Supabase (migración 20261212_np_cupones.sql)."});}
  if(!origin)return res.status(403).json({error:"Origen no autorizado"});
  const body=typeof req.body==="string"?JSON.parse(req.body):req.body;const codigo=normalizarCupon(body?.codigo);
  if(!codigoValido(codigo))return res.status(400).json({error:"El código debe tener de 3 a 30 letras, números, - o _."});
  if(req.method!=="PATCH")return res.status(405).json({error:"Método no permitido"});
  if(body?.borrar===true){const {error}=await db.from("np_cupones").delete().eq("codigo",codigo);if(error)throw new Error("No se pudo borrar el cupón");return res.json({coupons:await list()});}
  if(!porcentajeValido(body?.porcentaje))return res.status(400).json({error:"El descuento debe ser un número entero entre 1 y 90 %."});
  const {error}=await db.from("np_cupones").upsert({codigo,porcentaje:body.porcentaje,activo:body.activo!==false,updated_at:new Date().toISOString()},{onConflict:"codigo"});
  if(error)return res.status(503).json({error:"No se pudo guardar el cupón. ¿Está creada la tabla de cupones en Supabase?"});
  return res.json({coupons:await list()});
 }
 if(url.searchParams.get("section")==="promotions"){
  if(req.method==="GET")return res.json(await readPrices(db));
  if(!origin)return res.status(403).json({error:"Origen no autorizado"});
  const body=typeof req.body==="string"?JSON.parse(req.body):req.body;
  if(!body||!Object.hasOwn(DEFAULT_PRICES,body.id)||!validPromotions(body.promotions))return res.status(400).json({error:"Promoción inválida"});
  const current=await readPrices(db);if(!current.promoEditable)return res.status(503).json({error:"Falta activar las promociones en Supabase"});
  const entries=Object.entries(body.promotions).sort((a,b)=>Number(a[0])-Number(b[0]));
  if(entries.some(([q,n],i)=>n>current.prices[body.id]*Number(q)-Math.round(current.prices[body.id]*Number(q)*.1)||(i>0&&(n<=entries[i-1][1]||n*Number(entries[i-1][0])>=entries[i-1][1]*Number(q)))))return res.status(400).json({error:"El total debe aumentar, el precio por unidad debe bajar y ningún pack puede superar el precio web habitual."});
  const {error}=await db.from("storefront_prices").update({promotions:body.promotions,updated_by:session.user,updated_at:new Date().toISOString()}).eq("id",body.id);
  if(error)throw new Error("No se pudo guardar promoción");return res.json(await readPrices(db));
 }
 if(url.searchParams.get("section")==="prices"){
  if(req.method==="GET")return res.json(await readPrices(db));
  if(!origin)return res.status(403).json({error:"Origen no autorizado"});
  const body=typeof req.body==="string"?JSON.parse(req.body):req.body;
  if(!body||!Object.hasOwn(DEFAULT_PRICES,body.id))return res.status(400).json({error:"Producto inválido"});
  const web=body.webPrice!==undefined?body.webPrice:null;
  const price=web!==null?baseFromWeb(web):body.price;
  if(!validPrice(price)||(web!==null&&!validPrice(web)))return res.status(400).json({error:"Precio inválido (entre $1.000 y $1.000.000 CLP)"});
  const current=await readPrices(db);if(!current.editable)return res.status(503).json({error:"Falta activar tabla de precios en Supabase"});
  if(!validPrice(body.previousPrice))return res.status(400).json({error:"Precio anterior inválido"});
  let promotions=current.promotions?.[body.id]||{};
  // El pack de 1 unidad es el precio web: se mantiene igual al precio web nuevo.
  if(web!==null&&Object.hasOwn(promotions,"1"))promotions={...promotions,"1":webOf(price)};
  const entries=Object.entries(promotions).sort((a,b)=>Number(a[0])-Number(b[0]));
  if(entries.some(([q,n],i)=>n>price*Number(q)-Math.round(price*Number(q)*.1)||(i>0&&(n<=entries[i-1][1]||n*Number(entries[i-1][0])>=entries[i-1][1]*Number(q)))))return res.status(400).json({error:"Ese precio choca con los packs (cada pack debe costar más que el anterior y bajar el valor por unidad). Ajusta los packs primero."});
  const patch={price_clp:price,updated_by:session.user,updated_at:new Date().toISOString()};
  if(current.promoEditable&&promotions!==current.promotions?.[body.id])patch.promotions=promotions;
  const {data,error}=await db.from("storefront_prices").update(patch).eq("id",body.id).eq("price_clp",body.previousPrice).select("id");
  if(error)throw new Error("No se pudo guardar precio");
  if(!data?.length)return res.status(409).json({error:"Otro administrador cambió el precio. Actualiza y vuelve a intentar."});
  return res.json(await readPrices(db));
 }
 if(req.method!=="GET")return res.status(405).json({error:"Método no permitido"});
 const rg=parseRange(url);
 if(!rg)return res.status(400).json({error:"Periodo inválido"});
 const {since,until,days}=rg;
 const fields="id,email,customer,coupon,items,subtotal,discount,amount,status,created_at,updated_at";
 const sources=(await Promise.all(["flow_orders","mercadopago_orders"].map(async table=>{
  const providers=table==="flow_orders"?["Khipu","Flow"]:["Mercado Pago"];
  let rows=[],partial=false;
  for(let start=0;start<5000;start+=500){
   const query=cols=>db.from(table).select(table==="flow_orders"?cols+",flow_order":cols).gte("created_at",since).lt("created_at",until).order("created_at",{ascending:false}).order("id").range(start,start+499);
   // Columnas opcionales: coupon (migración 20261213) y customer (solo flow_orders); si faltan se consulta sin ellas.
   const missing=e=>["42703","PGRST204"].includes(e?.code);
   let r=await query(fields);
   if(missing(r.error))r=await query(fields.replace("coupon,",""));
   if(table==="flow_orders"&&missing(r.error))r=await query(fields.replace("coupon,","").replace("customer,",""));
   if(r.error)return providers.map(provider=>({provider,error:true,rows:[]}));
   rows.push(...r.data);if(r.data.length<500)break;if(start===4500)partial=true;
  }
  const tagged=rows.map(({flow_order,...r})=>({...r,provider:table==="flow_orders"?providerOf({flow_order}):"Mercado Pago",etiqueta:r.status==="paid"&&r.customer?.address?enlaceEtiqueta(r.id):null,completarEnvio:table==="flow_orders"&&r.status==="paid"&&!r.customer?.address?enlaceEnvio(r.id):null}));
  return providers.map(provider=>({provider,partial,rows:tagged.filter(r=>r.provider===provider)}));
 }))).flat();
 const orders=sources.flatMap(s=>s.rows).sort((a,b)=>b.created_at.localeCompare(a.created_at));
 return res.status(200).json({orders,coverage:sources.map(({rows,...s})=>s),since,until,days});
 }catch(e){console.error("Admin request failed",e.name);return res.status(502).json({error:"No se pudo consultar el panel."});}
}
export default adapt(admin);
