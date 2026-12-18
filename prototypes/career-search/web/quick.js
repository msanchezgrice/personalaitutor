// The suggested search is editable. A target title is never evidence of a job held.
function suggestTitle(text){
 const examples=[
  [/teeth|dental|patient.*(?:check.?in|appointment|phone|schedule|copay)|(?:check.?in|schedule|copay).*patient/i,"Medical Receptionist"],
  [/student records|meeting minutes|office supplies|coordinate calendars/i,"Administrative Assistant"],
  [/customer orders|order entry|coordinate pickups/i,"Order Entry Clerk"],
  [/reservations?|hotel|guest.*(?:check|room)|room keys/i,"Front Desk Coordinator"],
  [/appointment|receptionist|front desk|answer(?:ed|ing)? (?:the )?phones/i,"Receptionist"],
  [/support tickets|help desk|passwords?|troubleshoot.*(?:laptops|computers)/i,"IT Support Specialist"],
  [/invoice|vendor payments?|accounts payable/i,"Accounts Payable Specialist"],
  [/spreadsheet|calendars?|administrative|file records/i,"Administrative Assistant"],
  [/deposit|cash checks|teller/i,"Bank Teller"],
  [/unload deliveries|bills of lading/i,"Shipping and Receiving Clerk"],
  [/warehouse|pick(?:ing|ed)? orders|scan(?:ning|ned)? (?:cartons|packages)|shipments?/i,"Warehouse Associate"],
  [/restock|shelves|register|retail/i,"Retail Sales Associate"],
  [/billing questions?|customer|refunds|support calls/i,"Customer Service Representative"],
  [/product roadmap|product manager|prioritize features/i,"Product Manager"],
  [/lesson plan|classroom|teaching/i,"Teacher"],
  [/registered nurse|\bRN\b/i,"Registered Nurse"],
 ]
 return examples.find(([re])=>re.test(text))?.[1]||""
}
function pasteAction(){
 return '<div class="pasteAction">'+aLink("Paste a job posting","pasteOpen","file")+'</div>'
}
function pasteLanding(){
 return '<main tabindex="-1" class="quickHome importHome"><section><div class="kicker">Free application draft</div>'+
  '<h1>Turn a job posting into <em>your cover letter.</em></h1>'+
  '<p class="lead">Paste a link or the job description. Add one work example and get a cover letter and résumé bullets you can edit.</p>'+
  '<div class="quickStart">'+notearea("Job link or description","postInput","https://… or paste the job posting here",3).replace('maxlength="640"','maxlength="24000"')+
  msg+btn("Get job details","pasteOpen")+
  '<p class="freeLine">First job free · No account or card needed</p></div>'+
  '<div class="otherJobs"><span>Still looking?</span>'+aLink("Find openings","searchInstead")+
  '<a href="/">Explore job titles</a></div></section>'+
  '<aside><div class="kicker">Example · Office coordinator</div><h2>See how your work fits.</h2>'+
  '<dl><dt>The job calls for</dt><dd>Managing appointments and office records</dd>'+
  '<dt>What you share</dt><dd>“I booked meetings for six teachers and kept student files up to date.”</dd>'+
  '<dt>Your résumé bullet</dt><dd>Coordinated calendars for six teachers and maintained student records.</dd></dl></aside></main>'
}
async function extractPosting(){
 const input=$("#postInput").value.trim()
 if(!input)return fail("Paste a job link or description to get started.")
 const link=/^(?:https?:\/\/|www\.)\S+$/i.test(input)
 s.postInput=input
 const capture=(action,props={})=>window.jobStudio?.track("outcome",action,{link,...props})
 let data
 try{data=await call("extract",{input})}catch(err){
   capture("importFailed")
   throw err
 }
 Object.assign(s,{postTitle:data.title,postCompany:data.company,postUrl:data.url,
   postDescription:data.description,importedPosting:true,trimmedPosting:!!data.truncated,pasteFrom:"quickHome"})
 capture("imported",{complete:!!(data.company&&data.title)})
 go("pasteForm")
}
function importedForm(){
 const complete=s.postTitle&&s.postCompany
 const fields=grid(fieldLine("Job title","postTitle","Job title","text",140),fieldLine("Employer","postCompany","Company name","text",120))
 const example=/customer|client|support|service/i.test(s.postTitle)?"I answered customer calls and followed up on missing orders.":
   /reception|office|admin|desk/i.test(s.postTitle)?"I booked appointments and confirmed visits by phone.":
   /account|payable|bookkeep/i.test(s.postTitle)?"I matched invoices to purchase orders and flagged differences.":"Describe a task you handled and how it helped."
 return journey("quickHome","Your posting",complete?s.postTitle:"Fill in the missing details",complete?s.postCompany:"Check the job title and employer before you continue.",
  container((complete?"":fields)+
   '<details class="postingEdit"'+(s.trimmedPosting?' open':'')+'><summary>'+(complete?"Review or edit job details":"Review the posting")+'</summary>'+
   (complete?fields:"")+(s.trimmedPosting?small("Only the first part of this long posting fit. Keep the relevant duties and qualifications."):"")+
   notearea("Job description","postDescription","Duties and requirements",7).replace('maxlength="640"','maxlength="12000"')+
   fieldLine("Job link (optional)","postUrl","https://…","url",1500)+'</details>'+
   '<div class="workPrompt"><h2>What similar work have you done?</h2><p>One example from work, school or volunteering is enough.</p></div>'+
   (s.imports.length?list(s.imports.map(esc)):"")+
   notearea(s.imports.length?"Another example (optional)":"Your example","detail",example,3)+
   fieldLine("Your current or previous title (optional)","priorTitle","Your job title")+
   (historyRows.length?buttonRow(btn("Review this job","pasteContinue")):
     buttonRow(btn("Write my free draft","pasteDraft"))+small("You can edit and download your draft before you apply.")),"quickFields pasteForm imported"),false)
}
function pasteForm(){
 if(s.importedPosting)return importedForm()
 return journey(s.pasteFrom,"Your posting","Bring a job you found",
   "Copy the duties and requirements from any job listing. We’ll use them to tailor your application.",
   container(
    grid(fieldLine("Job title","postTitle","Front desk receptionist","text",140),fieldLine("Employer","postCompany","Company name","text",120))+
    notearea("Job description","postDescription","Paste the responsibilities and qualifications here.",7).replace('maxlength="640"','maxlength="12000"')+
    fieldLine("Link to the posting (optional)","postUrl","https://…","url",1500)+
    small("Keep the link for when you apply. We don’t open it or check availability.")+
    (s.imports.length?'<h3>From your résumé</h3>'+list(s.imports.map(esc)):"")+
    notearea(s.imports.length?"Another work example (optional)":"One thing you’ve done at work","detail","I booked appointments and confirmed visits by phone.",2)+
    buttonRow(btn("Review this job","pasteContinue")),"quickFields pasteForm"),false)
}
async function pasteContinue(write=false){
 const text=[s.detail,...s.imports].join(" ").trim()
 if(!text)return fail("Add a work example so we can connect your experience to this job.")
 if(/@|https?:|\b\d{3}[- ]\d{2}[- ]\d{4}\b/.test(text))return fail("Remove contact details and links from the work example.")
 const {job}=await call("paste",{title:s.postTitle,company:s.postCompany,description:s.postDescription,url:s.postUrl})
 if(s.job?.id!==job.id){s.story="";s.interest="";s.rehearse="";s.inputFocus=""}
 s.quick=true
 s.key="custom"
 s.role="Work experience"
 s.job=job
 s.fit=null
 s.watchOrigin=""
 editing=false
 reportMove("choice",job)
 if(write){
   if(record())return go("draft")
   if(historyRows.length&&!signed())return go("wall")
   return tailor()
 }
 return go("fit")
}
function quickHome(){
 const pasteFirst=typeof location!=="undefined"&&new URLSearchParams(location.search).get("utm_content")==="paste_job"
 if(pasteFirst)return pasteLanding()
 return '<main tabindex="-1" class="quickHome">'+
 '<section><div class="kicker">Free first draft</div>'+
 '<h1>Get a free cover letter and <em>résumé bullets</em> for a job you want</h1>'+
 '<p class="lead">Tell us what you do, then choose a job or paste a posting. AI writes your first draft for free. No account or card needed.</p>'+
 '<div class="quickStart">'+notearea("One thing you’ve done at work","detail","I answered phones and booked appointments.",2)+
 btn("Find jobs near me","quickNext")+pasteAction()+msg+
 importBlock()+small("Choose up to six lines from your résumé to use.")+'</div>'+
 '<a class="quickMap" href="/">Explore career paths instead →</a></section>'+
 '<aside><div class="kicker">How it works</div><h2>You’ve done the work.<br><em>Show it.</em></h2>'+
 '<dl><dt>Example job requirement</dt><dd>Manage appointments and office records</dd>'+
 '<dt>Your experience</dt><dd>I booked meetings for six teachers and kept student files up to date.</dd>'+
 '<dt>Tailored résumé bullet</dt><dd>Managed calendars for six teachers and maintained student records.</dd></dl></aside></main>'
}
function quickSearch(){
 return journey("quickHome","Local openings","Where do you want to work?",
  "We’ll check up to two related titles too, using the same pay and distance limits.",
  container(fieldLine("Job title","query","For example, receptionist","text",74)+
  grid(fieldLine("City and state or ZIP","region","Atlanta, GA"),selectLine("Within","range",[5,10,15,20,25,35,50,100].map(n=>[n,n+" miles"])))+
  fieldLine("Minimum hourly pay ($) · optional","floor","Any pay","number")+
  small("The bottom of the posted hourly range must meet your minimum. Leave blank to include jobs without listed pay.")+
  '<label class="strictCommute"><input type="checkbox" id="weekdays" '+(s.weekdays?"checked":"")+'> Full time, Monday through Friday</label>'+
  small("We’ll show jobs with unclear hours separately and hide jobs requiring weekends.")+
  '<label class="strictCommute"><input type="checkbox" id="exactOnly" '+(s.exactOnly?"checked":"")+'> Search only this role</label>'+
  buttonRow(btn("Continue","quickFind","primary","search"))+pasteAction(),"quickFields"),false)
}
function quickNext(){
 const text=[s.detail,...s.imports].join(" ").trim()
 if(!text)return fail("Tell us one thing you did at work or choose a line from your résumé.")
 if(/@|https?:|\b\d{3}[- ]\d{2}[- ]\d{4}\b/.test(text))return fail("Leave contact details and links out of your example.")
 if(text!==s.quickSource){s.query=suggestTitle(text);s.quickSource=text}
 s.quick=true
 s.role="Work experience"
 s.key="custom"
 s.unit="hour"
 s.strictRadius=true
 s.job=null
 s.result=null
 return go("quickSearch")
}
async function quickFind(refresh=false){
 s.query=s.query.trim()
 s.region=s.region.trim()
 if(s.query.length<2||s.query.split(/\s+/).length>8||/[@\d]{3}|@|https?:/i.test(s.query))return fail("Enter a job title, such as office assistant.")
 if(!s.region||!/(?:\d{5}|[a-z]{2,}.+ [a-z]{2,})$/i.test(s.region))return fail("Enter a city and state or a five-digit ZIP code.")
 if($("#floor")?.validity.badInput||s.floor!==""&&!(Number(s.floor)>0&&Number(s.floor)<=2000))return fail("Use an hourly amount, such as 21, or leave it blank.")
 s.loc=s.region;s.radius=s.range
 const key=JSON.stringify([s.query.toLowerCase(),s.region.toLowerCase(),s.range,s.floor,!!s.weekdays,!!s.exactOnly,s.quickSource])
 if(key!==s.reviewKey){
   s.quickTenure=""
   s.quickSelections=[]
   s.reviewKey=key
   s.result=null
 }
 if(refresh)return loadJobs(false,true)
 if(s.step==="quickSearch")s.result=null
 return go(account||s.guestChoice?"quickYears":"quickJoin")
}
function quickJoin(){
 return journey("quickSearch","Save your work","Keep your draft for later?",
  "Create a free account to save your draft across devices. As a guest, download your files before you leave.",
  container('<h2>'+esc(s.query)+'</h2><p>'+esc(s.region)+' · '+Number(s.range)+' mi</p>'+
  (authReady&&window.jobStudio?buttonRow(btn("Create a free account","quickRegister")):"")+
  buttonRow(btn("Continue as a guest","quickGuest",authReady?"secondary":"primary"))+
  (authReady?small("Already have an account? "+aLink("Sign in","signin","lock")):"")+
  small("Next, tell us how long you’ve done this work. If we find jobs to compare, we’ll ask about their requirements."),"quickFields"),false)
}
let reminderStatus={}
function reminderChoice(){
 if(!reminderStatus.available)return ""
 return small((reminderStatus.preview?"Preview only · Emails won’t be sent. ":"")+
   (reminderStatus.enabled?"Application reminders are on. ":"Get up to three email reminders in the first three days after signup. Unsubscribe anytime. ")+
   aLink(reminderStatus.enabled?"Turn off reminders":"Email me reminders","changeReminder","mail"))
}
function reminderArea(){
 return account&&window.jobStudio?'<div id="draftReminder" aria-live="polite">'+reminderChoice()+'</div>':""
}
function quickYears(){
 return journey("quickSearch","Experience · "+s.query,"How long have you done similar work?",
  "Count related work under any job title. We’ll compare it with the experience employers ask for.",
  container(selectLine("Years of related experience","quickTenure",[["","I’m not sure"],["0","Less than a year"],["1","1 year"],["2","2 years"],["3","3 years"],["4","4 years"],["5","5 years or more"]])+
  buttonRow(btn("Check job requirements","quickCompare"))+reminderArea(),"quickFields"),false)
}
function scheduleFits(j){
 return !s.weekdays||j.workweek==="confirmed"
}
function questionJobs(){
 return s.result.jobs.filter(j=>j.availability?.status==="open"&&scheduleFits(j))
}
function quickQuestions(j){
 return j.review?.checks|| (j.screen?.questions||[]).filter(x=>x.fact&&x.key).map(x=>({key:"skill-"+x.key,label:x.fact}))
}
function quickChecks(){
 const available=questionJobs()
 const options=new Map()
 for(const j of available)for(const item of quickQuestions(j)){
   if(!options.has(item.key))options.set(item.key,item.label)
 }
 return journey("quickYears","Job requirements · "+s.query,"Which of these are true for you?",
  "Check only what you know is true. These questions come from the postings. You can still see the jobs if you skip them.",
  '<div class="confirmList">'+[...options].map(([key,label])=>
   '<label><input type="checkbox" data-criterion="'+esc(key)+'" '+(s.quickSelections?.includes(key)?'checked':'')+'><span>'+esc(label)+'</span></label>').join("")+'</div>'+
  buttonRow(btn("Show my jobs","quickReveal"))+small("Your checklist stays in this tab. It isn’t added to your application."),false)
}
function jobCheck(j){
 const missing=quickQuestions(j).filter(x=>!s.quickSelections?.includes(x.key)).map(x=>x.label)
 const n=j.review?.years
 if(n&&Number(s.quickTenure||0)<n)missing.unshift(n+"+ "+(n===1?"year":"years")+" of related work")
 return {met:scheduleFits(j)&&!!j.review&&!missing.length,missing}
}
function quickProof(j){
 const {met,missing}=jobCheck(j)
 const badge=!scheduleFits(j)?"Ask about hours":met?"Matches your answers":j.review?"Still to check":"Review requirements"
 const note=j.review?.note||(!j.review&&j.screen?.verify?.[0])||""
 return '<div class="fitProof"><b class="'+(met?"meets":"pending")+'">'+badge+'</b>'+
  (!scheduleFits(j)?'<details><summary>What to ask</summary><p>Is the '+esc(j.title)+' position full time, Monday through Friday? Are any weekend shifts required?</p></details>':"")+
  (note?small(esc(note)):"")+
  (missing.length?'<details><summary>'+missing.length+' unconfirmed '+(missing.length===1?'item':'items')+'</summary>'+list(missing.map(esc))+'</details>':
   met?'<details><summary>Why this matches</summary>'+list([...(j.review.years?[j.review.years+"+ "+(j.review.years===1?"year":"years")+" of related work"]:[]),...j.review.checks.map(x=>esc(x.label))])+'</details>':"")+'</div>'
}
function quickReveal(){
 const open=questionJobs()
 window.jobStudio?.track("outcome","results",{results:true,count:open.length,matched:open.filter(j=>jobCheck(j).met).length,partial:!!s.result.partial,quick:true})
 return go("results")
}
function relatedSearches(){
 const groups=[
   ["Medical Receptionist","Patient Services Representative","Patient Scheduler","Patient Care Coordinator","Office Assistant"],
   ["Administrative Assistant","Office Coordinator","Office Assistant","Records Clerk"],
   ["Front Desk Coordinator","Receptionist","Office Assistant","Scheduling Coordinator","Administrative Assistant"],
   ["Customer Service Representative","Customer Support Specialist","Order Entry Clerk","Billing Clerk","Office Assistant"],
   ["Bank Teller","Member Services Representative","Accounts Receivable Clerk"],
   ["Warehouse Associate","Shipping and Receiving Clerk","Inventory Clerk"],
   ["Accounts Payable Specialist","Accounting Clerk","Billing Specialist"],
   ["IT Support Specialist","Help Desk Technician","Desktop Support Technician"]
 ]
 return [...new Set(groups.filter(g=>g.some(x=>x.toLowerCase()===s.query.toLowerCase())).flat())]
   .filter(title=>title.toLowerCase()!==s.query.toLowerCase()&&!s.result?.searchedTitles?.includes(title)).slice(0,5)
}
function quickResults(){
 const r=s.result
 const rows=questionJobs()
 const pending=s.weekdays?r.jobs.filter(j=>j.availability?.status==="open"&&j.workweek==="unknown"):[]
 const incompatible=s.weekdays?r.jobs.filter(j=>j.availability?.status==="open"&&j.workweek==="conflict").length:0
 rows.sort((a,b)=>Number(jobCheck(b).met)-Number(jobCheck(a).met))
 const count=rows.filter(j=>jobCheck(j).met).length
 const leads=s.weekdays?[]:r.jobs.filter(j=>j.availability?.status!=="open")
 const summary=esc(s.query)+" · "+esc(r.place)+" · "+Number(r.radius)+" mi"+(s.weekdays?" · Full time, Mon–Fri":"")+(+s.floor?" · From "+amount(s.floor)+"/hr":"")
 const hidden=+s.floor?[
   r.belowFloor?Number(r.belowFloor)+(r.belowFloor===1?" opening starts":" openings start")+" below "+amount(s.floor)+"/hr.":"",
   r.unconfirmedPay?Number(r.unconfirmedPay)+(r.unconfirmedPay===1?" opening has":" openings have")+" no confirmed hourly starting rate.":""
 ].filter(Boolean).join(" "):""
 const card=(j,checked)=>'<article class="quickJob" data-job="'+esc(j.id)+'" data-met="'+(checked&&jobCheck(j).met)+'"><div><div class="quickPay">'+esc(salary(j))+(j.workweek==="confirmed"?" · Full time, Mon–Fri":"")+(['Contract','Part-time'].includes(j.kind)?' · '+esc(j.kind):'')+'</div><h2>'+esc(j.title)+'</h2><p>'+esc(j.company)+' · '+place(j)+'</p>'+
  (checked?quickProof(j):"")+'</div>'+
  (checked?btn(recordFor(j)?"View saved draft":"View job",recordFor(j)?"saved:"+j.id:"job:"+j.id,"secondary"):employer(j,"Check posting"))+'</article>'
 const recordFor=j=>historyRows.some(d=>d.job.id===j.id)
 return journey("quickSearch",summary,rows.length?(count?count+(count===1?" job matches":" jobs match")+" your answers":"Compare the openings"):r.partial?"We couldn’t confirm a match yet":s.weekdays?"No confirmed weekday matches":"No matching openings",
  rows.length?count?"We put jobs that match your answers first. Check the full requirements before applying.":"Check what’s missing before you apply. You can change your answers or try a related job title.":pending.length?"Some employers didn’t specify their full schedule. Check their hours below or try a different title.":(+s.floor?"Try a larger radius or remove your pay minimum.":"Try a larger radius or another title."),
  (r.searchedTitles?.length?'<p class="quickReasons">Searched together · '+r.searchedTitles.map(esc).join(" · ")+'</p>':"")+
  (hidden?'<p class="quickReasons">'+(r.searchedTitles?.length?"For "+esc(s.query)+" only · ":"")+esc(hidden)+'</p>':"")+
  '<div class="quickActions">'+btn("Change search","quickSearch","secondary","edit")+
  (rows.some(j=>quickQuestions(j).length)?aLink("Edit answers","quickYears","edit"):"")+
  (+s.floor?aLink("See all pay ranges","quickAll","search"):"")+pasteAction()+'</div>'+
  (r.partial?'<div class="quickPartial" role="status">Some sources didn’t load. '+aLink("Search again","quickRetry","again")+'</div>':"")+
  '<div class="quickList">'+rows.map(j=>card(j,true)).join("")+'</div>'+
  (incompatible?small(incompatible+(incompatible===1?" listing excluded":" listings excluded")+" because the schedule or job type doesn’t fit."):"")+
  (pending.length?'<details class="quickLeads" data-hours><summary>Ask about hours ('+pending.length+')</summary><p>These employers haven’t confirmed full-time weekday hours. Check before applying.</p>'+pending.map(j=>card(j,true)).join("")+'</details>':"")+
  (leads.length?'<details class="quickLeads"><summary>Other listings to check ('+leads.length+')</summary><p>We couldn’t confirm that these employers are still accepting applications.</p>'+leads.map(j=>card(j,false)).join("")+'</details>':"")+
  (relatedSearches().length?'<div class="relatedSearches"><h2>Try a related title</h2><p>Keep your distance, pay and schedule settings.</p>'+relatedSearches().map((title,i)=>btn(title,"relatedSearch:"+i,"secondary","search")).join("")+'</div>':"")+
  (r.more?buttonRow(btn("More jobs","morejobs","secondary")):""),false)
}
function quickComparison(j){
 const a=s.fit
 const check=a?.unknown||j.screen?.verify?.[0]
 const note=a?.source&&a.relevant?'<p>'+esc(a.relevant)+'</p>':""
 return (j.pasted?'':quickProof(j))+note+postingExtract(j.requirements||j.summary||"Check the full posting on the employer’s site.",check)
}
function quickFit(){
 const j=current(),saved=record(),free=!historyRows.length
 const label=saved?"View saved draft":free?"Write my free AI draft":signed()?"Write my draft":"See options for this job"
 return journey(j.pasted?"pasteForm":"results",j.company,j.title,j.pasted?"From your posting. Confirm that the employer is still accepting applications.":"",
   '<div class="split6"><div>'+container('<h2>What they’re looking for</h2>'+
    '<div id="quickComparison" aria-live="polite">'+quickComparison(j)+'</div>'+
    '<h3>Your experience</h3>'+list(selected().filter(Boolean).map(esc))+
    aLink(j.pasted?"Edit posting or experience":"Edit experience",j.pasted?"pasteForm":"quickHome","edit")+
    fieldLine("Your current or previous job title (optional)","priorTitle","Your own title, if you had one")+
    '<div class="quickStory"><span>Optional example</span>'+storyFields()+'</div>'+
    (free?'<p class="quickNotice">This job uses your free draft as soon as it’s ready. Edits and downloads stay free. To draft for other jobs, pay $19 once for 30 days. No automatic renewal.</p>':"")+
    buttonRow(btn(label,saved?"saved:"+j.id:"tailor")),"quickFit")+
   '</div><aside>'+jobFacts(j)+'</aside></div>')
}
Object.assign(pages,{quickHome,quickSearch,quickJoin,quickYears,quickChecks,pasteForm})
Object.assign(chapter,{quickHome:0,quickSearch:1,quickJoin:1,quickYears:1,quickChecks:1,pasteForm:1})
