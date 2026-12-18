export const tools = [
  {id:"bullet",slug:"resume-bullet-point-generator",title:"Résumé bullet point generator",summary:"Turn a task you do at work into a clear résumé bullet. Add a detail or result if you know it.",action:"Build my bullet",tip:"Start with the work itself. Replace “Responsible for calendars” with the type of appointments you scheduled, who you supported or what happened next.",sample:["Scheduled","parent meetings","for six teachers","Kept families informed when dates changed."]},
  {id:"skills",slug:"transferable-skills",title:"Transferable skills finder",summary:"Choose a job you want and the tasks you’ve actually done. See what carries over and what to check in the posting.",action:"Find my skills",tip:"A hotel reservation and a clinic visit both involve scheduling. If a clinic requires a specific medical records system, check whether it accepts experience with other software.",sample:["Office assistant","scheduling","records","calls"]},
  {id:"email",slug:"job-application-follow-up-email",title:"Job application follow-up email",summary:"Write a short note to the hiring team after you apply. Add one relevant detail and edit the message before you send it.",action:"Write my email",tip:"Check the employer’s timeline first. If the posting asks candidates to wait or avoid follow-ups, follow those instructions. This tool never sends email.",sample:["Office Coordinator","Oak Street Clinic","Ms. Lee","I coordinated calendars for six teachers and kept families informed about changes.","Alex Carter"]},
] as const

export type Tool = typeof tools[number]
export const tasks = [
 ["scheduling","Booked appointments or managed calendars","Calendar management","Describe a time you resolved a scheduling conflict."],
 ["calls","Answered customer questions by phone","Customer communication","Describe a difficult call and what you did next."],
 ["records","Updated files or spreadsheets","Recordkeeping","Name the records you maintained and how you caught mistakes."],
 ["payments","Took payments or handled refunds","Payment processing","Explain how you handled a payment issue."],
 ["inventory","Checked deliveries against orders","Inventory control","Describe a mismatch you spotted and how you handled it."],
 ["training","Showed a coworker how to do a task","Staff training","Name the task and how you helped someone learn it."],
 ["tickets","Resolved or routed support tickets","Issue triage","Walk through a problem you solved or escalated."],
 ["vendors","Checked invoices against purchase orders","Invoice reconciliation","Explain how you resolved an incorrect charge."],
] as const
export const roles = [
 ["Office assistant",["records","scheduling","calls","vendors"],"Does the posting require a particular spreadsheet program or years of administrative experience?"],
 ["Medical receptionist",["calls","scheduling","records","payments"],"Does the clinic require medical front desk experience or a specific patient records system?"],
 ["Customer service representative",["calls","payments","tickets","training"],"Does the team require experience with its customer records system or a weekend shift?"],
 ["Accounts payable clerk",["vendors","records","payments","inventory"],"Does the employer require accounting software, month-end closing or a degree?"],
 ["Inventory clerk",["inventory","records","vendors","training"],"Check the shift, lifting requirements and any equipment certifications."],
 ["Bank teller",["payments","calls","records","training"],"Does the job require cash drawer balancing or Saturday availability?"],
 ["Help desk technician",["tickets","calls","records","training"],"Check which operating systems, certifications and support tools the employer requires."],
] as const
const sentence=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1)+(/[.!?]$/.test(s)?"":".")
export function build(id: Tool["id"],parts:readonly string[]){
 const [a="",b="",c="",d="",name=""]=parts.map(p=>p.replace(/\s+/g," ").trim())
 if(!a||!b)return ""
 if(id==="bullet"){
  const words=[a,b.replace(/[.;]+$/,""),c].filter(Boolean)
  return [sentence(words.join(" ")),d&&sentence(d)].filter(Boolean).join(" ")
 }
 if(id==="skills"){
  const role=roles.find(r=>r[0]===a)
  const selected=tasks.filter(t=>parts.slice(1).includes(t[0]))
  if(!role||!selected.length)return ""
  const related=(t:typeof tasks[number])=>role[1].some(key=>t[0]===key)
  const matches=selected.filter(related),other=selected.filter(t=>!related(t))
  const list=matches.map(t=>t[2]+" — "+t[1].toLowerCase()+". "+t[3]).join("\n\n")
  return [a,list||"No direct overlap in these examples. Compare the employer’s duties before deciding.",other.length?"Other skills to mention if requested\n"+other.map(t=>t[2]).join(", "):"","Check before applying\n"+role[2]].filter(Boolean).join("\n\n")
 }
 return ["Subject: Following up on my application for "+a+" at "+b,"Dear "+(c.replace(/,+$/,"")||"Hiring Manager")+",","I’m following up on my application for the "+a+" position at "+b+". I remain interested in the role."+(d?" "+sentence(d):""),"Could you share any updates on the hiring timeline? I’d be happy to provide any additional information.","Thank you for your time.","Best regards,\n"+(name||"[Your name]")].join("\n\n")
}
