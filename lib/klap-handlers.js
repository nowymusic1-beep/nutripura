import { readPrices, confirmTotal, PriceChanged } from "./storefront-prices.js";
import { randomUUID, randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { calculateOrder, validateCustomer, CustomerError } from "./flow-utils.js";
import { buscarCupon, CuponInvalido } from "./cupones.js";

// Klap Checkout (apagado por defecto). Activar con KLAP_ENABLED=true + KLAP_API_KEY + KLAP_API_URL.
const site = "https://www.nutricionpura.cl";
const sha256 = s => createHash("sha256").update(s).digest("hex");
const configured = () => process.env.KLAP_ENABLED === "true" && ["KLAP_API_KEY","KLAP_API_URL","SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY"].every(k=>process.env[k]);
const db = () => createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const check = r => { if(r.error) throw new Error("Database operation failed"); return r.data; };
const validOrigin = req => { const o=req.get("origin"); return !o || o===site || o==="https://nutricionpura.cl"; };
const safeEq = (a,b) => { const x=Buffer.from(String(a||"")),y=Buffer.from(String(b||"")); return x.length===y.length&&timingSafeEqual(x,y); };

export function validApikey(header, referenceId, orderId, key) {
  if (!key || !referenceId || !orderId) return false;
  return safeEq(header, sha256(String(referenceId)+String(orderId)+key));
}

export async function createOrder(req,res){
  if(req.method==="GET") return res.status(200).json({enabled:configured()});
  if(req.method!=="POST") return res.status(405).json({error:"Método no permitido"});
  if(!validOrigin(req)) return res.status(403).json({error:"Origen no autorizado"});
  if(!configured()) return res.status(503).json({error:"Klap todavía no está disponible."});
  const email=typeof req.body?.email==="string"?req.body.email.trim():"";
  if(email.length>254||!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({error:"Ingresa un correo válido."});
  let prices,editable,promotions;try{({prices,editable,promotions}=await readPrices(db()));}catch{return res.status(503).json({error:"Precios temporalmente no disponibles"});}
  let coupon=null;try{coupon=await buscarCupon(db(),req.body?.coupon);}catch(e){if(e instanceof CuponInvalido)return res.status(400).json({error:e.message,code:"COUPON_INVALID"});throw e;}
  let customer,cart;
  try{customer=validateCustomer(req.body.customer);cart=calculateOrder(req.body.items,{testProductEnabled:process.env.TEST_PRODUCT_ENABLED==="1",prices,promotions,webDiscount:req.body?.webDiscount!==false,couponPercent:coupon?.porcentaje});confirmTotal(cart,req.body.expectedTotal,editable);}
  catch(e){if(e instanceof PriceChanged)return res.status(409).json({error:e.message,code:"PRICE_CHANGED",prices});return res.status(400).json({error:e instanceof CustomerError?e.message:"Carrito no válido",...(e instanceof CustomerError?{field:e.field}:{})});}
  const id=randomUUID(), token=randomBytes(32).toString("hex"), eventId=randomUUID();
  try{
    const d=db();
    check(await d.from("klap_orders").insert({id,token_hash:sha256(token),email,customer,items:cart.items,subtotal:cart.subtotal,discount:cart.discount,shipping:cart.shipping,amount:cart.amount,status:"pending",meta_event_id:eventId}));
    // TODO(verificar con sandbox de Klap): nombres exactos de campos del body de creación de orden.
    const r=await fetch(process.env.KLAP_API_URL,{method:"POST",headers:{"Content-Type":"application/json",apikey:process.env.KLAP_API_KEY},body:JSON.stringify({
      reference_id:id,amount:cart.amount,
      webhook_confirm:site+"/api/klap/webhook?event=confirm",webhook_reject:site+"/api/klap/webhook?event=reject",
      return_url:site+"/?klap=return&klap_token="+token
    }),signal:AbortSignal.timeout(15000)});
    if(!r.ok) throw new Error("Klap request failed: "+r.status);
    const o=await r.json();
    const url=new URL(o.redirect_url||o.url);
    if(url.protocol!=="https:"||!/(^|\.)klap\.cl$/.test(url.hostname)) throw new Error("Invalid checkout URL");
    check(await d.from("klap_orders").update({klap_order_id:String(o.order_id||o.id||"")}).eq("id",id));
    return res.status(200).json({checkoutUrl:url.href});
  }catch(e){console.error("Klap operation failed",e.message);return res.status(502).json({error:"No pudimos procesar el pago. Inténtalo nuevamente."});}
}

export async function webhook(req,res){
  if(req.method==="GET") return res.status(200).json({endpoint:"klap-webhook",configured:configured()});
  if(req.method!=="POST") return res.status(405).send("Method not allowed");
  if(!configured()) return res.status(503).json({error:"disabled"});
  const b=req.body||{};
  if(!validApikey(req.get("apikey")||req.get("Apikey"),b.reference_id,b.order_id,process.env.KLAP_API_KEY)) return res.status(401).json({error:"invalid"});
  try{
    const d=db(), o=check(await d.from("klap_orders").select("*").eq("id",String(b.reference_id)).maybeSingle());
    if(!o) return res.status(404).json({error:"not found"});
    if(req.query?.event==="confirm"){
      if(Number(b.amount)!==o.amount) return res.status(409).json({error:"amount mismatch"}); // Klap revierte la transacción
      check(await d.from("klap_orders").update({status:"paid",payment_ref:String(b.order_id),updated_at:new Date().toISOString()}).eq("id",o.id).in("status",["pending","failed","paid"]));
    } else if(req.query?.event==="reject"){
      check(await d.from("klap_orders").update({status:"failed",updated_at:new Date().toISOString()}).eq("id",o.id).eq("status","pending"));
    } else return res.status(400).json({error:"unknown event"});
    return res.status(200).json({status:"ok"});
  }catch(e){console.error("Klap webhook failed",e.message);return res.status(500).send("error");}
}
