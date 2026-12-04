// Verifica el token de sesión que entrega /api/admin al iniciar sesión.
// Devuelve el usuario (o correo) si el token es válido; si no, null.
import {createHmac,timingSafeEqual} from "node:crypto";

const ALLOWED_USERS=new Set(["rokoadmin","ramonadmin"]);

export function verifyAdminToken(authorization){
 const password=process.env.ADMIN_SHARED_PASSWORD;
 const secret=process.env.ADMIN_SESSION_SECRET;
 if(!secret||secret.length<32)return null;
 const passOk=!!password&&password.length>=12;
 const googleId=process.env.GOOGLE_CLIENT_ID||"";
 const emails=new Set((process.env.ADMIN_ALLOWED_EMAILS||"").toLowerCase().split(",").map(e=>e.trim()).filter(Boolean));
 const googleOn=!!googleId&&emails.size>0;
 if(!passOk&&!googleOn)return null;
 const mac=(value,key=secret)=>createHmac("sha256",key).update(value).digest("base64url");
 const equal=(a,b)=>timingSafeEqual(Buffer.from(mac(a)),Buffer.from(mac(b)));
 const signKey=secret+":"+mac(password||"");
 const token=String(authorization||"").match(/^Bearer (\S+)$/)?.[1];
 if(!token||token.length>2048)return null;
 const parts=token.split(".");
 if(parts.length!==2||!equal(parts[1],mac(parts[0],signKey)))return null;
 let session;
 try{session=JSON.parse(Buffer.from(parts[0],"base64url").toString("utf8"));}catch{return null;}
 const valid=(passOk&&ALLOWED_USERS.has(session.user))||(googleOn&&emails.has(session.user));
 if(!valid||!Number.isFinite(session.exp)||session.exp<=Date.now())return null;
 return session.user;
}
