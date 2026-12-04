import {verifyAdminToken} from "./admin-token.js";
import {cleanContent,contentClient,readContent} from "./site-content.js";

// Se sirve desde api/prices.js (rewrite /api/content) para no superar las 12 funciones del plan Hobby de Vercel.
// GET  /api/content  -> textos y colores editados (público, con caché corta).
// PUT  /api/content  -> guarda cambios (requiere la sesión del panel /admin).
export async function content(req,res){
 res.set("X-Content-Type-Options","nosniff");
 const url=new URL(req.originalUrl||req.url,"https://www.nutricionpura.cl");
 const db=contentClient();
 try{
  if(req.method==="GET"){
   res.set("Cache-Control",url.searchParams.has("fresh")?"no-store":"public, max-age=0, s-maxage=20, stale-while-revalidate=120");
   return res.json(await readContent(db));
  }
  if(req.method!=="PUT")return res.status(405).json({error:"Método no permitido"});
  res.set("Cache-Control","no-store");
  const origin=req.get("origin");
  if(origin&&origin!=="https://www.nutricionpura.cl"&&origin!=="https://nutricionpura.cl")return res.status(403).json({error:"Origen no autorizado"});
  const user=verifyAdminToken(req.get("authorization"));
  if(!user)return res.status(401).json({error:"Inicia sesión de nuevo"});
  if(!db)return res.status(503).json({error:"Base de datos no configurada"});
  const body=typeof req.body==="string"?JSON.parse(req.body):req.body;
  const data=cleanContent(body);
  if(!data)return res.status(400).json({error:"Contenido inválido"});
  const previous=await db.from("site_content").select("data").eq("id","home").maybeSingle();
  if(previous.error)return res.status(503).json({error:"Falta crear la tabla site_content en Supabase"});
  if(previous.data)await db.from("site_content_history").insert({data:previous.data.data,saved_by:user});
  const {error}=await db.from("site_content").upsert({id:"home",data,updated_by:user,updated_at:new Date().toISOString()});
  if(error)throw new Error("No se pudo guardar");
  return res.json({ok:true});
 }catch(e){
  console.error("Content request failed",e.name);
  return res.status(502).json({error:"No se pudo procesar la solicitud"});
 }
}
