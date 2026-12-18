// Preview only. No provider or scheduled job is connected to this policy.
// Evaluate against the current account state immediately before delivery.
export const reminders=[
 {id:"start",hour:1,until:24,subject:"Still looking for the right job?",body:"Search for a job or paste a posting you found. Your first AI cover letter and résumé bullets are free.",cta:"Find a job",path:"/apply"},
 {id:"review",hour:24,until:48,subject:"Your draft is ready to review",body:"Check the facts, add your contact details and download your files. Follow the employer’s instructions to apply.",cta:"Review my draft",path:"/?view=applications"},
 {id:"follow",hour:48,until:72,subject:"Did you apply?",body:"If you applied, open your draft and mark it as submitted. Then practice an interview answer for the role.",cta:"Open my applications",path:"/?view=applications"}
]
// Age runs from verified sign-up. A visit alone never means submission.
export function dueReminder({verified,consent,qa,suppressed,paid,age,stage,sent}){
 if(verified!==true||consent!==true||qa!==false||suppressed!==false||paid!==false||
   !Number.isFinite(age)||!Array.isArray(sent))return
 const id={empty:"start",draft:"review",started:"follow"}[stage]
 return reminders.find(r=>r.id===id&&age>=r.hour&&age<r.until&&!sent.includes(id))
}
