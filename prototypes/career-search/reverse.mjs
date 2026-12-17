import {physicalDuties} from "./paths.mjs"
// A signal means the same activity appears in both accounts. It is never
// proof of a credential, years in a specialty, or employer acceptance.
// The last column is a routing hint for employers with narrower public boards.
const signals=[
 ["Inventory",/inventory|cycle counts?|stock control|stock records|rf scann\w*|warehouse (?:transfers?|records)|stock replenishment/,"Inventory Coordinator","logistics"],
 ["Orders & shipping",/shipping|receiving|dispatch\w*|shipment\w*|freight|logistics|carriers?|warehouse|track\w* orders|order (?:fulfillment|entry|processing)|route planning/,"Logistics Coordinator","logistics"],
 ["Scheduling",/scheduling|schedul\w* (?:pickups|appointments|meetings|visits)|appointments?|reservations?|calendar management/,"Scheduling Coordinator"],
 ["Cash handling",/cash handling|handl\w* cash|cashier\w*|cash transactions?|cash (?:and digital )?payments?|point of sale|cash register|cash[- ]handling|process\w* payments?/,"Bank Teller","bank"],
 ["Customer service",/(?:customer|client|member|guest|retail) (?:service\w*|support|questions|care|assistance)|help\w* customers|assist\w* customers|front desk|receptionist/,"Client Services Representative","bank"],
 ["Phone support",/answer\w* (?:phone|calls|inbound)|call cent\w*|inbound calls|contact cent\w*|high.volume calls|phone (?:support|calls)|telephone inquiries/,"Customer Service Representative","claims"],
 ["Retail sales",/retail sales|product knowledge|sales associate\w*|store associate|recommend\w* products|cross.sell\w*|selling products/,"Personal Banker","bank"],
 ["Claims",/(?:insurance|process\w*|medical|benefit) claims|claims (?:intake|paperwork|adjust\w*|processing)/,"Claims Specialist","claims"],
 ["Recordkeeping",/recordkeeping|data entry|enter\w* data|maintain\w* records|case notes|document\w* (?:calls|cases|records)|tablet records/,"Records Clerk"],
 ["Office support",/administrative (?:assistant|support|duties|work)|office (?:support|administration|paperwork)|clerical|executive assistant/,"Office Coordinator"],
 ["Excel",/(?:Microsoft |MS )?Excel(?! (?:at|in|as|with))|spreadsheets?/,"Operations Clerk"],
 ["Patient care",/patient(?:s|.facing| care| support| intake| access| service\w*)|medical (?:assistant|office)|clinical (?:intake|support)|phlebotom\w*|emt|emergency medical|nursing/,"Patient Care Technician","health"],
 ["Clinical education",/clinical (?:education|leadership|training|educator)|nurse educator|nursing professional development/,"Clinical Educator"],
 ["Instruction",/teach\w*|educator|curriculum|course design|design(?:ed|ing)? (?:[\w-]+ ){0,3}courses?|instructional design\w*|lesson plan\w*|facilitat\w* training/,"Instructional Designer"],
 ["Staff training",/(?:technical|operational|employee|staff|user|team|clinical|construction) training|train\w* (?:new|staff|employees|users|people)|onboard\w* (?:employees|colleagues|staff)|training (?:programs?|materials?|manager|sessions?)/,"Training Specialist"],
 ["Team leadership",/team supervision|staff supervision|supervis\w* (?:a |the )?(?:team|staff|employees)|manag\w* (?:a |the )?team|executive leadership|direct reports/,"Operations Supervisor"],
 ["Design",/graphic design\w*|visual design\w*|brand design\w*|adobe|creative production|visual systems|marketing design|illustrator|photoshop/,"Graphic Designer"],
 ["Marketing",/marketing|campaign management|brand strategy|social media/,"Marketing Specialist"],
 ["Employee benefits",/benefits (?:specialist|administration|analyst|enrollment)|administer\w* benefits|open enrollment|total rewards/,"Benefits Specialist"],
 ["HR operations",/human resources|hr (?:systems|operations|specialist|coordinator|generalist)|hris|employee records|personnel records/,"HR Coordinator"],
 ["Recruiting",/recruit\w*|talent acquisition|candidate sourcing|screen\w* candidates/,"Recruiting Coordinator"],
 ["Payroll",/payroll|timekeeping/,"Payroll Specialist"],
 ["Accounting",/invoice\w*|reconcil\w* (?:accounts|payments|invoices)|bookkeep\w*|accounts (?:payable|receivable)|billing/,"Accounts Payable Clerk"],
 ["Troubleshooting",/troubleshoot\w*|technical support|desktop support|service desk|help desk|device setup|hardware support|it support/,"IT Support Specialist"],
 ["Systems & networks",/systems? (?:engineer\w*|management|admin\w*)|network (?:support|and hardware|engineering|administration)|cisco|infrastructure engineer\w*/,"Systems Administrator"],
 ["Cloud operations",/azure|devops|cloud (?:engineering|operations|infrastructure|services|security|tools)|aws|kubernetes/,"Cloud Engineer"],
 ["Security analysis",/cybersecurity|security (?:operations|analysis|analyst|controls)|information security/,"Security Analyst"],
 ["Business analysis",/business (?:systems )?analyst|requirements (?:gathering|analysis|management)|functional (?:it )?requirements|user acceptance testing|uat|traceability/,"Business Analyst"],
 ["Project delivery",/project (?:management|coordinat\w*|delivery|planning|manager)|pmp|agile|scrum/,"Project Coordinator"],
 ["Product development",/product (?:management|manager|strategy|launch\w*|roadmap|development)|roadmaps?|feature releases?|shipped features/,"Product Manager"],
 ["Food service",/restaurant|kitchen|food (?:safety|prep\w*|service)|cook(?:ing)?(?! county\b)|chef|catering/,"Food Service Manager"],
 ["Construction",/construction|carpentry|measuring materials|blueprints?|construction trades/,"Construction Coordinator"],
 ["Maintenance",/equipment checks|maintenance technician|equipment maintenance|preventive maintenance|equipment inspections?/,"Maintenance Technician"]
].map(([label,pattern,term,route])=>({label,re:new RegExp("\\b(?:"+pattern.source+")\\b","i"),term,route}))
// Guard against incidental skills in the employer introduction or perks.
// Require a related work function for specialist roles. Other job titles
// may still enter on two independent activities in the duties alone.
const specialisms=[
 [/\b(?:cook|chef|kitchen helper)\b/i,["Food service"]],
 [/\b(?:management trainee|client services trainee)\b/i,["Customer service","Retail sales","Cash handling","Phone support"]],
 [/\b(?:engineer\w*|architect|developer|database|administrator,? systems|systems administrator|devops|cloud|cybersecurity|programmer)\b/i,["Systems & networks","Security analysis","Cloud operations","Business analysis","Troubleshooting"]],
 [/\b(?:power systems|aerospace|structural|mechanical|manufacturing|electrical|avionics|spacecraft|hardware design|structural|civil engineer|mechanic|maintenance technician|survey crew|field service|construction manager)\b/i,["Construction","Maintenance"]],
 [/\b(?:capital markets|trading|investment|actuary|tax|financial advisor|underwriter|finance|sourcing|procurement|buyer|purchasing)\b/i,["Accounting","Payroll"]],
 [/\b(?:designer|creative director|art director)\b/i,["Design","Instruction"]],
 [/\b(?:phlebotomist|dialysis|clinical|patient care|medical assistant|lab technician)\b/i,["Patient care","Clinical education"]],
 [/\b(?:teacher|instructional|learning and development|instructor)\b/i,["Instruction","Staff training"]],
 [/\b(?:program|product|project) (?:director|manager|owner)\b/i,["Team leadership","Project delivery","Product development","Business analysis"]],
 [/\b(?:recruiter|human resources|talent acquisition|payroll)\b/i,["Recruiting","HR operations","Employee benefits","Payroll"]]
]
const related=[
 [/store associate|banking associate|management trainee|pharmacy technician.*apprentice|financial services representative|teller|banker|member service|cashier|retail|sales associate|personal bank|branch associate|customer service|client service|customer support|customer care|call cent|claims|service representative|reception|front desk|contact cent|client support|patient (?:access|services)/i,["Retail sales","Cash handling","Customer service","Phone support","Claims","Scheduling","Recordkeeping","Office support","Patient care"]],
 [/customs|brokerage|inventory|materials|shipping|dispatch|freight|logistics|orders?|operations (?:clerk|agent|assistant|coordinator|associate)|import|export|supply chain|transportation|warehouse/i,["Inventory","Orders & shipping","Customer service","Recordkeeping","Office support","Scheduling"]],
 [/clerical|assist(?:ant|ance)|administra|coordinator|scheduler|clerk|secretary|records|office support/i,["Office support","Scheduling","Recordkeeping","Phone support","Accounting","HR operations","Excel"]],
 [/help desk|service desk|support technician|technical support|systems? analyst|it support/i,["Systems & networks","Troubleshooting","Business analysis"]],
 [/instructor|teacher|education|trainer|instructional|learning/i,["Staff training","Instruction","Clinical education"]]
]
const generic=new Set(["Excel","Scheduling","Recordkeeping","Staff training","Team leadership","Marketing","Project delivery"])
const denied=/\b(?:no|not|never|without|don['’]t|haven['’]t|lack\w*|unconfirmed|unknown|want to|interested in|goal is|looking to|learn to|sample text|example only)\b/i
export function skillsFrom(history){
 const clauses=String(history||"").slice(0,2100).split(/[.;\n!?]|\bbut\b/i).filter(s=>!denied.test(s))
 // A topic taught in a class does not establish professional practice.
 // Keep evidence of a separately stated job or task in that subject.
 const practice=clauses.map(c=>c.replace(/\b(?:construction|cybersecurity|information security)\s+(?:courses?|classes|training|curriculum|lessons?)\b/gi,""))
 return signals.filter(s=>(["Security analysis","Construction"].includes(s.label)?practice:clauses).some(c=>s.re.test(c))).map(s=>s.label)
}
export function skillPlan(labels){
 const known=signals.filter(s=>labels.includes(s.label))
 return {terms:[...new Set(known.map(s=>s.term))].slice(0,8),routes:[...new Set(known.map(s=>s.route).filter(Boolean))].slice(0,2)}
}
export function sharedSkills(job,labels){
 const text=String(job.employerText||job.desc||job.summary||"").split(/\b(?:our benefits|what we offer|equal opportunity employer|benefits include|employee perks)\b/i)[0]
 const duties=[job.title,job.requirements,text].filter(Boolean).join(". ").slice(0,9800)
 const found=signals.filter(s=>labels.includes(s.label)&&s.re.test(duties))
 const title=String(job.title||"")
 const overlap=allowed=>found.some(s=>allowed.includes(s.label))
 const domain=specialisms.filter(([pattern])=>pattern.test(title))
 if(domain.some(([,allowed])=>!overlap(allowed)))return []
 if(/\b(?:strategic sourcing|capital markets|trading|senior buyer|actuary|architect|head of|principal|executive director|vice president|director,|staff software|data scien\w*|legal counsel|chemist|scientist|technologist|technician,? maintenance)\b/i.test(title)&&!found.some(s=>s.re.test(title)))return []
 const anchored=found.some(s=>s.re.test(title)&&!generic.has(s.label))||related.some(([pattern,allowed])=>pattern.test(title)&&overlap(allowed))
 if(!anchored&&found.length<2)return []
 if(!anchored&&found.every(s=>generic.has(s.label)||s.label==="Customer service"||s.label==="Troubleshooting"))return []

 return found.map(s=>s.label)
}
export function roleConflict(j,p){
 const classroom=/\b(?:elementary|middle school|high school|classroom|K[-– ]?12|K[-– ]?8|grades? [K\d]+|\d+(?:th|st|nd|rd) grade|special education|kindergarten)\b/i
 if(/\b(?:teacher|instructor|educator)\b/i.test(j.title)&&classroom.test(j.title)&&
    !classroom.test(p.history||"")&&!/\b(?:teacher|school teaching|teaching licen[sc]e)\b/i.test(p.history||""))return true
 const senior=/\b(?:chief|director|vp|supervisor|manager|principal|staff engineer|lead|head of|senior|sr)\b/i
 if(senior.test(j.title)&&!senior.test(p.history||"")&&!/\b(?:supervision|leadership|manag\w* a team)\b/i.test(p.history||"")&&!/\b(?:management trainee|assistant manager trainee)\b/i.test(j.title))return true
 const text=[j.requirements,j.employerText||j.desc].join(" ")
 if(p.office&&physicalDuties(text))return true
 if(p.years!==""&&p.years!=null){
   const min=/\b(?:at least|minimum(?: of)?|must have|requires?)\s+(\d{1,2})\+?\s+years?\b/i.exec(text)
   const demand=min||/\b(\d{1,2})\+?\s+years?(?: of)? (?:[\w-]+ ){0,6}experience[^.]{0,50}\brequired\b/i.exec(text)||/\b(\d{1,2})\+?\s+years? of experience[^.]{0,40}\brequired\b/i.exec(text)
   if(demand&&+demand[1]>+p.years&&!/or equivalent|preferred/i.test(text.slice(demand.index,demand.index+130)))return true
 }
 if(/\bphlebotomist\b/i.test(j.title)&&/\bphlebotomy experience (?:is )?required\b/i.test(text)&&!/\b(?:phlebotom\w*|blood draws?|venipuncture)\b/i.test(p.history||""))return true
 if(/\b(?:quality (?:assurance|systems)|supplier quality) engineer\b/i.test(j.title)&&!/\b(?:quality|reliability|testing)\b/i.test(p.history||""))return true
 if(/\b(?:embroidery|controller|production planner)\b/i.test(j.title)&&!/\b(?:embroidery|controller|financial reporting|manufacturing|production planning)\b/i.test(p.history||""))return true
 const required=String(j.title).match(/\b(?:attorney|physician|pharmacist|nurse practitioner|registered nurse|RN|LPN|CDL|CPA|dentist|physical therapist|veterinarian|optometrist|psychologist)\b/i)
 if(required&&!new RegExp("\\b"+required[0]+"\\b","i").test(p.history||""))return true
 return false
}
export function bridgeFor(j,p,labels){
 if(!["open","posted"].includes(j.availability?.status)||j.screen.gaps.length||roleConflict(j,p))return
 const skills=sharedSkills(j,labels)
 if(!skills.length)return
 const [low,,period]=j.pay||[]
 const certain=j.screen.advertised&&j.availability.status==="open"&&!j.rateNote
 const comparable=certain&&period===p.unit
 if(+p.floor>0&&(!comparable||low<+p.floor))return
 if(+p.currentPay>0&&comparable&&low<=+p.currentPay&&!(+p.floor>0))return
 const pay=!certain?"unknown":+p.floor>0?"meets":comparable&&+p.currentPay>0&&low>+p.currentPay?"higher":"listed"
 return {skills,pay,boost:Math.min(4,skills.length)*14+(pay==="meets"||pay==="higher"?75:pay==="listed"?20:0)}
}
export const knownSkills=labels=>signals.filter(s=>Array.isArray(labels)&&labels.includes(s.label)).map(s=>s.label)
