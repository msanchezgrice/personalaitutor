import {checkPosting,workweek} from "./requirements.mjs"
import {accessFor} from "./transfer.mjs"
import {skillsFrom,bridgeFor,roleConflict,sharedSkills} from "./reverse.mjs"
import {refinePosting,followUps,educationChecks,scorePosting,orderJobs} from "./posting.mjs"
import engine from "./web/engine.js"
import {officeMatch} from "./office-boards.mjs"
import {data,clean,locate,mergeOpenings,safeLink,titles,matchesTitle} from "./jobs.mjs"
import {routeId} from "./paths.mjs"
import {checkConditions,inRoute,physicalDuties} from "./paths.mjs"
import {attachChecks} from "./availability.mjs"
import {entryEvidence,unrelatedAmount} from "./entry.mjs"
let routeEngine
export function routeCriteria(query,prefs={}){
  const transition=query.entry===true?routeId(query.transition):""
  routeEngine??=engine(data("map"))
  const facts=routeEngine.transitionFacts(transition,prefs.answers)
  const hours=["full","part"].includes(prefs.hours)?prefs.hours:""
  return {transition,answers:facts.answers,hours,
    office:prefs.office===true||facts.answers.desk==="yes",
    history:clean([facts.history,clean(prefs.history,2100)].filter(Boolean).join(" "),2100)}
}
// Match conservatively. An estimate, a range ceiling or a different pay period cannot establish an increase.
const value = x => Number.isFinite(+x) && +x > 0 ? +x : null
const degree = s => /doctor|ph\.?d/i.test(s) ? 5 : /master|mba/i.test(s)?4:/bachelor/i.test(s)?3:/associate/i.test(s)?2:/high school|ged/i.test(s)?1:0
const annual = n => '$'+n.toLocaleString('en-US',{maximumFractionDigits:2})
const norm = t => String(t||'').toLowerCase().replace(/\b(ing|ed)\b/g,'').split(/[^a-z0-9]+/).filter(x=>x.length>3&&!/^(that|have|with|from|this|their|role|experience|your|work|working|years|using|other|will|were|responsible|about|good|team|tasks|skills|including|than|more|high|school|diploma|preferred)$/.test(x)).map(x=>x.replace(/(?:ies|s|ing|ed)$/,'').slice(0,6))
// A market reference never substitutes for user-confirmed income.
function scenario(market, period, minimum) {
  if (!market || !minimum || !["year","hour"].includes(period)) return null;
  const values=market[period];
  if (!Array.isArray(values)||values.length!==3||values.some(n=>!Number.isFinite(n)||n<=0)||
      values[0]>values[1]||values[1]>values[2]||![0,1,2].includes(market.at)) return null;
  const basis=values[market.at],delta=Math.round((minimum-basis)*100)/100;
  return {basis,period,delta,pct:Math.round(delta*1000/basis)/10,
    position:minimum>values[2]?"above-upper":delta>0?"above":"below"};
}
// Employers can publish conflicting day ranges in the same requisition.
// Ignore business hours and temporary schedules. Keep the job available for review.
function checkSchedule(job){
  const text=String(job.employerText||job.desc||"")
  const ranges=new Set()
  const pattern=/\bschedule\s*(?:is\b|:)\s*(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s*(?:[-–—]|through|to)\s*(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/gi
  const day=d=>d[0].toUpperCase()+d.slice(1).toLowerCase()
  for(const found of text.matchAll(pattern)){
    if(/\b(?:training|orientation|onboarding|temporary|holiday|alternate)\s*$/i.test(text.slice(Math.max(0,found.index-24),found.index)))continue
    ranges.add(day(found[1])+" to "+day(found[2]))
    if(ranges.size===2)return "This posting lists both "+[...ranges].join(" and ")+". Ask which schedule applies."
  }
}
export function evaluateJob(j, preferences={}){
  const {currentPay, floor, unit, years, education, office, history, limits}=preferences
  const current=value(currentPay),target=value(floor),[lo,hi,period]=j.pay||[]
  const terms=[j.title,j.desc,j.requirements].filter(Boolean).join(" ")
    .replace(/\bbenefits offered to full[- ]time and part[- ]time employees may vary by state\b/gi,"")
  // Telework eligibility after probation is independent of starting pay.
  const compensation=terms.replace(/(?:hybrid )?teleworking option for eligible positions after probation/gi,"")
  const contingent=/\b(?:after|following|once|upon)\b[^.]{0,65}\b(?:training|licens(?:ing|ure)|certification|probation)\b[^.]{0,78}(?:\$|salary|pay |earn )|\b(?:paid hourly|hourly rate)\b[^.]{0,50}\bduring training\b/i.test(compensation)
  const targetOnly=/\btarget(?:ed)? (?:annual |base )?(?:compensation|pay|salary)\b[^.]{0,55}\$/i.test(terms)
  const variable=targetOnly||contingent||j.federal&&!/^Full-time · Permanent$/i.test(j.kind||"")||/\b(part[- ]?time|seasonal(?! conditions)|temporary(?! assignments (?:across|outside the normal work location))|per diem|prn|commission[- ]?(only|based)|100% commission|independent contractor|contract (?:role|position|assignment|work)|freelance|\d+[- ]months? contract|on[- ]call only|internship)\b/i.test(terms)
  const unrelatedPay=unrelatedAmount(j.desc,lo)
  // A contract with an explicit hourly rate can meet an hourly search.
  // It never establishes an increase in take-home earnings or hours.
  const contract=["Contract","Part-time"].includes(j.availability?.commitment)
  const explicitBase=period==="hour"&&/^base pay\s*\$/i.test(j.payEvidence||"")&&
    /\bfull[- ]time\b/i.test(terms)&&/\bcommission[- ]based\b/i.test(terms)&&
    !/\b(?:part[- ]?time|contract|seasonal|temporary|commission[- ]only|draw against|internship|per diem|prn|freelance|independent contractor|100% commission)\b/i.test(terms)&&!contingent&&!targetOnly&&!j.federal
  const rateOnly=explicitBase||contract&&period==="hour"&&!!j.payEvidence&&!targetOnly&&!contingent&&
    !/\b(?:bonus only|up to(?!\s+\d+(?:\.\d+)?\s*(?:lbs?\.?|pounds?|kg)\b)|estimated pay|commission|on.target earnings)\b/i.test(terms)
  const minimum=value(lo), advertised=!unrelatedPay&&!!minimum&&(!variable||rateOnly)&&!j.estimated&&j.listed===true&&(!hi||hi>=minimum)
  const comparable=advertised && !contract && unit===period
  const estimate=(!current && advertised && !contract)?scenario(preferences.market,period,minimum):null
  const delta=comparable&&current?Math.round((minimum-current)*100)/100:null
  const raise=delta!==null&&delta>0&&(!target||minimum>=target)
  const money=contract?j.availability.commitment+" · Check weekly hours":targetOnly?"Confirm the base rate. This figure is a target.":unrelatedPay?"Check starting pay":contingent?"Confirm pay during training":variable?"Check hours and pay terms":estimate?
    (estimate.pct>0?"+" : "")+estimate.pct+"% vs market reference":raise?annual(delta)+(period==="hour"?"/hr":"/year")+" above current pay": !current?"Add current pay to compare":!minimum||!j.listed||j.estimated?"Starting pay unconfirmed":unit!==period?"Different pay period":delta<=0?"No confirmed increase":target&&hi>=target?"Starts below your target":"Below your target"
  const gaps=[],verify=[]
  checkConditions(j,preferences,gaps,verify)
  if(j.federal)verify.push("Check the federal hiring path, grade and required documents on USAJOBS.")
  if(target&&comparable&&minimum<target)verify.unshift("Starting pay is below your minimum. Check the rate before you apply.")
  const req=j.requirements||j.summary||""
  if(targetOnly)verify.push("Ask what the starting base pay would be")
  else if(variable)verify.push("Verify hours, contract length and guaranteed base pay")
  if(/\b(licen[cs]e|certification|clearance|credential)\s+(?:is\s+)?required\b/i.test(terms)) verify.push("Check required credentials")
  if(/daytime only|no nights/i.test(limits||"")&&/mandatory overnight|overnight shifts? required/i.test(terms))gaps.push("Requires overnight work")
  const minYears=Number.isFinite(j.minYears)?j.minYears:null
  const knownYears=years!==""&&years!=null&&Number.isFinite(+years)
  if(minYears>0){
    if(!knownYears) verify.push('Check '+minYears+'+ years of relevant experience')
    else if (+years<minYears) (/or equivalent|or .{0,30}degree/i.test(req)?verify:gaps).push('Lists '+minYears+'+ years. You entered '+years+'.')
  }
  const ed=degree(j.education)
  if(ed&&(!education||+education<ed)) {
    const strict=education&&!/equivalent|prefer|or related experience/i.test(req)
    ;(strict?gaps:verify).push('Check '+j.education)
  }
  const requiredText=req.replace(/\b(?:certification|license|licence|credential) (?:is )?\(?(?:preferred|optional|a plus|not required)\)?/gi,"")
  if(!req||/certifi(?:cation|ed)|\blicen[cs]e|clearance|\bcredential|\bregistered nurse|\bpermit\b/i.test(requiredText))verify.push('Check credentials in the posting')
  if(office&&physicalDuties(terms)&&!gaps.includes("Includes physical duties"))gaps.push("Includes physical duties")
  const checkingSite=(!j.availability||j.availability.status==="posted")&&
    /^https:\/\/[a-z0-9-]+\.wd\d+\.myworkdayjobs\.com\//i.test(j.url||"")
  const setting=checkingSite?"":String(j.kind||"").toLowerCase().replace(/[- ]/g,"")
  const wantsHybrid=/\bhybrid\b/i.test(limits)&&!/no hybrid|not hybrid|hybrid (?:ok|optional)|open to hybrid/i.test(limits)
  const remoteOnly=/remote only|fully remote|100% remote|must be remote|no office days/i.test(limits)
  const onSite=/inperson|onsite/.test(setting)
  const hybrid=setting.includes("hybrid")
  const remote=setting.includes("remote")
  if(remoteOnly&&!remote){
    if(hybrid||onSite)gaps.push("Requires time on site")
    else verify.push("Confirm fully remote work")
  }
  if(wantsHybrid&&!hybrid){
    if(onSite)gaps.push("Requires in-person work")
    else if(!remote||!/or remote|remote or/i.test(limits))verify.push("Check hybrid schedule")
  }
  const days=t=>String(t||'').toLowerCase().replace(/\b(one|two|three|four|five|six|seven)\b/g,w=>String(" one two three four five six seven".split(" ").indexOf(w)))
  const maximum=days(limits).match(/(?:up to|at most|no more than|max(?:imum)?(?: of)?|only)\s*(\d)\s*(?:office |in[- ]office )?days?/)
  if(maximum&&!remote){
    const attendance=days(j.desc+" "+req)
    const required=attendance.match(/(\d)\s*days?(?:\s*(?:a|per|each|\/)\s*week)?\s*(?:in (?:the )?office|on[- ]?site|in[- ]person|at (?:the )?office)/)||attendance.match(/(?:in[- ](?:the )?office|on[- ]?site|in[- ]person)\s*(?:at least )?(\d) days?/)
    if(required && +required[1]>+maximum[1])gaps.push("Too many days at the office")
    else if(!required)verify.push("Confirm days in the office")
  }
  if(/no (?:weekends|nights)|daytime|day shift/i.test(limits||"")&&/weekends required|night shift|overnight shift/i.test(req))gaps.push("Check schedule conflict")
  if(/\b(senior|principal|staff product|lead|director|executive)\b/i.test(j.title)&&!/\b(senior|principal|lead|director|executive)\b/i.test(preferences.requested||''))verify.push("Check seniority")
  // Check specialist domains even when a generic job title overlaps.
  // A missing mention prompts confirmation. It cannot establish a hard gap.
  if(/\b(?:(?:human resources|HR) business partner|HRBP)\b/i.test(j.title)&&
     !/\b(?:business partner|HRBP|generalist)\b/i.test(history||"")){
    verify.unshift("Confirm experience in HR business partnership or generalist work")
  }
  const specialty=String(j.title||"").match(/\b(HVAC|electrical|civil engineering|semiconductors?|aerospace|pediatrics?|oncology|cardiology|neonatal|intensive care|critical care|labor and delivery|operating room|surgical|radiology|dialysis|underwriting|actuarial|payroll|tax accounting|pharmaceutical|biotech|heavy civil|structural|microprocessor|nuclear|plumbing)\b/i)?.[0]
  if(specialty&&!String(history||"").toLowerCase().includes(specialty.toLowerCase().replace(/s$/,""))){
    verify.unshift("Confirm experience in "+specialty)
  }
  const evidence=new Set(norm(history)),overlap=[...new Set(norm(req+' '+j.desc?.slice(0,720)))].filter(t=>evidence.has(t))
  if(!overlap.length)verify.push("Check related work experience")
  if(!j.location?.includes(',')&&j.kind!=='Remote'&&!j.employerText)verify.push("Check workplace location")
  const signal=entryEvidence(j,history)
  const entry=signal?.kind==="transfer"&&!history?undefined:signal
  const elevated=/\b(?:vice president|VP|SVP|executive director|chief|head of)\b/i
  if(elevated.test(j.title)&&!elevated.test([history,preferences.requested].join(" "))&&!verify.includes("Check seniority"))verify.push("Check seniority")
  if(/\b(?:SAFE|NMLS|FINRA) (?:registration|registered)\b/i.test(terms))verify.unshift("Check registration and licensing eligibility")
  if(/\b(?:bilingual|fluent in|fluency in)\b/i.test(j.title)&&!/\b(?:bilingual|fluent|fluency)\b/i.test(history||""))verify.unshift("Check the language requirement")
  if(/\b(?:driver.s license|driving license|own vehicle|reliable transportation)\b/i.test(req)&&!/\b(?:driver.s license|driving license|own vehicle|reliable transportation)\b/i.test(history||""))verify.push("Check driving and transportation requirements")
  const checks=educationChecks(j)
  const hasLevel=education!==""&&education!=null&&Number.isInteger(+education)
  if(checks.diploma==="required"&&hasLevel&&+education<1)gaps.push("Requires a high school diploma or equivalent")
  else if(checks.diploma&&!(+education>=1)&&!verify.some(v=>/school/i.test(v)))verify.push("Confirm your high school diploma or equivalent")
  if(checks.degree==="required"&&hasLevel&&+education<3)gaps.push("Requires a bachelor’s degree")
  else if(checks.degree&&!(+education>=3)&&!verify.some(v=>/bachelor/i.test(v)))verify.push("Confirm the bachelor’s degree requirement")
  if(office&&/\b(?:auto glass|installation technician|delivery driver|field installer|warehouse loader)\b/i.test(j.title))gaps.push("Primarily field work")
  if(office&&/self storage|self-storage/i.test(j.title))gaps.push("Includes facility upkeep")
  if(j.program&&j.company==="Safelite")verify.unshift("Can you drive a company vehicle and work outdoors? Check the license and lifting requirements.")
  if(j.program&&j.company==="Walgreens")verify.unshift("Check state pharmacy registration rules and the hours this store offers.")
  if(j.exploreOnly&&!verify.length)verify.push("Check which of your previous duties count toward this role.")
  if(/\bSAFE Act\b|NMLS/i.test(terms)&&!verify.includes("Check registration and licensing eligibility"))verify.unshift("Check registration and licensing eligibility")
  const credential=String(j.title).match(/\b(?:LVN|LPN|RN|CNA|CDL|licensed|physician assistant|nurse practitioner|registered nurse|CPA|attorney|pharmacist)\b/i)
  if(credential&&!String(history||"").toLowerCase().includes(credential[0].toLowerCase()))
    verify.unshift("Confirm the credential for "+credential[0])
  if(contingent)verify.unshift("Confirm pay during training and after any required tests")
  const scheduleCheck=checkSchedule(j)
  if(scheduleCheck)verify.unshift(scheduleCheck)
  // Never label an invitation as a verified match. Pay conflicts sort below plausible options.
  const below=!!(current&&comparable&&minimum<=current)||!!(target&&comparable&&minimum<target)||estimate?.delta<=0
  const priority=!!entry&&!scheduleCheck&&!below&&!unrelatedPay&&!variable&&!credential&&!elevated.test(j.title)&&!verify.includes("Check the language requirement")&&!gaps.length&&!verify.some(x=>/required credentials|lists \d+\+ years/i.test(x))&&!verify.some(x=>x.startsWith("Confirm experience in"))
  const rank=(elevated.test(j.title)&&verify.includes("Check seniority")?-100:0)+(priority?(entry.kind==="paid"?36:entry.kind==="transfer"?29:19):0)-(below?35:0)+(verify.some(msg=>msg.startsWith("Confirm experience in "))?-60:0)+(gaps.length?-500:0)+(raise?75:estimate?.delta>0?25:0)+(target&&comparable&&minimum>=target?12:0)+Math.min(overlap.length,8)*4-verify.length*8+(j.title.toLowerCase()===String(preferences.requested).toLowerCase()?5:0)
  return {rank,advertised,entry,priority,scheduleCheck,unrelatedPay,raise,money,delta,gaps,verify,match:false,scenario:estimate}
}
// A voluntary stretch search can show a difference in tenure. Credentials,
// work constraints and other conflicts remain exclusions in every path.
function showTenureGap(job,reach){
  const s=job.screen
  if(!reach||!s.gaps.length||!s.gaps.every(g=>/^Lists [\d.]+\+ years\. You entered [\d.]+\.$/.test(g)))return
  s.reach=s.gaps[0]
  s.gaps=[]
  s.priority=false
  s.match=false
}
export async function shortlist(result, args, judge){
  const preferences={...args.criteria,requested:args.title}
  if(args.discovery){
    const jobs=result.jobs.filter(j=>!roleConflict(j,preferences)&&sharedSkills(j,args.discovery).length)
      .map(j=>j.availability?.status==="open"&&j.desc&&!j.employerText?{...j,employerText:j.desc}:j)
    result={...result,jobs}
  }
  let rows=result.jobs.filter(j=>inRoute(args.transition,j.title)).map(j=>{
    const row={...j,screen:evaluateJob(j,preferences)}
    showTenureGap(row,args.reach)
    return row
  })
   .filter(j=>!j.screen.gaps.length&&(args.discovery||!j.adjacent||args.transition||j.program||j.screen.entry||j.exploreOnly&&j.availability?.status==="open"))
   .sort((a,b)=>b.screen.rank-a.screen.rank)
  if(result.requireLive){
    await attachChecks(rows,!!result.refresh,undefined,undefined,args.focused?20:10)
    rows=rows.filter(j=>j.availability.status!=="closed").map(refinePosting)
    for(const j of rows){
      // A short index excerpt can miss the base rate or mistake a preference
      // for a requirement. Screen again from the actual requisition.
      const s=j.screen=evaluateJob(j,preferences)
      s.access=accessFor(j,preferences)
      s.minimumAge=/at least 18 years old required/i.test(j.employerText||"")
      s.questions=j.availability.status==="unknown"?[]:followUps(j,preferences)
      if(j.availability.status!=="open"){
        s.raise=false;s.scenario=null;s.money="Check pay with the employer"
        s.priority=false
        s.verify.unshift("Confirm the job is still open on the employer’s site.")
      }else if(j.employerText){
        // Check the actual posting before an index summary can receive a fit label.
        s.verify=s.verify.filter(v=>v!=="Check workplace location"&&v!=="Check related work experience")
        const direct=evaluateJob({...j,desc:j.employerText,requirements:j.employerText},preferences)
        s.gaps.push(...direct.gaps)
        s.verify=[...new Set([...s.verify,...direct.verify])]
        if(!direct.advertised)s.advertised=false
        if(!direct.raise&&s.raise){s.raise=false;s.money=direct.money;s.delta=null}
        if(!direct.scenario&&s.scenario){s.scenario=null;s.money=direct.money}
        if(direct.verify.includes("Ask what the starting base pay would be")){s.unrelatedPay=true;s.money=direct.money}
        if(s.verify.length)s.priority=false
        if(direct.entry)s.entry=direct.entry
      }
    }
    for(const j of rows){
      showTenureGap(j,args.reach)
      if(j.screen.verify.length||j.exploreOnly)j.screen.priority=false
    }
    rows=rows.filter(j=>!j.screen.gaps.length)
    for(const j of rows)j.screen.score=scorePosting(j,preferences)
    rows.sort(orderJobs)
  }
  if(args.discovery){
    for(const j of rows)j.bridge=bridgeFor(j,preferences,args.discovery)
    rows=rows.filter(j=>j.bridge)
    rows.sort((a,b)=>b.screen.score+b.bridge.boost-a.screen.score-a.bridge.boost)
  }
  // A missing personal wage is not a reason to skip the qualification review.
  // Keep experience-only leads separate even if their posted rate beats the benchmark.
  const floor=value(preferences.floor)
  const choices=rows.filter(j=>{
    if(j.screen.reach)return false
    if(result.requireLive&&j.availability.status!=="open")return false
    if((!j.requirements&&!j.employerText)||j.exploreOnly)return false
    if(j.screen.verify.length&&(!result.requireLive||!j.employerText))return false
    if(value(preferences.currentPay)&&!result.requireLive)return j.screen.raise
    if(floor&&(j.screen.unrelatedPay||!j.listed||j.estimated||j.pay?.[2]!==preferences.unit||!(j.pay[0]>=floor)))return false
    return !j.screen.scenario||j.screen.scenario.delta>0
  }).slice(0,result.requireLive?4:7)
  if(choices.length&&judge&&preferences.history) {
    const checks=await judge(choices,preferences).catch(()=>[])
    for(const [i,j] of choices.entries()){
      const check=checks.find(c=>c.index===i&&c.id===j.id)
      if (!check)continue
      if(check.fit==="missing")j.screen.gaps.push(check.reason)
      else if(check.fit==='supported'&&check.reason&&!check.unknown&&
        !j.screen.questions?.length&&
        !j.screen.verify.some(v=>!["Check credentials in the posting","Check related work experience"].includes(v))&&(!result.requireLive||j.availability?.status==="open"&&(!value(preferences.currentPay)||j.screen.raise))) {j.screen.experienceFit=true;j.screen.match=j.screen.raise;j.screen.reason=check.reason}
      else if(check.unknown){
        const note=clean(check.unknown,200)
        if(!j.screen.verify.includes(note))j.screen.verify.unshift(note)
        if(!j.screen.questions?.length&&note.endsWith("?")&&!/https?:|@|\b(?:age|birth|citizenship|visa|race|gender|religion|disability|contact|email|phone|social security)\b/i.test(note)){
          j.screen.questions=[{key:"detail",question:note}]
        }
      }else if(!j.screen.verify.length)j.screen.verify.push("Review the job requirements")
    }
  }
  for(const j of rows){
    if(j.screen.questions?.length||j.screen.verify.length||j.screen.reach)j.screen.priority=false
    j.screen.score=scorePosting(j,preferences)+(j.bridge?.boost||0)
  }
  const filtered=rows.filter(j=>!j.screen.gaps.length).sort(orderJobs)
  const seen=new Set()
  const diverse=result.requireLive?filtered.filter(j=>{
    const k=[j.availability.status,j.company.toLowerCase().replace(/[^a-z0-9]/g,"")].join(":")
    if(seen.has(k))return false
    seen.add(k);return true
  }):filtered
  const first=new Set(diverse)
  // A small diversity bonus only breaks close calls. A second strong posting
  // from the same employer should still beat a weaker alternative.
  for(const j of first)j.screen.score+=8
  const ranked=filtered.sort(orderJobs)
  const open=ranked.filter(j=>j.availability?.status==="open")
  const belowFloor=open.filter(j=>{const low=filterRate(j,preferences,args.focused);return low!==null&&low<+preferences.floor}).length
  const unconfirmedPay=open.filter(j=>filterRate(j,preferences,args.focused)===null).length
  // Keep a previously unread, rechecked opening visible even when 16 newer
  // candidates rank ahead of it. Every normal qualification check still applies.
  // A nearby branch with a lower rate must not hide another qualifying location.
  const eligible=args.focused?distinctOpenings(ranked.filter(j=>meetsMinimum(j,preferences,true))):ranked
  const returned=eligible.filter((j,i)=>i<16||result.rechecked?.includes(j.directoryKey))
  return {...result,...(args.focused&&floor?{belowFloor,unconfirmedPay}:{}),jobs:args.focused?returned.map(j=>({...j,workweek:workweek(j),review:checkPosting(j)})):returned,excluded:result.jobs.length-filtered.length}
}

// Only a short occupational title travels to the providers. Never send the work narrative.
export function currentOccupation(value){
  const name=clean(value,92)
  if(!name||name.length>74||name.split(" ").length>8||
     !/^[\p{L}][\p{L}\s&'’./-]+$/u.test(name)||/https?|www\.|\.com|\.org|\.net|\b(?:example|resume|phone|email|I|my)\b/i.test(name))return ""
  if(/^my work$/i.test(name))return ""
  if(/^teacher with executive background$/i.test(name))return "Teacher"
  if(/^security analyst in transition$/i.test(name))return "Information Security Analyst"
  if(/^benefits and recruiting specialist$/i.test(name))return "Benefits Specialist"
  if(/^federal hr specialist$/i.test(name))return "Human Resources Specialist"
  if(/^(?:Cashier and retail service|Retail cashier)$/i.test(name))return "Cashier"
  if(/^customer service (and administration|rep)$/i.test(name))return "Customer Service Representative"
  if(/^Warehouse worker$/i.test(name))return "Warehouse Associate"
  return name
}
const nextMiles={5:10,10:15,15:25,25:35,35:50}
// Progress messages are public posting details only. They must not include
// a profile, salary verdict, score or the employer's long description.
function unrelatedWork(j,query,history){
 const background=[query.title,history].join(" ")
 if(/self[- ]storage/i.test(j.title)&&!/self[- ]storage|facility management|property management|storage manager/i.test(background))return true
 if(/retail sales|sales associate|store associate/i.test(j.title)&&/reception|administrative|schedul|appointments|front desk/i.test(background)&&!/retail|sales|register|cashier/i.test(background))return true
 return false
}
// Enforce the same constraints before streaming, ranking and pagination.
function requestedRole(j,query) {
 if(/^(?:bank )?teller$/i.test(query.title.trim())&&!/\bteller\b/i.test(j.title))return false
 const terms=titles(query.title)
 if(!terms.some(t=>matchesTitle(t,j.title)||officeMatch(t,j)))return false
 if(/self[- ]storage|insurance sales|outside sales/i.test(j.title)&&!/storage|sales/i.test(query.title))return false
 const leadership=/\b(?:senior|sr|supervisor|manager|head|director|principal|lead|vp)\b/i
 if(leadership.test(j.title)&&!leadership.test(query.title))return false
 if(/hotel|guest service/i.test(query.title)&&!/\b(?:hotel|guest|hospitality|lodging|inn|resort|suites|marriott|hilton|room keys)\b/i.test([j.title,j.company,j.desc].join(" ")))return false
 return true
}
function insideRadius(j,radius){
 const miles=j.exactMiles??j.distance
 return Number.isFinite(miles)&&miles>=0&&miles<=radius
}
// Only the quick search compares full-time salary floors. Keep posted units
// intact for ranking, wage comparisons, application details and saved searches.
export function filterRate(j,c,focused=false){
 if(!j.screen?.advertised||j.rateNote||j.estimated||!Number.isFinite(j.pay?.[0])||j.pay[0]<=0)return null
 if(j.pay[2]===c.unit)return j.pay[0]
 if(focused&&c.unit==="hour"&&j.pay[2]==="year"&&j.payEvidence&&
    (j.availability?.fullTime===true||workweek(j)==="confirmed")&&
    !j.availability.partTime&&!j.availability.commitment)return j.pay[0]/2080
 return null
}
function meetsMinimum(j,c,focused=false){
 if(!value(c.floor))return true
 return j.availability?.status==="open"&&filterRate(j,c,focused)>=+c.floor
}
export function distinctOpenings(jobs){
 const seen=new Set()
 return jobs.filter(j=>{
   const company=String(j.company).toLowerCase().replace(/(?:,?\s+(?:inc|llc|corp|ltd)\.?)$/i,"")
   const role=String(j.title).toLowerCase().replace(/^(?:dc )?warehouse (?:worker|associate)$/,"warehouse associate")
   const key=[company,role].map(t=>t.replace(/[^a-z0-9]+/g,"")).join(":")
   if(seen.has(key))return false
   seen.add(key)
   return true
 })
}
export function earlyOpening(job,query,criteria){
 const {title,company,location,url}=job
 const miles=job.exactMiles??job.distance
 if(job.availability?.status!=="open"||!safeLink(url)||!title||!company||!location)return
 if(locate(query.location).city&&(!Number.isFinite(miles)||miles<0||miles>query.radius))return
 if(unrelatedWork(job,query,criteria.history)||!inRoute(query.transition,title)||query.focused&&!requestedRole(job,query))return
 const candidate={...job,screen:evaluateJob(job,{...criteria,requested:query.title})}
 showTenureGap(candidate,query.reach)
 if(candidate.screen.gaps.length)return
 if(job.employerText&&job.employerText!==job.desc){
   const full={...job,desc:job.employerText,requirements:job.employerText}
   const checked={...full,screen:evaluateJob(full,{...criteria,requested:query.title})}
   showTenureGap(checked,query.reach)
   if(checked.screen.gaps.length||Number(criteria.floor)>0&&!checked.screen.advertised)return
 }
 if(!meetsMinimum(candidate,criteria,query.focused))return
 return {title,company,location,url}
}
import {adjacentTitles} from "./related.mjs"
export async function compareJobs(search,args,criteria,judge,loadBenchmark){
 const {title,location,radius,page=1,entry,transition}=args
 // Each title gets its own relevance checks and retained employer recheck query.
 if(args.autoRelated===true&&args.focused===true&&!entry&&!args.compare){
   const group=[title,...adjacentTitles(title)]
   if(group.length>1){
     const market=loadBenchmark?.()
     const parts=await Promise.allSettled(group.map(t=>compareJobs(search,
       {...args,title:t,autoRelated:false},criteria,judge,loadBenchmark?()=>market:undefined)))
     const ok=parts.flatMap((part,i)=>part.status==="fulfilled"?[{...part.value,title:group[i]}]:[])
     if(!ok.length)throw parts[0].reason
     const rows=ok.flatMap(r=>r.jobs.map(j=>({...j,query:j.query||{title:r.title,location,radius,page,entry:false,transition:""}})))
     const priority=j=>Number(j.availability?.status==="open")*4+Number(j.workweek==="confirmed")*2+Number(!!j.review)
     const jobs=distinctOpenings(mergeOpenings(rows.sort((a,b)=>priority(b)-priority(a))))
     const unique=key=>[...new Set(ok.flatMap(r=>r[key]||[]))]
     return {...ok[0],jobs,searchedTitles:ok.map(r=>r.title),queries:unique("queries"),sources:unique("sources"),
       partial:ok.length<group.length||ok.some(r=>r.partial),more:ok.some(r=>r.more),
       national:ok.length===group.length&&ok.every(r=>r.national==="available")?"available":
         ok.some(r=>r.national==="available")?"partial":ok[0].national,
       // Exclusions overlap. Report only the requested title's counts.
       belowFloor:parts[0].value?.belowFloor||0,unconfirmedPay:parts[0].value?.unconfirmedPay||0}
   }
 }
 const first=page===1&&entry===true&&args.compare===true
 const query={title,location,radius,page,entry,transition}
 const refresh=args.refresh===true
 const meetsTarget=j=>meetsMinimum(j,criteria,args.focused)
 if(!first){
   const raw=await search(query,refresh)
   if(loadBenchmark)criteria={...criteria,market:await loadBenchmark()}
   const local=!!locate(location).city
   const candidates=raw.jobs.filter(j=>!unrelatedWork(j,query,criteria.history)&&(!local||insideRadius(j,radius))&&
     (!args.focused||requestedRole(j,query)))
   const result=await shortlist({...raw,jobs:candidates},{...query,criteria,reach:args.reach===true,focused:args.focused},judge)
   const jobs=result.jobs.filter(meetsTarget)
   return {...result,jobs:args.focused||raw.requireLive?distinctOpenings(jobs):jobs}
 }
 const same=args.related===false?'':currentOccupation(args.currentTitle)
 const key=t=>t.toLowerCase().replace(/[^a-z0-9]/g,"")
 const currentTitle=same&&key(title)!==key(same)?same:""
 const hasCity=!!locate(location).city
 const wider=!args.strictRadius&&hasCity&&nextMiles[radius]||null
 const tracks=[{...query,radius:wider||radius}]
 if(currentTitle)tracks.push({...tracks[0],title:currentTitle,transition:"",entry:false})
 const labels=args.reverse===true?(criteria.savedSkills??skillsFrom(criteria.history)):[]
 if(labels.length)tracks.push({...tracks[0],title:"By skills",transition:"",entry:false,discovery:labels})
 // Search concurrently. Reconsider explicit entry routes that a title-only
 // search would discard. Preserve the original query for the opening recheck.
 // Title checks can run as each feed returns. Only the skills comparison
 // needs other feeds to recover roles outside the selected transition.
 const pending=tracks.map(q=>Promise.resolve().then(()=>search(q,refresh)))
 const all=Promise.allSettled(pending)
 if(loadBenchmark)criteria={...criteria,market:await loadBenchmark()}
 const parts=await Promise.allSettled(tracks.map(async (q,n)=>{
   const raw=await pending[n]
   const extra=q.discovery?(await all).flatMap((r,i)=>i===n||!r.value?[]:r.value.jobs.filter(j=>
      !inRoute(tracks[i].transition,j.title)&&accessFor(j,criteria)&&sharedSkills(j,labels).length
   ).map(j=>({...j,query:tracks[i]}))):[]
   const prefs=q.discovery?{...criteria,transition:""}:n?{...criteria,transition:"",answers:{}}:criteria
   // A cached response is shared across profiles. Never attach personal scores to it.
   const allowed=(extra.length?mergeOpenings([...raw.jobs,...extra]):raw.jobs).filter(j=>{
     const miles=j.exactMiles??j.distance
     if(unrelatedWork(j,query,criteria.history))return false
     if(labels.length&&/\b(?:clinic director|aviation insurance|clinical director)\b/i.test(j.title)&&!/(?:clinic director|aviation|clinical director|clinical management)/i.test(criteria.history))return false
     return !hasCity||Number.isFinite(miles)&&miles>=0&&miles<=q.radius
   })
   const pool=labels.length?allowed.map(j=>j.desc&&j.availability?.status==="open"&&(j.board||j.source==="Employer careers")?refinePosting({...j,employerText:j.desc}):j):allowed
   const result=await shortlist({...raw,jobs:pool},{...q,criteria:prefs},judge)
   const items=result.jobs.filter(meetsTarget).map(j=>({...j,query:j.query||q,track:q.discovery?"skills":n?"current":"move",outside:!!wider&&(j.exactMiles??j.distance)>radius}))
   const near=items.filter(j=>!j.outside)
   const enough=near.filter(j=>j.availability?.status==="open"&&(!criteria.currentPay||j.screen.raise)).length>=3
   const farther=enough?[]:items.filter(j=>j.outside&&["posted","open"].includes(j.availability?.status))
   if(!near.length&&!farther.length)farther.push(...items.filter(j=>j.outside&&j.availability?.status==="unknown").slice(0,4))
   return {...result,jobs:[...near,...farther]}
 }))
 const ok=parts.flatMap(x=>x.status==="fulfilled"?[x.value]:[])
 if(!ok.length)throw parts[0].reason
 const rows=ok.flatMap(r=>r.jobs)
 const jobs=distinctOpenings(mergeOpenings(rows))
 if(labels.length)for(const j of jobs){
   // Preserve each original recheck query and saved id when tabs overlap.
   const bridge=bridgeFor(j,criteria,labels)
   if(bridge)j.bridge=bridge
 }
 const indexed=parts.slice(0,currentTitle?2:1).flatMap(v=>v.value?[v.value]:[])
 const reverse=labels.length?{skills:labels,partial:!!parts.at(-1).value?.partial||!parts.at(-1).value}:undefined
 const hasBoth=ok.length===tracks.length
 const national=indexed.length===(currentTitle?2:1)&&indexed.every(o=>o.national==="available"||o.sources?.includes("Hirebase"))?"available":
  ok.some(o=>o.national==="available"||o.sources?.includes("Hirebase"))?"partial":
  ok.some(o=>o.national==="limited")?"limited":"unavailable"
 const rechecked=ok.flatMap(o=>o.rechecked||[])
 return {jobs,reverse,currentTitle,...(rechecked.length?{rechecked}:{}),place:ok[0].place||location,queries:[...new Set(ok.flatMap(r=>r.queries||[]))],
   sources:[...new Set(ok.flatMap(r=>r.sources||[]))],national,expandedRadius:jobs.some(j=>j.outside)?wider:null,
   partial:!hasBoth||ok.some(o=>o.partial),more:false,
   failedTrack:hasBoth?"":parts[0].status==="rejected"?"move":currentTitle&&parts[1].status==="rejected"?"current":"skills"}
}
