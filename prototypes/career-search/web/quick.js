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
function pasteForm(){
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
async function pasteContinue(){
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
 return go("fit")
}
function quickHome(){
 if(quizEntry())return quizStart()
 if(titleEntry())return titleLanding()
 const pasteFirst=typeof location!=="undefined"&&new URLSearchParams(location.search).get("utm_content")==="paste_job"
 return '<main tabindex="-1" class="quickHome">'+
 '<section><div class="kicker">Free first draft</div>'+
 (pasteFirst?'<h1>Get a free cover letter and <em>résumé bullets</em></h1><p class="lead">Enter the employer and job title, paste the job description and share one work example. Edit and download both AI drafts. No account or card needed.</p><div class="quickStart">'+btn("Paste a job description","pasteOpen")+aLink("Search for jobs instead","searchInstead","search")+msg+'</div>':
 '<h1>Get a free cover letter and <em>résumé bullets</em> for a job you want</h1>'+
 '<p class="lead">Tell us what you do, then choose a job or paste a posting. AI writes your first draft for free. No account or card needed.</p>'+
 '<div class="quickStart">'+notearea("One thing you’ve done at work","detail","I answered phones and booked appointments.",2)+
 btn("Find jobs near me","quickNext")+pasteAction()+msg+
 importBlock()+small("Choose up to six lines from your résumé to use.")+'</div>')+
 '<a class="quickMap" href="/">Explore career paths instead →</a></section>'+
 '<aside><div class="kicker">How it works</div><h2>You’ve done the work.<br><em>Show it.</em></h2>'+
 '<dl><dt>Example job requirement</dt><dd>Manage appointments and office records</dd>'+
 '<dt>Your experience</dt><dd>I booked meetings for six teachers and kept student files up to date.</dd>'+
 '<dt>Tailored résumé bullet</dt><dd>Managed calendars for six teachers and maintained student records.</dd></dl></aside></main>'
}
function quickSearch(){
 return journey(s.titleEntry?"titleIdeas":"quickHome","Local openings","Where do you want to work?",
  "We’ll check up to two related titles too, using the same pay and distance limits.",
  container(fieldLine("Job title","query","For example, receptionist","text",74)+
  grid(fieldLine("City and state or ZIP","region","Atlanta, GA"),selectLine("Within","range",[5,10,15,20,25,35,50,100].map(n=>[n,n+" miles"])))+
  fieldLine("Minimum hourly pay ($) · optional","floor","Any pay","number")+
  small("We use the lowest posted rate. For full-time salaries, we divide yearly pay by 2,080 hours. Leave blank to see all jobs.")+
  '<label class="strictCommute"><input type="checkbox" id="weekdays" '+(s.weekdays?"checked":"")+'> Full time, Monday through Friday</label>'+
  small("We’ll show jobs with unclear hours separately and hide jobs requiring weekends.")+
  '<label class="strictCommute"><input type="checkbox" id="exactOnly" '+(s.exactOnly?"checked":"")+'> Search only this role</label>'+
  buttonRow(btn(quizEntry()?"Show openings":"Continue","quickFind","primary","search"))+pasteAction(),"quickFields"),false)
}
function quickNext(){
 const text=[s.detail,...s.imports].join(" ").trim()
 if(!text)return fail("Tell us one thing you did at work or choose a line from your résumé.")
 if(/@|https?:|\b\d{3}[- ]\d{2}[- ]\d{4}\b/.test(text))return fail("Leave contact details and links out of your example.")
 if(titleEntry()){
   const rows=titleSuggestions(text)
   if(!rows.length)return fail("Try adding your job title and a specific task, like “I’m a cashier and handle returns.”")
   s.titleEntry=true
   window.jobStudio?.track("outcome","titlesShown",{count:rows.length})
 }
 if(text!==s.quickSource){s.query=suggestTitle(text);s.quickSource=text}
 s.quick=true
 s.role="Work experience"
 s.key="custom"
 s.unit="hour"
 s.strictRadius=true
 s.job=null
 s.result=null
 return go(s.titleEntry?"titleIdeas":"quickSearch")
}
async function quickFind(refresh=false,keepAnswers=false){
 s.query=s.query.trim()
 s.region=s.region.trim()
 if(s.query.length<2||s.query.split(/\s+/).length>8||/[@\d]{3}|@|https?:/i.test(s.query))return fail("Enter a job title, such as office assistant.")
 if(!s.region||!/(?:\d{5}|[a-z]{2,}.+ [a-z]{2,})$/i.test(s.region))return fail("Enter a city and state or a five-digit ZIP code.")
 if($("#floor")?.validity.badInput||s.floor!==""&&!(Number(s.floor)>0&&Number(s.floor)<=2000))return fail("Use an hourly amount, such as 21, or leave it blank.")
 s.loc=s.region;s.radius=s.range
 const key=JSON.stringify([s.query.toLowerCase(),s.region.toLowerCase(),s.range,s.floor,!!s.weekdays,!!s.exactOnly,s.quickSource])
 if(key!==s.reviewKey){
   if(!keepAnswers){s.quickTenure="";s.quickSelections=[]}
   s.reviewKey=key
   s.result=null
 }
 if(refresh)return loadJobs(false,true)
 if(quizEntry())return loadJobs()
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
 return journey(quizEntry()?"results":"quickSearch","Experience · "+s.query,"How long have you done similar work?",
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
function nextRadius(){
 return [5,10,15,20,25,35,50,100].find(n=>n>Number(s.range))
}
function commuteChoice(){
 const miles=nextRadius()
 if(!quizEntry())return ""
 const undo=s.originalRange&&Number(s.range)>Number(s.originalRange)
 if(!miles)return undo?buttonRow(btn("Back to "+Number(s.originalRange)+" miles","quickCloser","secondary","again")):""
 return '<aside class="commuteChoice"><h2>Would you travel farther?</h2><p>Keep your pay and schedule. Only the search radius changes.</p>'+
 btn("Search within "+miles+" miles","quickWider","secondary","search")+
 (undo?aLink("Back to "+Number(s.originalRange)+" miles","quickCloser","again"):"")+"</aside>"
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
   r.unconfirmedPay?Number(r.unconfirmedPay)+(r.unconfirmedPay===1?" opening has":" openings have")+" no comparable starting pay.":""
 ].filter(Boolean).join(" "):""
 const card=(j,checked)=>'<article class="quickJob" data-job="'+esc(j.id)+'" data-met="'+(checked&&jobCheck(j).met)+'"><div><div class="quickPay">'+esc(salary(j))+(j.pay?.[2]==="year"&&+s.floor?" · ≈ "+amount(j.pay[0]/2080)+"/hr at 40 hrs/week":"")+(j.workweek==="confirmed"?" · Full time, Mon–Fri":"")+(['Contract','Part-time'].includes(j.kind)?' · '+esc(j.kind):'')+'</div><h2>'+esc(j.title)+'</h2><p>'+esc(j.company)+' · '+place(j)+(s.originalRange&&j.distance>+s.originalRange?" · Beyond your original "+Number(s.originalRange)+" miles":"")+'</p>'+
  (checked?quickProof(j):"")+'</div>'+
  (checked?btn(recordFor(j)?"View saved draft":"View job",recordFor(j)?"saved:"+j.id:"job:"+j.id,"secondary"):employer(j,"Check posting"))+'</article>'
 const recordFor=j=>historyRows.some(d=>d.job.id===j.id)
 return journey("quickSearch",summary,rows.length?(count?count+(count===1?" job matches":" jobs match")+" your answers":"Compare the openings"):r.partial?"We couldn’t confirm a match yet":s.weekdays?"No confirmed weekday matches":"No matching openings",
  rows.length?count?"We put jobs that match your answers first. Check the full requirements before applying.":"Check what’s missing before you apply. You can change your answers or try a related job title.":pending.length?"Some employers didn’t specify their full schedule. Check their hours below or try a different title.":(+s.floor?"Try a larger radius or remove your pay minimum.":"Try a larger radius or another title."),
  (r.searchedTitles?.length?'<p class="quickReasons">Searched together · '+r.searchedTitles.map(esc).join(" · ")+'</p>':"")+
  (hidden?'<p class="quickReasons">'+(r.searchedTitles?.length?"For "+esc(s.query)+" only · ":"")+esc(hidden)+'</p>':"")+
  '<div class="quickActions">'+btn("Change search","quickSearch","secondary","edit")+
  (rows.some(j=>quickQuestions(j).length)?(quizEntry()?btn(s.quickSelections?.length?"Review my answers":"Check my fit","quickYears"):aLink("Edit answers","quickYears","edit")):"")+
  (+s.floor?aLink("See all pay ranges","quickAll","search"):"")+pasteAction()+'</div>'+
  (r.partial?'<div class="quickPartial" role="status">Some sources didn’t load. '+aLink("Search again","quickRetry","again")+'</div>':"")+
  '<div class="quickList">'+rows.map(j=>card(j,true)).join("")+'</div>'+
  (count<3||s.originalRange?commuteChoice():"")+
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
    '<h3>Your experience</h3>'+(quizEntry()&&!j.pasted?notearea("What did you do at work?","detail",quizExample(),3):list(selected().filter(Boolean).map(esc))+
    aLink(j.pasted?"Edit posting or experience":"Edit experience",j.pasted?"pasteForm":"quickHome","edit"))+
    fieldLine("Your current or previous job title (optional)","priorTitle","Your own title, if you had one")+
    '<div class="quickStory"><span>Optional example</span>'+storyFields()+'</div>'+
    (free&&quizEntry()?small("Your first draft is free. You can edit and download it without an account."):free?'<p class="quickNotice">This job uses your free draft as soon as it’s ready. Edits and downloads stay free. To draft for other jobs, pay $19 once for 30 days. No automatic renewal.</p>':"")+
    buttonRow(btn(label,saved?"saved:"+j.id:"tailor")),"quickFit")+
   '</div><aside>'+jobFacts(j)+'</aside></div>')
}
Object.assign(pages,{quickHome,quickSearch,quickJoin,quickYears,quickChecks,pasteForm})
Object.assign(chapter,{quickHome:0,quickSearch:1,quickJoin:1,quickYears:1,quickChecks:1,pasteForm:1})

// These are search ideas. Only the visitor's own examples go into their application.
function titleEntry(){
 return s.titleEntry || (typeof location!=="undefined" && new URLSearchParams(location.search).get("utm_content")==="next_title")
}
function titleSuggestions(text){
 const groups=[
  [/product manager|product roadmap|prioriti[sz]e features/i,[
   ["Product Owner","Turn customer needs into priorities for an engineering team."],
   ["Product Operations Manager","Coordinate releases and help teams track what happens after launch."],
   ["Product Manager","Use customer feedback to decide what to build next."]]],
  [/dental|patient|copay|medical office/i,[
   ["Medical Receptionist","Help patients check in and manage changes at the front desk."],
   ["Patient Scheduler","Coordinate appointment times with patients and providers."],
   ["Patient Services Representative","Help patients with records, coverage and billing questions."]]],
  [/invoice|accounts payable|vendor payments?|accounts receivable/i,[
   ["Accounts Payable Specialist","Match invoices to orders and resolve differences before payment."],
   ["Accounting Clerk","Enter transactions and look for gaps in payment records."],
   ["Billing Specialist","Use that same attention to detail to check customer bills."]]],
  [/customer orders|coordinate pickups|order entry/i,[
   ["Order Entry Clerk","Record customer requests and resolve issues before orders go out."],
   ["Customer Service Representative","Help customers with delayed orders and returns."],
   ["Office Assistant","Keep records organized and coordinate requests with other teams."]]],
  [/shipment|inventory|warehouse|pick(?:ing|ed)? orders|scan(?:ning|ned)? (?:cartons|packages)|bills of lading/i,[
   ["Inventory Clerk","Track what comes in and out and investigate differences in stock counts."],
   ["Shipping and Receiving Clerk","Compare deliveries with orders and update shipment records."],
   ["Dispatch Coordinator","Use your knowledge of shipments to schedule pickups and update drivers."]]],
  [/student records|meeting minutes|office supplies|coordinate calendars|administrative|spreadsheets?|filing|office assistant/i,[
   ["Administrative Assistant","Keep calendars, documents and meeting details in order."],
   ["Office Coordinator","Coordinate supplies, schedules and requests across a team."],
   ["Records Clerk","Organize files and make sure people can find the right information."]]],
  [/hotel|reservations?|room keys/i,[
   ["Front Desk Coordinator","Handle arrivals, calls and last-minute changes."],
   ["Reservations Agent","Find available times and help guests change bookings."],
   ["Guest Services Agent","Resolve guest requests and coordinate with other departments."]]],
  [/appointment|cancellation|receptionist|front desk|answer(?:ed|ing)? (?:the )?(?:phones|calls)|schedul(?:e|ing) visits/i,[
   ["Scheduling Coordinator","Find new times when plans change and keep everyone’s calendar up to date."],
   ["Receptionist","Help callers book visits and check people in when they arrive."],
   ["Office Assistant","Use those organizing skills to manage calendars, files and follow-ups."]]],
  [/passwords?|help desk|IT support|troubleshoot|support tickets/i,[
   ["IT Support Specialist","Help people get back to work when software or devices fail."],
   ["Help Desk Technician","Guide users through fixes and record what worked."],
   ["Desktop Support Technician","Set up equipment and solve computer problems in person."]]],
  [/cash checks|bank teller|deposits?|balance.*drawer/i,[
   ["Bank Teller","Process deposits and balance cash at the end of a shift."],
   ["Member Services Representative","Help credit union members with transactions and account questions."],
   ["Accounts Receivable Clerk","Match payments to accounts and follow up on differences."]]],
  [/customer|refund|retail|cashier|register|sales associate|stock shelves|support calls|order entry/i,[
   ["Customer Service Representative","Resolve customer questions about orders, returns and charges."],
   ["Order Entry Clerk","Turn customer requests into accurate orders and correct mistakes."],
   ["Customer Support Specialist","Follow up on unresolved issues by phone, email or chat."]]],
  [/\bteacher\b|lesson plans?|classroom|teaching/i,[
   ["Training Coordinator","Organize sessions and materials so new employees can learn on the job."],
   ["Academic Advisor","Help students plan coursework and track progress."],
   ["Instructional Designer","Turn lesson plans into materials others can teach or use independently."]]]
 ]
 const match=groups.find(([pattern])=>pattern.test(text))
 if(match)return match[1]
 const role=e.candidates(text)[0]
 if(!role)return []
 const code=e.occupationCode(role.key,text)
 const options=e.pathways(code).map(r=>[r.query,"Related to "+(role.titles[1]||role.titles[0])+" through "+r.shared.toLowerCase()+". Check the posting for required training or credentials."])
 return options.filter(([name])=>name.length<=74&&name.split(/\s+/).length<=8).slice(0,3)
}
function titleLanding(){
 const example="I book appointments and handle cancellations."
 return '<main tabindex="-1" class="quickHome titleHome"><section><div class="kicker">Free job title finder</div>'+
  '<h1>Find your next <em>job title.</em></h1>'+
  '<p class="lead">Describe your work in a sentence. We’ll suggest job titles and show you local openings for the one you choose.</p>'+
  '<div class="quickStart">'+notearea("What do you do at work?","detail",example,3)+msg+
  btn("Show me job titles","quickNext")+
  '<p class="freeLine">Free · No résumé or signup needed</p>'+importBlock()+'</div></section>'+
  '<aside><div class="kicker">Example</div><h2>“'+example+'”</h2>'+
  '<div class="titleSample">'+titleSuggestions(example).map(([name],i)=>'<div><b>0'+(i+1)+'</b>'+name+'</div>').join("")+'</div></aside></main>'
}
function titleIdeas(){
 if(quizEntry())return quizIdeas()
 const rows=titleSuggestions(s.quickSource)
 return journey("quickHome","Your experience",rows.length===1?"A job title to explore":rows.length+" job titles to explore",
  "Choose a title to look for openings near you. We’ll check the requirements for each job.",
  '<div class="titleChoices">'+rows.map(([name,why],i)=>
   '<button class="titlePick" data-do="pickTitle:'+i+'"><strong>'+esc(name)+'</strong>'+ico("right")+'<span>'+esc(why)+'</span></button>'
  ).join("")+'</div>'+aLink("Search a different title","quickSearch","search"),false)
}
function pickTitle(index){
 const row=(quizEntry()?quizRows():titleSuggestions(s.quickSource))[index]
 if(!row)return
 s.query=row[0]
 window.jobStudio?.track("outcome","titleSelected",{rank:index+1})
 return go("quickSearch")
}
pages.titleIdeas=titleIdeas
chapter.titleIdeas=0

// The quiz only chooses searches. Neither the choices nor posting criteria
// are evidence of tasks an applicant performed.
function quizEntry(){
 return s.quiz===true || typeof location!=="undefined" && new URLSearchParams(location.search).get("utm_content")==="career_quiz"
}
const quizAreas=[
 ["Office & reception","I booked appointments and handled cancellations.","Receptionist","Administrative Assistant","Office Coordinator","Scheduling Coordinator"],
 ["Retail & customer service","I handled returns and answered billing questions.","Customer Service Representative","Accounts Receivable Specialist","Order Entry Clerk","Office Assistant"],
 ["Healthcare","I scheduled patient visits and verified insurance.","Medical Receptionist","Patient Services Representative","Patient Scheduler","Office Assistant"],
 ["Warehouse & logistics","I matched incoming shipments to purchase orders.","Shipping and Receiving Clerk","Inventory Clerk","Warehouse Associate","Order Entry Clerk"],
 ["Technology & IT","I fixed laptop issues and reset passwords.","IT Support Specialist","Desktop Support Technician","Help Desk Technician","Customer Support Specialist"],
 ["Banking & accounting","I balanced cash drawers and checked transactions.","Bank Teller","Accounts Payable Specialist","Accounts Receivable Clerk","Accounting Clerk"],
 ["Hotels & guest services","I managed reservations and room changes.","Front Desk Coordinator","Administrative Assistant","Receptionist","Scheduling Coordinator"],
 ["Other work","I kept records and responded to requests.","Office Assistant","Customer Service Representative","Receptionist","Inventory Clerk"],
 ["Looking for my first job","I organized supplies at a school event.","Office Assistant","Customer Service Representative","Retail Sales Associate","Warehouse Associate"]
]
const quizGoals=[
 ["Weekday hours","Look for full-time jobs from Monday to Friday."],
 ["Higher pay","Set the lowest hourly rate you’d accept."],
 ["Less physical work","Explore jobs with more time at a desk."],
 ["A new field","Try a different use for familiar skills."]
]
const quizTasks={
 "Receptionist":"Welcome visitors, answer calls and book appointments.",
 "Administrative Assistant":"Manage calendars, documents and requests across a team.",
 "Office Coordinator":"Keep meetings, supplies and office services organized.",
 "Scheduling Coordinator":"Book visits and help people find a new time when plans change.",
 "Office Assistant":"Answer calls, organize records and follow up on requests.",
 "Customer Service Representative":"Help customers resolve order and billing problems.",
 "Customer Support Specialist":"Diagnose issues and explain the next steps to customers.",
 "Accounts Receivable Specialist":"Track payments and help customers resolve billing issues.",
 "Order Entry Clerk":"Check order details and correct errors before shipping.",
 "Medical Receptionist":"Check patients in and confirm their appointments.",
 "Patient Services Representative":"Help patients with forms, coverage and visit details.",
 "Patient Scheduler":"Coordinate calendars across clinics and care teams.",
 "Shipping and Receiving Clerk":"Match deliveries with orders and record discrepancies.",
 "Inventory Clerk":"Count stock and investigate differences in records.",
 "Warehouse Associate":"Receive products and prepare orders for shipping.",
 "IT Support Specialist":"Troubleshoot devices and help people regain access.",
 "Desktop Support Technician":"Set up computers and resolve hardware or software issues.",
 "Help Desk Technician":"Walk people through fixes and document support tickets.",
 "Bank Teller":"Handle deposits, explain fees and balance transactions.",
 "Accounts Payable Specialist":"Match invoices to orders and resolve supplier payment issues.",
 "Accounts Receivable Clerk":"Record payments and check customer balances.",
 "Accounting Clerk":"Organize financial records and reconcile transactions.",
 "Front Desk Coordinator":"Coordinate visitors, appointments and incoming requests.",
 "Retail Sales Associate":"Help shoppers compare products and process purchases."
}
function quizRows(){
 const area=quizAreas[s.quizArea]
 const rank=s.quizGoal===2
   ? [ ["Office Assistant","Scheduling Coordinator","Office Coordinator"],["Order Entry Clerk","Customer Service Representative","Accounts Receivable Specialist"],
       ["Patient Scheduler","Office Assistant","Patient Services Representative"],["Order Entry Clerk","Customer Service Representative","Scheduling Coordinator"],
       ["Help Desk Technician","IT Support Specialist","Customer Support Specialist"],["Accounting Clerk","Accounts Payable Specialist","Accounts Receivable Clerk"],
       ["Scheduling Coordinator","Receptionist","Office Assistant"] ][s.quizArea]||["Office Assistant","Customer Service Representative","Order Entry Clerk"]
   : s.quizGoal===3?["Office Assistant","Customer Support Specialist","Order Entry Clerk"].map((t,i)=>area.includes(t)?["Accounts Receivable Clerk","Scheduling Coordinator","Administrative Assistant"][i]:t)
   : (s.quizGoal===1?[3,4,2]:[2,3,4]).map(n=>area[n])
 return rank.map(t=>[t,quizTasks[t]])
}
function quizExample(){
 return quizAreas[s.quizArea]?.[1]||"I kept records and responded to questions."
}
function quizStart(){
 return '<main tabindex="-1" class="quickHome tapHome"><section><div class="kicker">Free career quiz · Atlanta</div>'+
 '<h1>Find your next <em>job title.</em></h1><p class="lead">Two taps. Three job ideas. No signup.</p></section>'+
 '<section><div class="tapCount">Question 1 of 2</div><h2>What kind of work have you done most?</h2>'+
 '<div class="tapList">'+quizAreas.map(([label],i)=>'<button data-do="quizArea:'+i+'"><i>'+quizIcon(i)+'</i>'+label+ico("right")+'</button>').join("")+'</div></section>'+msg+'</main>'
}
function quizIcon(i){
 const paths=["M3 20h18M5 20V4h10v16M15 9h5v11M8 8h1m3 0h.1M8 12h1m3 0h.1M9 20v-4h2v4", "M4 7h16l1 14H3L4 7Zm5 2V6a3 3 0 0 1 6 0v3", "M8 3h8v5h5v8h-5v5H8v-5H3V8h5Z", "M3 7l9-5 9 5v10l-9 5-9-5V7Zm0 0 9 5 9-5m-9 5v10M7.5 4.5l9 5", "M4 4h16v12H4zM2 20h20", "M18 7c-1-4-11-4-11 1 0 5 11 2 11 8 0 5-11 5-12 1M12 2v20", "M3 20h18M5 20V4h10v16M15 9h5v11M8 8h1m3 0h.1M8 12h1m3 0h.1M9 20v-4h2v4", "M5 12h.1M12 12h.1M19 12h.1", "M12 2c0 7 3 10 10 10-7 0-10 3-10 10 0-7-3-10-10-10C9 12 12 9 12 2Z", "M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15l3 3 5-5", "M18 7c-1-4-11-4-11 1 0 5 11 2 11 8 0 5-11 5-12 1M12 2v20", "M6 12V3h12v9M3 10v6h18v-6M7 16v5m10-5v5M7 12h10", "M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15"]
 return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[i]+'"/></svg>'
}
function quizPriority(){
 return journey("quickHome","Question 2 of 2 · "+quizAreas[s.quizArea][0],"What matters most in your next job?","Choose one priority.",
 '<div class="tapList">'+quizGoals.map(([label,hint],i)=>'<button data-do="quizGoal:'+i+'"><i>'+quizIcon(i+9)+'</i><span>'+label+'<small>'+hint+'</small></span>'+ico("right")+'</button>').join("")+'</div>',false)
}
function quizPick(k,i){
 if(k==="quizArea"&&quizAreas[i]){
   if(s.quizArea!==i){
     Object.assign(s,{detail:"",imports:[],priorTitle:"",story:"",query:"",quickSource:"",reviewKey:"",quickSelections:[],quickTenure:"",job:null,result:null,fit:null})
   }
   s.quiz=true;s.quizArea=i
   return go("quizPriority")
 }
 if(k!=="quizGoal"||!quizGoals[i]||!quizAreas[s.quizArea])return
 Object.assign(s,{quizGoal:i,quick:true,titleEntry:true,key:"custom",role:"Work experience",strictRadius:true,unit:"hour",weekdays:i===0,region:s.region||"Atlanta, GA"})
 window.jobStudio?.track("outcome","titlesShown",{count:3})
 go("titleIdeas")
}
function quizIdeas(){
 return journey("quizPriority","Your career map","Three titles to explore",
   "Choose a title to check local openings, pay and hours. You can change the search.",
   '<div class="tapTags">'+aLink(quizAreas[s.quizArea][0],"quickHome","edit")+aLink(quizGoals[s.quizGoal][0],"quizPriority","edit")+'</div>'+
   '<div class="titleChoices">'+quizRows().map(([name,why],i)=>'<button class="titlePick" data-do="pickTitle:'+i+'"><strong>'+esc(name)+'</strong>'+ico("right")+'<span>'+esc(why)+'</span></button>').join("")+'</div>'+
   aLink("Search a different title","quickSearch","search"),false)
}
pages.quizPriority=quizPriority
chapter.quizPriority=0
