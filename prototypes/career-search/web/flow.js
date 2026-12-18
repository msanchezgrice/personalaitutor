let account = false,
  authReady = false,
  recovered = false,
  matchEpoch = 0,
  pendingImport = [],
  importTitle = "",
  importFrom = "intro",
  cvFrom = "draft",
  rolePreset = "",
  importName = "",
  importContact = "";
Object.assign(chapter, { prep: 3, cv: 2, importReview: 0 });
const careerKind = () => {
  const t = (s.role + " " + s.key).toLowerCase();
  if (/product manage|product owner| product$|growth lead|^pm$/.test(t))
    return "product";
  if (/warehouse|stock|material handl|order pick|shipping clerk/.test(t))
    return "warehouse";
  if (/nurse|medic|health|patient|clinical|pharmac/.test(t)) return "care";
  if (/school|teacher|instruct|tutor/.test(t)) return "teaching";
  if (/retail|cashier|customer|store|sales associate/.test(t))
    return "customer";
  if (
    /developer|engineer|analyst|design|software|research|director|manager|accountant/.test(
      t,
    )
  )
    return "desk";
  return "custom";
};
function examples() {
  const t = careerKind(),
    lead = Number(s.level) >= 3;
  const exact = {
    guard: [
      "Overnight patrols",
      "Automated gate access",
      "Day shifts at one location",
      "Sites you covered or incidents you handled",
    ],
    eval: [
      "Repeated ratings",
      "Automated scoring",
      "Remote, flexible hours",
      "What you evaluated and how you recorded a decision",
    ],
    talent: [
      "Scheduling interviews",
      "Automated screening",
      "Hybrid, limited travel",
      "Roles you recruited for or hiring tools you used",
    ],
    hr: [
      "Entering employee records",
      "Automated screening",
      "Hybrid, limited travel",
      "Employee services or hiring tasks you handled",
    ],
    clinical: [
      "Travel between sites",
      "Online orientation",
      "Weekdays, limited travel",
      "Who you trained and what you taught",
    ],
    hotel: [
      "Overnight shifts",
      "Mobile check-in",
      "Day shifts, no split shifts",
      "Front desk systems or guest requests you handled",
    ],
    instruction: [
      "Formatting slides",
      "Automated course authoring",
      "Remote, occasional travel",
      "Who the course was for and what they learned",
    ],
    ld: [
      "Organizing class schedules",
      "Online orientation",
      "Weekdays, limited travel",
      "Programs you managed or teams you trained",
    ],
    admin: [
      "Calendar updates",
      "Automated scheduling",
      "Weekdays, hybrid",
      "Schedules, records or events you managed",
    ],
    environment: [
      "Routine permit paperwork",
      "Automated compliance reports",
      "Local field visits",
      "Permits, inspections or projects you worked on",
    ],
    support: [
      "Back-to-back calls",
      "Automated support chats",
      "Remote, daytime hours",
      "A customer problem you helped resolve",
    ],
  }[s.key];
  const x =
    exact ||
    {
      product: [
        "Weekly status reports",
        "Automated release reporting",
        "Remote, no overnight travel",
        "A launch, a decision you owned or an adoption metric",
      ],
      warehouse: [
        "Overnight shifts",
        "Automatic inventory updates",
        "Day shift, no weekends",
        "Records you maintained or questions you answered",
      ],
      care: [
        "Overnight shifts",
        "Automated charting",
        "No rotating shifts",
        "Care setting, tools or credentials you hold",
      ],
      teaching: [
        "After-hours grading",
        "Automated lesson planning",
        "Within my school district",
        "Age group, subject or teaching tools",
      ],
      customer: [
        "Cold calls",
        "Self-service checkout",
        "Consistent hours",
        "Customer issues you handled or tools you used",
      ],
      desk: [
        "Manual reporting",
        "Routine reports are automated",
        "Hybrid, limited travel",
        "Projects, tools or a decision you made",
      ],
      custom: [
        "One duty you’d like to do less often",
        "Which part of your work is different now?",
        "Preferred hours, commute or work setting",
        "Tools you use or work you take responsibility for",
      ],
    }[t];
  return {
    less: x[0],
    changing: x[1],
    must: x[2],
    tool:
      lead && !["product", "care"].includes(t)
        ? "A decision you owned or a team you coordinated"
        : x[3],
  };
}
function importBlock() {
  return (
    '<div class="upload8"><label class="pick8"><span>' +
    ico("file") +
    (s.imports?.length
      ? "Replace résumé · " + s.imports.length + " facts selected"
      : s.quick?"Upload a résumé instead":"Add a résumé <span> (optional)</span>") +
    '</span><span class="kind8">PDF, DOCX or TXT</span><input id="resumeFile" type="file" accept=".txt,.pdf,.docx" aria-label="Upload résumé"></label>' +
    (s.imports?.length
      ? '<div class="under8">' +
        s.imports.map((x) => "<p>" + esc(x) + "</p>").join("") +
        aLink("Remove résumé details", "forgetcv") +
        "</div>"
      : "") +
    "</div>"
  );
}
function readLines(t) {
  // PDF extraction breaks a single bullet at each visual line. Join only
  // clear continuations, keeping independent statements selectable.
  const lines = [];
  let inBullet = false;
  const contact = /@|https?:|\bwww\.|\+?\d[\d\s()-]{7,}\d|linkedin\.com/i;
  for (const raw of t.split(/\r?\n/)) {
    const row = raw.trim().replace(/\s+/g, " ");
    const line = row.replace(/^[\s•‣▪*–—-]+/, "");
    const prev = lines.at(-1);
    if (inBullet && /^[a-z]/.test(row) && !contact.test(row) &&
        !/[.!?:]$/.test(prev) && prev.length + line.length < 440) {
      lines[lines.length - 1] = prev + " " + line;
    } else {
      inBullet = !!line && row !== line && !contact.test(row);
      if (line) lines.push(line);
    }
  }
  const items = [
    ...new Set(
      lines.filter(
        (l) =>
          l.length > 12 &&
          !contact.test(l) &&
          !/\|\s*(?:19|20)\d{2}\s*[-–—]\s*(?:(?:19|20)\d{2}|present|current)$/i.test(l) &&
          !/^(education|professional summary|work experience|relevant skills|additional background)$/i.test(l),
      ),
    ),
  ].slice(0, 36);
  importTitle =
    lines
      .slice(0, 6)
      .find(
        (l) =>
          l.length < 76 &&
          /\b(manager|associate|handler|analyst|lead|developer|operator|teacher|assistant|engineer|nurse|specialist|technician|coordinator|clerk|designer|driver|accountant|director|cashier|technologist|scientist|planner|chef|consultant|aide|supervisor|receptionist|worker|guard|auditor|representative|attendant|evaluator|instructor|recruiter|cashier|trainer|consultant)\b/i.test(
            l,
          ),
      )
      ?.split(/\s(?:\||·)\s/)[0] || "";
  importName =
    lines[0]?.length < 60 &&
    !/@|\d|resume|curriculum|résumé/i.test(lines[0]) &&
    lines[0] !== importTitle
      ? lines[0]
      : "";
  importContact = lines
    .slice(0, 6)
    .filter((l) => /@|\d{3}[\s)-]+\d{3}/.test(l))
    .join(" · ")
    .slice(0, 140);
  pendingImport = items.filter((l) => l !== importTitle && l !== importName);
  if (!pendingImport.length)
    throw Error(
      "No work examples found. Paste a task or try a different file.",
    );
}
document.addEventListener("change", async (ev) => {
  if (ev.target.id !== "resumeFile" || working) return;
  const file = ev.target.files[0];
  if (!file) return;
  const node = ev.target.closest(".upload8"),
    hint = document.createElement("p");
  node.appendChild(hint);
  hint.className = "helper";
  hint.textContent = "Reading your résumé…";
  try {
    if (file.size > 3000000) throw Error("Choose a file up to 3 MB.");
    working = true;
    importFrom = s.step;
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const result = await call("read-resume", {
      content: data,
      format: file.name.split(".").pop().toLowerCase(),
    });
    readLines(result.text);
    go("importReview");
  } catch (err) {
    hint.textContent = err.message;
    ev.target.value = "";
  } finally {
    working = false;
  }
});
function importReview() {
  return journey(
    importFrom,
    "Your résumé",
    "What should we use?",
    "Select up to six lines that show what you did. You can edit them here. We’ll use the selected lines along with the tasks you confirm.",
    panel(
      (importFrom === "intro"
        ? '<label class="control">Job title<input id="suggestedRole" value="' +
          esc(s.role || importTitle) +
          '" placeholder="Your current or previous job"></label>'
        : "") +
        '<div class="lines8">' +
        pendingImport
          .map(
            (l, i) =>
              '<div><input type="checkbox" id="choice' +
              i +
              '" aria-label="Include line ' +
              (i + 1) +
              '"><textarea rows="' +
              Math.min(8, Math.max(2, Math.ceil(l.length / 31))) +
              '" aria-label="Résumé line ' +
              (i + 1) +
              '" id="line' +
              i +
              '" maxlength="440">' +
              esc(l) +
              "</textarea></div>",
          )
          .join("") +
        "</div>" +
        buttonRow(
          btn("Use selected experience", "usecv") +
            aLink("Skip for now", importFrom),
        ),
    ),
    false,
  );
}
function applicant() {
  // Keep distinct tasks separately attributable even when entered in one box.
  let details=[s.detail]
  if(s.importedPosting&&s.job?.pasted&&globalThis.Intl?.Segmenter){
    const sentences=Array.from(new Intl.Segmenter("en",{granularity:"sentence"}).segment(s.detail),v=>v.segment.trim())
    if(sentences.length>1&&sentences.length<=6)details=sentences
  }
  const confirmations=[...confirmedDetails(s.job),...confirmedWork().map(x=>x.fact),
    ...answered().facts,...(s.picked || []).map(n=>role().tasks[n])].filter(t=>t?.trim())
  return {
    role: s.quick?(s.priorTitle.trim()||"Work experience"):s.role || record()?.profile.role,
    level: s.quick?"":levels[s.level] || "",
    accomplishment: s.story.trim(),
    interest: s.interest || "",
    confirmations,
    items: [s.story,...details,s.scope,...(s.imports || []),...confirmations].filter(t=>t?.trim()),
  };
}
// Keep the next decision visible. Board exports may include several pages
// of employment terms in the same field as the actual minimum qualifications.
function postingExtract(text,check){
  const excerpt=String(text||"").trim()
  const question=String(check||"").trim()
  const lead=question&&question.length<=260?question:excerpt.length>260?"Check the full requirements on the employer’s site before you apply.":""
  const paragraph=t=>t?"<p>"+esc(t)+"</p>":""
  const more=[question,excerpt].filter((x,i,all)=>x&&x!==lead&&all.indexOf(x)===i)
  const full=more.join(" ")
  return paragraph(lead)+(full.length>260?
    '<details class="postingExtract"><summary>Read the posting excerpt</summary>'+more.map(paragraph).join("")+'</details>':paragraph(full))
}
function comparison() {
  const a = s.fit;
  return a
    ? '<div class="fitrow"><span>What they need</span><p>' +
        esc(a.requirement) +
        '</p></div><div class="fitrow okay"><span>Where you fit</span><p>' +
        esc(a.relevant) +
        "</p>" +
        (a.source
          ? "<details><summary>See your evidence</summary><p>" +
            esc(a.evidence) +
            "</p></details>"
          : "") +
        "</div>" +
        ((current().requirements||a.unknown)
          ? '<div class="fitrow ask"><span>What to confirm</span>' +
            postingExtract(current().requirements,a.unknown) +
            "</div>"
          : "")
    : '<div class="fitrow"><span>What they need</span><p>' +
        esc(current().need || current().summary) +
        '</p></div><div class="fitrow okay"><span>From your experience</span><p>' +
        esc(applicant().items[0]) +
        "</p></div>" +
        small(
          s.fitIssue
            ? "Check the full posting for requirements."
            : "Comparing the posting with your experience…",
        );
}
function storyPrompt() {
  const job = current();
  if (s.fit?.question) return { question: s.fit.question, hint: s.fit.example };
  const tasks = selected().join(" ");
  if(/reception|schedul|front desk/i.test(job.title)&&/appointment|calendar|schedul/i.test(tasks))
    return {question:"When did you resolve a scheduling conflict?",hint:"What did you change, and how did it help the people involved?"}
  if(/warehouse|inventory/i.test(job.title)&&/orders|inventory|scan/i.test(tasks))
    return {question:"When did you catch an order or stock problem?",hint:"What did you notice and what happened next?"}
  if (
    /office|administrative|records|clerk/i.test(job.title) &&
    /records?|spreadsheet|excel/i.test(tasks)
  ) {
    return {
      question:
        "When did a record you kept help someone get the right information?",
      hint: "Tell us what you looked up or changed and who it helped.",
    };
  }
  if (
    /product manager/i.test(job.title) &&
    /launch|customer|feedback|adoption/i.test(tasks)
  ) {
    return {
      question:
        "When did customer feedback or usage data change a product decision you made?",
      hint: "Describe the change and what you noticed afterward, if you know.",
    };
  }
  const task = selected().find((t) => t.length < 68 && !/[@<>]/.test(t));
  return {
    question: task
      ? "You mentioned “" +
        task.replace(/[.]$/, "") +
        "”. When did that help solve a problem?"
      : "What’s one problem you helped solve that relates to this " +
        job.title +
        " job?",
    hint: "What did you do and what changed? A sentence is enough.",
  };
}
function storyFields() {
  const prompt = storyPrompt();
  return (
    '<label class="storyLabel" for="story">' +
    esc(prompt.question) +
    '</label><p id="storyTip">' +
    esc(prompt.hint) +
    "</p>" +
    '<textarea id="story" rows="3" aria-describedby="storyTip" maxlength="640" placeholder="One time, I…">' +
    esc(s.story) +
    "</textarea>"
  );
}
function fit() {
  if(s.quick)return quickFit()
  const j = current(),
    d = record();
  const more = !d
    ? '<div class="prompt8 storyBox"><div class="storyTitle"><strong>One example for your letter</strong><span>Optional</span></div>' +
      '<div id="storyFields" aria-live="polite">' +
      (s.fit || s.story || s.fitIssue
        ? storyFields()
        : '<p class="waitingQ">Choosing a question based on your experience and this job…</p>') +
      "</div>" +
      '<details class="expand"><summary>What interests you about this job? (optional)</summary>'+notearea("A reason to make the opening personal","interest","What would you enjoy helping this team or its customers do?",3)+'</details>'+
      (!s.imports?.length ? importBlock() : "") +
      "</div>"
    : "";
  return journey(
    s.watchOrigin?"watchProfile":"results",
    j.company,
    j.title,
    historyRows.length
      ? "See how your experience fits this job."
      : "Your first résumé and cover letter are free.",
    '<div class="split6"><div>' +
      container(
        '<div id="match8">' +
          entryNote(j) + comparison() +
          "</div>" + (j.screen?.reach?'<p class="confirmMatch">'+esc(j.screen.reach)+' Confirm whether equivalent work counts.</p>':"") +
          more +
          buttonRow(
            btn(
              d
                ? "Open saved application"
                : historyRows.length && !signed()
                  ? "See options for this application"
                  : s.story.trim()
                    ? "Draft with my example"
                    : "Skip and draft",
              d ? "saved:" + j.id : "tailor",
            ) + aLink("Edit experience", s.watchOrigin?"watchProfile":"work", "edit"),
          ),
        "evidence8",
      ) +
      "</div><aside>" +
      (confirmedDetails(j).length?container('<h3>What you confirmed</h3>'+confirmedDetails(j).map(t=>'<p>'+esc(t)+'</p>').join("")+aLink("Review answers",s.watchOrigin?"watchProfile":"results","edit")):"")+
      jobFacts(j) +
      "</aside></div>",
  );
}
async function analyze() {
  const id = s.job.id,
    t = ++matchEpoch,
    p = applicant();
  try {
    const { analysis: a } = await call("fit", { id, profile: p });
    if (t !== matchEpoch || id !== s.job?.id || s.step !== "fit") return;
    a.evidence = p.items[a.source - 1];
    s.fit = a;
    persist();
    if(s.quick){
      const region=$("#quickComparison")
      // Do not move fields or change the prompt once the visitor starts writing.
      if(region&&!$("#story")?.value&&!document.activeElement?.matches("textarea,input")&&!region.querySelector("details[open]")){
        region.innerHTML=quickComparison(current())
        const prompt=storyPrompt()
        if($(".storyLabel"))$(".storyLabel").textContent=prompt.question
        if($("#storyTip"))$("#storyTip").textContent=prompt.hint
      }
      return
    }
    const n = $("#match8");
    if (n) n.innerHTML = entryNote(s.job) + comparison();
    const fields = $("#storyFields");
    if (fields && !$("#story")) fields.innerHTML = storyFields();
  } catch {
    if (t === matchEpoch && s.step === "fit" && s.job.id === id) {
      s.fitIssue = true;
      if(s.quick)return
      $("#match8").innerHTML = comparison();
      if ($("#storyFields") && !$("#story"))
        $("#storyFields").innerHTML = storyFields();
    }
  }
}
// The editor stores the body only. Name and contact stay on this device.
function manualSignature(text) {
  return /(?:^|\n)(?:sincerely|best(?: regards)?|kind regards|regards|yours sincerely|respectfully|thank you)[,!]?\s*\n[^\n]+\s*$/i.test(
    text.trim(),
  );
}
function currentDraft() {
  const d = record(),
    j = d.job;
  const opening =
    "Please accept my application for the " +
    j.title +
    " position at " +
    j.company +
    ".";
  const first = d.letterVersion === 3 ? d.opening : d.letterVersion === 2 ? opening + " " + d.opening : opening;
  const evidence = d.letterVersion >= 2 ? d.connection : d.opening;
  const invitation =
    d.letterVersion >= 2
      ? d.closing
      : "I would welcome the opportunity to discuss how my experience could contribute to your team.";
  const generated = [
    "Dear Hiring Manager,",
    first,
    evidence,
    "Thank you for considering my application. " + invitation,
  ].join("\n\n");
  const body = d.edit?.letter?.trim() || generated;
  const name = s.cvName?.trim() || "";
  const letter =
    manualSignature(body) || !name ? body : body + "\n\nSincerely,\n" + name;
  return {
    body,
    letter,
    resume: d.edit?.resume || d.bullets.map((b) => b.line).join("\n"),
  };
}
function signatureLine(v) {
  if (manualSignature(v.body)) return "";
  return (
    '<div class="signature"><span>Sincerely,</span><label><span class="srSign">Name for the signature</span><input id="cvName" aria-label="Name for the signature" autocomplete="name" placeholder="Add your name" aria-describedby="signIssue" maxlength="110" value="' +
    esc(s.cvName) +
    '"></label><small id="signIssue" role="alert"></small></div>'
  );
}
function draft() {
  const d = record(),
    v = currentDraft(),
    j = d.job;
  const editor =
    field("Résumé bullets, one per line", "resume", v.resume, 6) +
    field("Cover letter", "letter", v.body, 16).replace(
      'maxlength="800"',
      'maxlength="3200"',
    ) +
    buttonRow(btn("Save edits", "save") + aLink("Cancel", "cancel"));
  const body =
    '<div class="spread wrap"><h3>Cover letter</h3>' +
    buttonRow(aLink("Edit", "edit", "edit") + aLink("Copy", "copy", "copy")) +
    '</div><p class="letter6">' +
    esc(v.body) +
    "</p>" +
    signatureLine(v) +
    divider +
    '<div class="spread wrap"><h3>Résumé bullets</h3>' +
    aLink("Build résumé", "resume", "file") +
    '</div><ul class="bullets6">' +
    cleanLines(v.resume)
      .map((x) => "<li>" + esc(x) + "</li>")
      .join("") +
    "</ul>" +
    '<details class="expand"><summary>Sources for these lines</summary>' +
    d.bullets
      .map((b) => row(esc(b.line), esc(d.profile.items[b.fact - 1])))
      .join("") +
    (d.edit
      ? small("These references describe the original draft before your edits.")
      : "") +
    "</details>";
  const improve =
    s.job?.id === s.result?.jobs?.find((o) => o.id === j.id)?.id &&
    !d.edit &&
    d.nextQuestion
      ? '<details class="expand"' +
        (!d.profile.accomplishment && d.profile.items.length < 2
          ? " open"
          : "") +
        "><summary>Add a detail to strengthen your letter</summary>" +
        notearea(
          esc(d.nextQuestion),
          "inputFocus",
          "A specific decision, change or result",
          3,
        ) +
        buttonRow(btn("Update this draft", "strengthen", "secondary")) +
        "</details>"
      : "";
  const pass = signed()
    ? "Pass active through " + new Date(expiry).toLocaleDateString()
    : "Saved draft";
  return journey(
    s.result||j.pasted ? "fit" : "library",
    j.company,
    "Your application",
    j.pasted ? j.title : j.title + " · " + j.location,
    (recovered
      ? '<div class="receipt8" role="status"><b>Payment confirmed · $19</b><p>30 days of tailored applications, through ' +
        new Date(expiry).toLocaleDateString() +
        ". No automatic renewal. We saved both applications to your account.</p></div>"
      : "") +
      '<div class="split6"><div>' +
      (editing
        ? ""
        : '<a class="jumpFiles" href="#application-files">Finish résumé and download files ↓</a>') +
      container(editing ? editor : body + improve, "writing") +
      '</div><aside id="application-files" tabindex="-1">' +
      container(
        '<div class="over">' +
          (historyRows[0]?.job.id === j.id
            ? "First application · free"
            : pass) +
          "</div><h3>" +
          (d.eligibility ? "Check before you apply" : "The employer may ask") +
          "</h3>" +
          postingExtract(d.eligibility,d.verify) +
          buttonRow(
            btn("Finish my résumé", "resume", "primary","file") +
              btn2("Review next steps", "handoff") +
              btn2("Cover letter PDF", "letterpdf", "down"),
          ) +
          divider +
          small(account ? "Saved to your account" : "Saved in this browser. Create a free account to open your drafts on other devices.") +
          buttonRow(
            account
              ? aLink("All applications", "library", "file")
              : aLink("Save to a free account", "signin", "lock"),
          ),
        "spec6",
      ) +
      "</aside></div>",
  );
}
function cv() {
  const v = currentDraft();
  return journey(
    cvFrom,
    "Résumé builder",
    "A résumé you can send.",
    "Check the résumé bullets and complete these details, even if you uploaded a résumé.",
    '<div class="split6">' +
      container(
        grid(
          fieldLine("Full name", "cvName", "Your name"),
          fieldLine(
            "Email or phone",
            "cvContact",
            "How to reach you",
            "text",
            180,
          ),
        ) +
          grid(
            fieldLine("Most recent employer", "cvCompany", "Company"),
            fieldLine("Dates worked", "cvDates", "Start and end dates"),
          ) +
          (s.quick?fieldLine("Job title (optional)","priorTitle","Your job title"):'<h3 class="cvRole">'+esc(record().profile.role)+'</h3>') +
          list(cleanLines(v.resume).map(esc)) +
          aLink("Edit résumé bullets", "editBullets", "edit") +
          notearea(
            "Other experience, education or skills",
            "cvOther",
            "Add previous jobs, dates and details. One line per item.",
            5,
          ) +
          buttonRow(
            btn("Download résumé", "pdf") +
              aLink("Return to application", cvFrom),
          ),
      ) +
      "<aside>" +
      container(
        '<div class="over">Your document</div><div id="cvpreview"></div>' +
          divider +
          small(
            "These contact fields stay in this tab. They’re added to your download only.",
          ),
      ) +
      "</aside></div>",
  );
}
function cvPreview() {
  const el = $("#cvpreview");
  if (el)
    el.innerHTML =
      "<h2>" +
      esc(s.cvName || "Your name") +
      "</h2><p>" +
      esc(s.cvContact) +
      "</p>" +
      divider +
      "<b>" +
      esc(s.priorTitle||record().profile.role) +
      "</b><p>" +
      esc([s.cvCompany, s.cvDates].filter(Boolean).join(" · ")) +
      "</p>" +
      list(cleanLines(currentDraft().resume).map(esc)) +
      '<p class="letter6">' +
      esc(s.cvOther) +
      "</p>";
}
// The employer owns the application. Copy only fields the person has
// reviewed, never an inferred credential, contact detail or salary.
function applicationFields(){
 const d=record(), v=currentDraft()
 return [
  ["role","Job title",s.priorTitle||(d.profile.role==="Work experience"?"":d.profile.role)],
  ["employer","Employer",s.cvCompany],
  ["dates","Dates worked",s.cvDates],
  ["duties","Work experience",v.resume]
 ].filter(([, ,text])=>typeof text==="string"&&text.trim()).map(([key,label,text])=>({key,label,text:text.trim()}))
}
const formSteps=[
 ["documents","Attach the files the employer requests."],
 ["tasks","Check your work history and dates."],
 ["review","Review your answers on the employer’s site."]
]
function applicationProgress(){
 const items=s.formChecks?.[s.job.id]
 const list=Array.isArray(items)?items:[]
 return formSteps.map(([key])=>key).filter(key=>list.includes(key))
}
function changeApplicationStep(key,complete){
 if(!formSteps.some(([step])=>step===key))return
 const value=new Set(applicationProgress())
 if(complete)value.add(key)
 else value.delete(key)
 s.formChecks={...s.formChecks,[s.job.id]:[...value]}
}
function applicationPanel(){
 const progress=applicationProgress()
 const fields=applicationFields().map(({key,label,text})=>
   '<div class="formField"><div class="spread"><b>'+label+'</b><button type="button" class="link" data-do="copyField:'+key+'" aria-label="Copy '+label.toLowerCase()+'">'+ico("copy")+'Copy</button></div><p>'+esc(text)+'</p></div>').join("")
 return '<details class="copyKit"><summary>Copy into the application</summary><p>Use the parts that match the form. Review every field before you submit.</p>'+fields+
   (!s.cvCompany||!s.cvDates?buttonRow(aLink("Add employer and dates","resume","edit")):"")+'</details>'+
   '<details class="copyKit"><summary>Before you submit <span id="formProgress" aria-live="polite">'+progress.length+' of 3</span></summary>'+
   formSteps.map(([key,label])=>'<label><input type="checkbox" data-form-step="'+key+'" '+(progress.includes(key)?"checked":"")+'>'+label+'</label>').join("")+
   '<small>Saved in this tab. Checking an item won’t submit your application.</small></details>'
}
// Keep the self-check tied to this employer. Use posting text and the
// applicant's own evidence, with no new claims about either party.
function interviewBrief(j,d){
 if(d.stage!=="applied")return ""
 const example=d.profile?.items?.[d.bullets?.[0]?.fact-1]
 const detail=d.eligibility||j.need||j.summary||j.requirements
 const card=(question,answer)=>'<details class="roleQuiz"><summary>'+esc(question)+'</summary>'+answer+'</details>'
 const skill=j.bridge?.skills?.[0]
 const prep=[
   [/dispatch|logistics|freight|shipping|inventory|warehouse/i,"Tracking an order","Find the promised date, the last confirmed scan and who owns the next step. Rehearse a call about a late shipment."],
   [/banker|credit union|teller|member service/i,"Explaining a transaction","Look up one account on the employer’s site. Explain a fee and when it applies in words you’d use with a new customer."],
   [/claims|adjuster|insurance/i,"Taking a claim","Look up the company’s claim process. Explain what a caller needs to bring and what happens after they file."],
   [/phleboto|clinic|patient|health|dialysis|medical|nurs/i,"A patient’s first visit","Look up this employer’s patient information. Practice explaining how to check in and where to direct a clinical question."],
   [/product manager|product owner|head of product/i,"Understanding the product","Try one of the company’s products or watch its demo. Pick one point where a new customer might leave. How would you test a change?"],
   [/software|developer|engineer|technical|IT support/i,"Explaining a technical decision","Look up a feature the team supports. Practice explaining one tradeoff to someone who uses it."],
   [/support|customer|reception|front desk|service representative/i,"Helping a customer","Find one policy on the company’s help page. Explain it to a customer who needs an exception. When would you involve your manager?"],
   [/office|administrative|assistant|clerk/i,"Managing priorities","Choose two requests from the posting. Explain which you’d handle first and what you would tell the person waiting."]
 ].find(([pattern])=>pattern.test(j.title))
 const focus=prep?.[1]||skill||"The team’s work"
 const task=prep?.[2]||"Find one service on the employer’s site. How would this job help someone who depends on it? Connect your answer to a duty in the posting."
 const plan=chosenChange()||s.key&&s.destination?plans():[]
 const extra=plan[1]?.title===j.title?aLink("Open my practice plan","month"):
   plan[2]?.title===j.title?aLink("See career milestones","future"):""
 return container('<div class="over">While you wait · 5 minutes</div><h2>Get to know '+esc(j.company)+'</h2>'+
   '<p>Try answering out loud, then open each question to check your answer.</p>'+
   card("What does this team need from a "+j.title+"?",(detail?postingExtract(detail,d.verify):"")+employer(j,"Read the posting"))+
   card("What would you want to learn about "+j.company+"?",'<h3>'+esc(focus)+'</h3><p>'+esc(task)+'</p>')+
   card("Which part of your experience would help here?",(example?'<p class="quote8">'+esc(example)+'</p>':"")+'<p>'+esc(d.coach||"Name one thing you did yourself and explain what changed.")+'</p>')+
   gapGuide(j)+extra,"roleBrief")
}
function submittedView(j,d){
 return journey("draft","Next steps","Prepare for your interview.",
   "You marked this application as submitted. Keep the employer’s confirmation for your records.",
   '<div class="split6"><div>'+container('<div class="over">'+esc(j.company)+'</div><h2>'+esc(j.title)+'</h2><p>'+place(j)+'</p>'+
     divider+'<h3>What to prepare</h3><p>'+esc(d.interviewQuestion)+'</p>'+
     buttonRow(btn("See interview question","prep","primary")+aLink("Get my notes","notes","file"))+
     '<h3>Ask the interviewer</h3><p>'+esc(d.askTheEmployer)+'</p>')+interviewBrief(j,d)+
   '</div><aside>'+resultFeedback(j)+container('<h3>Application records</h3>'+
     buttonRow(aLink("View my documents","draft","file")+employer(j,"View posting"))+
     buttonRow(aLink("All applications","library","file")+aLink("Undo submitted status","undoapply","again")))+
     buttonRow(btn("Find another job","another","secondary","search"))+'</aside></div>')
}
function handoff() {
  const j = current(),
    d = record();
  if(d.stage==="applied")return submittedView(j,d)
  return journey(
    "draft",
    j.pasted?"Your posting":j.availability?.status==="open"?"Ready to apply":"Check the posting first",
    j.pasted?"Apply with "+j.company:(j.availability?.status==="open"?"Apply on ":"Check availability on ") + j.company + "’s site.",
    "Upload your files on the employer’s website. We don’t submit your application.",
    '<div class="split6"><div>' +
      container(
        '<div class="over">' +
          esc(j.company) +
          "</div><h2>" +
          esc(j.title) +
          "</h2><p>" +
          place(j) +
          "</p>" +
          buttonRow(
            btn2(s.cvName ? "Résumé PDF" : "Build résumé", "resume", "file") +
              btn2("Cover letter PDF", "letterpdf", "down"),
          ) +
          divider +
          (d.eligibility
            ? '<div class="fitrow ask"><span>What to confirm</span>' +
              postingExtract(d.eligibility,d.verify) +
              "</div>"
            : "") +
          (j.pasted?"<h3>Return to the original posting</h3><p>"+(j.url?"Use the link you saved. ":"Open the job where you found it. ")+"Confirm the opening is still available, then follow the employer’s instructions.</p>":"<h3>Finish on the employer’s site</h3><p>The posting opens in a new tab. Only you can submit the application.</p>") +
          buttonRow(
            employer(j, "Open employer application", "primary send6", true),
          ) +
          '<div id="visited" role="status">' +
          (d.stage === "started"
            ? "You opened the job posting. Finish your application there."
            : "") +
          "</div>" +
          applicationPanel() +
          buttonRow(aLink("Mark as submitted", "applied")),
      ) +
      "</div><aside>" +
      container(
        '<div class="over">After you apply</div><h3>Keep track of this job</h3><p>Mark it as submitted when the employer confirms receipt. You’ll get interview questions and a short guide to '+esc(j.company)+'.</p>'
      ) +
      buttonRow(
        btn("Find another job", "another", "secondary", "search") + (s.quick?'<a href="/">Explore career paths</a>':aLink("My career map","map")) +
          aLink("All applications", "library", "file"),
      ) +
      resultFeedback(j)+"</aside></div>",
  );
}
function prep() {
  const d = record();
  return journey(
    "handoff",
    d.job.company,
    "Your interview notes",
    d.job.title + " · Interview prep",
    container(
      "<h3>" +
        esc(d.interviewQuestion) +
        "</h3><p>" +
        esc(
          d.coach || "Explain what happened, what you did and what changed.",
        ) +
        "</p>" +
        '<div class="quote8">' +
        esc(d.profile.items[d.bullets[0].fact - 1]) +
        "</div>" +
        notearea(
          "How would you answer?",
          "rehearse",
          "What happened, what you did and what changed",
          5,
        ) +
        buttonRow(btn("Copy my answer", "copyanswer", "secondary", "copy")) +
        divider +
        '<div class="over">Ask the interviewer</div><p>' +
        esc(d.askTheEmployer) +
        "</p>" +
        buttonRow(aLink("Back to my application", "handoff", "left")),
    ),
    false,
  );
}
