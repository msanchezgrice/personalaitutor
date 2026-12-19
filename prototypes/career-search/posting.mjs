// Facts from the exact public requisition only. Never use an annualized guess,
// a maximum, an incentive or a figure for another stage of training as a floor.
const amounts=/\b(?:(?:annual|hourly)\s+)?(?:compensation of|pay starts (?:at|from)|base (?:salary|pay|rate)|starting (?:hourly )?(?:pay|wage|rate|salary)|starting (?:at|from|between)|salary(?: description)?|hourly rate|pay range|pay rate|pay|compensation)(?: range)?\s*(?:is |of )?:?\s*(?:between |starting at )?\$\s*(\d[\d,]*(?:\.\d{1,2})?)(?:\s*(?:to|and|[-–—])\s*\$?(\d[\d,]*(?:\.\d{1,2})?))?\s*(?:(?:per|an?|\/)\s*)?(hourly|hour|hr|year|annually|yr)?\b/gi
export function startingRate(text){
 const src=String(text||"").replace(/\s+/g," ")
   .replace(/\bClassification Grade [\w -]{1,20}\s*\|\s*Range from\s+(\$[\d,.]+\/yr)\b/gi,"Salary $1")
   .replace(/(\bSalary:\s*\$[\d,]+)\s*\+\s*per year\b/gi,"$1 per year")
   // Some boards flatten separate compensation and schedule bullets.
   .replace(/\b(hour|hourly|hr)\s+[-–—]\s+Schedule\s*:/gi,"$1. Schedule:")
   .replace(/(\$\s*\d+(?:\.\d{1,2})?\s*(?:\/|per)\s*(?:hr|hour))\s+base rate\b/ig,"Base Rate $1")
   .replace(/(\$\s*\d+(?:\.\d{1,2})?\s*(?:to|[-–—])\s*\$?\d+(?:\.\d{1,2})?\s*(?:per|\/)\s*(?:hour|hr))\s+in base pay\b/ig,"Base Pay $1")
 if(/subject to (?:a )?compensation (?:review|study)/i.test(src))return null
 if(/\b(?:part[- ]time|prn|seasonal(?! conditions)|commission[- ]only|per diem|temporary (?:role|job|position)|(?:upon|following|after|during) (?:completion of )?(?:the )?(?:training|certification|licensing))\b/i.test(src))return null
 const found=[]
 // Explicit annual base pay with separate bonus text in a different sentence.
 const base=/\bPay Range The compensation range below reflects a good faith estimate of starting base pay for full time \(40 hours per week\) employment at the time of posting\.[^$]{0,370}(\$[\d,]+ - \$[\d,]+ per year)\b/gi
 for(const m of src.matchAll(base)){
   const [lo,hi]=m[1].match(/[\d,]+/g).map(t=>Number(t.replaceAll(",","")))
   if(lo>=14000&&hi>=lo&&hi<=950000)found.push({pay:[lo,hi,"year"],quote:m[1]})
 }
 // US postings sometimes omit the currency sign under an explicit earnings heading.
 for(const m of src.matchAll(/\bWhat You['’]ll Earn\s+(\d{1,3}(?:\.\d\d)?)\s*[-–]\s*(\d{1,3}(?:\.\d\d)?)\/hour based on experience\b/gi)){
   if(+m[1]>=7&&+m[2]>=+m[1]&&+m[2]<=500&&!/bonus|commission|incentive|up to|potential/i.test(src.slice(Math.max(0,m.index-30),m.index+m[0].length+28)))
     found.push({pay:[+m[1],+m[2],"hour"],quote:m[0]})
 }
 for(const m of src.matchAll(amounts)){
   const before=src.slice(Math.max(0,m.index-45),m.index)
   const after=src.slice(m.index+m[0].length,m.index+m[0].length+28)
   const twoRates=!!m[3]&&/^\s+to\s+\$\s*[\d,.]+\s*(?:(?:per|an?|\/)\s*)?(?:hourly|hour|hr|year|annually|yr)\b/i.test(src.slice(m.index+m[0].length))
   if(/(?:target|estimated|projected|potential|up to|bonus|stipend|example|incentive|average|maximum|additional|holiday|overtime|tips?|premium|shift differential|total)\b[^.!?]{0,25}$/i.test(before)||!twoRates&&/^(?:[kK]\b|\s*(?:to\s+\$|[-–—]|\+|per\b|\/|monthly|weekly|daily|biweekly|bonus|commission))/.test(after))continue
   const u=m[3]||m[0].match(/^(annual|hourly)\b/i)?.[1]
   if(!u)continue
   const period=/^h/i.test(u)?"hour":"year"
   const second=!m[2]&&/^\s+(?:to|[-–—])\s*\$\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(?:(?:per|an?|\/)\s*)?(hourly|hour|hr|year|annually|yr)\b/i.exec(src.slice(m.index+m[0].length))
   if(second&&(/^h/i.test(second[2])!==(period==="hour")))continue
   const lo=Number(m[1].replaceAll(",","")),hi=Number((m[2]||second?.[1]||m[1]).replaceAll(",",""))
   if(!(lo>=(period==="hour"?7:14000)&&hi>=lo&&hi<=(period==="hour"?500:950000)))continue
   const from=period==="year"&&!m[2]&&!second&&/(?:\|\s*Range from\s+\$[\d,.]+\/yr\b|Salary:\s*\$[\d,]+\s*\+\s*per year\b)/i.test(text)
   found.push({pay:[lo,from?null:hi,period],quote:(m[0]+(second?.[0]||"")).trim()})
 }
 return new Set(found.map(x=>x.pay.join("/"))).size===1?found[0]:null
}
// Greenhouse exposes cents, sometimes with a location or tier and no
// period. Do not guess the unit from the amount or merge multiple regions.
export function boardRate(offer){
 const ranges=offer?.pay_input_ranges
 if(!Array.isArray(ranges)||ranges.length!==1||!ranges[0]||!offer.location?.name||
    /[;|/]|\b(?:remote|multiple|anywhere|or)\b/i.test(offer.location.name))return
 const {currency_type,min_cents,max_cents,title}=ranges[0]
 if(currency_type!=="USD"||!Number.isSafeInteger(min_cents)||!Number.isSafeInteger(max_cents)||max_cents<min_cents)return
 const label=String(title||"").trim()
 const unit=/^hourly (?:base )?(?:pay|rate|wage)(?: range)?$/i.test(label)?"hour":
  /^(?:annual|yearly) (?:base )?(?:pay|salary)(?: range)?$/i.test(label)?"year":null
 const lo=min_cents/100,hi=max_cents/100
 if(unit==="hour"?lo<7||hi>500:!unit||lo<14000||hi>950000)return
 return [lo,hi,unit]
}
export function mergeRate(job,band){
 if(!band||job.rateNote)return job
 if(job.listed&&!job.estimated&&job.pay?.length&&(job.pay[0]!==band[0]||job.pay[2]!==band[2]||job.pay[1]!=null&&job.pay[1]!==band[1]))
  return {...job,pay:[],listed:false,payEvidence:"",rateNote:"The listed rates differ. Ask the employer for the starting base pay."}
 const [lo,hi,unit]=band
 const dollars=n=>n.toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2})
 const evidence=dollars(lo)+(lo===hi?"":" – "+dollars(hi))+" per "+unit+" in the employer’s posted pay field."
 return {...job,pay:band,listed:true,estimated:false,payEvidence:job.payEvidence||evidence}
}
export function refinePosting(job){
 const {status,workplace,partTime,commitment}=job.availability||{}
 if(status==="open"&&commitment)job={...job,kind:commitment}
 if(status==="open"&&["Hybrid","On site","Remote"].includes(workplace)){
   const prefix=partTime||/part[- ]?time/i.test(job.kind||"")?"Part-time · ":""
   job={...job,kind:prefix+workplace}
 }
 if(/subject to (?:a )?compensation (?:review|study)/i.test(job.employerText||job.desc||""))
   return {...job,pay:[],listed:false,payEvidence:"",rateNote:"The employer is still reviewing the starting rate."}
 const price=job.employerText&&startingRate(job.employerText)
 // Some boards expose a structured salary and a second, unitless
 // range in the employer's description. Never pick the larger number.
 if(job.listed&&job.pay?.[0]&&job.employerText&&!job.program){
  const stated=job.employerText.matchAll(/\b(?:base pay|base salary|salary|pay) range\s*(?:is|of)?\s*:?\s*\$\s*(\d[\d,]*(?:\.\d+)?)\s*(?:to|[-–—])\s*\$?\d/ig)
  if([...stated].some(m=>Number(m[1].replaceAll(",",""))!==job.pay[0]))
   return {...job,listed:false,pay:[],payEvidence:"",rateNote:"The posted rates differ. Ask the employer which starting rate applies."}
 }
 if(!price||job.rateNote||job.program)return job
 const [lo,,period]=job.pay||[]
 if(job.listed&&lo&&!job.estimated&&(lo!==price.pay[0]||period!==price.pay[2]||job.pay[1]!=null&&price.pay[1]!=null&&price.pay[1]!==lo&&job.pay[1]!==price.pay[1])){
  return {...job,listed:false,pay:[],rateNote:"The listed rates differ. Ask the employer for the starting base pay."}
 }
 return {...job,pay:job.listed&&lo&&job.pay[1]!=null&&!job.estimated&&(price.pay[1]!=null||job.pay[1]!==lo)?job.pay:price.pay,listed:true,estimated:false,payEvidence:price.quote}
}

// These are questions, never inferred applicant facts. Answers belong to this
// posting. Only yes can introduce the fixed first-person statement into fit review.
const prompts=[
 ["weeklyHours",/\bAverage Hours:?\s*30\+ hours per week/i,"Does an average of 30 or more hours a week work for you?","I am available to work an average of 30 or more hours a week."],
 ["shelf",/\brequired to lift, carry, and place product weighing up to 45 pounds on shelves/i,"This job includes stocking shelves with items up to 45 pounds. Does that work for you?","I am comfortable with the stocking duties in this posting."],
 ["supportTwo",/\b(?:2|two) years (?:of )?customer service experience\b/i,"Have you spent at least two years in customer service?","I have at least two years of customer service experience."],
 ["tenKey",/\b(?:typing and 10-key skills|10-key data entry)\b/i,"Have you used a numeric keypad for data entry at work?","I have used a numeric keypad for data entry at work."],
 ["supportYear",/\bminimum of 1 year of experience \(internships applicable\),? with experience supporting executives and participating in office management/i,"Do you have a year of work or internship experience, including executive support and office management?","I have at least a year of experience, including supporting executives and helping manage an office."],
 ["driving",/\bvalid driver['’]s license and (?:have )?at least (?:one|1) year of driving experience\b/i,"Do you have a valid driver’s license and at least a year of driving experience?","I hold a valid driver’s license and have at least one year of driving experience."],
 ["mobility",/\btravel (?:of )?up to (\d+)% during the first year/i,"",""],
 ["placement",/\b(?:position|placement) anywhere in the United States\b/i,"Could you relocate anywhere in the US for a permanent placement?","I can relocate within the United States for a permanent placement."],
 ["cashYear",/\b(?:at least |minimum (?:of )?)?(?:1|one) year of cash[- ]handling experience\b/i,"Have you handled cash at work for at least a year?","I have at least one year of experience handling cash at work."],
 ["spanish",/\b(?:fluency in Spanish is required|Spanish (?:fluency )?required|bilingual (?:English[ /-]+Spanish|Spanish[ /-]+English) required)\b/i,"Can you work with customers in Spanish?","I can assist customers in Spanish."],
 ["trainingHours",/\b(?:must attend|mandatory|requires?) (?:a )?(\d+)[- ]week (?:paid )?training\b/i,"Can you attend every week of the required training?","I am available for the full training period."],
 ["computerYear",/\bat least (?:1|one) year of computer[- ]based work experience or education\b/i,"Have you spent at least a year using a computer for work or school?","I have at least one year of computer-based work or education."],
 ["brokerage3",/\b(?:3\s*[-–]\s*5|(?:at least |minimum (?:of )?)?(?:3|three)) years (?:of )?(?:customs )?brokerage experience (?:is )?required\b/i,"Have you worked in customs brokerage for at least three years?","I have at least three years of customs brokerage experience."],
 ["customsProcess",/\bknowledge of (?:the )?customs brokerage process,? (?:and )?customs legislation\b/i,"Are you familiar with customs brokerage procedures and regulations?","I am familiar with customs brokerage procedures and customs legislation."],
 ["corporateYear",/\b1\+ years? of reception, office administration, or hospitality experience within a corporate environment\b/i,"Have you spent at least a year in reception, office administration or hospitality in a corporate setting?","I have at least a year of experience in reception, office administration or hospitality in a corporate setting."],
 ["customs",/\bknowledge of transportation regulations and customs requirements\b/i,"Are you familiar with transportation rules and customs paperwork?","I am familiar with transportation regulations and customs requirements."],
 ["domestic",/\bsix months to one year related experience in domestic operations\b/i,"Have you spent at least six months coordinating domestic shipments?","I have at least six months of domestic shipping operations experience."],
 ["imports",/\b(?:air import experience|experience in (?:air )?import operations|experience in (?:the )?air import)\b/i,"Have you worked on air imports?","I have worked on air imports."],
 ["clearance",/\b(?:active|current) (?:DoD )?(?:SECRET|TS\/SCI) clearance\b/i,"Do you hold the active clearance listed for this job?","I hold the active clearance listed for this job."],
 ["civil",/\b(?:permanent (?:civil service|title|clerical associate|customer information representative)|reachable on (?:the |a )?(?:civil service |eligible )?list)\b/i,"Do you meet this posting’s civil service eligibility rule?","I meet the civil service eligibility rule in this posting."],
 ["trainingTravel",/\brequires?\s+\d+(?:\s*[-–]\s*\d+)?\s+(?:weeks?|days?|months?) of travel for training\b/i,"Can you spend that time away for training?","I can travel for the full training period."],
 ["degree",/\b(?:bachelor['’]?s? degree|baccalaureate degree)\b/i,"Do you hold a bachelor’s degree or higher?","I have a bachelor’s degree or higher."],
 ["executive",/\bat least (\d+) years (?:of )?serving as an assistant to executives\b/i,"Have you supported executives as their assistant?","I have supported executives as their assistant."],
 ["lending",/\b(?:consumer lending experience|experience (?:in|with) (?:banking or )?consumer lending)\b/i,"Have you worked in consumer lending?","I have worked in consumer lending."],
 ["portfolio",/\b(?:a portfolio|portfolio (?:of|demonstrating|showing))\b/i,"Can you share a portfolio of your design work?","I can share a portfolio of my design work."],
 ["figma",/\bFigma\b/i,"Have you used Figma for design work?","I have used Figma for design work."],
 ["registration",/\b(?:SAFE Act|NMLS)\b/i,"Are you registered with the Nationwide Multistate Licensing System (NMLS)?","I am currently registered with the NMLS."],
 ["tools",/\b(?:spreadsheets and standard digital tools|spreadsheets and .*?help desk)\b/i,"Have you used both spreadsheets and a help desk system at work?","I have used spreadsheets and a help desk system at work."],
 ["english",/\b(?:fluency in English is required|must speak fluent English|spoken and written English|proficient in English|fluent in (?:written and spoken )?English)\b/i,"Can you handle work calls and written updates in English?","I can handle work calls and written updates in English."],
 ["transactions",/\b(?:minimum of )?6 months (?:of )?experience processing transactions\b/i,"Have you processed payments for at least six months?","I have at least six months of experience processing payments."],
 ["referrals",/\b(?:recommending and referring products|sales referrals|needs-based selling)\b/i,"Have you recommended products based on a customer’s needs?","I have recommended products based on a customer’s needs."],
 ["diploma",/\b(?:high school (?:diploma|degree|graduate)|GED)\b/i,"Do you have a high school diploma or equivalent?","I have a high school diploma or equivalent."],
 ["bls",/\b(?:BLS|basic life support)(?: certification)?\b/i,"Do you have current basic life support (BLS) certification?","I have current BLS certification."],
 ["phlebotomy",/\b(?:venipuncture|blood draws?)\b/i,"Have you performed blood draws at work?","I have performed blood draws at work."],
 ["excel",/\b(?:Microsoft |MS )?Excel\b/,"Have you used Excel at work?","I have used Excel at work."],
 ["office",/\b(?:Microsoft|MS) Office\b/i,"Have you used Microsoft Office at work?","I have used Microsoft Office at work."],
 ["directory",/\bActive Directory\b/i,"Have you worked with Active Directory?","I have worked with Active Directory."],
 ["claims",/\b(?:experience (?:in|with) (?:insurance )?claims|claims (?:handling )?experience)\b/i,"Have you handled insurance claims at work?","I have handled insurance claims at work."],
 ["banking",/\b(?:banking experience|bank operations|core banking|experience and knowledge in banking, financial and credit services)\b/i,"Have you worked in bank operations?","I have worked in bank operations."],
 ["logistics",/\b(?:freight forwarding|logistics experience|experience in (?:logistics|supply chain))\b/i,"Have you helped coordinate freight shipments?","I have helped coordinate freight shipments."],
 ["payments",/\b(?:cash handling|handling cash|processing (?:cash|payments))\b/i,"Have you handled customer payments at work?","I have handled customer payments at work."],
 ["fieldWork",/\bregularly lift and carry up to 35 pounds and occasionally lift and carry up to 50 pounds\b/i,"Would the regular 35-pound and occasional 50-pound lifting in this role suit you?",""],
 ["flexHours",/\bflexibility on start and end times\b/i,"Could you work shifts with changing start and end times?",""],
 ["license",/\b(?:valid|current) (?:state(?:[- ]issued)? )?driver.s licen[sc]e\b/i,"Do you have a valid driver’s license?","I have a valid driver’s license."],
 ["weekend",/\b(?:weekends?|Saturdays?)\b/i,"Can you work the weekend hours listed here?","I can work the listed weekend hours."],
 ["night",/\b(?:night shift|overnight shifts?|FT nights)\b/i,"Can you work the listed night shift?","I can work the listed night shift."],
 ["travel",/\b(?:overnight travel|travel for training|travel (?:up to )?\d+%|travel.{0,70}?training program)(?!\w)/i,"Can you travel as described in this posting?","I can travel as described in this posting."],
 ["onsite",/\b(?:on[- ]site|in[- ]office|in[- ]person|hybrid schedule)\b/i,"Can you work at this location on the days required?","I can work at the posted location on the required days."]
]
// Only reusable work facts. A willingness to travel, a license or an
// employer-specific requirement needs its own confirmation for every role.
export const reusableSkills=new Set(["supportTwo","tenKey","brokerage3","customsProcess","corporateYear","cashYear","computerYear","excel","office","domestic","imports","customs","figma","lending"])
// Read the qualification in its own section. Employers often list a
// desired college degree and a different minimum later on the same page.
function educationRule(text,m){
 const before=text.slice(Math.max(0,m.index-1200),m.index)
 const tail=text.slice(m.index+m[0].length,m.index+m[0].length+160).split(/[.!?;•]/)[0]
 const clause=tail.replace(/^\/equivalent\b/i,"").split(/\b(?:but|however)\b/i)[0]
 const left=before.split(/[.!?;•]/).pop().slice(-65)
 const headings=[...before.matchAll(/\b(?:(preferred|desired|optional|additional) (?:qualifications|education|skills|experience)|(?:required|minimum|basic) (?:education(?: requirement)?|qualifications|requirements|skills)|requirements:|must have:|education:)\b/gi)]
 const current=headings.at(-1)
 if(/\b(?:no|without)\s*$/i.test(left)||/^\s*,?\s*(?:(?:is|are|strongly|highly) )?(?:preferred|an asset|optional|not required|a plus|not necessary|desirable)\b/i.test(tail))return "optional"
 if(/^\s*(?:,?\s*or |\/\s*)(?:(?:gained|have|an?|equivalent|commensurate|business-relevant|relevant|professional|related|comparable|work|combination of|practical|additional) )*(?:experience|associate['’]?s? degree)\b/i.test(tail)||/\b(?:in lieu of|may substitute|instead of)\s+(?:an? )?$/i.test(left))return "alternative"
 if(/^(?:\s+in [^.;!•]{1,94}|\s+(?:or\s+)?(?:GED|equivalent)(?:\/equivalent)?)?\s+(?:is\s+)?(?:strongly\s+|highly\s+)?(?:preferred|optional|desirable)\b/i.test(clause)&&!/\brequired\b/i.test(clause))return "optional"
 if(/^(?:\s+in [^.;!•]{1,94}|\s+or\s+GED)?\s*(?:is )?(?:required|mandatory)\b/i.test(clause)||/\b(?:requires?|must (?:hold|have|possess))\s+(?:an? )?$/i.test(left))return "required"
 if(current?.[1]||/\b(?:preferred|desired|optional)\s*:?\s*$/.test(left.toLowerCase()))return "optional"
 return current?"required":"check"
}
export function educationChecks(job){
 const text=String(job.employerText||job.requirements||job.desc||"")
 const rules={}
 for(const [key,pattern] of prompts){
  if(!["degree","diploma"].includes(key))continue
  for(const m of text.matchAll(new RegExp(pattern.source,"gi"))){
   const rule=educationRule(text,m)
   if(["required","check"].includes(rule)&&rules[key]!=="required")rules[key]=rule
  }
 }
 return rules
}
export function followUps(j,p={}){
 const text=[j.requirements,j.employerText].filter(Boolean).join(". ").slice(0,14000).replaceAll("&bull;"," ")
 const out=[]
 for(const [key,pattern,question,fact] of prompts){
  if(reusableSkills.has(key)&&Array.isArray(p.capabilities)&&p.capabilities.includes(key))continue
  if(["degree","diploma"].includes(key)&&!educationChecks(j)[key])continue
  if(key==="license"&&out.some(x=>x.key==="driving"))continue
  if(key==="degree"&&p.education!==""&&p.education!=null||key==="portfolio"&&!/design|creative|art director|photo/i.test(j.title))continue
  const m=pattern.exec(text)
  if(!m||key==="diploma"&&p.education!==""&&p.education!=null||pattern.test(p.history||""))continue
  if(key==="weekend"&&(p.answers?.weekend||p.answers?.saturday)||key==="payments"&&(p.answers?.cash||out.some(q=>q.key==="cashYear"))||key==="travel"&&out.some(q=>["trainingTravel","mobility"].includes(q.key))||
    key==="office"&&out.some(q=>q.key==="excel")||key==="registration"&&p.answers?.registration)continue
  const left=text.slice(Math.max(0,m.index-120),m.index).split(/[.!?;•]/).pop()
  const right=text.slice(m.index+m[0].length,m.index+m[0].length+78).split(/[.!?;•]/)[0]
  const required=/\b(?:required|must)\b/i.test(m[0])||/^\s*(?:is )?required\b/i.test(right)
  if(!required&&/\b(?:preferred|optional|a plus|nice to have|not required)\b/i.test(left.slice(-34)+" "+right.slice(0,54))||/\b(?:no|without)\s*$/i.test(left)||/^\s*(?:is )?(?:a plus|not necessary|an asset)/i.test(right))continue
  if((key==="weekend"||key==="night")&&/closed (?:on )?$|no (?:nights or )?$/i.test(left))continue
  const quote=(left.trim().split(/\s+/).slice(-7).join(" ")+" "+m[0]+" "+right.trim().split(/\s+/).slice(0,8).join(" ")).replace(/\s+([,.:])/g,"$1").trim()
  const ask=key==="trainingTravel"?"Can you travel for "+m[0].match(/\d+(?:\s*[-–]\s*\d+)?\s+(?:weeks?|days?|months?)/i)[0]+" to complete training?":question
  if(key==="mobility"){
    out.push({key,question:"Can you travel up to "+m[1]+"% of the time in your first year?",fact:"I can travel up to "+m[1]+"% of the time in the first year.",quote})
  }else if(key==="executive"){
    out.push({key,question:"Have you spent at least "+m[1]+" years as an executive assistant?",fact:"I have spent at least "+m[1]+" years as an executive assistant.",quote})
  }else out.push({key,question:ask,fact:j.program&&key==="license"?"":fact,quote})
 }
 const fixed=new Set(["fieldWork","flexHours","supportTwo","tenKey","brokerage3","customsProcess","corporateYear","driving","mobility","placement","trainingTravel","customs","computerYear","english","domestic","supportYear","weeklyHours","shelf","cashYear","spanish","trainingHours","bls","clearance","civil","diploma","license"])
 return out.sort((a,b)=>Number(b.key==="license")-Number(a.key==="license")||Number(fixed.has(b.key))-Number(fixed.has(a.key))).slice(0,3)
}
export function orderJobs(a,b){
 return (b.screen.score??b.screen.rank)-(a.screen.score??a.screen.rank)||(a.distance??Infinity)-(b.distance??Infinity)
}
export function scorePosting(j,p){
 const s=j.screen
 const price=s.raise?100:s.scenario?.delta>0?65:j.listed&&!j.estimated&&!s.unrelatedPay?12:0
 const below=s.delta!==null&&s.delta<=0||s.scenario?.delta<=0||p.floor&&j.listed&&p.unit===j.pay?.[2]&&j.pay[0]<+p.floor
 const grounded=s.experienceFit?270:s.access?({paid:95,related:90,exception:70,training:52}[s.access.kind]||0):s.entry?.kind==="paid"?42:s.entry?.kind==="transfer"?33:s.entry?16:0
 const weight=j.availability?.status==="open"?1000:j.availability?.status==="posted"?500:0
 const unresolved=(s.questions?.length||0)+s.verify.length
 return weight+grounded+(below?-160:price)+Math.max(-95,Math.min(45,s.rank/3))-Math.min(90,unresolved*9)-(j.exploreOnly?40:0)-Math.min(22,(j.distance??35)*0.5)
}
