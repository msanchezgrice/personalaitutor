// An invitation to apply is never evidence that an individual qualifies.
// All query expansion comes from occupational titles, never applicant text.
const groups=[
 [/^(?:administrative assistant|office (?:assistant|coordinator)|inventory control (?:clerk|specialist)|warehouse (?:worker|associate)|shipping clerk)$/i,["Claims Adjuster Trainee","Customer Service Representative","Patient Access Representative","Dispatch Coordinator"]],
 [/^(?:customer (?:service representative|support specialist)|client service[s]? (?:associate|specialist)|hotel front desk|receptionist|call center representative)$/i,["Claims Adjuster Trainee","Claims Representative","Relationship Banker","Member Service Representative"]],
 [/^(?:bank teller|personal banker|retail sales (?:associate|lead)|cashier|sales associate|shift supervisor|restaurant manager|server|barista|store manager)$/i,["Relationship Banker","Branch Banker","Management Trainee","Member Service Representative"]],
 [/^(?:claims representative|patient access representative|medical receptionist|billing specialist|pharmacy technician)$/i,["Claims Adjuster Trainee","Patient Services Representative","Insurance Representative","Patient Registration Representative"]],
 [/^(?:executive assistant|office manager|program coordinator|project coordinator|project manager|operations coordinator)$/i,["Operations Specialist","Implementation Coordinator","HR Coordinator","Client Services Specialist"]],
 [/^(?:clinical nurse educator|registered nurse|licensed practical nurse|nurse educator|medical assistant|nursing assistant)$/i,["Clinical Trainer","Nurse Case Manager","Clinical Specialist","Care Coordinator"]],
 [/^(?:emergency department technician|emergency medical technician|paramedic|emt|patient care technician)$/i,["Patient Care Technician","Medical Assistant","Patient Care Coordinator","Emergency Dispatcher"]],
 [/^(?:human resources specialist|hr specialist|hr generalist|benefits specialist|recruiter|payroll specialist)$/i,["Benefits Consultant","Benefits Analyst","Implementation Specialist","HR Business Partner"]],
 [/^(?:it support specialist|help desk analyst|technical support specialist|desktop support technician|it technician)$/i,["Application Support Specialist","Implementation Specialist","IT Support Analyst","Technical Trainer"]],
 [/^(?:systems engineer|cloud engineer|information security analyst|cybersecurity analyst|software engineer|systems administrator|network engineer)$/i,["Solutions Engineer","Systems Analyst","Technical Account Manager","Implementation Engineer"]],
 [/^(?:senior business analyst|business analyst|business systems analyst|product manager|data analyst|financial analyst)$/i,["Implementation Consultant","Business Systems Analyst","Product Owner","Solutions Consultant"]],
 [/^(?:senior graphic designer|graphic designer|art director|marketing specialist|marketing manager|content designer)$/i,["Brand Designer","Creative Lead","Marketing Designer","Visual Designer"]],
 [/^(?:teaching assistant|teacher|elementary school teacher|training manager|instructional designer|program director|trainer)$/i,["Learning and Development Specialist","Training Specialist","Corporate Trainer","Customer Education Manager"]],
 [/^(?:logistics coordinator|dispatch coordinator|delivery driver|truck driver|driver|dispatcher)$/i,["Operations Coordinator","Dispatcher","Transportation Coordinator","Fleet Coordinator"]],
 [/^(?:bookkeeper|accountant|accounts payable clerk|accounting clerk|banker)$/i,["Payroll Specialist","Credit Analyst","Accounting Specialist","Accounts Receivable Specialist"]],
 [/^(?:maintenance technician|electrician|mechanic|machine operator|construction worker|assembler|production operator)$/i,["Maintenance Apprentice","Field Service Technician","Technician Trainee","Quality Technician"]]
]
export const entryTitles=title=>groups.find(([pattern])=>pattern.test(title))?.[1]||[]
const fields=[
 ["retail",/\b(?:retail|cashier|store associate)\b/i],["sales",/\bsales\b/i],
 ["customer service",/\b(?:customer[- ](?:support|service|care|assistance|interacting|facing)|client[- ](?:service|facing)|call cent(?:er|re))\b/i],
 ["hospitality",/\b(?:hotels?|hospitality|front desk|food service|restaurant)\b/i],
 ["office work",/\b(?:office (?:support|administration)|administrative (?:support|assistant)|clerical|receptionist)\b/i],
 ["logistics",/\b(?:logistics|shipping|warehouse|distribution center|inventory control)\b/i],
 ["healthcare",/\b(?:medical office|health ?care|clinical|nursing)\b/i],
 ["teaching",/\b(?:teaching|teacher|classroom instruction|instructional design)\b/i],
 ["IT support",/\b(?:technical support|IT support|help desk|desktop support)\b/i],
 ["human resources",/\b(?:human resources|HR|recruiting|benefits administration)\b/i],
 ["design",/\b(?:graphic design|brand design|visual design)\b/i],
 ["project management",/\b(?:project management|project manager)\b/i],
 ["accounting",/\b(?:accounting|bookkeeping|payroll)\b/i],
 ["insurance",/\b(?:claims|insurance)\b/i],
 ["banking",/\b(?:banking|financial services)\b/i]
]
const excerpt=(s,offset)=>{
 const start=Math.max(0,offset-72)
 return (start?"…":"")+s.slice(start,start+196).trim()+(s.length>start+196?"…":"")
}
export function entryEvidence(job,history=""){
 const text=[job.desc,job.requirements].filter(Boolean).join(". ").replace(/\s+/g," ")
 const signals=[]
 for(const s of text.split(/(?:[.!?]\s+|\s+[•|]\s*|\s+-\s+)/)){
   if(!s||/\b(?:no paid|unpaid|not (?:paid|provided|offered)|do not (?:offer|provide)|not eligible|repay(?:ment)?|pay for (?:your|their) own training|at your own expense|without paid)\b/i.test(s))continue
   const add=(kind,label,index)=>{
     const line=s.replace(/^.*?Why It Might Be a Fit (?:Suits someone with |The role suits someone with )?/i,"").replace(/^(?:Requirements |Benefits |[-• ]+)/,"")
     const pos=Math.max(0,index-(s.length-line.length))
     signals.push({kind,label,evidence:excerpt(line,pos)})
   }
   const paid=s.search(/\b(?:paid (?:on[- ]the[- ]job |job |classroom |initial |company |in[- ]house |comprehensive |full[- ]time )?training|paid apprenticeship|paid to (?:train|learn)|paid while (?:you )?(?:learn|train)|(?:be |are )?paid (?:hourly )?during (?:your )?training|training (?:is|will be) (?:fully )?paid)\b/i)
   if(paid>=0&&!/\b(?:teach(?:ing)?|manag(?:e|ing)|lead(?:ing)?|run(?:ning)?|deliver(?:ing)?|conduct(?:ing)?|design(?:ing)?) (?:the )?paid training\b|paid training (?:budget|allowance|leave|expenses|reimbursement|of (?:others|employees))|paid training (?:is )?(?:unavailable|not|excluded)/i.test(s))
     add("paid","Paid training",paid)
   const beginner=s.search(/\b(?:no (?:prior |previous |related |direct |industry |relevant |professional )?(?:[\w-]+ ){0,3}experience (?:is )?(?:required|necessary|needed)|(?:prior |industry |related )?experience (?:is )?(?:preferred,? but )?(?:not required|not necessary)|first[- ]time applicants (?:are )?welcome)\b/i)
   if(beginner>=0&&!/benefits|experience (?:is )?not required (?:for|to receive) /i.test(s))add("beginner","Experience exception",beginner)
   const training=s.search(/\b(?:we(?:’ll|'ll| will)? train (?:you|the right)|we (?:will )?(?:provide|offer) (?:comprehensive |full |extensive |on[- ]the[- ]job |structured |in[- ]depth )*training|(?:you(?:'ll|’ll| will)|new hires? (?:will )?) receive (?:comprehensive |full |extensive |paid |on[- ]the[- ]job )*training|(?:on[- ]the[- ]job |comprehensive |full )?training (?:is |will be )?provided|training (?:program|dates) (?:begins?|starts?|\(100% attendance))\b/i)
   if(training>=0&&!/\b(?:training (?:to|for) (?:clients|customers|users)|training provided by (?:you|the candidate))\b/i.test(s))
     add("training","Training offered",training)
   const transfer=s.search(/\b(?:experience (?:in|with|from)|(?:background|experience) (?:is )?(?:preferred|required|accepted|considered|a plus)|(?:years?|yrs?|months?) (?:of |in )|we (?:welcome|encourage)|candidates? (?:with|from)|transferable (?:skills|experience)|or (?:related|equivalent|comparable) experience)\b/i)
   if(transfer>=0){
     const local=s.slice(Math.max(0,transfer-66),transfer+115)
     const field=fields.find(([,pattern])=>pattern.test(local)&&(!history||pattern.test(history)))
     if(field&&!/no (?:relevant |prior )?experience|experience (?:is )?not (?:accepted|considered)|not transferable|(?:do not|does not) qualify/i.test(local)){
       const multiple=fields.filter(([,pattern])=>pattern.test(local)).length>1
       if(multiple||/\b(?:or|equivalent|comparable|related|transferable|welcome|consider|accepted|encourage|preferred|a plus)\b/i.test(local))
         add("transfer","Mentions "+field[0]+" experience",transfer)
     }
   }
 }
 return ["paid","transfer","beginner","training"].map(k=>signals.find(x=>x.kind===k)).find(Boolean)
}


// A posting may contain several dollar amounts. In particular, banking jobs
// often include client revenue ranges, lending limits or assets under management.
export function unrelatedAmount(description,amount){
 if(!amount)return false
 const text=String(description||"").replaceAll(",","")
 let rejected=false
 for(const m of text.matchAll(/\$\s*(\d+(?:\.\d+)?)([km])?/gi)){
   const value=+m[1]*({k:1000,m:1000000}[m[2]?.toLowerCase()]||1)
   if(Math.abs(value-amount)>.005)continue
   const before=text.slice(Math.max(0,m.index-65),m.index)
   const after=text.slice(m.index+m[0].length,m.index+m[0].length+45)
   // Some board exports collapse a referral benefit and a separate pay
   // sentence into one line. Require an explicit role rate to reset context.
   if(/(?:the|this) (?:position|role|job) pays\s*$/i.test(before)&&/^\s*(?:[-–]\s*\$?[\d.]+\s*)?(?:per |\/)\s*(?:hour|hr|year)\b/i.test(after))return false
   if(/(?:revenues?|portfolio|loans?|sales (?:target|goal)|asset[s]?|bonus|budget|reimbursement|life insurance|allowance|tuition)\b[^.!?$]{0,38}$/i.test(before)||
      /^\s*(?:in (?:assets|revenue|sales|loans)|annual (?:sales|revenue)|(?:sign[- ]on |hiring |retention )?bonus|tuition|allowance|incentive|life insurance|business portfolio)/i.test(after))rejected=true
   else return false
 }
 return rejected
}
