const e = careerEngine(DB);
const blank = () => ({
  step: "landing",
  transition:"",answers:{},hours:"",capabilities:[],watchOrigin:"",
  lane:"now",sample0:"",sample1:"",sample2:"",sampleReady:false,weeks:[],miles:[],savedLeads:[],dismissed:[],
  role: "",
  key: null,
  picked: [],
  detail: "",
  scope: "",
  level: 0,
  bridge: "",
  own: "",
  goal: -1,
  office: false,
  avoid: "",
  floor: "",onlyTarget:false,gapProgress:{},
  currentPay:"",years:"",education:"",interest:"",
  unit: "hour",
  loc: "",
  radius: "25",strictRadius:false,showFarther:false,viewTrack:"move",
  limits: "",
  route: 0,
  company: "",
  task: "",
  lo: "",
  hi: "",
  payUnit: "hour",
  gap: -1,
  example: "",
  proof: "",
  sample: false,
  query: "",
  region: "",
  range: "25",
  keep: "",
  imports: [],
  story: "",
  inputFocus: "",
  fit: null,
  cvName: "",
  cvContact: "",
  cvCompany: "",
  cvDates: "",
  cvOther: "",
  rehearse: "",
});
let s = blank();
let toastTimeout,
  historyRows = [],
  expiry,
  ready = false,
  editing = false,
  working = false;
const brands = ["Career map", "Openings", "Application", "Next steps"];
const chapter = {
  intro: 0,
  choose: 0,
  work: 0,
  goals: 0,routecheck:0,
  map: 0,classic:0,month:0,future:0,
  results: 1,
  fit: 1,
  draft: 2,
  handoff: 3,
  wall: 3,
  library: 3,
};
const labels = [
  "Find a job that fits",
  "I want to earn more",
  "Parts of my job are changing",
];
const role = () => e.form(s.key, s.role);
const confirmedWork=()=>e.confirmed(s.capabilities)
const selected = () =>
  s.picked
    .map((k) => role().tasks[k])
    .concat(s.detail.trim() ? [s.detail.trim()] : [], s.imports || [],confirmedWork().map(x=>x.fact));
const options = () =>
  e.routes(
    role(),
    s.goal,
    s.bridge,
    s.own,
    s.avoid,
    s.picked,
    s.keep,
    s.level,
    s.office,
  ).sort((a,b)=>s.key==="product"&&+s.years<5 ? Number(a.name.startsWith("Senior "))-Number(b.name.startsWith("Senior ")):0);
const chosen = () => options()[s.route];
const fieldLine = (label, key, ph = "", type = "text", max = 110) =>
  '<label class="control">' +
  label +
  '<input autocomplete="off" id="' +
  key +
  '" value="' +
  esc(s[key]) +
  '" placeholder="' +
  esc(ph) +
  '" type="' +
  type +
  '" ' +
  (type === "number"
    ? 'min="0.01" max="9999999" step="0.01" inputmode="decimal"'
    : 'maxlength="' + max + '"') +
  "></label>";
const selectLine = (label, key, list) =>
  '<label class="control">' +
  label +
  '<select id="' +
  key +
  '">' +
  list
    .map(
      ([k, v]) =>
        "<option " +
        (String(s[key]) === String(k) ? "selected" : "") +
        ' value="' +
        esc(k) +
        '">' +
        esc(v) +
        "</option>",
    )
    .join("") +
  "</select></label>";
const notearea = (label, key, ph, rows = 2) =>
  '<label class="control">' +
  label +
  '<textarea rows="' +
  rows +
  '" id="' +
  key +
  '" maxlength="640" placeholder="' +
  esc(ph) +
  '">' +
  esc(s[key]) +
  "</textarea></label>";
const money = [
  ["hour", "Per hour"],
  ["year", "Per year"],
];
const divider = '<div class="rule"></div>';
const grid = (a, b) => '<div class="duo">' + a + b + "</div>";
const small = (t) => '<div class="fine helper">' + t + "</div>";
const sub = (t) => '<div class="subhead">' + t + "</div>";
const action = (title, key) =>
  '<div class="actions">' +
  btn(title, key) +
  '</div><p role="alert" class="warn" id="error"></p>';
const chip = (label, k) =>
  '<button data-do="' + k + '" class="token">' + esc(label) + "</button>";
function shell(back, inside, wide = false) {
  return (
    '<main tabindex="-1" class="content ' +
    (wide ? "" : "narrow") +
    '"><div class="subnav">' +
    aLink("Back", back, "left", "quiet") +
    '<div class="meta">' +
    esc(
      s.step === "intro"
        ? "Free career map"
        : s.step === "explore"
          ? "Preview tools"
          : s.role,
    ) +
    "</div></div>" +
    inside +
    "</main>"
  );
}
const panel = (x) => '<div class="paper">' + x + "</div>";
const ex = [
  ["Warehouse worker", "warehouse"],
  ["Registered nurse", "c:registered-nurse"],
  ["Security guard", "guard"],
  ["Clinical training manager", "clinical"],
  ["Museum technician", "o:25-4013.00"],
  ["Sky garden host", "custom"],
  ["Product manager", "product"],
];
function intro() {
  return shell(
    "landing",
    title(
      "Your experience",
      "What do you do?",
      "Start with a job title, describe a task or upload a résumé. You only need one to start.",
    ) +
      panel(
        importBlock() +
          fieldLine(
            "Job title or type of work",
            "role",
            "For example, office clerk or customer support",
            "text",
            140,
          ) +
          '<div class="tokens" id="typeahead"></div>' +
          notearea(
            "What’s a typical task? (optional)",
            "detail",
            "A task you do often or a problem you’ve solved.",
          ) +
          action("Continue", "lookup"),
      ) +
      '<div class="presets">' +
      sub("Try an example") +
      '<div class="tokens">' +
      ex.map(([t, k], i) => chip(t, "demo:" + i)).join("") +
      "</div></div>",
  );
}
function choose() {
  const matches = e.candidates(s.role);
  return shell(
    "intro",
    title(
      "One job at a time",
      "Which work should we build on?",
      "Choose the work you want to carry into your next job. You can change this later.",
    ) +
      '<div class="choices">' +
      matches
        .map(
          (p, i) =>
            '<button data-do="pick:' +
            i +
            '" class="choice">' +
            ico("chev") +
            "<span>" +
            esc(p.titles[0]) +
            "<small>" +
            esc(p.tasks.slice(0, 2).join(" · ") || "Use my description") +
            "</small></span></button>",
        )
        .join("") +
      '<button class="choice" data-do="custom">' +
      ico("edit") +
      "Use my own description</button></div>",
  );
}
function workChecks(){
 const choices=e.qualifications(s.role,s.detail)
 const visible=new Set(choices.map(x=>x.id))
 const list=[...choices,...confirmedWork().filter(x=>!visible.has(x.id))]
 return '<fieldset class="workChecks"><legend>Which of these have you done?</legend><p>Optional. Pick only work you’ve done yourself. We can use it in your search and résumé.</p><div>'+
   list.map(x=>'<label><input type="checkbox" data-capability="'+x.id+'" '+(s.capabilities?.includes(x.id)?'checked':'')+'>'+esc(x.label)+'</label>').join("")+'</div></fieldset>'
}
function work() {
  const f = role(),
    free = f.type === "custom",
    b = free || !f.tasks.length,
    target = free ? s.role : f.label;
  return shell(
    e.candidates(s.role).length > 1 ? "choose" : "intro",
    title(
      free ? "Your work, in your words" : esc(target),
      esc(f.ask),
      free
        ? "We’ll keep your title and use the work you describe to find other search terms."
        : f.tasks.length
          ? "Select the tasks you’ve done. We’ll use them to find jobs and write your application."
          : "Use your own words.",
    ) +
      panel(
        (!free
          ? '<div class="spread wrap sm">' +
            small("Working title · " + esc(f.label)) +
            aLink("Different work", "custom", "edit") +
            "</div>"
          : "") +
          importBlock() +
          (f.tasks.length
            ? '<div class="choices picklist">' +
              f.tasks
                .map((x, i) => option("picked", i, esc(x), "", true))
                .join("") +
              "</div>"
            : "") +
          notearea(
            free || !f.tasks.length
              ? "Tell us one thing you do"
              : "Your own example (optional)",
            "detail",
            "Describe a task you handled and how you did it.",
          ) +
          (b
            ? selectLine("Which part do you want to keep?", "bridge", [
                ["", "Choose one"],
                ...e.bridges.map((a, i) => [i, a[0]]),
              ]) +
              fieldLine(
                "Another job title to explore (optional)",
                "own",
                "A job you’ve seen or want to try",
              )
            : "") +
          (f.type === "family" ? small(esc(f.check)) : "") +
          notearea(
            f.type === "family"
              ? "Which tools, responsibilities or credentials do you have? (optional)"
              : esc(f.check) + " (optional)",
            "scope",
            examples().tool,
            2,
          ) +
          workChecks()+selectLine("How did you work?", "level", [
            [0, "I’m not sure / it varied"],
            [1, "Learning with support"],
            [2, "Working independently"],
            [3, "Leading projects or training others"],
            [4, "Managing people or budgets"],
          ]) +
          action("Choose what matters", "priorities"),
      ),
  );
}
function suggestedChange(){
  return e.transition(s.role,s.key)
}
function chosenChange(){
  const t=suggestedChange()
  return t&&t.id===s.transition?t:null
}
function answered(){
  return e.transitionFacts(chosenChange()?.id,s.answers)
}
function routeChoice(){
  const t=suggestedChange()
  if(!t)return ""
  return '<section class="pathChoice"><div class="over">A move worth exploring</div><h2>'+esc(t.name)+'</h2><p>'+esc(t.why)+'</p><div class="routeOptions">'+
    [[t.id,"Explore "+t.titles[0]+" jobs"],["","See a wider range of jobs"]].map(([id,label])=>'<button type="button" data-do="choosepath:'+id+'" aria-pressed="'+(s.transition===id)+'">'+esc(label)+'</button>').join("")+
    '</div></section>'
}
function routecheck(){
  const t=chosenChange()
  if(!t)return goals()
  return shell("goals",title(t.name,"A few details about the job","These answers help us check requirements. Leave anything blank if you’re unsure.")+
   panel(t.questions.map((q,i)=>'<fieldset class="routeQuestion"><legend>'+esc(q.label)+'</legend><div class="routeOptions">'+
     [...q.options,["","Not sure"]].map(([value,name])=>'<button type="button" data-do="answer:'+q.id+':'+value+'" aria-pressed="'+((s.answers?.[q.id]||"")===value)+'">'+esc(name)+'</button>').join("")+
     '</div></fieldset>').join("")+
    '<div class="pathExplain"><b>Next, your career map</b><p>See openings to explore, one skill to practice and a longer-term job to work toward.</p></div>'+
    action("See my career map","finishroute")+aLink("Skip these questions","skiproute")),false)
}
function routeSummary(){
  const t=chosenChange()
  if(!t)return ""
  const selected=answered().answers
  const info=t.questions.flatMap(q=>{
    const item=q.options.find(o=>o[0]===selected[q.id])
    return item?['<li>'+esc(q.label)+' <b>'+esc(item[1])+'</b></li>']:[]
  })
  return '<section class="pathChoice pathReview"><div class="spread wrap"><h2>'+esc(t.name)+'</h2>'+aLink(info.length?"Edit answers":"Add details","routecheck","edit")+'</div>'+
    (info.length?'<ul>'+info.join("")+'</ul>':'<p>We’ll flag requirements you still need to confirm.</p>')+'</section>'
}

function goals() {
  return shell(
    "work",
    title(
      "Your priorities",
      "What matters most?",
      "Pick your main reason. You can still set a pay target with any choice.",
    ) +
      panel(
        '<div class="choices zero">' +
          labels
            .map((x, i) =>
              option(
                "goal",
                i,
                x,
                [
                  "Keep the tasks you like and change the hours, setting or commute.",
                  "Look for jobs that can meet a specific pay target.",
                  "A task is being automated, hours are shrinking or a role may go away.",
                ][i],
              ),
            )
            .join("") +
          "</div>" +
          '<div class="fitPrefs prioritiesPay"><h3>What would a better offer pay?</h3><p>Optional. Use your regular pay before taxes, without overtime or bonuses. We’ll compare it with the lowest rate the employer lists.</p>'+
          selectLine("Compare pay", "unit", money)+
          grid(fieldLine("What you earn now ($)","currentPay",s.unit==="year"?"For example, 65000":"For example, 19","number"),
            fieldLine("Minimum you’d take ($)","floor",s.unit==="year"?"For example, 75000":"For example, 22","number"))+
          '<div class="payShortcuts"><button type="button" data-do="raiseGoal" '+(+s.currentPay>0?"":"hidden")+'>Set my minimum 10% higher</button><button type="button" data-do="clearPay">Skip pay for now</button></div>'+
          '<div id="payChoice" '+(+s.floor>0?"":"hidden")+'><label class="strictCommute"><input id="onlyTarget" type="checkbox" '+(s.onlyTarget?"checked":"")+' /> Require this starting pay in every search</label><small>This hides jobs with undisclosed pay or a different pay period.</small></div>'+
          '<h3>Where could you work?</h3><p>Enter a city and state or ZIP for local results. Leave blank to search nationwide.</p>'+
          grid(fieldLine("City or ZIP","loc","Chicago, IL"),selectLine("Search radius","radius",[5,10,15,25,35,50,100].map(x=>[x,x+" miles"])))+
          '<label class="strictCommute"><input id="strictRadius" type="checkbox" '+(s.strictRadius?"checked":"")+' /> Stay inside this radius</label>'+
          '<small>Distances are approximate. If you’re flexible, we’ll keep farther jobs in a separate list.</small>'+
          selectLine("Which hours would work?", "hours", [["","Open to either"],["full","Full-time only"],["part","Part-time only"]])+
          fieldLine("Schedule or workplace needs (optional)","limits",examples().must)+"</div>"+
          routeChoice()+
          (s.key === "warehouse" && !chosenChange()
            ? '<label class="deskSwitch"><input type="checkbox" id="office" ' +
              (s.office ? "checked" : "") +
              "><span><strong>I want a desk job</strong><small>Show me office roles that use my warehouse experience.</small></span></label>"
            : "") +
          (s.goal === 2
            ? '<section class="change">' +
              fieldLine(
                "What’s changing or disappearing?",
                "avoid",
                examples().changing,
              ) +
              small("Which of your other skills would you like to use more?") +
              '<div class="tokens">' +
              selected()
                .map((x, i) => chip(x, "keep:" + i))
                .join("") +
              '</div><div id="keeptext" class="keep">' +
              (s.keep ? "Keep · " + esc(s.keep) : "") +
              "</div></section>"
            : fieldLine(
                "Any task you want less of? (optional)",
                "avoid",
                examples().less,
              )) +
          grid(fieldLine("Years doing related work","years","For example, 2","text",4),
          selectLine("Highest education completed", "education", [["","Skip for now"],["0","No diploma"],["1","High school or GED"],["2","Associate degree"],["3","Bachelor’s degree"],["4","Master’s degree"],["5","Doctorate"]])) +
          action(chosenChange()?"Check this path":"See my career map", "build"),
      ),
  );
}
const reasons = ["Similar work", "More responsibility", "Different day-to-day"];
const price = () =>
  s.floor
    ? "$" +
      Number(s.floor).toLocaleString("en-US", { maximumFractionDigits: 2 }) +
      "/" +
      (s.unit === "hour" ? "hr" : "year")
    : "";
const filters = () =>
  [
    price() ? price() + " or more" : "",
    s.loc ? s.loc + " · " + s.radius + " mi" : "",
    s.limits,
  ].filter(Boolean);
const levels = [
  "",
  "Learning with support",
  "Independent work",
  "Leading projects or training",
  "Managing people or budgets",
];
const summary = () =>
  '<div class="facts">' +
  row("Build on", esc(s.keep || selected().join(" • "))) +
  (s.avoid ? row("Move away from", esc(s.avoid)) : "") +
  (filters().length ? row("Check for", esc(filters().join(" · "))) : "") +
  (Number(s.level) ? row("Your scope", esc(levels[s.level])) : "") +
  (s.scope ? row("Your context", esc(s.scope)) : "") +
  "</div>";
function classic() {
  const f = role(),
    list = options(),
    isCur = f.type === "interview",
    desk = s.key === "warehouse" && s.office;
  const top = [
    "Jobs that build on your day",
    "Where to look for better pay",
    "Where your skills still count",
  ][s.goal];
  const desc = [
    "Choose one direction to compare with a real job posting.",
    "Compare pay ranges before deciding. When pay is missing, ask the employer before investing time.",
    "Look for work that uses what you want to keep. Ask how much of the changing task each employer still expects.",
  ][s.goal];
  return shell(
    "goals",
    title(
      "Your free career map",
      desk ? "Office jobs to explore" : top,
      desk
        ? "Pick a role to see openings near you. Each one uses a different part of your experience."
        : isCur
          ? desc
          : [
              "Compare duties and entry requirements with the work you want to keep.",
              "Compare the starting pay for each search with your target. These directions have no verified wage ranking.",
              "Use your list of changing tasks to check each description. Ask which duties still take the most time.",
            ][s.goal],
    ) +
      summary() + marketReference() +
      '<div class="deck ' +
      (list.length < 3 ? "few" : "") +
      '">' +
      list
        .map(
          (r, i) =>
            '<article class="paper route"><div class="over">' +
            esc(
              isCur
                ? desk
                  ? ["Office support", "Administration", "Customer support"][
                      r.i
                    ]
                  : reasons[r.i]
                : f.type === "custom"
                  ? "Search idea " + (i + 1)
                  : r.i === 0
                    ? "Same field"
                    : "Related search",
            ) +
            "</div><h2>" +
            esc(r.name) +
            "</h2><p>" +
            esc(r.desc.replace(/[.]$/, "")) +
            ".</p>" +
            (r.why ? '<p class="why">' + esc(r.why) + "</p>" : "") +
            '<div class="question">' +
            (r.overlap
              ? "This may still include the task you want less of."
              : isCur
                ? r.i === 1 &&
                  Number(s.level) < 3 &&
                  /(lead|supervisor|director|manager)/i.test(r.name)
                  ? "Check whether the employer needs prior leadership experience."
                  : r.check
                : "Confirm duties, seniority and entry requirements before applying.") +
            "</div>" +
            btn(
              "Find openings",
              "job:" + i,
              i === 0 ? "primary" : "secondary",
            ) +
            "</article>",
        )
        .join("") +
      "</div>" +
      small(
        "These are search ideas. Pay, job availability, hours and qualifications still need checking.",
      ) +
      bridgePanel() +
      '<details class="expand"><summary>Why these options?</summary><p>' +
      esc(
        isCur
          ? desk
            ? "You asked for a desk job. We chose office roles where people often start with record keeping or answering questions."
            : "We used your work area to show a similar role, a possible step up and a change in duties. Your tasks, priorities and responsibilities influence the order."
          : f.type === "custom"
            ? "You chose a kind of work to keep. These are possible search terms for that skill. No title has been assigned to you."
            : "These are search terms drawn from our title catalog and related occupations. Confirm that they describe your actual skills.",
      ) +
      "</p>" +
      (desk ? "" : row("Check before applying", esc(f.check))) +
      (f.type === "family" && s.picked.length
        ? row("Look for", esc(s.picked.map((i) => f.skills[i]).join(" • ")))
        : "") +
      '</details><div class="actions">' +
      aLink("Search any job title", "direct", "search") +
      aLink("Change my priorities", "goals", "edit") +
      aLink("Change my work", "work", "again") +
      "</div>",
    true,
  );
}
const types = {
  interview: "Guided",
  family: "Original map",
  occupation: "Occupation",
};
function explore() {
  return shell(
    s.from || "landing",
    title(
      "Coverage guide",
      "Try a different background.",
      "38 guided paths, 137 original role families and 1,016 US occupations. Select any role to see the questions it asks.",
    ) +
      panel(
        '<div class="duo">' +
          fieldLine(
            "Filter by job title",
            "filter",
            "Try teacher, security or florist",
          ) +
          selectLine("Source", "group", [
            ["interview", "Guided paths"],
            ["family", "Original career map"],
            ["occupation", "US occupations"],
            ["all", "All sources"],
          ]) +
          '</div><div id="explist"></div>',
      ),
    true,
  );
}
function fillExplorer() {
  const k = e.norm(s.filter),
    g = s.group || "interview";
  const all = [
    ...DB.interviews,
    ...DB.families.map((x) => ({ key: "c:" + x.key })),
    ...Object.keys(DB.occupations).map((x) => ({ key: "o:" + x })),
  ]
    .map((x) => e.byId(x.key))
    .filter(
      (t) =>
        (g === "all" || t.type === g) &&
        (!k || t.titles.some((a) => e.norm(a).includes(k))),
    );
  const i = (s.page || 0) * 30;
  $("#explist").innerHTML =
    '<div class="spread pag">' +
    small(
      all.length
        ? "" +
            (i + 1) +
            "–" +
            Math.min(i + 30, all.length) +
            " of " +
            all.length
        : "No results. Try all sources or use your own words.",
    ) +
    "<div>" +
    (i ? aLink("Previous", "prev", "left") : "") +
    (i + 30 < all.length ? aLink("Next", "more", "right") : "") +
    "</div></div>" +
    all
      .slice(i, i + 30)
      .map(
        (t) =>
          '<button data-do="try:' +
          esc(t.key) +
          '" class="item"><span><b>' +
          esc(t.titles[0]) +
          "</b><small>" +
          esc(t.ask || t.tasks[0] || "Describe the work you did") +
          "</small></span>" +
          ico("right") +
          "</button>",
      )
      .join("") +
    aLink("Try an unlisted job", "openfree", "edit");
}

function marketReference(m=s.market,target=false){
  if(!m)return "";
  const bands=m.bands, outlook=m.national;
  const annual=bands?.year?.length&&(s.unit==="year"||!bands?.hour?.length);
  const values=bands?.[annual?"year":"hour"];
  const money=n=>"$"+n.toLocaleString("en-US", {minimumFractionDigits:annual?0:2,maximumFractionDigits:2});
  const reference=target?null:s.reference;
  return '<aside class="marketReference"><div class="over">'+(target?'Occupation behind this search':'Your field today')+'</div><h2>'+esc(target?m.title:s.role)+'</h2>'+
    (values?.length?'<p><strong>'+money(values[1])+(annual?' a year':' an hour')+'</strong> median in '+esc(bands.place)+'. The middle half earn '+money(values[0])+' to '+money(values[2])+'.</p>'+
      '<details class="marketMethod"><summary>How we chose this benchmark</summary><p>Occupation used · '+esc(m.title)+'</p>'+
      (reference?'<p>We’ll compare openings with '+money(values[reference.at])+' ('+["lower quartile","median","upper quartile"][reference.at]+'). '+(s.years===""?"We use the median when experience is unknown.":"Years in this field help us choose a reference point.")+' Your actual pay may differ.</p>':'')+
      '<a href="'+esc(m.src)+'" target="_blank" rel="noopener noreferrer">2025 wage data</a></details>':'')+
    (outlook?'<p>Across the US, this occupation is projected to '+(outlook.growth===0?'hold steady':(outlook.growth>0?'grow ':'shrink ')+Math.abs(outlook.growth)+'%')+' from 2025 to 2035, with about '+outlook.openings.toLocaleString("en-US")+' openings a year, including replacements. <a href="'+esc(m.ts)+'" target="_blank" rel="noopener noreferrer">See projection</a></p>':'')+
    '</aside>';
}
function adjacent(){
  const warehouse=s.key==="warehouse";
  const primary=new Set(options().map(o=>e.norm(o.name)));
  return e.pathways(e.occupationCode(s.key,s.role),{higher:s.goal===1})
    .filter(p=>!warehouse||!s.office||["43-5071.00","43-5032.00"].includes(p.code))
    .filter(p=>p.query.length<=92&&!primary.has(e.norm(p.query))).slice(0,3);
}
function bridgePanel(){
  const adjacentRoles=adjacent();
  if(!adjacentRoles.length)return "";
  return '<section class="bridgePanel"><h2>What could you learn next?</h2><p>Explore a related job. These suggestions compare typical duties across occupations. You may already have some of these skills.</p>'+
    adjacentRoles.map((p,i)=>{
      const example={"43-5071.00":"Build a spreadsheet that compares delivery dates and shipping costs for three orders. Pick a carrier for each order and explain why.",
      "43-5032.00":"Turn a late pickup into a work order. Include the new time, who needs an update and what the driver should do next."}[p.code];
      return '<details class="nextSkill"><summary>'+esc(p.query)+'</summary>'+
        '<p><b>What carries over</b> · '+esc(p.code==="43-5071.00"?"Keeping track of stock as it moves":p.code==="43-5032.00"?"Coordinating orders across a team":p.shared)+'</p><p><b>Skill to check</b> · '+esc(p.code==="43-5071.00"?"Using a spreadsheet to compare shipping options":p.code==="43-5032.00"?"Giving clear updates when plans change":p.gap)+'</p>'+
        '<p><b>'+(example?'Try this':'A typical task')+'</b> · '+esc(example||p.task)+'</p>'+
        (p.level>0?'<p>This field typically requires more training. Check the education and experience in each posting.</p>':'')+
        btn("Find openings","bridgejob:"+i,"secondary")+'</details>';
    }).join("")+'</section>';
}

function plans(){
  return e.movePlan({transition:chosenChange()?.id,key:s.key,role:s.role,history:selected().concat(s.scope).join(" "),office:s.office,
    options:options().map(x=>x.name),level:s.level});
}
function pathMap(){
  const [now,month,future]=plans();
  const cards=[now,month,future].map((r,i)=>{
    const done=i===1?(s.weeks||[]):(s.miles||[]);
    const label=["Apply now","Get ready in 30 days","Build toward"][i];
    const copy=[r.description,"Practice "+r.description.charAt(0).toLowerCase()+r.description.slice(1)+". Leave with a sample you can share.",r.description][i];
    const action=["Find openings by skill",done.length?"Continue my plan":"Start my plan",done.length?"Review milestones":"Explore this goal"][i];
    return '<article class="moveCard" data-lane="'+r.id+'"><div class="laneTitle"><span>0'+(i+1)+'</span>'+label+'</div><h2>'+esc(r.title)+'</h2><p>'+esc(copy)+'</p>'+
      '<div class="laneFoot">'+(i===0?'<small>'+esc(s.loc||"United States")+(s.loc?' · '+esc(s.radius)+' mi':'')+(s.floor?" · Target "+esc(price()):"")+'</small>':
        '<small>'+(!done.length?(i===1?'4 weeks · 1 work sample':'3 milestones · Check requirements'):done.length+" of "+(i===1?4:3)+" complete")+'</small>')+
      btn(action,"path:"+r.id,i===0?"primary":"secondary")+'</div></article>';
  }).join("");
  const picked=selected().filter(Boolean);
  const detail=picked.slice(0,2).map(t=>esc(t.replace(/\.$/,""))).join(" · ");
  const saved=(s.savedLeads||[]).map(j=>'<div class="kept">'+esc(j.title)+' · '+esc(j.company)+' '+employer(j,"View posting")+' '+aLink("Remove","forgetlead:"+j.id)+'</div>').join("");
  return shell("goals",'<div class="mapV2">'+title("Your free career map","Three ways forward","Choose a job to explore today, practice a skill or plan a longer move. You can switch paths anytime.")+
    routeSummary()+
    (detail?'<div class="evidenceStrip"><b>From your experience</b><span>'+detail+'</span></div>':"")+
    (confirmedWork().length?'<p class="confirmedWork"><b>Experience you confirmed</b> '+confirmedWork().map(x=>esc(x.label)).join(" · ")+'</p>':"")+
    '<div class="moves">'+cards+'</div><p class="routeNote">When you explore a change, we also look for jobs in your current field. Compare the starting pay and requirements before applying.</p>'+
    (saved?'<section class="paper savedMoves"><h2>Saved in this tab</h2>'+saved+'</section>':"")+
    marketReference()+
    '<div class="moreMoves"><h2>Other searches</h2><div class="tokens">'+options().filter(r=>r.name!==now.title).map(r=>chip(r.name,"job:"+options().findIndex(v=>v.name===r.name))).join("")+chip("Search any title","direct")+'</div></div>'+
    '<details class="nextSkill"><summary>See my original career map</summary><p>Compare more related roles and the tasks they share.</p>'+btn2("Compare roles","classic")+'</details>'+
    '<div class="actions">'+aLink("Change priorities","goals","edit")+aLink("Edit my work","work","edit")+'</div></div>'+msg,true);
}
function steps(list,done,name){
  return list.map((text,i)=>'<button class="learnStep" aria-pressed="'+done.includes(i)+'" data-do="'+name+':'+i+'"><span class="learnCheck">'+(done.includes(i)?"✓":i+1)+'</span><span><b>'+(name==="mile"?["Check entry requirements","Build evidence","Decide when to apply"][i]:["Week 1 · Try the task","Week 2 · Build a tool","Week 3 · Get feedback","Week 4 · Prepare to apply"][i])+'</b>'+esc(text)+'</span></button>').join("");
}
function sampleText(r){
  return "Practice sample · "+r.title+"\n"+r.project+"\n\n"+r.brief+"\n\n"+r.inputs.map((t,i)=>t+"\n"+s["sample"+i].trim()).join("\n\n");
}
function monthView(){
  const r=plans()[1],done=s.weeks||[];
  const sample=s.sampleReady?'<div class="sampleOutput"><div class="over">Practice sample</div><h2>'+esc(r.project)+'</h2>'+
    r.inputs.map((t,i)=>'<p><b>'+esc(t)+'</b><br>'+esc(s["sample"+i])+'</p>').join("")+
    '<div class="actions">'+btn("Download sample","samplefile","primary","down")+aLink("Edit","editsample","edit")+'</div></div>':
    r.inputs.map((t,i)=>notearea(t,"sample"+i,"",2)).join("")+btn("Save my work sample","makework");
  return shell("map",title("Get ready in 30 days",esc(r.title),"Four short steps to practice one part of the job. Check the posting for any required credentials or experience.")+
    '<div class="learning"><section class="paper"><div class="over">Your plan · '+done.length+' of 4 complete</div><h2>'+esc(r.description)+'</h2>'+
    '<progress max="4" value="'+done.length+'"></progress><p>Mark each step as you finish it.</p>'+steps(r.weeks,done,"week")+
    '<div class="actions">'+btn2("See current openings","searchpath:month")+aLink("All three paths","map")+'</div></section>'+
    '<section class="paper"><div class="over">First task · 5 minutes</div><h2>'+esc(r.project)+'</h2><p class="caseNote">'+esc(r.brief)+'</p>'+
    sample+msg+small("Saved in this tab. Practice stays separate from your employment history.")+'</section></div>',true);
}
function longerView(){
  const r=plans()[2],mid=plans()[1],done=s.miles||[];
  const m=s.goalMarket;
  const years=m?.bands?.year,local=years?.length===3;
  const source=m?.national;
  return shell("map",title("Build toward",esc(r.title),esc(r.description))+
    '<div class="learning"><section class="paper"><div class="over">Possible route</div><div class="road">'+
    [s.role,mid.title,r.title].map((name,i)=>'<div><small>'+["Today","A step in between","Longer-term goal"][i]+'</small><h3>'+esc(name)+'</h3></div>').join("")+
    '</div><div class="actions">'+btn2("Try the 30-day plan","path:month")+'</div>'+
    (local?'<div class="caseNote"><b>'+amount(years[1])+' annual median</b><br>'+esc(m.bands.place)+' · '+esc(m.title)+'<br><a target="_blank" rel="noopener noreferrer" href="'+esc(m.src)+'">2025 wage data ↗</a></div>':'<p>Use ranges in current postings to compare pay. We do not have an exact local wage benchmark for this title.</p>')+
    (source?'<p><b>'+source.openings.toLocaleString("en-US")+' US openings a year</b> projected, including replacements. Employment change of '+(source.growth>0?"+":"")+source.growth+'% from 2025 to 2035. <a href="'+esc(m.ts)+'" target="_blank" rel="noopener noreferrer">Forecast ↗</a></p>':'')+'</section>'+
    '<section class="paper"><div class="over">Your checklist · '+done.length+' of 3 complete</div><h2>What would it take?</h2><progress max="3" value="'+done.length+'"></progress>'+
    steps(r.steps,done,"mile")+'<div class="actions">'+btn("Compare live openings","searchpath:future")+aLink("All three paths","map")+'</div>'+msg+'</section></div>',true);
}
function progressButtons(j){
  const i=s.result.jobs.findIndex(v=>v.id===j.id);
  const saved=(s.savedLeads||[]).some(o=>o.id===j.id);
  const skip=(s.dismissed||[]).includes(j.id);
  return '<div class="feedActions">'+aLink(saved?"Saved ✓":"Save job","feedback:"+(saved?"unsave":"save")+":"+i)+aLink(skip?"Marked as poor fit · Undo":"Poor fit","feedback:wrong:"+i)+'</div>';
}
function resultFeedback(j){
  return '<section class="caseNote"><h3>How did it go?</h3><p>Optional. Update your progress when you hear back.</p><div class="actions">'+["interview","offer"].map((k,i)=>btn2((s.outcomes?.[j.id]===k?"✓ ":"")+["Got an interview","Received an offer"][i],"outcome:"+k)).join("")+'</div></section>';
}
