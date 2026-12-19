function go(v, stay = false) {
  $("#toast").classList.remove("show");
  const repaint = stay && $("#stage").dataset.step===v;
  s.step = v;
  $("#stage").dataset.step=v;
  if(!repaint)window.jobStudio?.track("step",v);
  if (v !== "draft") recovered = false;

  const top = window.scrollY;
  $("#stage").innerHTML = head() + pages[v]() + foot();
  if((watchList.length||deviceWatches.length)&&["landing","library","map"].includes(v))$("header").insertAdjacentHTML("afterend",'<div id="watchReturn">'+watchButton()+'</div>')
  let career = $('header [data-do="tour"]');
  if (career && v !== "explore")
    career.outerHTML =
      historyRows.length || account
        ? aLink("My applications", "library", "file", "quiet")
        : aLink("Sign in", "signin", "lock", "quiet");
  if (v === "cv") cvPreview();
  if (v === "fit" && (!s.quick || !current()?.pasted) && !s.fit && !s.fitIssue && !record() && (!s.quick || selected().length)) analyze();
  if (v === "explore") fillExplorer();
  if (!stay) {
    window.scrollTo({top:0,left:0,behavior:"instant"});
    $("main").focus({ preventScroll: true });
  } else window.scrollTo({top,left:0,behavior:"instant"});
  document.title =
    $("h1").innerText.replace(/\n/g, " ") + " · My AI Skill Tutor";
}
function fail(m) {
  $("#error").innerText = m;
  $("#error").scrollIntoView({ block: "nearest" });
}
function clearJob() {
  Object.assign(s, {
    lo: "",
    hi: "",
    payUnit: s.unit,
    company: "",
    task: "",
    example: "",
    proof: "",
    gap: -1,
    sample: false,
  });
}
function start(key) {
  Object.assign(s, {
    picked: [],capabilities:[],watchOrigin:"",gapProgress:{},transition:"",changeRole:"",answers:{},hours:"",
    office: false,strictRadius:false,showFarther:false,viewTrack:"move",
    key,
    scope: "",
    keep: "",
    level: 0,
    bridge: "",
    own: "",
  });
  clearJob();
  go("work");
}
function lookup() {
  s.role = s.role.trim();
  if (!s.role && !s.detail.trim())
    return fail("Add a title or one task to continue.");
  if(e.needsContext(s.role,s.detail))return fail("Tell us about one job you’ve done. Replace the example with your own title and one everyday task so we can suggest your next move.")
  if (!s.role) s.role = "My work";
  const matches = e.candidates(s.role);
  if (matches.length > 1) return go("choose");
  start(matches[0]?.key || "custom");
}
document.addEventListener("input", (ev) => {
  const a = ev.target,
    k = a.id;
  if(k==="rehearse"&&s.job){
    s.rehearse=a.value
    s.answersByJob={...s.answersByJob,[s.job.id]:a.value}
    persist()
    return
  }
  if(a.dataset.formStep&&s.step==="handoff"){
    changeApplicationStep(a.dataset.formStep,a.checked)
    $("#formProgress").textContent=applicationProgress().length+" of "+formSteps.length
    persist()
    return
  }
  if(a.dataset.pref==="unit"){
    const box=a.closest(".watchEdit")
    for(const key of ["currentPay","floor"])box.querySelector('[data-pref="'+key+'"]').value=""
    return
  }
  if(k==="exactOnly"){s.exactOnly=a.checked;return}
  if(k==="weekdays"){s.weekdays=a.checked;return}
  if(a.dataset.criterion){
    const choices=new Set(s.quickSelections)
    if(a.checked)choices.add(a.dataset.criterion)
    else choices.delete(a.dataset.criterion)
    s.quickSelections=[...choices]
    return
  }
  if(a.dataset.capability){
    const caps=new Set(s.capabilities||[])
    if(a.checked)caps.add(a.dataset.capability)
    else caps.delete(a.dataset.capability)
    s.capabilities=e.confirmed([...caps]).map(x=>x.id)
    s.fit=null
    return
  }
  if (!k || (!Object.hasOwn(s, k) && !["filter", "group"].includes(k))) return;
  s[k] = ["office","strictRadius","onlyTarget"].includes(k) ? a.checked : a.value;
  if(k==="unit"&&$("#currentPay")){
    $("#currentPay").placeholder=s.unit==="year"?"For example, 65000":"For example, 19"
    $("#floor").placeholder=s.unit==="year"?"For example, 75000":"For example, 22"
    if(s.currentPay||s.floor){
      // A dollar amount must never silently change from hourly to annual.
      s.currentPay=s.floor=$("#floor").value=$("#currentPay").value=""
      $("#payChoice").hidden=$('[data-do="raiseGoal"]').hidden=true
    }
  }
  if(k==="currentPay")$('[data-do="raiseGoal"]').hidden=!(+s.currentPay>0)
  if(k==="floor"&&$("#payChoice"))$("#payChoice").hidden=!(+s.floor>0)
  if (k === "story" && !s.quick) {
    const submit = document.querySelector('[data-do="tailor"]');
    if (submit && (!historyRows.length || signed()))
      submit.textContent = a.value.trim()
        ? "Draft with my example"
        : "Skip and draft";
    persist();
  }
  if ((k.startsWith("cv")||k==="priorTitle") && s.step === "cv") cvPreview();
  if (k === "cvName" && s.step !== "cv") {
    a.removeAttribute("aria-invalid");
    if ($("#signIssue")) $("#signIssue").textContent = "";
    persist();
  }
  if (k === "detail") s.keep = "";
  if (k === "task" || k === "company") {
    s.sample = false;
    s.proof = "";
    s.example = "";
  }
  if (k === "filter" || k === "group") {
    s.page = 0;
    fillExplorer();
  }
  if (k === "role" && $("#typeahead"))
    $("#typeahead").innerHTML = e
      .suggest(s.role)
      .map((v, i) => chip(v, "suggest:" + i))
      .join("");
  if (["lo", "hi", "payUnit"].includes(k))
    $("#comparison").textContent = compared();
});
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && ev.target.id === "role") lookup();
});
async function click(ev) {
  const a = ev.target.closest("button");
  if (!a) return;
  if (a.dataset.field) {
    const k = a.dataset.field,
      i = Number(a.dataset.value);
    if (k === "picked") {
      s.picked = s.picked.includes(i)
        ? s.picked.filter((x) => x !== i)
        : s.picked.concat(i);
      s.keep = "";
    } else {
      if (k === "gap" && s.gap !== i) {
        s.proof = "";
        s.example = "";
      }
      if (k === "goal" && i !== 2) s.keep = "";
      s[k] = i;
    }
    go(s.step, true);
    document
      .querySelector('[data-field="' + k + '"][data-value="' + i + '"]')
      ?.focus({ preventScroll: true });
    return;
  }
  let [k, ...tail] = (a.dataset.do || "").split(":"),
    v = tail.join(":");
  if(k==="searchInstead"){
    const u=new URL(location.href)
    u.searchParams.delete("utm_content")
    history.replaceState(history.state,"",u)
    return go("quickHome")
  }
  if(k==="pasteOpen"){s.pasteFrom=s.step;return go("pasteForm")}
  if(k==="pasteContinue")return pasteContinue()
  if(k==="changeReminder"){
    const enabled=!reminderStatus.enabled
    reminderStatus=await call("application-mail",{enabled,qa:sessionStorage.getItem("studio-qa")==="1"})
    const area=$("#draftReminder")
    if(area)area.innerHTML=reminderStatus.available?reminderChoice():small("Reminders are unavailable. Your search is unchanged.")
    if(reminderStatus.available)toast(reminderStatus.enabled?"Application reminders on":"Application reminders off")
    return
  }
  if(k==="relatedSearch"){
    const title=relatedSearches()[Number(v)]
    if(title){s.query=title;return quickFind()}
    return
  }
  if(k==="quickGuest"){s.guestChoice=true;return go("quickYears")}
  if(k==="quickRegister"){
    if(!authReady)return fail("Please continue as a guest for now.")
    sessionStorage.setItem("login-next","quickJoin")
    sessionStorage.removeItem("login-draft")
    persist()
    location.assign("/sign-up?redirect_url=%2F%3Fsignedin%3D1")
    return
  }
  if(k==="quickCompare"){
    if(s.result&&s.result.query===s.query&&s.result.location===s.region&&questionJobs().some(j=>quickQuestions(j).length))return go("quickChecks")
    return loadJobs()
  }
  if(k==="quickReveal")return quickReveal()
  if(k==="quizArea"||k==="quizGoal")return quizPick(k,Number(v))
  if(k==="pickTitle")return pickTitle(Number(v))
  if(k==="quickNext")return quickNext()
  if(k==="quickWider"||k==="quickCloser"){
    const range=k==="quickCloser"?s.originalRange:nextRadius()
    if(!range)return
    if(!s.originalRange)s.originalRange=s.range
    s.range=String(range)
    if(k==="quickCloser")s.originalRange=""
    return quickFind(false,true)
  }
  if(k==="quickFind")s.originalRange=""
  if(k==="quickFind"||k==="quickRetry")return quickFind(k==="quickRetry")
  if(k==="quickAll"){s.floor="";return quickFind()}
  if(k==="jobMail"){
    if(!watchCloud||!watchMail.available||!watchList.length)return
    const r=await call("watch",{op:"mail",enabled:v==="on"})
    watchMail.subscribed=r.subscribed===true
    go("watches",true)
    return toast(watchMail.subscribed?"Job emails are on":"Job emails stopped")
  }
  if(k==="moveWatch"){
    const guest=deviceWatches.find(w=>w.id===v)
    if(!watchCloud||!guest||guest.paused||!deviceKey)return
    const {watch}=await call("watch",{op:"save",spec:guest.spec,muted:guest.muted,seen:guest.seen})
    if(!watchList.some(x=>x.id===watch.id))putWatch([watch,...watchList])
    deviceWatches=deviceWatches.filter(w=>w.id!==v)
    try{
      const other=JSON.parse(localStorage.getItem(deviceKey)||"[]").filter(w=>w.id!==v)
      localStorage.setItem(deviceKey,JSON.stringify(other))
    }catch{}
    go("watches",true)
    return toast("Search moved to your account")
  }
  if(k==="tryWatch"){
    const [id,option]=tail,w=watchList.find(x=>x.id===id)
    if(!w||w.paused)return
    const result=await call("watch",{...(watchCloud?{id}:w),op:"compare",option})
    if(!watchList.includes(w))return
    watchComparisons[id]=result
    return go("watches",true)
  }
  if(k==="closeCompare"){
    delete watchComparisons[v]
    return go("watches",true)
  }
  if(k==="reviseWatch"||k==="useWatch"){
    const w=watchList.find(x=>x.id===v)
    if(!w||w.paused)return
    let changes
    if(k==="useWatch"){
      const choice=e.comparisons(w.spec).find(o=>o.key===watchComparisons[v]?.option)
      if(!choice)return
      const {criteria,radius,precise,related}=w.spec
      changes={criteria,radius,precise,related,...choice.change}
    }else{
      const form=a.closest(".watchEdit")
      const field=key=>form.querySelector('[data-pref="'+key+'"]')
      const criteria={}
      for(const key of ["unit","floor","currentPay","years","education"]){
        if(!field(key).reportValidity())return
        criteria[key]=field(key).value
      }
      if(+criteria.years>80)throw Error("Check how many years you’ve worked in this field.")
      criteria.capabilities=[...form.querySelectorAll("[data-work]:checked")].map(el=>el.dataset.work)
      changes={criteria,radius:+field("radius").value,precise:field("precise").checked,related:field("related").checked}
    }
    const {watch,jobs,otherCount,checks}=await call("watch",{...(watchCloud?{id:w.id}:w),op:"revise",changes})
    if(!watchList.includes(w))return
    if(!watchCloud&&watchList.some(x=>x!==w&&x.id===watch.id))throw Error("You already saved this search.")
    putWatch(watchList.map(x=>x===w?watch:x))
    delete watchComparisons[w.id]
    delete watchResults[w.id]
    delete watchOtherCount[w.id]
    delete watchChecks[w.id]
    watchChecks[watch.id]=checks
    if(s.originWatch===w.id)s.originWatch=watch.id
    watchResults[watch.id]=jobs
    watchOtherCount[watch.id]=otherCount
    go("watches",true)
    return toast("Search updated")
  }
  if(k==="widerWatch"){
    const w=watchList.find(x=>x.id===v)
    if(!w)return
    const {jobs}=await call("watch",{op:"explore",...(watchCloud?{id:w.id}:w)})
    if(!watchList.includes(w))return
    watchResults[w.id]=jobs
    delete watchComparisons[w.id]
    watchOtherCount[w.id]=0
    return go("watches",true)
  }
  if(k==="watchJob"||k==="hideWatch"){
    const [id,jobId]=tail,w=watchList.find(x=>x.id===id)
    const j=watchResults[id]?.find(x=>x.id===jobId)||watchComparisons[id]?.jobs.find(x=>x.id===jobId)
    if(!j||!w)return
    if(k==="hideWatch"){
      const next=watchCloud?(await call("watch",{op:"hide",id,jobId})).watch:{...w,muted:[...(w.muted||[]),jobId].slice(-128),unread:w.unread.filter(x=>x!==jobId)}
      putWatch(watchList.map(x=>x.id===id?next:x))
      watchResults[id]=watchResults[id].filter(x=>x.id!==jobId)
      if(watchComparisons[id])watchComparisons[id].jobs=watchComparisons[id].jobs.filter(x=>x.id!==jobId)
      delete watchChecks[id]
      return go("watches",true)
    }
    beginSavedApplication(w,j)
    return go("watchProfile")
  }
  if(k==="watchFit"){
    if(!s.role.trim()||!selected().length||e.needsContext(s.role,s.detail))return fail("Add your role and one task you’ve done so we can compare them with this opening.")
    s.fit=null
    s.fitIssue=false
    return go("fit")
  }
  if(["watches","closeWatches","saveWatch","checkWatch","pauseWatch","deleteWatch","readWatch"].includes(k))return manageWatch(k,v)
  if(k==="accessOnly"){s.accessOnly=!s.accessOnly;return go("results",true)}
  if(k==="raiseGoal"||k==="clearPay"){
    if(k==="clearPay"){
      s.currentPay=s.floor=$("#currentPay").value=$("#floor").value=""
      $("#payChoice").hidden=$('[data-do="raiseGoal"]').hidden=true
      s.onlyTarget=false
      $("#loc").focus()
    }else if(+s.currentPay>0){
      s.floor=$("#floor").value=String(Math.ceil(+s.currentPay*110-1e-7)/100)
      $("#payChoice").hidden=false
      $("#floor").focus()
    }
    return
  }
  if(k==="prepDone"){
    const [id,key]=tail
    if(!/^[a-zA-Z0-9_-]+$/.test(id)||!a.closest(".gapGuide"))return
    const done=a.getAttribute("aria-pressed")==="true"
    const list=s.gapProgress?.[id]||[]
    s.gapProgress={...s.gapProgress,[id]:done?list.filter(x=>x!==key):list.concat(key)}
    a.setAttribute("aria-pressed",String(!done))
    persist()
    return
  }
  if(k==="detailCheck"||k==="redoCheck"){
    const [id,key,choice]=tail
    const j=s.step==="watchProfile"&&s.job?.id===id?s.job:s.result?.jobs.find(row=>row.id===id)
    if(!j||!/^[a-zA-Z0-9_-]+$/.test(id))return
    if(k==="redoCheck")j.replies={}
    else{
      const question=j.screen.questions.find(q=>q.key===key)
      if(!question||!(key==="detail"?["skip","save"]:["yes","no","skip"]).includes(choice))return
      const input=a.closest(".quickCheck").querySelector("input")
      const text=choice==="save"?input?.value.trim().slice(0,220):""
      if(choice==="save"&&!text){input?.focus();return}
      j.replies={...j.replies,[key]:{choice,text}}
    }
    if(s.step==="watchProfile")return go("watchProfile",true)
    const before=a.closest(".quickCheck").getBoundingClientRect().top
    const open=[...document.querySelectorAll(".otherMatches[open]")].map(d=>d.id)
    go("results",true)
    for(const item of open){const d=document.getElementById(item);if(d)d.open=true}
    const card=document.querySelector('[data-vacancy="'+id+'"] .quickCheck')
    if(card){
      const section=card.closest("details")
      if(section)section.open=true
      card.focus({preventScroll:true})
      window.scrollBy(0,card.getBoundingClientRect().top-before)
    }
    return
  }
  if(k==="scope"||k==="radiusmore"){
    s.accessOnly=false
    if(!s.result)return
    if(k==="radiusmore"){
      if(!s.result.jobs.some(j=>onTrack(j,s.viewTrack)&&j.outside)){
        s.viewTrack=["move","current","skills"].find(k=>k!==s.viewTrack&&s.result.jobs.some(j=>onTrack(j,k)&&j.outside))||"move"
        s.showFarther=true
      }else s.showFarther=!s.showFarther
    }
    else if(["current","move","skills"].includes(v)){s.viewTrack=v;s.showFarther=false}
    go("results",true)
    const chosen=$('[data-do="'+a.dataset.do+'"]')
    chosen?.focus({preventScroll:true})
    if(k==="radiusmore"&&s.showFarther)$(".fartherSection")?.scrollIntoView({block:"start"})
    return
  }
  if(k==="choosepath"){
    if(v&&v!==suggestedChange()?.id)return
    if(s.transition!==v){s.transition=v;s.answers={}}
    return go("goals",true)
  }
  if(k==="routecheck")return go(chosenChange()?"routecheck":"goals")
  if(k==="answer"){
    const [key,value]=tail
    const q=chosenChange()?.questions.find(q=>q.id===key)
    if(!q||value&&!q.options.some(x=>x[0]===value))return
    s.answers={...s.answers,[key]:value}
    go("routecheck",true)
    document.querySelector('[data-do="answer:'+key+':'+value+'"]')?.focus({preventScroll:true})
    return
  }
  if(k==="classic"||k==="month"||k==="future")return go(k);
  if(k==="path"||k==="searchpath"){
    const plan=plans().find(r=>r.id===v);
    if(!plan)return;
    s.lane=v;
    reportMove("view");
    s.destination={query:plan.title,code:plan.code};s.region=s.loc;
    s.range=s.radius;s.query=plan.title;s.result=null;go("results");
    return loadJobs();
  }
  if(k==="week"||k==="mile"){
    const prop=k==="week"?"weeks":"miles";
    const done=new Set(s[prop]||[]);
    if(done.has(+v))done.delete(+v);else done.add(+v);
    s[prop]=[...done];reportMove("progress");
    return go(s.step,true);
  }
  if(k==="makework"){
    if([0,1,2].some(i=>!s["sample"+i].trim()))return fail("Answer each question to finish your sample.");
    s.sampleReady=true;
    s.weeks=[...new Set([...(s.weeks||[]),0])];reportMove("progress");
    return go("month",true);
  }
  if(k==="samplefile"){
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([sampleText(plans()[1])],{type:"text/plain;charset=utf-8"}));
    a.download="practice-sample.txt";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);return;
  }
  if(k==="editsample"){s.sampleReady=false;return go("month",true)}
  if(k==="forgetlead"){
    const saved=s.savedLeads.find(r=>r.id===v);
    if(saved)reportMove("unsave",saved);
    s.savedLeads=s.savedLeads.filter(o=>o.id!==v);return go("map",true);
  }
  if(k==="feedback"){
    const expanded=[...document.querySelectorAll(".otherMatches[open]")].map(d=>d.id);
    const job=s.result.jobs[+tail[1]],kind=tail[0];
    if(!job)return;
    if(kind==="wrong"){
      const ids=new Set(s.dismissed||[]);
      if(ids.has(job.id))ids.delete(job.id);else ids.add(job.id);
      s.dismissed=[...ids];
      reportMove("wrong",job,ids.has(job.id));
    }else{
      s.savedLeads=(s.savedLeads||[]).filter(j=>j.id!==job.id);
      if(kind==="save"){
        const {title,company,url,id,source}=job;
        s.savedLeads.unshift({title,company,url,id,source});
      }
      reportMove(kind,job);
    }
    go("results",true);
    for(const id of expanded){const d=document.getElementById(id);if(d)d.open=true;}
    return;
  }
  if(k==="outcome"){
    s.outcomes||={};
    const set=s.outcomes[s.job.id]!==v;
    s.outcomes[s.job.id]=set?v:"";
    reportMove(v,s.job,set);
    return go("handoff",true);
  }
  if (k === "usecv") {
    const lines = pendingImport
      .flatMap((x, i) =>
        $("#choice" + i).checked ? [$("#line" + i).value.trim()] : [],
      )
      .filter(Boolean);
    if (!lines.length || lines.length > 6)
      return fail("Choose one to six lines or skip for now.");
    if (lines.some((x) => /@|https?:|\b\d{3}[- ]\d{2}[- ]\d{4}\b/.test(x)))
      return fail("Remove contact details from the selected lines.");
    s.imports = lines;
    s.cvName = importName;
    s.cvContact = importContact;
    if (importFrom === "intro") s.role = $("#suggestedRole").value.trim();
    pendingImport = [];
    s.fit = null;
    s.fitIssue = false;
    if (importFrom === "quickHome"){s.detail="";return quickNext()}
    if (importFrom === "intro" && s.role) return lookup();
    return go(importFrom);
  }
  if (k === "forgetcv") {
    s.imports = [];
    s.fit = null;
    s.fitIssue = false;
    s.cvName = s.cvContact = "";
    return go(s.step);
  }
  if (k === "signin" || (k === "checkout" && !account)) {
    if (!authReady)
      return fail("Sign-in is unavailable. Your draft is still saved here.");
    // Keep only an opaque pointer across an owner change. A fresh status
    // response must prove access before we can reopen this application.
    if(s.step==="draft"&&s.job?.id)sessionStorage.setItem("login-draft",s.job.id)
    else sessionStorage.removeItem("login-draft")
    sessionStorage.setItem(
      "login-next",
      k === "checkout" ? "checkout" : s.step,
    );
    persist();
    location.assign(window.jobStudio ? "/sign-in?redirect_url=%2F%3Fsignedin%3D1" : "/account");
    return;
  }
  if (k === "signout") {
    if(!window.jobStudio)await call("logout");
    // Login state changes on the next page. Suppress the click handler's
    // final save and any late requests while the browser is navigating.
    signingOut = true;
    const owner = sessionStorage.getItem("owner");
    if (owner) sessionStorage.removeItem("career-search:from:" + owner);
    sessionStorage.removeItem("national-preview-v1");
    sessionStorage.removeItem("login-next");
    sessionStorage.removeItem("login-draft");
    sessionStorage.removeItem("owner");
    location.replace(window.jobStudio?"/sign-out":"/");
    return;
  }
  if (
    editing &&
    s.step === "draft" &&
    ["resume", "handoff", "letterpdf", "copy"].includes(k)
  )
    return fail("Save your edits or cancel before leaving this draft.");
  if (k === "resume") {
    cvFrom = s.step;
    return go("cv");
  }
  if (
    ["letterpdf", "copy"].includes(k) &&
    !s.cvName.trim() &&
    !manualSignature(currentDraft().body)
  ) {
    if (s.step !== "draft" || editing) {
      editing = false;
      go("draft");
    }
    const signer = $("#cvName");
    if (signer) {
      signer.setAttribute("aria-invalid", "true");
      $("#signIssue").textContent =
        "Add your name to sign the letter before you copy or download it.";
      signer.focus();
      signer.scrollIntoView({ block: "center" });
      return;
    }
    return fail(
      "Add your name below the letter so it’s signed when you send it.",
    );
  }
  if (k === "letterpdf") return pdfDownload(true);
  if (k === "pdf") {
    if (
      !s.cvName.trim() ||
      !s.cvContact.trim() ||
      !s.cvCompany.trim() ||
      !s.cvDates.trim()
    )
      return fail(
        "Add your name, a way to reach you, employer and dates to finish the résumé.",
      );
    return pdfDownload(false);
  }
  if(k==="copyField"&&s.step==="handoff"){
    const field=applicationFields().find(item=>item.key===v)
    if(field)return copy(field.text)
    return
  }
  if (k === "copyanswer")
    return s.rehearse?.trim()
      ? copy(s.rehearse)
      : fail("Write your answer first.");
  if (k === "strengthen") {
    if (!s.inputFocus.trim())
      return fail("Add a real example to update your application.");
    const profile = {
      ...record().profile,
      accomplishment: s.inputFocus.trim(),
      items: [s.inputFocus, ...record().profile.items],
    };
    const r = await call("draft", { id: s.job.id, profile, revise: true });
    keepRow(r.draft);
    s.inputFocus = "";
    return go("draft");
  }
  if (k === "applied" || k === "undoapply") {
    const r = await call("stage", {
      id: s.job.id,
      stage: k === "applied" ? "applied" : "draft",
    });
    keepRow(r.draft);
    reportMove("applied",s.job,k==="applied");
    return go("handoff");
  }
  if (k === "explore" && s.step === "explore") return go(s.from || "landing");
  if (k === "intro" && s.step === "work") {
    return go("intro");
  }
  if (
    k === "intro" ||
    k === "landing" ||
    k === "goals" ||
    k === "map" ||
    k === "choose" ||
    k === "work"
  )
    return go(k);
  if (k === "reset") {
    previousSearch=null
    s = blank();
    editing = false;
    s.quick=location.pathname==="/apply";
    return go(s.quick?"quickHome":"landing");
  }
  if (k === "tour" || k === "explore") {
    if (s.step === "explore") return go(s.from || "landing");
    s.from = s.step;
    s.group = "interview";
    s.filter = "";
    s.page = 0;
    return go("explore");
  }
  if (k === "more" || k === "prev") {
    s.page += k === "more" ? 1 : -1;
    fillExplorer();
    $("#explist").scrollIntoView();
    return;
  }
  if (k === "try") {
    previousSearch=null
    s = blank();
    s.role = e.byId(v).titles[0];
    return start(v);
  }
  if (k === "openfree") {
    previousSearch=null
    s = blank();
    return go("intro");
  }
  if ((k === "demo" && v === "0") || k === "example") return warehouse();
  if (k === "demo" && ex[v]?.[1] === "product") {
    s = {
      ...blank(),
      role: "Product Manager",
      key: "product",
      picked: [1, 2, 3],
      detail:
        "I managed checkout for an online store. I used customer feedback and weekly usage reports to plan improvements. I worked with engineers on API design and shipped features across web and mobile.",
      scope:
        "I set priorities with engineering and design and led launches for four years.",
      level: 3,
      unit: "year",
      loc:"78701",floor:"150000",currentPay:"135000",years:"4",education:"3",limits:"Hybrid in Austin, up to three days a week in the office",
      goal: 1,
    };
    return go("work");
  }
  if (k === "demo") {
    previousSearch=null
    s = blank();
    s.role = ex[v][0];
    if (v == 5)
      s.detail =
        "I coordinate rooftop garden visits and help visitors choose plants.";
    return start(ex[v][1]);
  }

  if (k === "lookup") return lookup();
  if (k === "pick") return start(e.candidates(s.role)[v].key);
  if (k === "suggest") {
    s.role = e.suggest(s.role)[v];
    $("#role").value = s.role;
    $("#typeahead").innerHTML = "";
    return;
  }
  if (k === "custom") return start("custom");
  if (k === "priorities") {
    if (!selected().length)
      return fail("Select a task or add one in your own words.");
    if ($("#bridge") && s.bridge === "")
      return fail("Choose the type of work you want to keep.");
    if ($("#bridge") && s.bridge === "11" && !s.own.trim())
      return fail("Add a job or search phrase you want to explore.");
    if ($("#bridge") && s.bridge === "11" && s.own.trim()) s.own = s.own.trim();
    if (!s.floor && !s.currentPay && ["product", "desk", "teaching"].includes(careerKind()))
      s.unit = "year";
    const suggestion=suggestedChange()
    if(suggestion&&s.changeRole!==s.role){
      s.transition=suggestion.id;s.answers={};s.changeRole=s.role
      if(s.office&&suggestion.id==="logistics")s.answers.desk="yes"
    }
    return go("goals");
  }
  if (k === "keep") {
    s.keep = selected()[v];
    $("#keeptext").textContent = "Keep · " + s.keep;
    return;
  }

  if (k === "build") {
    if (s.goal < 0) return fail("Pick the reason that matters most to you.");
    if(s.years!==""&&(!/^\d{1,2}(?:\.\d)?$/.test(s.years)||+s.years>80))return fail("Enter your years of related experience, or leave this blank.");
    if (!$("#currentPay").checkValidity()||!$("#floor").checkValidity())
      return fail("Enter a positive amount or leave it blank.");
    if([s.currentPay,s.floor].some(x=>x!==""&&(+x<=0||s.unit==="hour"&&+x>2000||s.unit==="year"&&+x<100||+x>10000000)))return fail("Check the pay amounts. Choose per hour or per year, or leave them blank.")
    if (s.goal === 2 && !s.avoid.trim())
      return fail(
        "Name one task that’s changing or choose a different priority.",
      );
    if(chosenChange())return go("routecheck")
  }
  if(["build","finishroute","skiproute"].includes(k)){
    if(k==="skiproute")s.answers={}
    if(s.transition==="logistics")s.office=s.answers?.desk==="yes"
    const info=await call("locate", {location:s.loc,code:e.occupationCode(s.key,s.role),years:s.years,currentPay:s.currentPay});
    const signature=[s.role,s.key,s.transition,s.hours,JSON.stringify(answered().answers),s.office,s.level,s.goal,s.scope,s.own,s.bridge,...selected()].join("|");
    if(signature!==s.signature)Object.assign(s,{sampleReady:false,sample0:"",sample1:"",sample2:"",weeks:[],miles:[],signature});
    s.lane="now";
    s.destination=null;
    s.market=info.market;
    s.reference=info.reference;
    s.query = "";
    s.result = null;
    go("map");
    return;
  }
  if (k === "bridgejob" || (k === "job" && v.length < 3)) {
    s.lane="now";
    s.destination = k === "bridgejob" ? adjacent()[+v] : null;
    s.query = s.destination ? s.destination.query : options()[+v].name;
    s.region = s.loc;
    s.range = s.radius;
    s.result = null;
    go("results");
    return loadJobs();
  }
  if (k === "direct") {
    s.lane="now";s.destination=null;
    s.region = s.loc;
    s.query = "";
    s.range = s.radius;
    s.result = null;
    go("results");
    $("#query").focus();
    return;
  }
  if (k === "search" || k === "nation" || k === "morejobs" || k === "refresh") {
    if (k === "nation") {
      s.region = "";
      go("results");
    }
    return loadJobs(k === "morejobs", k === "refresh");
  }
  if (k === "job") {
    s.story = "";
    s.interest="";
    s.fit = null;
    s.fitIssue = false;
    s.rehearse = "";
    s.inputFocus = "";
    s.watchOrigin=""
    s.job = s.result.jobs.find((j) => j.id === v);
    if(!s.job)return fail("Choose an opening again.")
    reportMove("choice",s.job)
    s.rehearse=s.answersByJob?.[v]||"";
    s.editing = false;
    return go("fit");
  }
  // Opening the pass offer is not a generation. Keep the server-side
  // entitlement check for every actual write, even for racing tabs.
  if (k==="tailor"&&s.quick&&historyRows.length&&!record()&&!signed())return go("wall")
  if (k === "tailor") return tailor();
  if (k === "saved") {
    const d = historyRows.find((d) => d.job.id === v);
    s.job = d.job;
    s.priorTitle=d.profile.role==="Work experience"?"":d.profile.role;
    s.rehearse = s.answersByJob?.[v]||"";
    s.inputFocus = "";
    s.fit = null;
    editing = false;
    return go("draft");
  }
  if (k === "editBullets") {
    editing = true;
    go("draft");
    $("#resume").focus();
    return;
  }
  if (k === "edit" || k === "cancel") {
    editing = k === "edit";
    return go("draft", true);
  }
  if (k === "save") {
    const row = await call("save", {
      id: s.job.id,
      resume: $("#resume").value,
      letter: $("#letter").value,
    });
    keepRow(row.draft);
    editing = false;
    return go("draft");
  }
  if (k === "pdf") return pdfDownload();
  if (k === "notes") {
    const j = current(),
      d = record(),
      x = currentDraft();
    return download(
      [
        j.title,
        j.company,
        j.url,
        "",
        x.resume,
        "",
        x.letter,
        "",
        "Check before applying",
        d.verify,
        "",
        "Interview practice",
        d.interviewQuestion,
        "",
        "Question to ask",
        d.askTheEmployer,
      ].join("\n"),
      "My-application-notes",
    );
  }
  if (k === "copy") return copy(currentDraft().letter);
  if (k === "handoff") {
    const r = await call("check", { id: s.job.id });
    s.job = r.job;
    return go("handoff");
  }
  if (k === "another") {
    if (!s.result) return go(s.quick?"quickHome":"intro");
    go("results");
    return;
  }
  if (k === "checkout") {
    try {
      const response = await call("checkout", { id: s.job.id });
      location.assign(response.url);
    } catch (error) {
      $("#stripeinfo").innerHTML =
        note("Checkout is unavailable", esc(error.message), "warm") +
        buttonRow(
          aLink("Retry", "checkout", "again"),
        );
    }
    return;
  }
  if (Object.hasOwn(pages, k)) {
    editing = false;
    return go(k);
  }
}
function warehouse() {
  s = {
    ...blank(),
    role: "Warehouse worker",
    key: "warehouse",
    picked: [4, 5],
    detail:
      "I updated inventory records in Excel, checked quantities and totals, and handled part requests from coworkers.",
    scope:
      "For two years, I answered calls from other departments and filed inventory paperwork for the warehouse team.",
    level: 2,
    goal: 0,
    office: true,
    limits: "",currentPay:"18",floor:"21",years:"2",education:"1",
    loc: "60540",
    radius: "25",
  };
  go("work");
}
function keepRow(d) {
  let n = historyRows.findIndex((x) => x.job.id === d.job.id);
  if (n < 0) historyRows.push(d);
  else historyRows[n] = d;
}
let signingOut = false;
function persist() {
  if (signingOut || s.step === "importReview") return;
  sessionStorage.setItem("national-preview-v1", JSON.stringify(s));
}
let activeSearch
async function readSearch(stream,progress){
  const reader=stream.getReader()
  const decoder=new TextDecoder()
  let buffer=""
  try{
    for(;;){
      const {done,value}=await reader.read()
      buffer+=decoder.decode(value,{stream:!done})
      const lines=buffer.split("\n")
      buffer=lines.pop()
      for(const text of lines){
        if(!text)continue
        const event=JSON.parse(text)
        if(event.error)throw Error(event.error)
        if(event.result)return event.result
        if(event.card)progress(event.card)
      }
      if(done)throw Error("The connection stopped. Try your search again.")
    }
  }finally{reader.releaseLock()}
}
async function call(k, data = {}, progress, stop) {
  const r = await fetch((window.jobStudio?"/api/tools/job-studio/":"/api/") + k, {
    method: "POST",
    headers: { "Content-Type": "application/json",...(progress?{Accept:"application/x-ndjson"}:{}) },
    body: JSON.stringify(data),
    signal: stop||AbortSignal.timeout(166000),
  });
  const o = progress&&r.headers.get("Content-Type")?.startsWith("application/x-ndjson")?
    await readSearch(r.body,progress):await r.json();
  if (!r.ok) throw Error(o.error || "Request unavailable.");
  window.jobStudio?.track("request",k,{count:o.jobs?.length,matched:o.jobs?.filter(j=>j.screen?.match).length,gate:o.gate===true});
  return o;
}
async function loadJobs(more = false, refresh = false) {
  if (s.query.trim().length < 2) return fail("Enter a job title.");
  let old = s.result;
  const page =
    more &&
    old &&
    old.query === s.query &&
    old.location === s.region &&
    old.radius === s.range
      ? old.page + 1
      : 1;
  const q = {
    title: s.query,
    reverse:true,reach:s.lane==="month"||s.lane==="future",
    compare:!s.quick&&s.lane==="now"&&s.destination?.query===s.query&&page===1,
    currentTitle:s.role,focused:!!s.quick,autoRelated:!!s.quick&&!s.exactOnly,onlyTarget:+s.floor>0,strictRadius:!!s.strictRadius,
    transition:chosenChange()&&s.lane==="now"&&s.destination?.query===s.query?s.transition:"",
    entry:!s.quick&&s.lane==="now",
    location: s.region,
    radius: s.range,
    page,
    refresh,
    criteria:{answers:answered().answers,hours:s.hours,code:s.region===s.loc?s.market?.code:null,currentPay:s.currentPay,floor:s.floor,unit:s.unit,years:s.years,education:s.education,office:s.office,history:[s.quick?"":s.role,s.scope,...selected()].join(". ").slice(0,2100),limits:s.limits}
  };
  // Give the fastest checked postings a place in the page immediately.
  // Qualification, pay and the final order arrive together at the end.
  const started=performance.now()
  const task=activeSearch=new AbortController()
  const stop=AbortSignal.any([task.signal,AbortSignal.timeout(55000),...(typeof signal==="undefined"?[]:[signal])])
  const target=s.destination?.query===q.title?s.destination.code:null
  const context=target&&!more?call("locate",{location:q.location,code:target}).catch(()=>null):null
  let r,shown=0
  const panel=document.createElement("section")
  panel.className="searchPulse"
  panel.innerHTML='<div class="searchState"><div><strong role="status">Checking employer sites…</strong><p>'+esc(q.title)+' · '+esc(q.location||"United States")+'</p></div>'+
    aLink("Edit search","cancelSearch","edit")+'</div><div class="pulseLine"></div><div class="earlyList" aria-live="polite"></div>'
  const main=$("main")
  const anchor=more?main.querySelector('[data-do="morejobs"]')?.parentElement:main.querySelector(".resultActions,.find7,.twoTracks,.editSearch")
  if(anchor)anchor.before(panel)
  else main.append(panel)
  if(!more){
    main.classList.add("searchingJobs")
    if(panel.getBoundingClientRect().top>innerHeight*0.65||panel.getBoundingClientRect().top<0)panel.scrollIntoView({block:"center"})
  }
  const update=card=>{
    if(stop.aborted||activeSearch!==task||!panel.isConnected||s.quick&&s.weekdays)return
    if(!shown){
      window.jobStudio?.track("search","firstOpening",{ms:Math.round(performance.now()-started)})
      panel.querySelector("strong").textContent="Checking requirements and pay…"
    }
    shown++
    panel.querySelector(".earlyList").insertAdjacentHTML("beforeend",earlyCard(card))
  }
  try{
    r=await call("jobs",q,more?undefined:update,stop)
    if(stop.aborted||activeSearch!==task)return
    window.jobStudio?.track("search","ranked",{ms:Math.round(performance.now()-started),count:r.jobs.length})
  }catch(error){
    if(task.signal.aborted||activeSearch!==task)return
    if(stop.aborted)throw Error("This search took too long. Try a shorter job title or a nearby city.")
    throw error
  }finally{
    if(activeSearch===task)activeSearch=null
    main.classList.remove("searchingJobs")
    panel.remove()
  }
  if (page > 1)
    r.jobs = [
      ...old.jobs,
      ...r.jobs.filter((j) => !old.jobs.some((x) => j.id === x.id)),
    ];
  if(!more){
    s.showFarther=false
    s.accessOnly=false
    s.viewTrack=firstTrack(r)
  }
  s.result = {
    ...r,transition:q.transition,
    outlook:more?old.outlook:null,
    query: q.title,
    location: q.location,
    radius: q.radius,
    page:q.page,
  };
  if(more) s.result.sources=old.sources||r.sources;
  if(s.quick&&!quizEntry()&&!more&&questionJobs().some(j=>quickQuestions(j).length))return go("quickChecks")
  go("results", more);
  const visible=s.quick?questionJobs():r.jobs.filter(j=>j.availability?.status==="open"&&!j.outside)
  window.jobStudio?.track("outcome","results",{results:true,count:visible.length,partial:!!r.partial,quick:!!s.quick});
  // Slow occupational statistics should never block the job list.
  const owner=s.result
  if(context)context.then(info=>{
    if(!info?.market||owner!==s.result)return
    owner.outlook=info.market
    if(s.lane==="future")s.goalMarket=info.market
    if(s.step==="results"&&s.viewTrack==="move"&&!$(".targetOutlook")){
      $("#marketAfterJobs")?.insertAdjacentHTML("beforeend",outlookDetails(info.market))
    }
  })
  for(const job of s.result.jobs.filter(j=>!j.outside&&(!j.track||onTrack(j,s.viewTrack))&&j.screen?.experienceFit&&!(s.dismissed||[]).includes(j.id)).slice(0,3)){
    if(!more||!old.jobs.some(x=>x.id===job.id))reportMove("view",job);
  }
}
async function tailor() {
  const profile = applicant();
  if(s.quick&&quizEntry()&&!profile.items.length)return fail("Add a task or work example so the letter can draw on your experience.")
  persist();
  const r = await call("draft", { id: s.job.id, profile });
  if (r.gate) {
    s.connected = r.connected;
    return go("wall");
  }
  keepRow(r.draft);
  editing = false;
  go("draft");
  if(r.created===true)reportMove("drafted",s.job);
}
function reportMove(action,job,active=true){
  const i=job?(s.result?.jobs||[]).findIndex(x=>x.id===job.id):-1;
  const props=e.outcome(s.lane||"now",action,i,job?.source,job?.id);
  if(props)window.jobStudio?.track("outcome",action,{...props,active,quick:!!s.quick});
}
const loading = {
  pasteContinue:"Preparing your posting…",
  moveWatch:"Saving to your account…",jobMail:"Updating job emails…",
  tryWatch:"Checking other options…",useWatch:"Updating your search…",reviseWatch:"Updating your search…",
  checkWatch:"Checking employer sites…",saveWatch:"Saving your search…",
  finishroute:"Building your career map…",skiproute:"Building your career map…",
  path:"Opening your path…",searchpath:"Comparing live openings…",bridgejob:"Checking local openings…",
  strengthen: "Revising your application and checking the new details…",
  tailor:
    "Writing your letter and checking each claim against your experience…",
  search: "Finding openings on employer sites…",
  job: "Checking local openings…",
  refresh: "Refreshing openings…",
  morejobs: "Loading more openings…",
  handoff: "Rechecking the opening…",
  checkout: "Opening secure checkout…",
  connect: "Starting secure pairing…",
  recheck: "Checking Stripe…",
};
document.addEventListener("click", async (ev) => {
  const a = ev.target.closest("a");
  if(a?.dataset.application){
    reportMove("handoff",s.job);
    if(s.step==="handoff"&&record())reportMove("employer",s.job)
  }
  if (
    a?.dataset.application &&
    $("#visited") &&
    record()?.stage !== "applied"
  ) {
    call("stage", { id: s.job.id, stage: "started" })
      .then((x) => keepRow(x.draft))
      .catch(() => {});
  }
  if (a?.dataset.application && $("#visited") && record()?.stage !== "applied")
    $("#visited").innerHTML =
      '<div class="opened6">You opened the job posting. Finish your application there.</div>';
  const b = ev.target.closest("button");
  if (!b || !b.closest("#stage,#modal"))return
  if(activeSearch){
    const action=b.dataset.do
    if(action==="cancelSearch"||action==="map"){
      activeSearch.abort()
      window.jobStudio?.track("search","cancel")
      if(s.quick)go("quickSearch")
      else if(action==="map")go("map")
      else{
        const edit=$(".editSearch")
        if(edit)edit.open=true
        $("main")?.classList.remove("searchingJobs")
        $("#query")?.focus()
      }
    }
    return
  }
  if(working)return
  if(b.dataset.do)window.jobStudio?.track("click",b.dataset.do.split(":")[0]);
  let k = b.dataset.do?.split(":")[0];
  if (k === "job" && b.dataset.do.length > 12) k = "";
  if ($("#error")) $("#error").textContent = "";
  working = true;
  const hint = document.createElement("div");
  hint.className = "progress7";
  hint.role = "status";
  if (loading[k]&&!["searchpath","path","bridgejob","nation","search","morejobs","refresh"].includes(k)&&!(k==="job"&&b.dataset.do.length<10)) {
    hint.textContent = loading[k];
    document.body.append(hint);
    $("#stage").setAttribute("inert", "");
  }
  const messageTimer =
    k === "tailor" || k === "strengthen"
      ? setTimeout(() => {
          hint.textContent =
            "Checking your work history and the employer’s requirements…";
        }, 6200)
      : null;
  try {
    await click(ev);
    if (s.step !== "setup") persist();
  } catch (err) {
    if (
      k === "tailor" &&
      /couldn’t match every sentence/.test(err.message) &&
      $("#story")
    ) {
      const story = $("#story");
      story.focus();
      if (story.value.trim()) {
        fail(
          "We couldn’t verify every detail in the draft. Your example is saved. Try drafting again or edit the example.",
        );
        return;
      }
      story.setAttribute("aria-invalid", "true");
      fail(
        "Let’s use a specific example. " +
          (s.fit?.question || "What did you do in a similar situation?") +
          " Your answers are still here.",
      );
    } else if ($("#error")) fail(err.message);
    else toast(err.message);
  } finally {
    working = false;
    if (messageTimer) clearTimeout(messageTimer);
    hint.remove();
    $("#stage").removeAttribute("inert");
  }
});
async function boot() {
  if(new URLSearchParams(location.search).get("pb_traffic_type")==="qa")sessionStorage.setItem("studio-qa","1")
  const params = new URLSearchParams(location.search);
  const quickEntry=location.pathname.replace(/\/$/,"")==="/apply"
  const initial=document.querySelector("#stage #detail")
  let saved = sessionStorage.getItem("national-preview-v1");
  let resumeId = "";
  if(quickEntry){
    s.quick=true
    s.detail=initial?.value||""
    if (!params.has("signedin") && !params.has("checkout") && !params.has("cancelled")) {
      // A new visit should start fresh. On reload, verify ownership below
      // before displaying a draft from this tab.
      if (saved && globalThis.performance?.getEntriesByType?.("navigation")?.[0]?.type === "reload") {
        try {
          const last = JSON.parse(saved);
          if (last.quick && last.step === "draft") resumeId = last.job?.id || "";
        } catch { /* Invalid session data can be discarded. */ }
      }
      if (!resumeId) saved = null;
    }
    // The free-draft form is usable before status returns. An early upload
    // must return to this form, never the career-map landing page.
    if(!saved)s.step="quickHome"
  }
  const initialStep=s.step
  try {
    const out = await call("status");
    if(typeof signal!=="undefined" && signal.aborted)return;
    initWatches(out)
    account = out.account;
    authReady = out.canLogin;
    if(account&&window.jobStudio){
      call("application-mail").then(value=>{
        reminderStatus=value
        const area=$("#draftReminder")
        if(area)area.innerHTML=reminderChoice()
      }).catch(()=>{})
    }
    const priorOwner = sessionStorage.getItem("owner");
    // Old clients could leave a draft with no owner after signing out.
    if (window.jobStudio && out.owner && !priorOwner) saved = null;
    if (priorOwner && priorOwner !== out.owner && priorOwner !== out.previousOwner) saved = null;
    if (out.owner) sessionStorage.setItem("owner", out.owner);
    else sessionStorage.removeItem("owner");
    historyRows = out.drafts;
    if (resumeId && !historyRows.some(d => d.job.id === resumeId)) saved = null;
    expiry = out.expiry;
    // A fast guest may reach the account choice before status resolves.
    // Refresh only that panel, preserving the search and any typed fields.
    if (s.step==="quickJoin"&&initialStep==="quickHome") {
      go(account?"quickYears":"quickJoin",true)
      persist()
      return
    }
    if (s.step !== initialStep||working) return;
    if(quickEntry&&!saved){
      s.detail=initial?.value||""
      return go("quickHome")
    }
    if (saved) s = { ...blank(), ...JSON.parse(saved) };
    if (s.step === "importReview") s.step = "intro";
    if (["practice", "proof"].includes(s.step))
      s.step =
        s.job && record() ? "prep" : historyRows.length ? "library" : "landing";
    if (params.has("signedin")) {
      const back = sessionStorage.getItem("login-next");
      sessionStorage.removeItem("login-next");
      const marker=sessionStorage.getItem("login-draft")
      sessionStorage.removeItem("login-draft")
      const target=back==="draft"&&marker?marker:s.job?.id
      const dest=e.afterLogin(back,target,historyRows,account)
      if(dest==="draft"){
        const owned=historyRows.find(d=>d.job.id===target)
        s.job=owned.job
        s.priorTitle=owned.profile.role==="Work experience"?"":owned.profile.role
      }
      if(back==="quickJoin"&&account&&saved&&s.quick&&s.reviewKey)s.step="quickYears"
      else if(dest)s.step=dest
      else if(!saved)s.step=quickEntry?"quickHome":"landing"
    }
    if (
      !Object.hasOwn(pages, s.step) ||
      (["handoff", "draft"].includes(s.step) && !record())
    ) s = blank();
    if(params.get("view")==="saved-searches")s.step="watches"
    if(params.get("view")==="applications"){
      if(!account&&authReady){
        sessionStorage.setItem("login-next","library")
        location.replace("/sign-in?redirect_url=%2F%3Fsignedin%3D1")
        return
      }
      s.step="library"
    }
    if (params.has("checkout")) {
      const confirmed = await call("confirm", {
        checkout: params.get("checkout"),
      });
      expiry = confirmed.expiry;
      if (expiry > Date.now() && confirmed.job === s.job?.id) {
        $("#stage").innerHTML =
          head() +
          journey(
            "library",
            "Payment confirmed",
            "Your 30-day pass is active.",
            "We’re preparing your next application. You’ll find both drafts in My applications.",
            panel(
              '<div class="paid8"><b>$19 paid · One time</b><p>Access through ' +
                new Date(expiry).toLocaleDateString() +
                ". No automatic renewal.</p></div><h3>" +
                esc(s.job.title) +
                "</h3><p>" +
                esc(s.job.company) +
                '</p><div class="bar8"></div>',
            ),
            false,
          );
        working = true;
        const hint = document.createElement("div");
        hint.className = "progress7";
        hint.setAttribute("role", "status");
        hint.textContent = "Pass active. Preparing your next application…";
        document.body.appendChild(hint);
        try {
          recovered = true;
          await tailor();
          recovered = true;
          go("draft");
          toast("Your job search pass is active.");
        } catch (err) {
          go("fit");
          fail("Your pass is active. " + err.message);
        } finally {
          working = false;
          hint.remove();
        }
      } else go("library");
    } else if (params.has("cancelled")) {
      go(s.job ? "wall" : "landing");
      toast("Checkout canceled. Your first draft is still available.");
    } else go(s.step);
    if(s.step==="watches"&&(params.get("view")==="saved-searches"||params.has("signedin"))&&reminderTarget())
      void openReminder(reminderTarget())
    else void refreshWatches()
    if(["signedin","checkout","cancelled"].some(key=>params.has(key)))history.replaceState(history.state, "", location.pathname);
    persist();
  } catch (err) {
    if(s.step===initialStep&&!working)go(quickEntry?"quickHome":historyRows.length?"library":"landing");
    toast(err.message);
  }
}
boot();

function initWatches(out){
 watchStorage="career-search:v1:"+(out.owner||"local")
 watchCloud=!!out.watchCloud
 accountSearches=!!out.accountSearches
 watchMail=out.watchMail||{available:false}
 deviceWatches=[]
 deviceKey=""
 // Only offer a guest-to-account move in the same signed-in tab. Never
 // search local storage for watch keys that might belong to somebody else.
 if(watchCloud){
   try{
     const slot="career-search:from:"+out.owner
     const previous=out.previousOwner||sessionStorage.getItem(slot)
     if(/^[a-f0-9]{64}$/.test(previous||"")&&previous!==out.owner){
       sessionStorage.setItem(slot,previous)
       deviceKey="career-search:v1:"+previous
       const stored=JSON.parse(localStorage.getItem(deviceKey)||"[]")
       deviceWatches=stored.filter(w=>w?.spec&&!w.paused&&/^[a-f0-9]{32}$/.test(w.id)).slice(0,5)
     }
   }catch{}
 }
 try{
  const list=watchCloud?out.watches:JSON.parse(localStorage.getItem(watchStorage)||"[]")
  watchList=list.filter(w=>/^[a-f0-9]{32}$/.test(w.id)&&w.spec&&Array.isArray(w.unread)&&Array.isArray(w.spec.skills)).slice(0,5)
 }catch{watchList=[]}
}
function putWatch(next){
 if(!watchCloud){
  try{localStorage.setItem(watchStorage,JSON.stringify(next))}
  catch{throw Error("Your browser couldn’t save this search. Check your storage settings.")}
 }
 watchList=next
}
async function checkWatch(w){
 const {watch,jobs,otherCount,checks}=await call("watch",watchCloud?{id:w.id,op:"check"}:{...w,op:"check"})
 if(!watchCloud){
   const stored=JSON.parse(localStorage.getItem(watchStorage)||"[]")
   if(!stored.find(x=>x.id===w.id&&!x.paused&&x.checked===w.checked)){watchList=stored;return}
   watchList=stored
 }
 if(!watchList.includes(w)&&watchCloud)return
 putWatch(watchList.map(x=>x.id===w.id?watch:x))
 watchResults[w.id]=jobs
 watchOtherCount[w.id]=otherCount
 watchChecks[w.id]=checks
 delete watchComparisons[w.id]
}
async function openReminder(w){
 checkingReminder=w.id
 go("watches",true)
 try{await checkWatch(w)}catch{w.failed=true}
 finally{
   checkingReminder=""
   if(typeof signal!=="undefined"&&signal.aborted)return
   if(s.step==="watches")go("watches",true)
 }
}
async function refreshWatches(){
 if(watchCloud)return
 for(const w of watchList){
   if(w.paused||Date.now()-w.checked<86400000||typeof signal!=="undefined"&&signal.aborted)continue
   try{await checkWatch(w)}catch{w.failed=true}
   if(typeof signal!=="undefined"&&signal.aborted)return
   if(s.step==="watches"&&!working)go("watches",true)
   else if($("#watchReturn"))$("#watchReturn").innerHTML=watchButton()
 }
}
async function manageWatch(k,id){
 if(k==="closeWatches"&&s.watchOrigin&&previousSearch){s=previousSearch;previousSearch=null}
 if(k==="closeWatches")return go(s.watchBack==="results"&&s.result?"results":s.watchBack==="library"?"library":"landing")
 if(k==="watches"){if(!s.watchOrigin)s.watchBack=s.step;return go("watches")}
 if(k==="saveWatch"){
   if(!watchStorage)throw Error("Please reload before saving a search.")
   const r=s.result
   const spec={title:r.query,precise:$("#watchPrecise").checked,related:$("#watchRelated").checked,currentTitle:s.role,transition:r.transition,location:r.location,radius:r.radius,
     criteria:{capabilities:s.capabilities,floor:s.floor,currentPay:s.currentPay,unit:s.unit,hours:s.hours,office:s.office,years:s.years,education:s.education,answers:answered().answers,
       history:[s.role,s.scope,...selected()].join(". ").slice(0,2100)}}
   const muted=[...(s.dismissed||[]),...r.jobs.filter(j=>followScore(j)<0).map(j=>j.id)].slice(-128)
   const seen=r.jobs.filter(j=>(!spec.precise||(j.listed&&j.screen?.advertised))&&!j.outside&&j.availability?.status==="open"&&
    (!(+s.floor||+s.currentPay)||(j.screen?.advertised&&j.pay?.[2]===s.unit&&j.pay[0]>=+s.floor&&j.pay[0]>+s.currentPay))).map(j=>j.id).slice(-512)
   const {watch}=await call("watch",{op:"save",spec,muted,seen})
   if(!watchList.some(x=>x.id===watch.id)){
     if(watchList.length>=5)throw Error("Remove one of your five saved searches first.")
     putWatch([watch,...watchList])
   }
   s.watchBack="results";s.originWatch=watch.id
   go("watches")
   return toast("Search saved")
 }
 const w=watchList.find(x=>x.id===id)
 if(!w)return
 if(k==="checkWatch")await checkWatch(w)
 else{
  const op=k==="deleteWatch"?"delete":k==="pauseWatch"?"pause":"read"
  const paused=!w.paused
  const change=watchCloud?(await call("watch",{id,op,paused})).watch:op==="pause"?{...w,paused}:{...w,unread:[],follow:[]}
  if(op==="delete"&&watchList.length===1)watchMail.subscribed=false
  if(op!=="read"){delete watchComparisons[id];delete watchResults[id];delete watchOtherCount[id];delete watchChecks[id]}
  putWatch(op==="delete"?watchList.filter(x=>x!==w):watchList.map(x=>x===w?change:x))
 }
 go("watches",true)
}
