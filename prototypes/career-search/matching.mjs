import {entryEvidence,unrelatedAmount} from "./entry.mjs"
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
export function evaluateJob(j, preferences={}){
  const {currentPay, floor, unit, years, education, office, history, limits}=preferences
  const current=value(currentPay),target=value(floor),[lo,hi,period]=j.pay||[]
  const terms=[j.title,j.desc,j.requirements].filter(Boolean).join(" ")
  const contingent=/\b(?:after|following|once|upon)\b[^.]{0,65}\b(?:training|licens(?:ing|ure)|certification|probation)\b[^.]{0,78}(?:\$|salary|pay |earn )|\b(?:paid hourly|hourly rate)\b[^.]{0,50}\bduring training\b/i.test(terms)
  const variable=contingent||/\b(part[- ]?time|seasonal|temporary|per diem|prn|commission[- ]?(only|based)|100% commission|independent contractor|contract (?:role|position|assignment|work)|freelance|\d+[- ]months? contract|on[- ]call only|internship)\b/i.test(terms)
  const unrelatedPay=unrelatedAmount(j.desc,lo)
  const minimum=value(lo), advertised=!unrelatedPay&&!!minimum&&!variable&&!j.estimated&&j.listed===true&&(!hi||hi>=minimum)
  const comparable=advertised && unit===period
  const estimate=(!current && advertised)?scenario(preferences.market,period,minimum):null
  const delta=comparable&&current?Math.round((minimum-current)*100)/100:null
  const raise=delta!==null&&delta>0&&(!target||minimum>=target)
  const money=unrelatedPay?"Check starting pay":contingent?"Confirm pay during training":variable?"Check hours and pay terms":estimate?
    (estimate.pct>0?"+" : "")+estimate.pct+"% vs market reference":raise?annual(delta)+(period==="hour"?"/hr":"/year")+" above current pay": !current?"Add current pay to compare":!minimum||!j.listed||j.estimated?"Starting pay unconfirmed":unit!==period?"Different pay period":delta<=0?"No confirmed increase":"Below your target"
  const gaps=[],verify=[]
  const req=j.requirements||j.summary||""
  if(variable)verify.push("Verify hours, contract length and guaranteed base pay")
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
  if(!req||/certifi(?:cation|ed)|\blicen[cs]e|clearance|\bcredential|\bregistered nurse|\bpermit\b/i.test(req))verify.push('Check credentials in the posting')
  if(office&&/\b(?:heavy lifting|manual labor|lift (?:up to )?\d+|loading trucks|forklift operator)\b/i.test(req+' '+j.title))gaps.push('Includes physical duties')
  const setting=String(j.kind||"").toLowerCase().replace(/[- ]/g,"")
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
  if(!j.location?.includes(',')&&j.kind!=='Remote')verify.push("Check workplace location")
  const signal=entryEvidence(j,history)
  const entry=signal?.kind==="transfer"&&!history?undefined:signal
  const elevated=/\b(?:vice president|VP|SVP|executive director|chief|head of)\b/i
  if(elevated.test(j.title)&&!elevated.test([history,preferences.requested].join(" "))&&!verify.includes("Check seniority"))verify.push("Check seniority")
  if(/\b(?:SAFE|NMLS|FINRA) (?:registration|registered)\b/i.test(terms))verify.unshift("Check registration and licensing eligibility")
  if(/\b(?:bilingual|fluent in|fluency in)\b/i.test(j.title)&&!/\b(?:bilingual|fluent|fluency)\b/i.test(history||""))verify.unshift("Check the language requirement")
  const credential=String(j.title).match(/\b(?:LVN|LPN|RN|CNA|CDL|licensed|physician assistant|nurse practitioner|registered nurse|CPA|attorney|pharmacist)\b/i)
  if(credential&&!String(history||"").toLowerCase().includes(credential[0].toLowerCase()))
    verify.unshift("Confirm the credential for "+credential[0])
  if(contingent)verify.unshift("Confirm pay during training and after any required tests")
  // Never label an invitation as a verified match. Pay conflicts sort below plausible options.
  const below=!!(current&&comparable&&minimum<=current)||!!(target&&comparable&&minimum<target)||estimate?.delta<=0
  const priority=!!entry&&!below&&!unrelatedPay&&!variable&&!credential&&!elevated.test(j.title)&&!verify.includes("Check the language requirement")&&!gaps.length&&!verify.some(x=>/required credentials|lists \d+\+ years/i.test(x))&&!verify.some(x=>x.startsWith("Confirm experience in"))
  const rank=(elevated.test(j.title)&&verify.includes("Check seniority")?-100:0)+(priority?(entry.kind==="paid"?36:entry.kind==="transfer"?29:19):0)-(below?35:0)+(verify.some(msg=>msg.startsWith("Confirm experience in "))?-60:0)+(gaps.length?-500:0)+(raise?75:estimate?.delta>0?25:0)+(target&&comparable&&minimum>=target?12:0)+Math.min(overlap.length,8)*4-verify.length*8+(j.title.toLowerCase()===String(preferences.requested).toLowerCase()?5:0)
  return {rank,entry,priority,unrelatedPay,raise,money,delta,gaps,verify,match:false,scenario:estimate}
}
export async function shortlist(result, args, judge){
  const preferences={...args.criteria,requested:args.title}
  const rows=result.jobs.map(j=>({...j,screen:evaluateJob(j,preferences)}))
   .filter(j=>!j.screen.gaps.length&&(!j.adjacent||j.screen.entry))
   .sort((a,b)=>b.screen.rank-a.screen.rank)
  // A missing personal wage is not a reason to skip the qualification review.
  // Keep experience-only leads separate even if their posted rate beats the benchmark.
  const floor=value(preferences.floor)
  const choices=rows.filter(j=>{
    if(j.screen.verify.length||!j.requirements)return false
    if(value(preferences.currentPay))return j.screen.raise
    if(floor&&(j.screen.unrelatedPay||!j.listed||j.estimated||j.pay?.[2]!==preferences.unit||!(j.pay[0]>=floor)))return false
    return !j.screen.scenario||j.screen.scenario.delta>0
  }).slice(0,7)
  if(choices.length&&judge&&preferences.history) {
    const checks=await judge(choices,preferences).catch(()=>[])
    for(const [i,j] of choices.entries()){
      const check=checks.find(c=>c.index===i&&c.id===j.id)
      if (!check)continue
      if(check.fit==='missing')j.screen.gaps.push(check.reason)
      else if(check.fit==='supported'&&check.reason&&!check.unknown) {j.screen.experienceFit=true;j.screen.match=j.screen.raise;j.screen.reason=check.reason}
      else j.screen.verify.push(check.unknown||check.reason||"Review the requirements")
    }
  }
  const filtered=rows.filter(j=>!j.screen.gaps.length).sort((a,b)=>Number(!!b.screen.experienceFit)-Number(!!a.screen.experienceFit))
  return {...result,jobs:filtered.slice(0,16),excluded:result.jobs.length-filtered.length}
}
