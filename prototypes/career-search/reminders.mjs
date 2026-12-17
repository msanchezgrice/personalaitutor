import {digest,fail} from "./jobs.mjs"

export const mailEnabled=(env=process.env)=>env.VERCEL_ENV==="production"&&
  env.JOB_SEARCH_ALERTS==="enabled"&&env.JOB_SEARCH_EMAILS==="enabled"
export const emailHash=email=>digest(email.trim().toLowerCase())

// Only discoveries made by the scheduled worker can start a reminder.
// Manual search, broaden, initial save and a new baseline cannot do so.
export function notificationDelta(before,after){
 if(after.paused||after.failed)return {}
 const ids=after.unread.filter(k=>!before.seen.includes(k))
 return ids.length?{fresh_ids:ids,fresh_at:new Date(after.checked).toISOString()}:{}
}

export async function preference(db,args,userId,hooks){
 if(!userId||!hooks)fail(403,"Sign in to manage job emails.")
 if(typeof args.enabled!=="boolean")fail(400,"Choose whether to receive job emails.")
 let recipient=null
 if(args.enabled){
   const email=await hooks.address(userId)
   if(!email)fail(409,"Verify your primary email in your account first.")
   const prep=await hooks.prepare(email,userId)
   if(!prep.send){
     if(["unsubscribed","provider_event"].includes(prep.reason))
       fail(409,"Email is turned off for this address. You can still see openings in Saved searches.")
     fail(503,"We couldn’t check your email settings. Try again later.")
   }
   recipient=emailHash(email)
 }
 const {data,error}=await db.rpc("job_studio_reminder_set",{
   who:digest("account:"+userId),member:userId,recipient,turn_on:args.enabled})
 if(error)fail(503,"We couldn’t update your email settings. Try again later.")
 if(!data)fail(409,"Save a search first.")
 return {subscribed:args.enabled}
}

export async function sendReminder(row,hooks,stillWanted){
 const skip={status:"suppressed"},retry={status:"retry"}
 if(!row.member||!row.delivery||digest("account:"+row.member)!==row.owner)return skip
 try{
   const email=await hooks.address(row.member)
   if(!email||emailHash(email)!==row.address_hash)return skip
   const prep=await hooks.prepare(email,row.member)
   if(!prep.send)return ["unsubscribed","provider_event"].includes(prep.reason)?skip:retry
   if(!await stillWanted())return {status:"cancelled"}
   const res=await hooks.send({to:email,learnerProfileId:prep.learnerProfileId,headers:prep.headers,unsubscribeUrl:prep.unsubscribeUrl,
     idempotencyKey:"career-openings-"+row.delivery})
   return res.ok&&res.messageId?{status:"accepted",receipt:res.messageId}:retry
 }catch{return retry}
}

export async function dispatchReminders(db,hooks,now=Date.now){
 const counters={accepted:0,retry:0,suppressed:0,cancelled:0,unconfirmed:0}
 const start=now()
 const {data:rows,error}=await db.rpc("job_studio_reminder_claim")
 if(error||!Array.isArray(rows))return {...counters,available:false}
 for(const row of rows){
   if(now()-start>32000){counters.unconfirmed++;continue}
   const claim={who:row.owner,ticket:row.lease}
   const result=await sendReminder(row,hooks,async()=>{
     const r=await db.rpc("job_studio_reminder_live",claim)
     if(r.error)throw Error("Reminder check unavailable")
     return r.data===true
   })
   try{
     const r=await db.rpc("job_studio_reminder_finish",{...claim,outcome:result.status,provider_id:result.receipt||null})
     if(!r.error&&r.data===true)counters[result.status]++
     else counters.unconfirmed++
   }catch{counters.unconfirmed++}
 }
 return counters
}
