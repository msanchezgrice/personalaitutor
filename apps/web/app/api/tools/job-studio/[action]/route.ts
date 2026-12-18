import { reminderSetting } from "@/lib/application-mail";
import { auth } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";
import { jobSearchMail } from "@/lib/job-search-mail";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import { studio } from "@/lib/job-studio.mjs";

export const runtime = "nodejs";
export const maxDuration = 180;
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(req:NextRequest,{params}:{params:Promise<{action:string}>}) {
 const {action}=await params;
 const origin=req.headers.get("origin");
 if (!origin || new URL(origin).host!==req.headers.get("host")||!req.headers.get("content-type")?.startsWith("application/json"))
    return reply({error:"Open this page again to continue."},403);
 const max=action==="read-resume"?4100000:32000;
 if (Number(req.headers.get("content-length"))>max) return reply({error:"That file is too large."},413);
 const raw=await req.text();
 if (raw.length>max) return reply({error:"Please shorten this entry."},413);
 let args;
 try{args=JSON.parse(raw)}catch{return reply({error:"Please check your entry."},400)}
 if (!args||typeof args!=="object"||Array.isArray(args)) return reply({error:"Check your entry."},400);
 const secure=origin.startsWith("https://");
 const name=secure?"__Host-studio":"studio-dev";
 const old=req.cookies.get(name)?.value;
 try{
   const {userId}=await auth();
   const guest=old&&/^[a-f0-9]{64}$/.test(old)?old:userId?null:randomBytes(32).toString("hex");
   const ip=(req.headers.get("x-vercel-forwarded-for")||req.headers.get("x-forwarded-for")||"local").split(",")[0].trim();
   const live=origin==="https://www.myaiskilltutor.com"&&process.env.CAREER_LIVE_PAYMENTS==="enabled";
   const session={userId,guest,ip,live,mail:jobSearchMail};
   const db=getSupabaseAdminClient();
   if (action==="application-mail") {
     if(!userId) return reply({error:"Sign in to manage reminders."},403);
     const {data,error}=await db.rpc("job_studio_take",{k:"application-mail:"+createHash("sha256").update(userId).digest("hex"),cap:60});
     if(error||!data) return reply({error:"Please wait before trying again."},429);
     return reply(await reminderSetting(userId,args.enabled,args.qa===true||req.cookies.get("pb_traffic_type")?.value==="qa"||origin!=="https://www.myaiskilltutor.com"));
   }
   // Keep the JSON API for ordinary clients. Only a returning browser with
   // an established identity streams results. Never clear a pending guest
   // claim before an authenticated status request has linked it successfully.
   if(action==="jobs" && (guest===old || (userId && !guest)) &&
      req.headers.get("accept")==="application/x-ndjson") {
     let closed=false;
     const encoder=new TextEncoder();
     const stream=new ReadableStream<Uint8Array>({
       async start(controller) {
         const write=(message:unknown)=>{
           if(!closed)controller.enqueue(encoder.encode(JSON.stringify(message)+"\n"));
         };
         try {
           const result=await studio(db,action,args,{...session,progress:card=>write({card})});
           write({result});
         } catch(error) {
           const code=error instanceof Error && "status" in error?Number(error.status):500;
           const detail=error instanceof Error && [400,409,422,429,502,503].includes(code)?error.message:
             "We couldn’t finish checking the openings. Please search again.";
           write({error:detail});
         } finally {
           if(!closed){closed=true;controller.close();}
         }
       },
       cancel(){closed=true;}
     });
     return new NextResponse(stream,{headers:{
       "Content-Type":"application/x-ndjson; charset=utf-8",
       "Cache-Control":"private, no-store, no-transform",
       "X-Content-Type-Options":"nosniff"
     }});
   }
   const out=reply(await studio(db,action,args,session));
   if(guest)out.cookies.set(name,userId?"":guest,{path:"/",secure,httpOnly:true,sameSite:"lax",maxAge:userId?0:2592000});
   return out;
 }catch(e){
   const status=e instanceof Error&&"status" in e?Number(e.status):500;
   if(e instanceof Error&&[400,403,404,409,413,422,429,502,503].includes(status))return reply({error:e.message},status);
   console.error("Job application request failed",action,status);
   return reply({error:"We couldn’t complete this step. Your existing work is safe. Please retry."},500);
 }
}
