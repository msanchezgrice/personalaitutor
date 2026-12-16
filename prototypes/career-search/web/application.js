const foot = () =>
  '<footer class="foot spread wrap"><span><a href="/workspace">Training</a> · <a href="/map">AI career map</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></span><div class="actions">' +
  (account
    ? aLink("Sign out", "signout", "lock", "quiet")
    : aLink("Sign in", "signin", "lock", "quiet")) +
  (historyRows.length
    ? aLink("Saved drafts", "library", "file", "quiet")
    : "") +
  aLink("Start a new search", "reset", "again", "quiet") +
  '</div></footer><details class="credits"><summary>Job and career data</summary>Listings from Hirebase and JobsPipe via Treg and selected employers via Greenhouse, Lever and Ashby. Approximate city and postal coordinates from <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a> under CC BY 4.0. ' +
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
  "$" + Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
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
  '<a class="' +
  cl +
  '" href="' +
  esc(j.url) +
  (apply && j.source === "Greenhouse" ? "#application-form" : "") +
  '" ' +
  (apply ? 'data-application="true"' : "") +
  ' rel="noopener noreferrer" target="_blank">' +
  label +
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
function entryNote(j){
  const entry=j.screen?.entry;
  if(!entry)return "";
  const text={paid:"Check the training rate, schedule and any conditions.",training:"Ask whether training is paid.",beginner:"Check which experience the employer waives.",transfer:"Check the minimum experience and other requirements."};
  return '<div class="entryNote"><b>'+esc(entry.label)+'</b><p>'+esc(entry.evidence)+'</p><small>'+esc(text[entry.kind])+'</small></div>';
}
function vacancy(j) {
  const saved = historyRows.some((d) => d.job.id === j.id);
  const snip = j.summary
    .slice(0, 178)
    .replace(/\s+\S*$/, "")
    .trim();
  return (
    '<article class="paper vacancy" data-source="' +
    j.source +
    '"><div class="spread wrap"><div class="over">' +
    esc(j.company) +
    '</div><div class="checked7">' +
    (j.source === "Greenhouse"
      ? "Employer checked"
      : esc(j.source)+" · " + esc(j.date || "US")) +
    "</div></div><h2>" +
    esc(j.title) +
    '</h2><div class="jobmeta">' +
    place(j) +
    (j.shift ? " · " + esc(j.shift) : j.kind ? " · " + esc(j.kind) : "") +
    "</div>" +
    paybar(j) + entryNote(j) +
    (j.screen?.experienceFit?'<div class="whyMatch"><b>'+(j.screen.match?"Relevant experience · Higher starting pay":"Relevant experience · Check pay")+'</b><p>'+esc(j.screen.reason)+'</p></div>':j.screen?.verify?.length?'<p class="confirmMatch">'+esc(j.screen.verify[0])+'</p>':"")+
    (j.screen?.entry?"":"<p>"+esc(j.summary.length>178?snip+"…":j.summary)+"</p>")+
    '<div class="bottom6">' +
    buttonRow(
      btn("Check my fit", "job:" + j.id, "secondary") +
        employer(j, "Posting") +
        (saved ? aLink("Saved draft", "saved:" + j.id) : ""),
    ) +
    "</div>"+progressButtons(j)+"</article>"
  );
}
function results() {
  const r = s.result,
    alternatives = options()
      .map((o, i) => chip(o.name, "job:" + i))
      .join("");
  const heading = r ? "Openings in " + r.place : "Search US openings";
  const rows=r?.jobs||[], dismissed=new Set(s.dismissed||[]);
  const matches=rows.filter(j=>j.screen?.experienceFit&&!dismissed.has(j.id));
  const seen=new Set();
  const openings=rows.filter(j=>{
    if(!j.screen?.priority||j.screen.experienceFit||dismissed.has(j.id))return false;
    const company=j.company.toLowerCase().replace(/[^a-z0-9]/g,"");
    if(seen.has(company))return false;
    seen.add(company);return true;
  }).slice(0,5);
  const others=rows.filter(j=>!matches.includes(j)&&!openings.includes(j))
    .sort((a,b)=>Number(dismissed.has(a.id))-Number(dismissed.has(b.id)));
  const cards=list=>'<div class="jobs6">'+list.map(vacancy).join("")+'</div>';
  const grouped=()=> (matches.length?'<h2>Matches worth a closer look</h2><p>'+
    (s.currentPay?'The listed starting pay is above your current pay. Confirm the requirements with each employer.':'Your experience looks relevant. Add your pay to compare it with the starting rate.')+'</p>'+cards(matches):"")+
    (openings.length?'<section class="entryShelf"><h2>Where your experience could count</h2><p>These listings mention related work, training or flexible requirements. We included nearby roles you could try. Check the details before you apply.</p>'+
      (!s.currentPay?'<p>Pay comparisons use a market estimate. '+aLink("Enter my pay","goals","edit")+'</p>':"")+cards(openings)+'</section>':"")+
    (!matches.length&&!openings.length?'<div class="fitPrefs"><h3>What to check first</h3><p>'+
      (!s.currentPay?"Add your current pay to check for a raise. Market estimates can differ from your actual earnings.":"We couldn’t confirm both higher starting pay and relevant experience. Try a wider area or review the other openings below.")+
      '</p>'+aLink("Edit priorities","goals","edit")+'</div>':"")+
    (others.length?'<details class="expand otherMatches" '+(matches.length||openings.length?'':'open')+'><summary>Other openings to check ('+others.length+')</summary><p>These results still need a closer look at pay, hours or qualifications.</p>'+cards(others)+'</details>':"");
  return journey(
    s.lane==="month"||s.lane==="future"?s.lane:"map",
    s.lane==="month"?"Practice goal · job requirements":s.lane==="future"?"Longer-term goal · openings":"Apply now · live search",
    heading,
    s.floor
      ? "Your target is " +
          price() +
          ". Compare base pay and ask about any details the employer left out."
      : "Search by job title. Leave the location blank for openings across the United States.",
    container(
      jobFields() + '<div class="tokens">' + alternatives + "</div>",
      "find7",
    ) +
      (r?.sources?.length?'<p class="feedSource">Sources checked · '+esc(r.sources.join(", "))+'</p>':"")+
      (r?.outlook?'<details class="nextSkill targetOutlook"><summary>Local pay and demand for this role</summary>'+marketReference(r.outlook,true)+'</details>':"")+
      (r
        ? '<div class="spread wrap desc7"><b>' +
          rows.length +
          " result" +
          (rows.length === 1 ? "" : "s") +
          " shown</b>" +
          aLink("Refresh results", "refresh", "again") +
          "</div>" +
          (r.partial
            ? note(
                "Some results unavailable",
                "One or more sources could not respond. We’re showing results from the available feeds.",
                "warm",
              )
            : "") +
          (rows.length
            ? grouped()
            : container(
                "<h2>No matches on this page</h2><p>Try a shorter job title, expand your radius or clear the location.</p>" +
                  buttonRow(aLink("Search nationwide", "nation", "search")),
              )) +
          (r.more
            ? buttonRow(btn("Show more openings", "morejobs", "secondary"))
            : "") +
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
  return container(
    '<div class="over">' +
      esc(j.company) +
      "</div><h2>" +
      esc(j.title) +
      "</h2><p>" +
      place(j) +
      "</p>" +
      paybar(j) +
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
        '<div class="over">30-day job search pass</div><div class="price6">$19 <span>one time</span></div><p>Pay once. No subscription or automatic renewal.</p>' +
          divider +
          list([
            "Get a tailored résumé and cover letter for each job.",
            "Prepare interview questions for each employer.",
            "Keep your application history across devices.",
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
              aLink("Browse other openings", "results", "search"),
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
    container(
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

  cv,
  prep,
  importReview,
  intro,
  work,
  choose,
  goals,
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
