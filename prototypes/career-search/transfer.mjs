import {entryEvidence} from "./entry.mjs"

// The source must be the employer's own text. A summary from a job index
// or a shared keyword cannot establish what the employer will accept.
const fields=[
 ["customer service",/customer (?:service|support)|client services?|member services?|guest services?|call cent(?:er|re)|contact cent(?:er|re)/i],
 ["retail",/retail|cashier/i],["cash handling",/cash handling|handling cash|cash transactions/i],
 ["sales",/sales/i],["hospitality",/hospitality|hotel|restaurant/i],
 ["office work",/administrative support|office (?:work|support)|clerical/i],
 ["logistics",/logistics|warehousing|warehouse|shipping|inventory/i],
 ["patient care",/patient care|clinical experience|health ?care experience/i],
 ["technical support",/technical support|help desk|service desk/i],
 ["teaching",/teaching|instructional design/i],
 ["claims",/claims (?:handling|processing|experience)/i]
]
const excluded=/\b(?:preferred|a plus|not (?:accepted|considered|eligible)|do(?:es)? not (?:accept|qualify|count)|unrelated|not transferable|no substitution|desirable)\b/i
const welcome=/\b(?:we (?:welcome|accept|consider|encourage)|applicants? (?:with|from)|experience (?:in|from|with)|(?:months?|years?) (?:of |in )|experience (?:is )?(?:required|accepted|considered)|background (?:in|from)|equivalent combination)\b/i
const alternative=/\b(?:welcome|accept(?:ed)?|consider(?:ed)?|encourage|or (?:gained|equivalent|comparable|related)|or (?:in )?(?:hospitality|customer service|retail|sales|cash handling)|in lieu of|transferable)\b/i
export function accessFor(j,p){
 if(j.availability?.status!=="open"&&!(j.availability?.status==="posted"&&j.availability.method==="Published employer listing"))return
 const text=String(j.employerText||(j.board||j.source==="Employer careers"?j.desc:"")||"").replace(/\s+/g," ").slice(0,15000)
 if(!text)return
 const history=String(p.history||"").split(/[.;!?]|\bbut\b/i).filter(t=>!/\b(?:never|no|without|haven.t|lack|not)\b/i.test(t)).join(" ")
 let best
 for(const clause of text.split(/[.!?]\s+|\s*[•|]\s*/)){
   if(!clause||/\b(?:do not accept|not open to|do not welcome|unpaid|no paid|not provided|repay|not available|not offered|without paid|no training|do not train|training (?:for|to) (?:our )?(?:clients|customers|users))\b/i.test(clause))continue
   const service=clause.match(/\b(?:zero(?: \(0\))?|0) (?:to|[-–]) (?:two(?: \(2\))?|2) years['’]? (?:of )?experience in (?:a )?customer service(?: position| role)?\b/i)
   if(service&&!excluded.test(clause)&&!/\b(?:not|except|insufficient)\b/i.test(clause)&&/\b(?:retail|cashier|customer (?:service|support|assistance)|guest service|reception)\b/i.test(history))
     best={kind:"exception",label:"Customer service experience can start at zero",quote:service[0]}
   const evidence=entryEvidence({desc:clause},history)
   if(evidence?.kind==="paid")return {kind:"paid",label:"Paid training",quote:evidence.evidence}
   if(/\bearn while you learn\b/i.test(clause)&&j.program)
     return {kind:"paid",label:"Earn while you learn",quote:clause.match(/earn while you learn[”"]?(?: Pharmacy Technician Training Program)?/i)[0].replace(/[”"]/g,"")}
   const training=clause.search(/\b(?:on-the-job[- ]training|we train you|we train[!.]?$|supported through training)\b/i)
   if(training>=0&&!best&&!/(?:provide|lead|conduct|deliver|design|manage|oversee|facilitate|coordinate|conducting|providing) (?:[\w-]+ ){0,3}on-the-job|(?:budget|expense|repay|no on-the-job|not (?:provide|offer))|training (?:of|for|to) /i.test(clause))
     best={kind:"training",label:"Training mentioned",quote:clause.slice(Math.max(0,training-35),training+85)}
   const accepts=/\b(?:open to candidates with (?:proven success in )?|degree or (?:gained |have )?(?:relevant |equivalent )?(?:professional )?experience in|(?:we )?(?:welcome|accept) (?:applicants|candidates) (?:with|from)|candidates from|(?:years?|months?) of (?:retail sales|cash handling|customer service|sales|related experience)|experience (?:in|with) (?:a |an )?(?:customer support|technical support|customer service|retail|help desk))\b/i.exec(clause)
   if(accepts){
     const start=clause.slice(0,accepts.index).match(/bachelor[’']s $/i)?.index??accepts.index
     const excerpt=clause.slice(start,start+145).split(/\s+(?=Leadership and|Must be|Strong knowledge)/)[0]
     const field=fields.find(([,pattern])=>pattern.test(history)&&pattern.test(excerpt))
     if(field&&!excluded.test(excerpt)&&/\b(?:or|welcome|accept|candidates from)\b/i.test(excerpt))
       best={kind:"related",label:"Open to "+field[0]+" experience",quote:excerpt.length===145?excerpt.replace(/\s+\S*$/,"")+"…":excerpt.trim()}
   }
   if(!excluded.test(clause)){
     const hit=welcome.exec(clause)
     if(hit){
       const local=clause.slice(Math.max(0,hit.index-65),hit.index+140)
       const field=fields.find(([,pattern])=>pattern.test(history)&&pattern.test(local))
       if(field&&alternative.test(local)&&!/\bno (?:prior )?experience\b/i.test(local)){
         best={kind:"related",label:"Open to "+field[0]+" experience",quote:local.trim()}
         continue
       }
     }
   }
   if(best?.kind==="related")continue
   if(evidence?.kind==="beginner")best={kind:"exception",label:"Experience exception",quote:evidence.evidence}
   if(evidence?.kind==="training"&&!best)best={kind:"training",label:"Training offered",quote:evidence.evidence}
 }
 return best
}
