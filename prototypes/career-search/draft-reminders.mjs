import {createHash} from "node:crypto"
export const reminders=[
 {id:"start",hour:1,until:24,subject:"Still looking for the right job?",body:"Search local jobs or paste a listing. Get a free AI cover letter and résumé bullets for one job.",cta:"Find a job",path:"/apply"},
 {id:"review",hour:24,until:48,subject:"Your draft is ready to review",body:"Check the facts, add your contact details and download your files. Follow the employer’s instructions to apply.",cta:"Review my draft",path:"/?view=applications"},
 {id:"follow",hour:48,until:72,subject:"Did you apply on the employer’s site?",body:"If you did, choose “Mark as submitted” in your draft to update your tracker. Then practice an interview answer for the role.",cta:"Open my applications",path:"/?view=applications"}
]
export function dueReminder({verified,consent,qa,suppressed,paid,age,stage,sent}){
 if(verified!==true||consent!==true||qa!==false||suppressed!==false||paid!==false||
   !Number.isFinite(age)||!Array.isArray(sent))return
 const id={empty:"start",draft:"review",started:"follow"}[stage]
 return reminders.find(r=>r.id===id&&age>=r.hour&&age<r.until&&!sent.includes(id))
}
const hash=s=>createHash("sha256").update(s).digest("hex")
const age=(u,now)=>(now-u.createdAt)/3600000
export function identity(u,now){
 const primary=u.emailAddresses.find(a=>a.id===u.primaryEmailAddressId)
 if(!u.id||u.banned||u.locked||primary?.verification?.status!=="verified"||!(age(u,now)>=0&&age(u,now)<72))return
 const email=primary.emailAddress.trim().toLowerCase()
 const pref=u.privateMetadata?.applicationRemindersV1
 const fingerprint=hash(email)
 return {email,fingerprint,enabled:pref?.enabled===true&&pref.fingerprint===fingerprint,pref}
}
// Read verified identity, suppression, payment and progress afresh. A provider
// idempotency key is stable across overlapping hourly runs and receipt retries.
export async function deliver(id,{get,prepare,progress,send,record,now=Date.now}){
 const u=await get(id)
 if(!u||u.id!==id)return "skip"
 const info=identity(u,now())
 if(!info?.enabled||info.pref.qa!==false||/\+clerk_test@|@example\.(org|com|net)$/.test(info.email))return "skip"
 const owner=hash("account:"+id)
 const {stages,paid}=await progress(owner)
 const stage=stages.includes("applied")?"applied":stages.includes("started")?"started":stages.length?"draft":"empty"
 const rule=dueReminder({age:age(u,now()),stage,paid,verified:true,consent:true,qa:false,suppressed:false,
    sent:reminders.filter(r=>info.pref[r.id]?.at).map(r=>r.id)})
 if(!rule)return "skip"
 const mail=await prepare(info.email,id)
 if(mail.send!==true)return "held"
 const latest=await get(id)
 const final=latest?.id===id&&identity(latest,now())
 if(!final?.enabled||final.fingerprint!==info.fingerprint||final.pref.qa!==false||final.pref[rule.id]?.at||age(latest,now())>=rule.until)return "skip"
 const key="application-v1-"+owner+"-"+rule.id
 const result=await send({rule,to:info.email,mail,key})
 if(!result.ok||!result.messageId)return "failed"
 await record(id,rule.id,{at:now(),messageId:result.messageId})
 return "accepted"
}
