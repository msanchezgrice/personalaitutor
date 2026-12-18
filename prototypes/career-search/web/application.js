const foot = () =>
  '<footer class="foot spread wrap"><span><a href="/application-examples">Application examples</a> · <a href="/workspace">Training</a> · <a href="/map">AI career map</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></span><div class="actions">' +
  (account
    ? aLink("Sign out", "signout", "lock", "quiet")
    : aLink("Sign in", "signin", "lock", "quiet")) +
  (historyRows.length
    ? aLink("Saved drafts", "library", "file", "quiet")
    : "") +
  aLink("Start a new search", "reset", "again", "quiet") +
  '</div></footer><details class="credits"><summary>Job and career data</summary>Listings from Hirebase and JobsPipe via Treg and selected employers via Greenhouse, Lever, Ashby, SmartRecruiters and employer career sites. Public federal openings come from <a href="https://www.usajobs.gov/" target="_blank" rel="noreferrer">USAJOBS</a>. This independent service is unaffiliated with the U.S. Office of Personnel Management. Approximate city and postal coordinates from <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> under CC BY 4.0. ' +
  esc(DB.credits) +
  "</details>";
const cleanLines = (t) =>
  t
    .split(/\n/)
    .map((t) => t.trim())
    .filter(Boolean);
const current = () => s.job;
const record = () => historyRows.find((d) => d.job.id === s.job?.id);
const signed = () => expiry && expiry > Date.now();
const buttonRow = (t) => '<div class="actions">' + t + "</div>";
const msg = '<p class="warn" id="error" role="alert"></p>';
const container = (t, cl = "") =>
  '<div class="paper ' + cl + '">' + t + "</div>";
const journey = (back, k, h, p, b, wide = true) =>
  shell(back, title(esc(k), esc(h), esc(p)) + b + msg, wide);
const amount = (n) =>
  "$" + Number(n).toLocaleString("en-US", {
    minimumFractionDigits: Math.round(Number(n) * 100) % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
function salary(j) {
  if(j.screen?.unrelatedPay||j.estimated || (j.source==="Hirebase" && !j.listed))return "Pay unconfirmed";
  const [a, b, u] = j.pay;
  if (!a && !b) return "Pay unlisted";
  return (
    (!a
      ? "Up to " + amount(b)
      : !b
        ? "From " + amount(a)
        : amount(a) + (a === b ? "" : "–" + amount(b))) +
    (u === "year" ? "/yr" : "/hr")
  );
}
function rating(j) {
  const [min, max, u] = j.pay;
  if(s.quick&&j.screen?.money==="Add current pay to compare")return ["",""];
  if(j.screen)return [j.screen.money,j.screen.raise?"good6":"check6"];
  if (!s.floor) return ["", ""];
  if (!min && !max) return ["Check pay", "check6"];
  if (u !== s.unit) return ["Check pay period", "check6"];
  if (j.company === "Weee!" && max >= +s.floor)
    return ["Ask about local rate", "check6"];
  if (min && min >= +s.floor) return ["Meets target", "good6"];
  if (max && max < +s.floor) return ["Below target", "check6"];
  return ["Confirm starting pay", "check6"];
}
function paybar(j) {
  const [t, cl] = rating(j);
  return (
    '<div class="money"><strong>' +
    salary(j) +
    "</strong>" +
    (t ? '<span class="' + cl + '">' + esc(t) + "</span>" : "") +
    "</div>"
  );
}
const place = (j) =>
  esc(j.location) +
  (j.distance === null
    ? ""
    : " · " + (j.distance ? "~" + j.distance + " mi" : "nearby"));
const employer = (j, label = "View employer", cl = "out", apply = false) =>
  j.pasted&&!j.url ? "" : '<a class="' +
  cl +
  '" href="' +
  esc(j.url) +
  (apply && j.source === "Greenhouse" ? "#application-form" : "") +
  '" ' +
  (apply ? 'data-application="true"' : "") +
  ' rel="noopener noreferrer" target="_blank">' +
  (j.pasted?"Open your link · "+esc(new URL(j.url).hostname):label) +
  " ↗</a>";
const jobFields = () =>
  '<div class="search7">' +
  fieldLine("Job title", "query", "Example: office manager") +
  fieldLine("City, state or ZIP", "region", "Anywhere in the US") +
  selectLine(
    "Radius",
    "range",
    [5, 10, 15, 25, 35, 50, 100].map((n) => [n, n + " mi"]),
  ) +
  btn("Search", "search", "primary", "search") +
  "</div>";
function employerDirectory(id){
  const choices={
    bank:[
      ["Citizens","Teller","Compare branch schedules and the cash experience each branch asks for.","https://jobs.citizensbank.com/"],
      ["Bank of America","Relationship banker","Check what’s required for sales, Saturday shifts and travel between branches.","https://careers.bankofamerica.com/"]
    ],
    claims:[
      ["Aflac","Claims specialist trainee","Check the residency rules for the location listed, even for remote work.","https://careers.aflac.com/"],
      ["Progressive","Claims adjuster trainee","Look for training pay and whether you need an adjuster license on day one.","https://careers.progressive.com/"]
    ],
    logistics:[
      ["DSV","Logistics coordinator","Check whether the work is at a desk and which scheduling tools the team uses.","https://jobs.dsv.com/"],
      ["Expeditors","Import or export agent","Look for shipment tracking and customer updates. Ask about evening shifts.","https://www.expeditors.com/careers"]
    ],
    health:[
      ["BioLife","Entry level phlebotomist","Check training, shifts and state certification requirements before applying.","https://jobs.biolifeplasma.com/"],
      ["DaVita","Patient care technician","Ask when training starts, what it pays and when certification is due.","https://careers.davita.com/patient-care-technician"]
    ]
  }
  if(!Object.hasOwn(choices,id))return ""
  return '<section class="employerGuide"><h2>More places to look</h2><p>Check for local openings on these employers’ career sites.</p>'+choices[id].map(([name,role,tip,url])=>'<div><b>'+name+'</b><a href="'+url+'" target="_blank" rel="noreferrer">'+role+' ↗</a><p>'+tip+'</p></div>').join("")+'</section>'
}
function trainingGuides(q){
  if(/educator|director|senior|manager|lead |registered nurse|physician|engineer|specialist nurse/i.test(q))return "";
  const resources=[
    [/cashier|customer|reception|retail|pharm|medical|patient|health|nurs|clinical|claims/i,"Walgreens","Pharmacy technician apprenticeship","Earn while you train. Check your state’s registration rules and the hours at each store.","https://jobs.walgreens.com/en/pharmtechlicense"],
    [/maintenance|construction|installer|technician trainee|auto|apprentice|fleet|repair|mechanic/i,"Safelite","Auto glass technician training","Look for trainee roles. Check the starting rate, driving requirements and outdoor work before applying.","https://careers.safelite.com/"],
    [/medical|phlebotom|patient|nurs|clinical|EMT|health|caregiver/i,"DaVita","Patient care technician","Explore dialysis care. Ask the clinic about training pay, shifts and certification deadlines.","https://careers.davita.com/patient-care-technician"]
  ].filter(([pattern])=>pattern.test(q));
  return resources.length?'<section class="employerGuide"><h2>Learn on the job</h2><p>These are employer programs. Check for a local opening before making plans.</p>'+resources.map(([,name,role,tip,url])=>'<div><b>'+name+'</b><a rel="noreferrer" target="_blank" href="'+url+'">'+role+' ↗</a><p>'+tip+'</p></div>').join("")+'</section>':"";
}
function federalNote(j){
 if(!j.federal)return ""
 // The agency publishes a calendar date. Browser time zones must not move it.
 const day=typeof j.ends==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(j.ends)?new Date(j.ends+"T00:00:00Z"):null
 const label=day&&Number.isFinite(day.valueOf())&&day.toISOString().slice(0,10)===j.ends
   ?"Apply by "+day.toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"})
   :"Check the closing date"
 return '<p class="confirmMatch"><b>USAJOBS · '+esc(label)+'</b><br>Check who can apply, the grade and the required documents. The agency may close this posting early.</p>'
}
function availabilityLabel(j){
  const a=j.availability;
  if(!a||a.status==="unknown")return "Status unconfirmed";
  const day=new Date(a.at).toLocaleDateString("en-US",{month:"short",day:"numeric"});
  return esc((a.status==="posted"?"Posted by employer":a.method==="Employer is accepting applications"?"Accepting applications":/application/i.test(a.method)?"Application link found":"Active on employer board")+" · "+day);
}
// These are preparation tasks. Completing one never changes a qualification,
// the match score, or the facts sent to the application writer.
const nextActions={
  supportTwo:["Customer service experience","Add up the months you answered customer questions, handled orders or resolved returns. Ask which duties the employer counts."],
  tenKey:["Numeric data entry","Try entering 10 sample shipment numbers twice with a numeric keypad. Compare the columns, then fix any mismatches."],
  brokerage3:["Customs brokerage","Check the dates you handled customs paperwork professionally. Ask which duties count. A short course won’t replace three years of required experience."],
  customsProcess:["Customs documentation","Compare a sample packing list with a commercial invoice. Note any missing item details and what you’d ask a broker before release."],
  corporateYear:["Corporate office experience","List when you supported a reception desk, office or hospitality team. Check whether the employer accepts another setting."],
  customs:["Shipping documents","Look at a sample commercial invoice and packing list. Check that the item, quantity and destination agree. Ask which customs documents you would handle in week one."],
  computerYear:["Computer experience","Count the months you used a computer at work or school. Add one example of a spreadsheet, order log or scheduling system you used."],
  english:["Working in English","Practice describing a late shipment or a customer request in a short call, then write a two-sentence update with the next step."],
  supportYear:["Office experience","Count internships and jobs where you supported executives and helped run an office. Write down the dates and one responsibility from each."],
  weeklyHours:["Weekly schedule","Compare the average hours to your availability. Ask which shifts change each week and how much notice you get."],
  shelf:["Stocking duties","Ask how much of the shift involves stocking shelves, how often you lift and what equipment is provided."],
  cashYear:["Cash handling","Add up the months you took payments or balanced a till. Include part-time roles and check how the employer counts them."],
  spanish:["Customer conversations","Check whether the role involves speaking, writing or both. Ask what the language assessment covers."],
  trainingHours:["Required training","Ask for the dates, location, daily hours and pay during training. Compare them with your availability."],
  fieldWork:["Work setting","Compare the lifting and outdoor work with what you want from a new job. Ask about tools, team support and the work site."],
  flexHours:["Variable hours","Ask how often finishing times change and whether the employer posts the schedule in advance."],
  license:["Driving requirements","Check the license class and whether a company vehicle is provided. Never include your license number in a cover letter."],
  driving:["Driving history","Check your license expiration and the date you started driving. If you’re short of a year, ask whether it counts at the start date."],
  mobility:["Travel","Compare a month with two weeks away against your schedule. Ask who arranges travel and pays expenses."],
  placement:["Relocation","List where you could move. Ask how placements are assigned and whether relocation costs are covered."],
  trainingTravel:["Time away","Ask for the exact dates, location, paid hours, hotel and travel reimbursement before committing."],
  travel:["Travel","Ask about overnight trips, travel expenses and how often you’d need to leave home."],
  diploma:["Diploma or GED","Find your diploma or request a transcript from your school. If you haven’t finished, ask which alternatives count."],
  degree:["Degree","Check whether your coursework and years of related work can substitute. Ask how the employer counts each year."],
  registration:["Bank registration","Ask if the branch sponsors NMLS registration after hire. Check the deadline and fees before starting paperwork."],
  claims:["Claims experience","Find a case you took from the first call to resolution. Ask whether that counts toward claims intake or if you need a trainee role."],
  banking:["Bank operations","List any deposits, balancing or payment disputes you handled. Ask whether retail transactions count for this branch."],
  lending:["Lending","Ask whether you need to have processed loan applications or if explaining account options counts."],
  transactions:["Payment history","Count the months you handled payments. Write down one example of reconciling a till, refund or discrepancy."],
  payments:["Handling cash","Write down which payments you handled, how often and how you balanced your register."],
  referrals:["Customer referrals","Recall a time you asked what someone needed before suggesting a product. Explain why it was a good fit."],
  domestic:["Domestic shipments","Count the months you booked pickups or coordinated carriers on US routes. Ask whether warehouse dispatch work counts."],
  imports:["Import operations","Separate domestic shipping from work on international shipments. Ask whether the team trains new hires on import documents."],
  logistics:["Logistics","Write down a shipment you tracked, who you coordinated with and what you did when timing changed."],
  excel:["Excel","Make a small practice sheet with dates, statuses and owners. Sort by date and filter for overdue items. Keep it as a sample."],
  office:["Microsoft Office","Create a one-page handoff in Word, a tracker in Excel and a short email update. Label them as practice."],
  tools:["Help desk tools","Use a sample ticket to show how you would log an issue, assign it and record the outcome."],
  bls:["BLS certification","Check your card’s expiration. Ask which course the employer accepts and if they cover the fee before signing up."],
  phlebotomy:["Clinical training","Ask whether the employer provides supervised training and what certification is needed before the first shift."],
  portfolio:["Portfolio","Pick one project you can share. Show the original brief, your decisions and the finished work. Remove confidential details."],
  figma:["Figma","Build a sample screen with reusable components. Label it as an independent project if you haven’t used Figma at work."],
  clearance:["Clearance","Ask if an active clearance is required on day one or if sponsorship is possible. Keep sensitive information private."],
  civil:["Civil service","Check the posting for the exact exam or list number. Confirm your status with the hiring office before applying."],
  executive:["Executive support","List who you supported, dates and responsibilities. Count only time spent directly supporting executives."],
  weekend:["Weekend hours","Check your calendar against the posted shifts. Ask how frequently you’d rotate onto weekends."],
  night:["Night shifts","Check transport for the earliest start and latest finish. Ask whether the schedule rotates."],
  onsite:["Commute","Check the commute to the specific work site at shift time. Ask how many days on site are required."],
  directory:["Directory services","List accounts or permissions you’ve managed at work. Ask if the employer accepts experience in another directory system."]
}
function gapGuide(j){
 if(!j||!["open","posted"].includes(j.availability?.status))return ""
 const outstanding=(j.screen?.questions||[]).filter(q=>!["save","yes"].includes(j.replies?.[q.key]?.choice))
 const pending=outstanding.sort((a,b)=>Number(j.replies?.[b.key]?.choice==="no")-Number(j.replies?.[a.key]?.choice==="no"))
 const steps=pending.map(q=>[q.key,...(nextActions[q.key]||["Check the requirement",q.question+" Find a dated example or ask which alternatives count."])])
 const skill=j.bridge?.skills?.[0]

 if(j.screen?.scheduleCheck)steps.unshift(["checkDays","Confirm the workweek","Ask the hiring team, “Which days and hours would I normally work, and would my schedule rotate?”"])
 if(!steps.length&&j.screen?.verify?.length)steps.push(["verify","Confirm with the interviewer",j.screen.verify[0].replace(/[.?!]+$/,"")+". Ask which requirements must be met on day one."])
 if(j.screen?.access&&["paid","training"].includes(j.screen.access.kind)||j.program)steps.push(["course","Training terms","Ask "+j.company+" when training starts, what you earn during it and whether any fees must be repaid if you leave."])
 if(!j.screen?.advertised)steps.push(["pay","Starting pay","Ask for the guaranteed starting rate and weekly hours, excluding bonuses and commission."])
 steps.push(["proof","Prepare an example",skill?"Pick a time you used "+skill.toLowerCase()+". Write down the problem, your part and how things turned out.":"Pick a duty from the "+j.title+" posting. Write down when you last did it and what changed because of your work."])
 if(j.screen?.reach)steps.unshift(["tenure","Discuss related experience",j.screen.reach+" Identify the closest work you have done and ask which responsibilities count."])
 const active=steps.slice(0,4),progress=s.gapProgress?.[j.id]||[]
 const action=([key,title,text])=>{
   const related=key==="detail"?[]:(s.result?.jobs||[]).filter(o=>o.id!==j.id&&!o.outside&&o.availability?.status==="open"&&o.screen?.questions?.some(q=>q.key===key))
   const other=[...new Set(related.map(o=>o.company))].slice(0,2)
   return '<button type="button" class="prepItem" aria-pressed="'+progress.includes(key)+'" data-do="prepDone:'+esc(j.id)+':'+key+'"><span aria-hidden="true"></span><span><b>'+esc(title)+'</b>'+esc(text)+
     (other.length?'<small>Also worth checking at '+esc(other.join(" and "))+'</small>':"")+'</span></button>'
 }
 return '<details class="gapGuide"><summary>Bridge the gap</summary><div class="prepBody"><strong>'+esc(j.company)+' · '+esc(j.title)+'</strong><p>While you wait for a reply, work through the parts of this posting you want to discuss. Check off each one as you go.</p>'+
   active.map(action).join("")+'<small>Saved for this tab. Confirm training costs and dates with the employer.</small></div></details>'
}


function entryNote(j){
  const access=j.screen?.access
  if(access)return '<div class="entryNote accessNote"><b>'+esc(access.label)+'</b><p>'+esc(access.quote)+'</p><small>From '+esc(j.company)+'’s posting. Check the other requirements below.</small></div>'
  const entry=j.screen?.entry;
  if(!entry)return "";
  const text={paid:"Check the training rate, schedule and any conditions.",training:"Ask whether training is paid.",beginner:"Check which experience the employer waives.",transfer:"Check the minimum experience and other requirements."};
  return '<div class="entryNote"><b>'+esc(entry.label)+'</b><p>'+esc(entry.evidence.split(/\s+(?=Base pay:|Starting pay:|Salary range:|Compensation and benefits)/i)[0].replace(/^Qualifications:?\s+/i,"").replace(/\s+(?=Previous [a-z]+,|Knowledge of |NMLS registration|Strong listening)/g,". ").replace(/\.\./g,"."))+'</p><small>'+esc(text[entry.kind])+'</small></div>';
}
function confirmedDetails(j){
  return (j?.screen?.questions||[]).flatMap(q=>{
    const a=j.replies?.[q.key]
    if(q.key==="detail")return a?.choice==="save"&&a.text?[a.text]:[]
    return a?.choice==="yes"&&q.fact?[q.fact]:[]
  })
}
function followScore(j){
  const answers=Object.values(j.replies||{})
  if(answers.some(a=>a.choice==="no"))return -600
  return confirmedDetails(j).length*18
}
function questionPanel(j){
  const qs=j.screen?.questions
  if(!qs?.length||!["open","posted"].includes(j.availability?.status))return ""
  const next=followScore(j)<0?null:qs.find(q=>!j.replies?.[q.key]), count=qs.length
  const done=confirmedDetails(j).length
  const undo='<button class="reviseCheck" type="button" data-do="redoCheck:'+j.id+'">Edit answers</button>'
  const status=followScore(j)<0?"You flagged a possible mismatch. Check the requirement before applying.":done?"Your answers will be included when you check your fit.":"You can check this with the employer later."
  if(!next)return '<div class="quickCheck complete" tabindex="-1" role="status"><b>'+status+'</b>'+undo+'</div>'
  const button=(v,t)=>'<button type="button" data-do="detailCheck:'+j.id+':'+next.key+':'+v+'">'+t+'</button>'
  const input=next.key==="detail"
  const number=qs.indexOf(next)+1
  return '<div class="quickCheck" tabindex="-1"><div class="askTop">Check your fit'+(count>1?" · "+number+" of "+count:"")+'</div><b>'+esc(next.question)+'</b>'+(next.key==='weeklyHours'&&j.screen.minimumAge?'<small>The employer also requires applicants to be 18 or older.</small>':'')+
    (next.key==="registration"?'<small>Some banks handle registration after hiring. Check the timing in the posting.</small>':"")+
    (next.quote?'<details><summary>Why we ask</summary><p>'+esc(next.quote)+'</p></details>':"")+
    (input?'<input type="text" aria-label="Your answer for this opening" maxlength="220" placeholder="A short answer is enough">':"")+
    '<div class="quickChoices">'+(input?button("save","Use answer"):button("yes","Yes")+button("no","No"))+button("skip","Not sure")+'</div>'+
    (number>1?undo:'<small>Optional · Helps us check this job against your experience.</small>')+'</div>'
}
function proofNote(j){
 if(!j.payEvidence)return ""
 return '<details class="sourcePay"><summary>Pay from the employer</summary><p>'+esc(j.payEvidence)+'</p></details>'
}

function openingCounts(active,matches){
  if(!active)return "No confirmed application links"
  const verify=active-matches
  return [
    active+(active===1?" application link found":" application links found"),
    matches&&matches+(matches===1?" experience match":" experience matches"),
    verify&&verify+(verify===1?" needs review":" need review")
  ].filter(Boolean).join(" · ")
}
function vacancy(j) {
  const saved = historyRows.some((d) => d.job.id === j.id);
  const snip = j.summary
    .slice(0, 178)
    .replace(/\s+\S*$/, "")
    .trim();
  return (
    '<article class="paper vacancy" data-vacancy="' + esc(j.id) + '" data-source="' +
    esc(j.source) +
    '"><div class="jobOverview"><div class="spread wrap"><div class="over">' +
    esc(j.company) +
    '</div><div class="checked7">' +
    availabilityLabel(j) +
    "</div></div><h2>" +
    esc(j.title) +
    '</h2><div class="jobmeta">' +
    place(j) +
    (j.shift ? " · " + esc(j.shift) : j.kind ? " · " + esc(j.kind) : "") +
    "</div>" +
    federalNote(j)+(j.rateNote?'<p class="confirmMatch">'+esc(j.rateNote)+'</p>':paybar(j)) + proofNote(j) + skillNote(j) + entryNote(j) +
    (j.screen?.reach?'<p class="confirmMatch"><b>Experience gap</b> '+esc(j.screen.reach)+' Ask whether equivalent work counts.</p>':"")+
    (j.screen?.scheduleCheck?'<p class="confirmMatch">'+esc(j.screen.scheduleCheck)+' Ask the employer, “Which days and hours would I normally work?”</p>':j.screen?.experienceFit?'<div class="whyMatch"><b>'+(j.screen.match?"Relevant experience · Higher starting pay":"Relevant experience · Check pay")+'</b><p>'+esc(j.screen.reason)+'</p></div>':(!j.screen?.questions?.length||j.availability?.status==="unknown")&&j.screen?.verify?.length?'<p class="confirmMatch">'+esc(j.screen.verify[0])+'</p>':"")+
    '</div><div class="jobNext">' + questionPanel(j) +
    (j.screen?.access||j.screen?.entry||j.screen?.questions?.length&&j.availability?.status!=="unknown"?"":"<p>"+esc(j.summary.length>178?snip+"…":j.summary)+"</p>")+
    '<div class="bottom6">' +
    buttonRow(
      (j.availability?.status==="open"
          ?btn("Check my fit", "job:" + j.id, "secondary") + employer(j, "Posting")
          :employer(j,"Check posting")+btn("Review fit", "job:" + j.id,"secondary")) +
        (saved ? aLink("Saved draft", "saved:" + j.id) : ""),
    ) +
    "</div>"+progressButtons(j)+"</div></article>"
  );
}
function firstTrack(r){
  const near=r.jobs.filter(j=>!j.outside)
  if(r.reverse&&(near.some(j=>j.bridge&&j.availability?.status==="open")||Number(s.floor)>0&&!near.some(j=>j.availability?.status==="open")))return "skills"
  return r.currentTitle&&near.some(j=>j.track==="current")&&!near.some(j=>j.track==="move")?"current":"move"
}
function onTrack(j,key){
  return key==="skills"?!!j.bridge:j.track===key
}
function skillNote(j){
  if(!j.bridge)return ""
  const pay={meets:"Starting pay meets your minimum",higher:"Starting pay above your current rate",unknown:"Check the base rate",listed:""}[j.bridge.pay]
  return '<div class="skillNote"><strong>Work you know</strong><span>'+j.bridge.skills.map(esc).join(" · ")+'</span>'+(pay?'<small>'+pay+'</small>':"")+'</div>'
}
function searchComparison(r){
  const current=r.currentTitle, ring=r.expandedRadius
  if(!current&&!ring&&!r.reverse)return ""
  const jobs=r.jobs||[],scope=s.viewTrack||"move"
  const count=(key,beyond)=>jobs.filter(j=>onTrack(j,key)&&!!j.outside===beyond).length
  const matchHint=key=>jobs.some(j=>onTrack(j,key)&&!j.outside&&j.screen?.experienceFit)?'<small>Relevant experience</small>':""
  const pick=(key,label,title)=>{
    const short={skills:"By skill",move:"New role",current:"My field"}[key]
    const n=count(key,false)
    return '<button data-do="scope:'+key+'" aria-pressed="'+(scope===key)+'" aria-label="'+
      esc(short+" · "+n+" nearby · "+title)+'"><span class="trackName">'+label+' · '+n+' nearby</span><b>'+esc(title)+'</b>'+
      '<span class="trackShort">'+short+' · '+n+'</span>'+matchHint(key)+'</button>'
  }
  const alt=["move","current","skills"].find(k=>k!==scope&&count(k,true))||"move"
  const extra=count(scope,true),other=count(alt,true)
  const switchTrack=!extra&&other
  return '<section class="compareJobs" aria-label="Compare searches">'+
    (current||r.reverse?'<div class="twoTracks'+(current&&r.reverse?' withSkills':'')+'">'+
      (r.reverse?pick("skills","By skills","Across job titles"):"")+
      pick("move","Explore a change",r.query)+(current?pick("current","Your current field",current):"")+'</div>':"")+
    (scope==="skills"&&r.reverse?'<details class="skillIntro"><summary>How we matched your skills</summary><p>'+r.reverse.skills.map(esc).join(" · ")+'</p><p>'+
      (Number(s.floor)>0?"Only openings with a posted starting rate of at least "+esc(price())+" appear here.":"Check what the employer accepts.")+
      ' Check any remaining requirements on each job.</p>'+aLink("Edit my experience","intro","edit")+' '+aLink("Change pay or distance","goals","edit")+'</details>':"")+
    (r.failedTrack===scope?'<p role="status">This search didn’t finish. Try refreshing or check the other search.</p>':"")+
    (ring&&switchTrack?'<button data-do="radiusmore" class="extraMiles" aria-expanded="false">See '+other+' more within '+Number(ring)+' miles · '+esc(alt==="skills"?"By skills":alt==="current"?current:r.query)+'</button>':"")+
    (ring&&extra?'<button class="extraMiles" data-do="radiusmore" aria-expanded="'+!!s.showFarther+'">'+
      (s.showFarther?'Hide jobs outside '+Number(r.radius)+' miles':'Show '+extra+' more '+(extra===1?'job':'jobs')+' within '+Number(ring)+' miles')+
      '</button>':"")+
    '</section>'
}

function viewScore(j){
  const boost=s.viewTrack==="skills"&&j.track!=="skills"?j.bridge?.boost||0:0
  return (j.screen?.score||0)+boost+followScore(j)
}
function earlyCard(j){
  return '<article class="earlyCard"><div><b>'+esc(j.title)+'</b><span>'+esc(j.company)+' · '+esc(j.location)+'</span></div>'+
    employer(j,"View posting")+'</article>'
}
function outlookDetails(market){
 return market?'<details class="nextSkill targetOutlook"><summary>Local pay and demand for this role</summary>'+marketReference(market,true)+'</details>':""
}
function results() {
  if(s.quick)return quickResults()
  const r = s.result,
    alternatives = options()
      .map((o, i) => chip(o.name, "job:" + i))
      .join("");
  const roleLabel = s.viewTrack==="skills"&&r?.reverse?"Across job titles":
    s.viewTrack==="current"&&r?.currentTitle?r.currentTitle:r?.query||s.query;
  const heading = r ? "Openings in " + r.place : "Search US openings";
  const all=(r?.jobs||[]).filter(j=>s.accessOnly?j.availability?.status==="open"&&!j.outside&&["related","paid","exception"].includes(j.screen?.access?.kind):!j.track||onTrack(j,s.viewTrack||"move"))
    .sort((a,b)=>viewScore(b)-viewScore(a))
  const rows=all.filter(j=>!j.outside), farther=all.filter(j=>j.outside), dismissed=new Set(s.dismissed||[]);
  const flagged=rows.filter(j=>followScore(j)<0&&!dismissed.has(j.id))
  const active=rows.filter(j=>j.availability?.status==="open"&&!dismissed.has(j.id)&&!flagged.includes(j));
  const reach=active.filter(j=>j.screen?.reach);
  const matches=active.filter(j=>j.screen?.experienceFit);
  const accessible=active.filter(j=>!j.screen?.reach&&!matches.includes(j)&&j.screen?.access&&
    !(j.screen.scenario?.delta<=0||j.screen.delta!=null&&j.screen.delta<=0||s.floor&&j.listed&&j.pay?.[2]===s.unit&&j.pay[0]<+s.floor))
  const promising=active.filter(j=>!j.screen?.reach&&!matches.includes(j)&&!accessible.includes(j)&&j.screen?.questions?.length&&
    (j.screen.raise||j.screen.scenario?.delta>0||confirmedDetails(j).length>0)&&
    !(j.screen.scenario?.delta<=0||j.screen.delta!=null&&j.screen.delta<=0||s.floor&&j.listed&&j.pay?.[2]===s.unit&&j.pay[0]<+s.floor))
  const training=active.filter(j=>!j.screen?.reach&&!accessible.includes(j)&&!matches.includes(j)&&!promising.includes(j)&&(j.program||j.screen?.entry?.kind==="paid")&&
    !(j.screen?.scenario?.delta<0||s.currentPay&&(!j.screen.raise&&!(j.program&&j.pay[0]>=Math.max(+s.currentPay,+s.floor||0)&&j.pay[2]===s.unit))));
  const seen=new Set();
  const openings=active.filter(j=>{
    if(accessible.includes(j)||training.includes(j)||promising.includes(j))return false;
    if(j.program||j.screen?.entry?.kind==="paid"||!j.screen?.priority||j.screen.experienceFit||dismissed.has(j.id))return false;
    const company=j.company.toLowerCase().replace(/[^a-z0-9]/g,"");
    if(seen.has(company))return false;
    seen.add(company);return true;
  }).slice(0,5);
  const checks=active.filter(j=>![...reach,...accessible,...training,...openings,...matches,...promising].includes(j));
  const posted=rows.filter(j=>!flagged.includes(j)&&!dismissed.has(j.id)&&j.availability?.status==="posted");
  const others=rows.filter(j=>!active.includes(j)&&!posted.includes(j)&&!flagged.includes(j));
  const cards=list=>'<div class="jobs6">'+list.map(vacancy).join("")+'</div>';
  const shelf=(list,title,copy)=>list.length?'<section class="entryShelf"><h2>'+title+'</h2><p>'+copy+'</p>'+cards(list)+'</section>':"";
  const fold=(list,id,title,copy,open=false)=>list.length?'<details id="'+id+'" class="expand otherMatches" '+(open?'open':'')+'><summary>'+title+' ('+list.length+')</summary><p>'+copy+'</p>'+cards(list)+'</details>':"";
  const stretch=s.lane==="month"||s.lane==="future"
  const onlyLeads=!active.length&&!posted.length&&!flagged.length&&!others.some(j=>dismissed.has(j.id))
  const otherRole=()=>stretch&&plans()[0].title!==r.query?buttonRow(btn2("See "+plans()[0].title+" openings","path:now")):""
  const grouped=()=>
    shelf(matches,"Your experience lines up",s.currentPay?"The posted starting rate is higher than the pay you entered. Confirm the schedule and requirements.":"Your background fits the listed experience. Add your pay to compare starting rates.")+
    shelf(accessible,"A way into the role","These employers mention related experience, training or an exception. Check the details and make a plan for what’s left.")+
    shelf(promising,"Worth a closer look","Check the details below before you spend time on an application. You can change your answers.")+
    shelf(training,"Training opportunities","Check the starting rate, weekly hours and any license you need before day one. Pay can change after training.")+
    shelf(openings,"Related experience to check","These employers mention related experience or training. Check how your background fits.")+
    (!active.length&&!flagged.length?'<div class="fitPrefs"><h3>We couldn’t confirm an active opening here</h3><p>Check the listings below with each employer or try a nearby city.</p>'+otherRole()+'</div>':"")+
    fold(checks,"confirmJobs","Open jobs with details to check","Check the pay and requirements on each card.",!matches.length&&!accessible.length&&!training.length&&!openings.length&&!promising.length)+
    shelf(reach,"Reach openings","The employer lists more experience than you entered. Review the requirement before deciding whether to apply.")+
    fold(posted,"employerJobs","Posted by the employer","The employer lists these roles. Open the posting to check if the application is still available.",!active.length)+
    fold(flagged,"reconsiderJobs","Possible mismatches","You answered no to a question about these jobs. You can edit your answers or review the posting.")+
    fold(others,"uncheckedJobs",onlyLeads?"Listings to verify":"Unconfirmed or set aside",
      onlyLeads?"Open the posting to see whether the employer is still accepting applications.":"These jobs may have closed or you set them aside. Check the employer’s site before you draft.",onlyLeads);
  return journey(
    "map",
    s.lane==="month"?"Related role · openings":s.lane==="future"?"Reach role · openings":"Apply now · live search",
    heading,
    r&&!s.floor ? "" : s.floor
      ? "Your minimum is " +
          price() +
          ". Only confirmed starting rates in this pay period are shown."
      : s.viewTrack==="skills"&&r?.reverse?"Explore jobs that use your experience, even when the title is new to you.":r?.currentTitle?"Compare jobs in your field with a new direction. Check the starting pay, hours and requirements.":"Search by job title. Leave the location blank for openings across the United States.",
    (r?'<p class="roleSearched"><b>'+esc(roleLabel)+'</b>'+
        (r.location&&r.radius&&/[,\d]/.test(r.location)?' · '+Number(r.radius)+' mi':'')+
        (s.floor&&!s.onlyTarget?' · Target '+esc(price()):'')+'</p>'+
        searchComparison(r)+'<div class="resultActions">'+saveBar(r)+
        '<details class="editSearch"><summary>Edit search</summary>':"")+
      container(
      (chosenChange()&&r?.transition?'<div class="routeSearch"><b>'+esc(chosenChange().name)+'</b>'+aLink("Change answers","routecheck","edit")+'</div>':"")+jobFields() + '<div class="tokens">' + alternatives + "</div>",
      "find7",
    )+
      (r?"</details></div>":"")+
      (r
        ? '<div class="spread wrap desc7"><b>' +
          (openingCounts(active.length,matches.length)+(s.showFarther&&farther.length?" · "+farther.length+" farther away":"")) + "</b>" +
          aLink("Refresh results", "refresh", "again") +
          "</div>" +
          (r.partial&&r.national==="available"&&!r.failedTrack?'<p class="partialNote">Some local sources didn’t respond. The national search is included.</p>':r.partial
            ? note(
                "Some results unavailable",
                r.national==="limited"?"The national index has reached its limit. Local results may still be available.":r.national==="unavailable"?"We couldn’t reach the national index. These results may be incomplete.":"One or more sources could not respond. We’re showing results from the available feeds.",
                "warm",
              )
            : "") +
          (rows.length
            ? grouped():s.showFarther&&farther.length?""
            : container(
                (farther.length?"<h2>No openings within "+Number(r.radius)+" miles</h2><p>Use the distance option above to see nearby listings.</p>":s.viewTrack==="skills"?'<h2>No openings cleared these checks</h2><p>'+(Number(s.floor)>0?'We left out jobs with lower or unconfirmed starting pay. ':'')+'Try the other searches above, or add a task you’ve done and check again.</p>':"<h2>No matches on this page</h2><p>Try a shorter job title, expand your radius or clear the location.</p>") +
                  (s.floor?buttonRow(btn("Change pay or distance","goals","secondary","edit")):s.viewTrack==="skills"?buttonRow(btn("Review my experience","work","secondary")):buttonRow(aLink("Search nationwide", "nation", "search")))+otherRole(),
              )) +
          (farther.length&&s.showFarther?'<section class="fartherSection"><h2>Just beyond '+Number(r.radius)+' miles</h2><p>These jobs are up to '+Number(r.expandedRadius)+' miles away. Confirm the work address, schedule and starting pay before you plan a commute.</p>'+cards(farther)+'</section>':"")+
          (s.viewTrack==="move"?'<div id="marketAfterJobs">'+outlookDetails(r.outlook)+'</div>':"")+
          (s.viewTrack!=="move"?"":r.transition?employerDirectory(r.transition):s.lane==="now"?trainingGuides(r.query):"")+
          (r.more
            ? buttonRow(btn("Show more openings", "morejobs", "secondary"))
            : "") +
          (r.national==="available"?'<span class="indexOn">National index checked</span>':"")+
          (r.sources?.length?'<p class="feedSource">Sources checked · '+esc(r.sources.join(", "))+'</p>':"")+
          small(
            "Searched for " +
              esc(r.queries.join(" · ")) +
              ". Approximate distances use area centers. Indexed jobs can close. Confirm the terms on the employer’s site.",
          )
        : small(
            "Choose a suggestion or enter any title. Try a ZIP, Austin, TX or California.",
          )),
  );
}
function jobFacts(j) {
  if(j.pasted)return container('<div class="over">Your posting</div><h2>'+esc(j.title)+'</h2><p>'+esc(j.company)+'</p>'+
    (j.listed?'<strong>'+esc(salary(j))+'</strong><p>From the text you pasted</p>':"")+
    (j.url?buttonRow(employer(j)):small("Keep the original posting handy for when you apply.")),"spec6")
  return container(
    '<div class="over">' +
      esc(j.company) +
      "</div><h2>" +
      esc(j.title) +
      "</h2><p>" +
      place(j) +
      "</p>" +
      federalNote(j)+(j.rateNote?'<p>'+esc(j.rateNote)+'</p>':paybar(j)) + proofNote(j) +
      divider +
      row(
        "Hours and workplace",
        esc(j.shift || j.kind || "Check with employer"),
      ) +
      (s.limits && !j.shift
        ? row("Confirm with employer", esc(s.limits))
        : "") +
      (j.weight
        ? row(
            "Physical requirements",
            "Lift up to " +
              j.weight +
              " lb. Check the full physical requirements on the listing.",
          )
        : "") +
      (j.note ? small(esc(j.note)) : "") +
      buttonRow(employer(j, "View original opening")),
    "spec6",
  );
}
function wall() {
  const j = current();
  return journey(
    "fit",
    "A second tailored application",
    "Tailor another application.",
    "Your first application is yours to keep. You can always apply directly for free.",
    '<div class="wall6">' +
      container(
        '<div class="over">30-day job search pass</div><div class="price6">$19 <span>one time</span></div><p>No automatic renewal or fixed number of jobs. You can still edit and download saved drafts after the pass ends.</p>' +
          divider +
          list([
            "Get a tailored résumé and cover letter for each job.",
            "Prepare interview questions for each employer.",
            "Keep your application history across devices.",
            "Rapid requests may require a short wait.",
          ]) +
          buttonRow(
            btn(
              account ? "Continue to Stripe" : "Sign in to continue",
              "checkout",
              "primary",
              "lock",
            ),
          ) +
          small(window.jobStudio?"Secure checkout with Stripe. Your first application stays free.":"Private preview · Stripe test mode only. No real charge.") +
          '<div id="stripeinfo"></div>',
        "offer6",
      ) +
      container(
        '<div class="over">Continue for free</div><h2>' +
          esc(j.title) +
          "</h2><p>" +
          esc(j.company) +
          " · " +
          esc(j.location) +
          "</p>" +
          divider +
          "<p>Apply now with your own résumé. You can still use the first application we prepared.</p>" +
          buttonRow(
            employer(j, "Apply directly", "secondary", true) +
              aLink(
                "Return to my first draft",
                "saved:" + historyRows[0].job.id,
                "file",
              ) +
              aLink("Browse other openings", s.result?"results":"quickHome", "search"),
          ),
        "spec6",
      ) +
      "</div>",
  );
}
function library() {
  return journey(
    "landing",
    "Your workspace",
    "Saved applications",
    signed()
      ? "Your pass runs through " + new Date(expiry).toLocaleDateString() + "."
      : "Your first application and all your saved files are here.",
    reminderArea()+container(
      historyRows
        .map(
          (d) =>
            '<button class="item" data-do="saved:' +
            d.job.id +
            '"><span><b>' +
            esc(d.job.title) +
            "</b><small>" +
            esc(d.job.company) +
            " · " +
            esc(d.job.location) +
            " · " +
            (d.stage === "applied"
              ? "Marked applied"
              : d.stage === "started"
                ? "Employer site opened"
                : "Draft ready") +
            "</small></span>" +
            ico("right") +
            "</button>",
        )
        .join("") +
        buttonRow(
          btn("Start another search", "reset") +
            aLink("Explore careers", "tour", "help") +
            (account ? "" : aLink("Save to my account", "signin", "lock")),
        ),
    ),
    false,
  );
}
const pages = {
  watches,watchProfile,

  cv,
  prep,
  importReview,
  intro,
  work,
  choose,
  goals,routecheck,
  map:pathMap,classic,month:monthView,future:longerView,
  landing,
  results,
  fit,
  draft,
  handoff,
  wall,
  library,
  explore,
};

let checkingReminder=""
let watchMail={available:false},deviceWatches=[],deviceKey="",accountSearches=false
let watchList=[],watchResults={},watchOtherCount={},watchChecks={},watchComparisons={},watchStorage="",watchCloud=false
const unreadCount=()=>watchList.reduce((n,w)=>n+w.unread.length,0)
const watchButton=()=>watchList.length||deviceWatches.length?aLink("Saved searches"+(unreadCount()?" · "+unreadCount()+" new":""),"watches","search","quiet"):""
const watchPolicy=()=>watchCloud?"We check employer sites daily. You’ll see new openings here.":"Saved in this browser. We check employer sites when you return after a day."
function saveBar(r){
 const leads=r.jobs.filter(j=>j.availability?.status==="open"&&!j.outside&&["related","paid","exception"].includes(j.screen?.access?.kind))
 const access=leads.length?'<button type="button" aria-pressed="'+!!s.accessOnly+'" data-do="accessOnly">'+(s.accessOnly?"Show all openings":"Related experience or paid training · "+leads.length)+'</button>':""
 return '<section class="watchBar" aria-label="Keep looking"><div>'+access+watchButton()+'</div><details><summary>Save this search</summary><h3>'+esc(r.query)+' · '+esc(r.place)+'</h3><label class="watchScope"><input type="checkbox" id="watchPrecise" checked> Prioritize jobs with posted pay. For a career change, look for training or experience the employer accepts.</label><label class="watchScope"><input type="checkbox" id="watchRelated"> Also include my current field and different job titles that use my skills</label><p>'+watchPolicy()+' We save job titles, skills, location and the pay and qualifications you chose. Your résumé and descriptions stay out of saved searches.</p>'+btn("Save search","saveWatch","secondary","search")+'</details></section>'
}
// A saved search can outlive its original session. Only carry over free
// text from the same active search. Never merge unrelated résumé histories.
let previousSearch
function beginSavedApplication(w,j){
 const q=w.spec,c=q.criteria,r=s.result
 const same=s.watchOrigin?w.id===s.watchOrigin:
   r?.query===q.title&&r?.location===q.location&&
   (q.currentTitle?q.currentTitle===s.role:s.originWatch===w.id)
 if(!same){
   if(!s.watchOrigin&&s.result)previousSearch=s
   s=blank()
   Object.assign(s,{key:"custom",role:q.currentTitle||"",transition:q.transition,answers:c.answers||{},loc:q.location,range:String(q.radius),query:q.title,region:q.location})
 }
 const prior=s.result?.jobs?.find(x=>x.id===j.id)
 if(prior?.replies)j.replies=prior.replies
 Object.assign(s,{job:j,watchOrigin:w.id,capabilities:c.capabilities||[],years:c.years??"",education:c.education??"",unit:c.unit,floor:c.floor??"",currentPay:c.currentPay??"",office:c.office,hours:c.hours,story:"",interest:"",fit:null,fitIssue:false,inputFocus:"",rehearse:""})
}
function watchProfile(){
 const j=s.job
 return journey("watches","From your saved search",j.title,j.company+" · "+j.location+" · "+salary(j),
   '<div class="split6"><div>'+container('<h2>What should we include?</h2><p>We’ll use your own work to tailor your résumé and cover letter. You can edit both before applying.</p>'+
   fieldLine("Current or most recent role","role","Your job title")+
   notearea("A task or project you handled","detail","What did you do and who did it help?",3)+
   (s.role||confirmedWork().length?workChecks():"")+questionPanel(j)+
   (followScore(j)<0?'<p role="status">You flagged a possible mismatch. Check the requirement with the employer before applying.</p>':"")+
   buttonRow(btn("See how I fit","watchFit")))+
   '</div><aside>'+jobFacts(j)+'</aside></div>')
}
function searchSettings(w){
 if(w.paused)return ""
 const {criteria:c}=w.spec
 const select=(label,key,items,value)=>'<label class="control">'+label+'<select data-pref="'+key+'">'+items.map(([k,v])=>'<option value="'+k+'" '+(String(value)===String(k)?'selected':'')+'>'+v+'</option>').join("")+'</select></label>'
 const input=(label,key)=>'<label class="control">'+label+'<input type="number" step="'+(key==="years"?'0.1':'0.01')+'" min="'+(key==="years"?0:0.01)+'" data-pref="'+key+'" value="'+esc(c[key]??"")+'" placeholder="Leave blank if unsure"></label>'
 const shared=watchChecks[w.id]||[]
 const requested=e.confirmed(shared.map(x=>x.key))
 const topics=shared.map(({key,count})=>{
   const label=key==="diploma"?"a high school diploma or GED":key==="degree"?"a bachelor’s degree":requested.find(x=>x.id===key)?.label
   return label?'<li>'+count+(count===1?" opening mentions ":" openings mention ")+esc(label.charAt(0).toLowerCase()+label.slice(1))+'.</li>':""
 }).join("")
 const done=e.confirmed(c.capabilities),choices=[...new Map([...requested,...e.qualifications(w.spec.currentTitle||w.spec.title,w.spec.skills.join(" ")),...done].map(v=>[v.id,v])).values()]
 const option=(field,label,on)=>'<label class="watchScope"><input type="checkbox" data-pref="'+field+'" '+(on?'checked':'')+'>'+label+'</label>'
 return (topics?'<div class="watchTopics"><b>What employers ask for</b><ul>'+topics+'</ul><p>Use the settings below to confirm what applies to you. We’ll check all openings again.</p></div>':"")+
 '<details class="watchEdit"><summary>Edit pay and experience</summary><p>Use your regular pay before taxes. You can leave both amounts blank. We’ll start a new week of checks with these settings.</p>'+
 grid(select("Pay period","unit",money,c.unit),select("Search radius","radius",[5,10,15,25,35,50,100].map(n=>[n,n+" miles"]),w.spec.radius))+
 grid(input("Current pay ($)","currentPay"),input("Minimum you’d take ($)","floor"))+
 grid(input("Years in this work","years"),select("Education completed","education",[["","Skip for now"],["0","No diploma"],["1","High school or GED"],["2","Associate degree"],["3","Bachelor’s degree"],["4","Master’s degree"],["5","Doctorate"]],c.education))+
 '<fieldset class="workChecks"><legend>Work you’ve done</legend><div>'+choices.map(x=>'<label><input type="checkbox" data-work="'+x.id+'" '+(c.capabilities?.includes(x.id)?'checked':'')+'>'+esc(x.label)+'</label>').join("")+'</div></fieldset>'+
 option("precise","Prioritize roles with posted pay that fit my search, accept related experience or offer training",w.spec.precise)+
 option("related",w.spec.currentTitle?"Include "+esc(w.spec.currentTitle)+" openings and other jobs that use my skills":"Include other jobs that use my skills",w.spec.related)+
 btn("Update and search","reviseWatch:"+w.id,"secondary","search")+'</details>'
}
function watchWeek(w){
 const days=(w.days||[]).filter(d=>Date.parse(d.date)>=Date.parse(new Date().toISOString().slice(0,10))-6*86400000)
 if(!days.length)return ""
 const added=days.reduce((n,d)=>n+Number(d.added||0),0)
 return '<details class="watchWeek"><summary>Last 7 days · '+added+' new · '+days.length+' '+(days.length===1?"day":"days")+' checked</summary>'+
 days.slice().reverse().map(d=>'<div><b>'+esc(new Date(d.date).toLocaleDateString("en-US",{month:"short",day:"numeric",timeZone:"UTC"}))+'</b><span>'+
 (d.status==="failed"?"Check failed":esc(d.added)+' new · '+esc(d.active)+' available'+(d.status==="partial"?' · Some sites unavailable':''))+'</span></div>').join("")+
 '<small>Counts show openings when we checked, grouped by date in UTC. Jobs can close later.</small></details>'
}
function compareSearch(w,jobs,card){
 if(!jobs||w.paused)return ""
 const options=e.comparisons(w.spec),result=watchComparisons[w.id]
 const choice=options.find(o=>o.key===result?.option)
 if(!options.length||!choice&&jobs.length>=3)return ""
 const actions=options.map(o=>aLink(o.label,"tryWatch:"+w.id+":"+o.key,"search","quiet")).join("")
 const extra=choice?result.jobs.filter(j=>!jobs.some(other=>other.id===j.id)):[]
 return '<aside class="watchCompare"><h3>What else could fit?</h3><p>Compare one change at a time. This won’t change your alerts.</p>'+
  '<div class="actions">'+actions+'</div>'+
  (choice?'<div role="status"><h3>'+esc(choice.title)+'</h3>'+
   (result.partial?'<p>Some sites didn’t respond. Try again later.</p>':"")+
   (extra.length?extra.map(card).join(""):'<p>No extra openings found on the sites we could check.</p>')+
   '<div class="actions">'+(extra.length?btn(choice.cta,"useWatch:"+w.id,"secondary","search"):"")+
   aLink("Close comparison","closeCompare:"+w.id,"close","quiet")+'</div></div>':"")+'</aside>'
}
function watchOptions(){
 if(!watchCloud)return accountSearches&&!account?'<section class="watchCard"><h3>Check daily, even when you’re away</h3><p>Sign in to move a search to your account and check for new openings on any device.</p>'+aLink("Sign in for daily checks","signin","lock")+'</section>':""
 const local=deviceWatches.filter(w=>!watchList.some(a=>a.id===w.id))
 const move=local.length?'<section class="watchCard"><h3>Saved in this browser</h3><p>Move a search to this account for daily checks. Moving won’t turn on emails.</p>'+
   local.map(w=>'<article><b>'+esc(w.spec.title)+'</b><p>'+esc(w.spec.location)+' · '+esc(w.spec.radius)+' mi</p>'+btn("Move to my account","moveWatch:"+w.id,"secondary")+'</article>').join("")+'</section>':""
 if(!watchList.length||!watchMail.available)return move
 return move+'<section class="watchCard"><h3>Job emails'+(watchMail.subscribed?" are on":"")+'</h3><p>At most once a day, when a saved search finds a new opening you haven’t seen. We use your verified account email. Your pay and work history stay out of the message.</p>'+
    (watchMail.subscribed?aLink("Stop job emails","jobMail:off","close"):btn("Email me about new openings","jobMail:on","secondary"))+'</section>'
}
function orderedWatches(){
 const group=w=>w.paused?2:w.unread.length?0:1
 return [...watchList].sort((a,b)=>group(a)-group(b)||b.checked-a.checked)
}
function reminderTarget(){
 if(watchCloud)return orderedWatches().find(w=>!w.paused&&w.unread.length)
}
function watches(){
 const date=t=>new Date(t).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"})
 const list=orderedWatches().map(w=>{
   const {title,currentTitle,location,radius,criteria,skills}=w.spec
   const jobs=watchResults[w.id],c=criteria
   const term=c.unit==="hour"?"/hr":"/yr"
   const pay=c.floor&&c.floor>c.currentPay?"From "+amount(c.floor)+term:c.currentPay?"Above "+amount(c.currentPay)+term:"Any pay"
   const controls=(t,a)=>aLink(t,a+":"+w.id,"","quiet")
   const card=j=>
     '<article>'+(w.unread.includes(j.id)?'<span class="watchNew">New</span>':"")+'<h3>'+esc(j.title)+'</h3><p>'+esc(j.company)+' · '+esc(j.location)+(Number.isFinite(j.distance)?' · ~'+esc(j.distance)+' mi':'')+' · '+esc(salary(j))+'</p>'+
      (w.spec.related&&j.bridge?.skills?.length?'<p>This role uses your experience in '+esc(j.bridge.skills.join(" and ").toLowerCase())+'</p>':"")+
      (j.screen?.access?'<p><b>'+esc(j.screen.access.label)+'</b> · '+esc(j.screen.access.quote)+'</p>':"")+
      federalNote(j)+'<p><b>Check requirements</b> · '+esc(j.screen?.questions?.[0]?.question||j.screen?.verify?.[0]||"Compare your experience with the employer’s minimums.")+'</p>'+
      '<div class="actions">'+btn("Prepare application","watchJob:"+w.id+":"+j.id,"secondary","file")+
      aLink("Hide this job","hideWatch:"+w.id+":"+j.id,"","quiet")+'</div>'+
      '<a href="'+esc(j.url)+'" target="_blank" rel="noopener noreferrer">View employer posting ↗</a></article>'
   const sorted=jobs&&!w.paused?[...jobs].sort((a,b)=>Number(w.unread.includes(b.id))-Number(w.unread.includes(a.id))):[]
   const first=sorted.length&&w.unread.includes(sorted[0].id)?card(sorted.shift()):""
   const cards=sorted.map(card).join("")
   return '<section class="watchCard"><div class="over">'+(w.paused?"Paused":w.unread.length?w.unread.length+" new":"Watching")+' · Last checked '+esc(date(w.checked))+'</div><h2>'+esc(title)+'</h2>'+
     '<p>'+esc(location)+(location.includes(",")?" · "+radius+" mi":"")+' · '+pay+(c.office?' · Desk work':'')+(c.hours==="full"?" · Full time":c.hours==="part"?" · Part time":"")+'</p>'+
     (first&&jobs.length===1?'<span class="watchHint" role="status">1 opening to review</span>':"")+first+
     (w.spec.related?'<p class="watchHint">Also looking for '+esc([currentTitle,...skills].filter(Boolean).join(" · ")||"related jobs")+'</p>':'<p class="watchHint">Only openings in this field</p>')+
     (w.spec.precise?'<p class="watchHint"><b>Priority alerts</b> · Posted pay and a relevant role or a way to train. Roles with a qualification to confirm may be held for review.</p>':"")+
     searchSettings(w)+watchWeek(w)+(w.failed?'<p role="status">The last check failed. We kept your earlier results.</p>':w.partial?'<p>Some sources didn’t respond. We’ll check them again.</p>':"")+
     '<div class="actions">'+(w.paused?"":checkingReminder===w.id?'<span role="status">Rechecking the employer posting…</span>':btn(w.unread.length&&!jobs?"Review new openings":"Check now","checkWatch:"+w.id,"secondary","search"))+
     controls(w.paused?"Resume":"Pause","pauseWatch")+(w.unread.length&&jobs?controls("Mark as seen","readWatch"):"")+controls("Remove","deleteWatch")+'</div>'+
     (!w.paused&&watchOtherCount[w.id]?'<p>'+esc(watchOtherCount[w.id])+' more '+(watchOtherCount[w.id]===1?'opening needs':'openings need')+' a closer look at pay or experience. '+aLink("Review all leads","widerWatch:"+w.id,"search","quiet")+'</p>':"")+
     (!w.paused&&jobs?'<div role="status">'+(jobs.length?(cards?'<p>'+sorted.length+(first?' more':'')+(sorted.length===1?' opening':' openings')+' to review. Check the requirements before applying.</p>'+cards:""):'<p>No openings met these filters on the employer sites we checked. Your search stays saved.</p>')+'</div>':"")+compareSearch(w,jobs,card)+'</section>'
 }).join("")
 const options=watchOptions()
 return journey("closeWatches","Job search","Saved searches",watchPolicy()+" Alerts follow your pay and distance settings. Confirm the full requirements with each employer.",list+options||'<p>No saved searches yet. Use “Save this search” on your results page.</p>',false)
}
