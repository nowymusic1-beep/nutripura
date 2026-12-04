// Contenido editable de la portada: textos y colores de fondo por sección.
// Se guarda en Supabase (tabla site_content, fila "home") y se aplica en el navegador.
// Los textos se asignan siempre como texto plano (nodeValue), nunca como HTML.
import {createClient} from "@supabase/supabase-js";

export const SECTION_KEYS=["offer","envio","cabecera","hero","cinta","beneficios","problema","razones","orbita-berberina","orbita-magnesio","catalogo","opiniones","libros","preguntas","pie"];
const SECTIONS=new Set(SECTION_KEYS);
const KEY_RE=/^[a-z0-9-]{1,40}\|([0-9]+(\.[0-9]+){0,15})?\|[0-9]{1,3}$/;
const HEX_RE=/^#[0-9a-fA-F]{6}$/;
const MAX_TEXT=800,MAX_ENTRIES=300;
const strip=s=>s.replace(/[\u0000-\u001f\u007f]/g," ").trim();

// Devuelve el contenido validado y limpio, o null si algo no es válido.
export function cleanContent(body){
 if(!body||typeof body!=="object"||Array.isArray(body))return null;
 const texts={},colors={};
 const tEntries=Object.entries(body.texts??{});
 if(tEntries.length>MAX_ENTRIES)return null;
 for(const [k,v] of tEntries){
  if(!KEY_RE.test(k)||!SECTIONS.has(k.split("|")[0])||!v||typeof v.g!=="string"||typeof v.t!=="string")return null;
  const g=strip(v.g),t=strip(v.t);
  if(!g||!t||g.length>MAX_TEXT||t.length>MAX_TEXT)return null;
  if(g!==t)texts[k]={g,t};
 }
 for(const [k,v] of Object.entries(body.colors??{})){
  if(!SECTIONS.has(k)||!v||typeof v!=="object")return null;
  const c={};
  for(const f of ["bg","fg"]){
   if(v[f]===undefined)continue;
   if(typeof v[f]!=="string"||!HEX_RE.test(v[f]))return null;
   c[f]=v[f].toLowerCase();
  }
  if(Object.keys(c).length)colors[k]=c;
 }
 return {texts,colors};
}

export function contentClient(){
 if(!process.env.SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)return null;
 return createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}

export async function readContent(db){
 const empty={texts:{},colors:{}};
 if(!db)return empty;
 const {data,error}=await db.from("site_content").select("data").eq("id","home").maybeSingle();
 if(error||!data)return empty;
 return cleanContent(data.data)??empty;
}
