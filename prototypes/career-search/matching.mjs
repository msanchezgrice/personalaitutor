// Match conservatively. An estimate, a range ceiling or a different pay period cannot establish an increase.
const value = x => Number.isFinite(+x) && +x > 0 ? +x : null
const degree = s => /doctor|ph\.?d/i.test(s) ? 5 : /master|mba/i.test(s)?4:/bachelor/i.test(s)?3:/associate/i.test(s)?2:/high school|ged/i.test(s)?1:0
const annual = n => '$'+n.toLocaleString('en-US',{maximumFractionDigits:2})
const norm = t => String(t||'').toLowerCase().replace(/\b(ing|ed)\b/g,'').split(/[^a-z0-9]+/).filter(x=>x.length>3&&!/^(that|have|with|from|this|their|role|experience|your|work|working|years|using|other|will|were|responsible|about|good|team|tasks|skills|including|than|more|high|school|diploma|preferred)$/.test(x)).map(x=>x.replace(/(?:ies|s|ing|ed)$/,'').slice(0,6))
export function evaluateJob(j, preferences={}){
  const {currentPay, floor, unit, years, education, office, history, limits}=preferences
  const current=value(currentPay),target=value(floor),[lo,hi,period]=j.pay||[]
  const minimum=value(lo), comparable=!!minimum && unit===period && !j.estimated && j.listed===true
  const delta=comparable&&current?Math.round((minimum-current)*100)/100:null
  const raise=delta!==null&&delta>0&&(!target||minimum>=target)
  const money=raise?annual(delta)+(period==="hour"?"/hr":"/year")+" above current pay": !current?"Add current pay to compare":!minimum||!j.listed||j.estimated?"Starting pay unconfirmed":unit!==period?"Different pay period":delta<=0?"No confirmed increase":"Below your target"
  const gaps=[],verify=[]
  const req=j.requirements||j.summary||""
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
  const evidence=new Set(norm(history)),overlap=[...new Set(norm(req+' '+j.desc?.slice(0,720)))].filter(t=>evidence.has(t))
  if(!overlap.length)verify.push("Check related work experience")
  if(!j.location?.includes(',')&&j.kind!=='Remote')verify.push("Check workplace location")
  const rank=(gaps.length?-500:0)+(raise?75:0)+(target&&comparable&&minimum>=target?12:0)+Math.min(overlap.length,8)*4-verify.length*8+(j.title.toLowerCase()===String(preferences.requested).toLowerCase()?5:0)
  return {rank,raise,money,delta,gaps,verify,match:false}
}
export async function shortlist(result, args, judge){
  const preferences={...args.criteria,requested:args.title}
  const rows=result.jobs.map(j=>({...j,screen:evaluateJob(j,preferences)}))
   .filter(j=>!j.screen.gaps.length)
   .sort((a,b)=>b.screen.rank-a.screen.rank)
  const choices=rows.filter(j=>j.screen.raise&&j.screen.verify.length===0&&j.requirements).slice(0,7)
  if(choices.length&&judge&&preferences.history) {
    const checks=await judge(choices,preferences).catch(()=>[])
    for(const [i,j] of choices.entries()){
      const check=checks.find(c=>c.index===i&&c.id===j.id)
      if (!check)continue
      if(check.fit==='missing')j.screen.gaps.push(check.reason)
      else if(check.fit==='supported'&&check.reason&&!check.unknown) {j.screen.match=true;j.screen.reason=check.reason}
      else j.screen.verify.push(check.unknown||check.reason||"Review the requirements")
    }
  }
  const filtered=rows.filter(j=>!j.screen.gaps.length).sort((a,b)=>Number(b.screen.match)-Number(a.screen.match))
  return {...result,jobs:filtered.slice(0,16),excluded:result.jobs.length-filtered.length}
}
