// One allowlist for the route picker, employer discovery and final ranking.
// User-provided text is never used to construct an employer endpoint.
const roles={
 bank:/\b(?:teller|(?:relationship|branch|associate|personal|universal|retail|community) banker|banking (?:assistant|associate|specialist)|member (?:services?|experience|solutions) (?:representative|specialist|associate|advisor)|bank(?:ing)? customer service|branch (?:associate|representative))\b/i,
 claims:/\b(?:claims? (?:adjuster|representative|service|customer|intake|support|analyst|assistant|processor|associate|specialist|examiner|trainee|handler|coordinator)|adjuster trainee|first notice of loss|FNOL|insurance (?:representative|support|service|customer|agent trainee)|policy (?:support|services?|processing)|customer service insurance)\b/i,
 logistics:/\b(?:dispatcher|dispatch (?:clerk|assistant|coordinator|specialist)|(?:transportation|freight|logistics|inventory|warehouse|shipping|receiving|dock|yard|distribution|import|export|air export|air import|ocean import|ocean export|operations|supply chain|routing|traffic|order|shipment|fleet|transcon|load|delivery) (?:office |service |operations |customer service |control )?(?:clerk|agent|coordinator|administrator|admin|specialist|representative|scheduler|planner|assistant)|shipping and receiving clerk|bill(?:ing)? clerk|customs brokerage agent)\b/i,
 health:/\b(?:patient care (?:tech|technician|associate)|(?:hemo)?dialysis (?:tech|technician)|pct|phlebotomist|phlebotomy|specimen (?:processor|technician|accessioner)|plasma center technician|lab(?:oratory)? (?:assistant|technician)|pharmacy technician|emergency (?:department|room) (?:technician|tech)|(?:ed|er|ekg) (?:tech|technician))\b/i
}
export const routeId=v=>typeof v==="string"&&Object.hasOwn(roles,v)?v:""
export function inRoute(id,title){
 if(!routeId(id))return true
 const text=String(title||"").replace(/[-_/]+/g," ")
 if(/\b(?:unposted|licensed practical nurse|LPN|LVN|R[NP]|paramedic only)\b/i.test(text)||id==="claims"&&/\b(?:field|catastrophe|bodily injury|litigation|workers compensation)\b/i.test(text)&&!/trainee/i.test(text))return false
 if(/\b(?:lead|manager|management|director|vp|senior|sr|supervisor|president|executive|principal|sales agent|producer|engineer|sales manager|attorney|counsel|investigator|actuary|recruiter|registered nurse|physician|internship)\b/i.test(text))return false
 return roles[id].test(text)
}
export const routeQueries={
 bank:["Bank Teller","Personal Banker","Universal Banker","Member Service Representative","Relationship Banker","Branch Banker","Teller"],
 claims:["Claims Customer Service Representative","Claims Representative","Claims Adjuster Trainee","Claims Associate","Claims Intake Specialist","Insurance Customer Service Representative","Claims Assistant","Policy Service Representative","Claims Processor"],
 logistics:["Logistics Clerk","Logistics Coordinator","Shipping Clerk","Dispatch Coordinator","Dispatcher","Transportation Coordinator","Inventory Control Clerk","Import Agent","Freight Coordinator","Operations Agent","Operations Clerk","Warehouse Clerk"],
 health:["Patient Care Technician","Phlebotomist","Dialysis Technician","Pharmacy Technician Trainee","Emergency Department Technician","Specimen Processor","Plasma Center Technician","Lab Assistant"]
}
// The same desk-work limit applies to the current occupation and a new role.
// Test clauses separately so a negation cannot hide a later lifting condition.
export function physicalDuties(text){
 return String(text).split(/[.;!?]|\bbut\b/i).some(part=>{
  const task=/\b(?:heavy lifting|manual labor|(?:walk|stand)(?: and\/or stand)? for extended periods on (?:a |the )?loading dock|lift(?:ing)?\b[^.;!?]{0,45}\d+|load(?:ing)? (?:or unload(?:ing)? )?(?:trucks|trailers|freight)|operate (?:a )?forklift|forklift operator)\b/i.exec(part)
  return !!task&&!/\b(?:no|without|does not require|never)\s+(?:any )?$/i.test(part.slice(0,task.index))&&!/^\s+(?:is )?not required/i.test(part.slice(task.index+task[0].length))
 })
}
export function checkConditions(j,p,gaps,verify){
 const a=p.answers||{},id=p.transition
 const t=[j.title,j.desc,j.requirements].filter(Boolean).join(' ')
 const check=(pattern,value,msg)=>{
  if(!pattern.test(t))return
  if(value==="no")gaps.push(msg)
  else if(value!=="yes")verify.unshift(msg)
 }
 if(p.hours==="full"&&/\b(?:part[- _]?time|per diem|PRN)\b/i.test(t)&&!/\bfull[- _]?time\b/i.test(t))gaps.push("Part-time hours")
 if(p.hours==="part"&&/\bfull[- _]?time\b/i.test(t)&&!/\bpart[- _]?time\b/i.test(t))gaps.push("Full-time hours")
 const travel=t.match(/\brequire(?:s)?\s+(\d+(?:\s*[-–]\s*\d+)?\s+(?:weeks?|days?|months?)) of travel for training/i)
 if(travel)verify.unshift("This role requires "+travel[1]+" of travel for training. Check dates and expenses.")
 if(!id)return
 if(id==="bank"){
  check(/\b(?:must work|include|including|requires?|rotating|work on) (?:some )?Saturdays?|Saturdays? (?:are )?required/i,a.saturday,"Confirm Saturday availability")
  check(/(?:requires?|required|must have|experience in) (?:\w+ ){0,4}(?:cash handling|handling cash)|cash handling (?:experience )?(?:is )?required/i,a.cash,"Confirm cash-handling experience")
  check(/\b(?:NMLS|SAFE Act|SAFE registration)\b/i,a.registration,"Check whether registration is required")
 }
 if(id==="claims"){
  check(/\b(?:required|rotating|must work|include) (?:some )?weekends?|weekends? (?:are )?required/i,a.weekend,"Confirm weekend availability")
  check(/(?:current|active|valid) [^.!?]{0,30}(?:adjuster|insurance) licen[sc]e (?:is )?required|(?:must hold|must possess) (?:a |an )?(?:current |active )?(?:adjuster|insurance) licen[sc]e/i,a.licensed,"Confirm the license required at hire")
  if(/(?:license|licensing|exam)/i.test(t)&&a.licensed!=="yes")verify.unshift("Ask whether the employer covers licensing and when you must pass the exam.")
 }
 if(id==="logistics"&&(p.office||a.desk==="yes")){
  if(physicalDuties(t))gaps.push("Includes physical duties")
  else if(!/desk[- ]based|office[- ]based|office environment/i.test(t))verify.unshift("Confirm how much time you would spend on the warehouse floor.")
 }
 if(id==="health"){
  const cert=/(phlebotomy|dialysis|CNA|EMT) (?:certificate|certification|license) (?:is )?required(?: at hire| on hire| before starting)?(?! within)/i.exec(t)
  if(cert&&!/required within/i.test(cert[0]+" "+t.slice(cert.index+cert[0].length,cert.index+cert[0].length+9))){
   const needed=cert[1].toLowerCase().replace('phlebotomy','phleb')
   if(a.credential==="none")gaps.push("Requires a current credential")
   else if(a.credential!==needed)verify.unshift("Confirm the "+cert[1]+" credential")
  }
  check(/(?:start(?:ing)? (?:at )?|shift[: ]+)[456](?::\d\d)?\s*a\.?m/i,a.early,"Confirm early shift availability")
 }
}
