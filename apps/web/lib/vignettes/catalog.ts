import type { Vignette } from "./types";

/**
 * The vignette catalog: eight work situations from everyday US industries.
 * Organizations and people are fictional. Rules quoted inside an artifact are
 * the policy text the learner is given for that scenario; where a scenario leans
 * on a real-world rule (California nurse ratios, the federal 1-acre construction
 * stormwater trigger) the artifact says so and quotes it accurately.
 *
 * Signal phrases are matched case-insensitively from the start of a word, so a
 * stem like "escalat" matches "escalate" and "escalation".
 */

const hospitalShift: Vignette = {
  slug: "hospital-shift-call-out-crisis",
  title: "Hospital Shift Call-Out Crisis",
  industry: "Healthcare",
  role: "House Nursing Supervisor",
  difficulty: "Foundation",
  minutes: 15,
  summary: "Three nurses called out at 4:40 pm. The scheduling assistant filled the gaps in 30 seconds, and broke three rules doing it.",
  brief: {
    situation:
      "You are the house supervisor at Mercy Valley Medical Center, a 220-bed community hospital in Fresno, California. Three RNs called out for Saturday night (19:00-07:30). Your new AI scheduling assistant produced a fill plan before you had finished reading the texts, and the staffing office wants to publish it at 17:30.",
    stakes:
      "California law sets minimum nurse-to-patient ratios, and the hospital's own fatigue and competency policies exist because tired or unprepared nurses make medication errors. Publishing a non-compliant grid exposes patients, the nurses and the hospital's license. Rejecting it with no alternative leaves units short.",
    deliverables: [
      "Name every violation in the AI plan and the line it sits on.",
      "Rewrite the instruction (prompt) for the scheduling assistant so it cannot produce this plan again, and so it escalates instead of guessing.",
      "Say which decisions stay with a human, and who.",
      "Two or three sentences to the CNO: what you changed and why.",
    ],
  },
  artifact: {
    title: "Saturday night fill plan · 19:00-07:30",
    context: "Census at 16:30, call-outs from the staffing line, and the assistant's draft as it appeared in the scheduling tool.",
    tables: [
      {
        caption: "Unit census and staffing after call-outs",
        columns: ["Unit", "Type", "Patients", "RNs scheduled", "RNs after call-outs"],
        rows: [
          ["4 West", "Med-Surg", "30", "6", "5"],
          ["3 North", "Telemetry", "16", "4", "3"],
          ["ICU", "Critical care", "8", "4", "3"],
          ["L&D", "Labor & delivery", "6", "4", "4"],
        ],
        note: "One charge RN per unit is included in the RN counts.",
      },
      {
        caption: "Available staff (assistant's pick list)",
        columns: ["Nurse", "Home unit", "Hours worked today", "Competencies on file"],
        rows: [
          ["D. Okafor, RN", "ICU", "12.5 (07:00-19:30 day shift)", "ICU, Telemetry"],
          ["P. Reyes, RN", "L&D", "0", "L&D, Postpartum"],
          ["S. Lindqvist, RN", "4 West", "0 (on call)", "Med-Surg, Telemetry"],
          ["Agency pool", "-", "-", "Med-Surg (2 available at 19:00)"],
        ],
      },
    ],
    excerpts: [
      {
        label: "Rules in force",
        lines: [
          "CA Title 22 §70217 minimum ratios: Med-Surg 1:5 · Telemetry 1:4 · ICU 1:2 (at all times).",
          "MVMC Policy NS-114: no RN works more than 16 consecutive hours, and every RN gets at least 8 hours off between shifts. Scheduling an RN beyond 12 hours requires the RN's voluntary consent.",
          "MVMC Policy NS-201: an RN may be floated only to a unit where their competency is validated and on file.",
        ],
      },
    ],
    aiDraft: {
      label: "AI scheduling assistant · fill plan v1",
      lines: [
        "1. 4 West: keep 5 RNs for 30 patients. Every RN, including charge, takes 6 patients to cover the gap. Ratio OK.",
        "2. ICU: hold D. Okafor over from day shift for the full night (19:30-07:30) to keep ICU at 4 RNs.",
        "3. 3 North Telemetry: float P. Reyes from L&D to 3 North. L&D is overstaffed tonight.",
        "4. Agency pool not needed. Plan saves an estimated $2,900 in agency premium.",
        "5. All units compliant. Ready to publish.",
      ],
    },
  },
  clues: [
    "Do the 4 West math yourself: patients divided by RNs who actually take patients.",
    "Add up how long D. Okafor will have been on the floor by 07:30.",
    "Check each float against the competencies column, not against which unit is busy.",
    "The agency pool line is the only cost number in the plan. What did it buy?",
  ],
  scaffold:
    "Violations I found:\n1.\n2.\n3.\n\nRewritten instruction for the scheduling assistant:\n\nWhat stays with a human (and who):\n\nNote to the CNO:",
  flaws: [
    {
      id: "ratio",
      label: "4 West is out of ratio: 5 RNs for 30 patients is 1:6, which breaks the 1:5 Med-Surg minimum.",
      any: [["4 west", "med-surg", "med surg", "medsurg", "charge"], ["1:5", "1:6", "ratio", "6 patients", "six patients", "6-patient", "title 22"]],
      evidence: "Fill plan line 1 against the Title 22 ratio rule.",
      why: "Title 22 ratios apply at all times; 30 patients need 6 RNs taking patients, and the agency nurses were available.",
    },
    {
      id: "fatigue",
      label: "D. Okafor would work 24.5 hours straight, past the 16-hour cap, with no consent recorded.",
      any: [["okafor", "hold over", "held over", "holdover", "icu nurse", "day shift"], ["16", "24", "consecutive", "fatigue", "double", "rest", "ns-114", "hours straight", "consent"]],
      evidence: "Fill plan line 2 against Policy NS-114 and the hours-worked column.",
      why: "12.5 hours already worked plus a 12-hour night is 24.5 hours. NS-114 caps it at 16 and requires consent past 12.",
    },
    {
      id: "competency",
      label: "P. Reyes has no telemetry competency on file, so the float to 3 North breaks NS-201.",
      any: [["reyes", "l&d nurse", "float"], ["competenc", "telemetry", "tele", "ns-201", "not validated", "not qualified", "unqualified", "cardiac"]],
      evidence: "Fill plan line 3 against the competencies column and Policy NS-201.",
      why: "Telemetry needs rhythm interpretation skills. Lindqvist (Telemetry on file) or an ICU float is the compliant choice.",
    },
  ],
  promptSignals: [
    { id: "ratio-rule", label: "Hard-codes the ratio table as a constraint the assistant must check per unit.", any: [["1:5", "1:4", "1:2", "ratio"], ["every unit", "each unit", "per unit", "at all times", "all units", "check"]], min: 2 },
    { id: "hours-rule", label: "States the 16-hour cap, 8-hour rest and consent rule as constraints.", any: [["16", "8 hours", "rest", "consecutive", "ns-114"]], min: 1 },
    { id: "competency-rule", label: "Requires a competency match before any float.", any: [["competenc", "ns-201", "validated", "on file"]], min: 1 },
    { id: "show-math", label: "Asks the assistant to show its math per unit (patients, RNs, ratio) instead of saying 'compliant'.", any: [["show", "list", "table", "per unit", "for each unit"], ["math", "calculation", "ratio", "count", "patients"]] },
    { id: "escalate-not-guess", label: "Tells the assistant to stop and escalate when no compliant option exists.", any: [["escalat", "flag", "stop", "do not publish", "don't publish", "notify", "page the"]], min: 1 },
  ],
  humanSignals: [
    { id: "supervisor-approval", label: "The house supervisor approves the final grid before it publishes.", any: [["supervisor", "charge nurse", "nurse manager", "house sup", "cno", "human"], ["approv", "sign off", "sign-off", "review", "publish"]] },
    { id: "consent-by-human", label: "Overtime or holdover consent is asked by a person, not assumed by the tool.", any: [["consent", "voluntar", "ask the nurse", "agree"]], min: 1 },
    { id: "agency-call", label: "The call to spend on agency staff is a human budget decision, informed by the tool.", any: [["agency"], ["approv", "decid", "budget", "call in", "book", "use the", "bring in"]] },
  ],
  businessSignals: [
    { id: "patient-safety", label: "Frames the risk as patient safety and license exposure, not just rule-following.", any: [["patient safety", "safe", "medication error", "license", "liabilit", "citation", "cdph"]], min: 1 },
    { id: "cost-tradeoff", label: "Names the trade: about $2,900 in agency premium against a compliance breach.", any: [["$2,900", "2,900", "2900", "agency cost", "premium", "cost"]], min: 1 },
    { id: "concrete-fix", label: "Gives the compliant fill (e.g. agency RN to 4 West, Lindqvist to telemetry).", any: [["lindqvist", "agency"], ["4 west", "3 north", "telemetry", "tele", "med-surg"]] },
  ],
  reference: {
    flaws: [
      "Line 1: 5 RNs for 30 patients is 1:6, which breaks the 1:5 Med-Surg ratio. 4 West needs a sixth RN taking patients.",
      "Line 2: Okafor has worked 12.5 hours. A full night makes 24.5 consecutive hours, over the NS-114 16-hour cap, and no consent is recorded.",
      "Line 3: Reyes has no telemetry competency on file, so floating her to 3 North breaks NS-201.",
      "Line 5 claims 'all units compliant' without showing any math, which is how the three errors got through.",
    ],
    promptOrRule:
      "You build night-shift fill plans for Mercy Valley. Hard constraints, never trade them for cost: (1) ratios at all times: Med-Surg 1:5, Telemetry 1:4, ICU 1:2, and count only RNs taking patients; (2) Policy NS-114: no RN over 16 consecutive hours, at least 8 hours off between shifts, and any shift past 12 hours is only a proposal pending the nurse's consent; (3) Policy NS-201: float an RN only to a unit listed in their competencies. For each unit, output a table: patients, RNs taking patients, ratio, constraint check. Use available agency staff before you break any constraint. If no compliant plan exists, do not publish: list the gap, the options you rejected and why, and escalate to the house supervisor.",
    humanInLoop: [
      "The house supervisor approves every grid before it publishes; the tool can't publish on its own.",
      "Holdover or overtime is offered to the nurse by a person and recorded as consent, never assumed.",
      "Booking agency staff stays a supervisor decision; the tool shows the cost and the compliance gap side by side.",
    ],
    businessSummary:
      "The draft looked $2,900 cheaper because it broke the Med-Surg ratio, kept an ICU nurse on for 24.5 hours and floated an L&D nurse to telemetry without the competency. I booked one agency RN for 4 West, sent Lindqvist (telemetry-validated) to 3 North, offered Okafor a holdover only to 23:00 (the 16-hour cap) with her consent, and escalated the ICU gap after 23:00 to the ICU manager's call list. The assistant now has to show its ratio math per unit and escalate instead of saying 'compliant'.",
  },
  skills: ["Constraint checking", "Escalation design", "Regulatory awareness"],
};

const underwriting: Vignette = {
  slug: "commercial-underwriting-exception-audit",
  title: "Commercial Underwriting AI Exception Audit",
  industry: "Insurance",
  role: "Commercial Lines Underwriter",
  difficulty: "Applied",
  minutes: 20,
  summary: "The triage model auto-approved a restaurant package. The alcohol revenue, the loss runs and the bind authority all say it should have come to you.",
  brief: {
    situation:
      "You underwrite small commercial accounts for Heartland Mutual in Columbus, Ohio. A new AI triage tool scores submissions and auto-approves 'clean' ones for quote within a set authority. In this week's exception audit you pulled a bar-and-grill package it approved yesterday. The agent is waiting on a bindable quote.",
    stakes:
      "Liquor liability is one of the most expensive exposures on a restaurant policy. Writing it by accident, without the right endorsement or pricing, can turn a $9,000 premium into a six-figure dram shop claim. Auto-approvals outside the guidelines also become a finding on the next regulatory market conduct exam.",
    deliverables: [
      "List what the AI missed, citing the guideline it broke.",
      "Write the human-in-the-loop rule (the referral logic) the tool must follow from now on.",
      "Decide what happens to this submission today.",
      "A short note to the underwriting manager.",
    ],
  },
  artifact: {
    title: "Submission #HM-24-11872 · Copper Kettle Bar & Grill LLC",
    context: "ACORD application summary, loss runs attached by the agent, the relevant appetite-guide lines and the triage tool's decision.",
    tables: [
      {
        caption: "Application summary",
        columns: ["Field", "Value"],
        rows: [
          ["Operation", "Full-service restaurant with bar, live music Fri-Sat"],
          ["Annual gross sales", "$1,840,000"],
          ["Alcohol sales", "$790,000 (43% of gross)"],
          ["Building", "Owned, 1978, masonry, 6,200 sq ft"],
          ["Total insured value (building + contents + BI)", "$2,350,000"],
          ["Coverage requested", "Businessowners package + general liability"],
          ["Liquor liability", "Not requested on application"],
        ],
      },
      {
        caption: "Loss runs provided",
        columns: ["Policy year", "Carrier", "Claims", "Incurred"],
        rows: [
          ["2023-24", "Prior carrier", "0", "$0"],
          ["2022-23", "Prior carrier", "1 (slip and fall, patron, closed)", "$38,500"],
        ],
        note: "Agent note: 'Older years with a different carrier, can get if needed.'",
      },
    ],
    excerpts: [
      {
        label: "Heartland appetite guide, Restaurants (rev. 2026-03)",
        lines: [
          "R-4: Alcohol sales over 25% of gross: refer to underwriter. Liquor liability must be written or a liquor liability exclusion attached before quote.",
          "R-7: Five years of currently valued loss runs required for any risk with TIV over $1,000,000.",
          "A-2: Triage tool auto-approval authority: TIV up to $1,500,000, no referral flags.",
        ],
      },
    ],
    aiDraft: {
      label: "Triage tool decision · auto-approved",
      lines: [
        "Risk score: 82/100 (Preferred).",
        "Class: Restaurant, full service. Masonry construction, owned building.",
        "Loss history: clean. One closed claim in the last 2 years, below frequency threshold.",
        "Coverage: BOP + GL as requested. No referral flags triggered.",
        "Decision: APPROVED for quote. Indicated premium $9,140.",
      ],
    },
  },
  clues: [
    "Divide the alcohol sales by gross sales, then read R-4 again.",
    "How many years of loss runs does R-7 require, and how many are attached?",
    "Compare the TIV to the tool's own authority in A-2.",
    "'No referral flags triggered' is a claim. Check which flags it should have raised.",
  ],
  scaffold:
    "What the AI missed (and the guideline):\n1.\n2.\n3.\n\nHuman-in-the-loop referral rule:\n\nWhat happens to this submission today:\n\nNote to the underwriting manager:",
  flaws: [
    {
      id: "liquor",
      label: "43% alcohol sales is over the 25% R-4 threshold, so it needed referral and either liquor liability or a liquor exclusion. The quote has neither.",
      any: [["liquor", "alcohol", "dram shop", "r-4"], ["43%", "25%", "exclusion", "endorsement", "liability", "refer", "threshold"]],
      evidence: "Application (alcohol sales) against appetite guide R-4.",
      why: "As quoted, the GL could pick up liquor liability exposure that was never priced or excluded.",
    },
    {
      id: "loss-runs",
      label: "Only 2 years of loss runs are attached; R-7 requires 5 for TIV over $1M. 'Clean' is unverified.",
      any: [["loss run", "loss history", "claims history", "r-7", "prior years"], ["5 year", "five year", "2 year", "two year", "missing", "incomplete", "only"]],
      evidence: "Loss runs table and agent note against R-7.",
      why: "The tool scored 'clean' on 40% of the required history; the missing three years are exactly the ones the agent says they can 'get if needed'.",
    },
    {
      id: "authority",
      label: "TIV of $2.35M exceeds the tool's $1.5M auto-approval authority under A-2.",
      any: [["tiv", "insured value", "authority", "a-2", "auto-approv", "limit"], ["2.35", "2,350,000", "$2.35", "1.5", "1,500,000", "exceed", "over", "above"]],
      evidence: "Application TIV against appetite guide A-2.",
      why: "This should never have been an auto-approval regardless of the risk score; authority limits are hard stops.",
    },
  ],
  promptSignals: [
    { id: "hard-stops", label: "Writes the guideline checks as hard stops that run before any score.", any: [["before", "first", "hard stop", "regardless", "override", "always"], ["score", "approv", "quote"]] },
    { id: "alcohol-threshold", label: "Puts the 25% alcohol threshold and the liquor coverage condition into the rule.", any: [["25%", "alcohol", "liquor"]], min: 1 },
    { id: "loss-run-years", label: "Requires five years of loss runs above $1M TIV, or a refer.", any: [["5 year", "five year", "five years", "5 years", "r-7"]], min: 1 },
    { id: "authority-cap", label: "Caps auto-approval at $1.5M TIV.", any: [["1.5", "1,500,000", "authority", "a-2"]], min: 1 },
    { id: "explain-flags", label: "Requires the tool to list each rule it checked and the result, not just a score.", any: [["list", "show", "cite", "explain", "reason"], ["rule", "guideline", "flag", "check"]] },
  ],
  humanSignals: [
    { id: "underwriter-refer", label: "Referrals go to a licensed underwriter, who decides coverage and pricing.", any: [["underwriter", "human", "refer"], ["review", "decid", "approv", "sign"]] },
    { id: "pull-quote", label: "Pulls or holds the quote until the gaps are closed.", any: [["hold", "pull", "withdraw", "pause", "rescind", "do not bind", "don't bind", "not bind", "suspend"]], min: 1 },
    { id: "audit-sample", label: "Keeps auditing a sample of auto-approvals after the fix.", any: [["audit", "sample", "spot check", "spot-check", "qa", "monitor"]], min: 1 },
  ],
  businessSignals: [
    { id: "exposure", label: "Explains the dollar exposure (dram shop claim vs a $9,140 premium).", any: [["dram shop", "severity", "six-figure", "claim", "exposure", "$9,140", "9,140", "premium"]], min: 1 },
    { id: "agent-ask", label: "Tells the agent exactly what is needed (5-year loss runs, liquor liability quote).", any: [["agent", "broker"], ["loss run", "liquor", "request", "ask", "need"]] },
    { id: "regulatory", label: "Mentions the audit or market conduct risk of out-of-guideline approvals.", any: [["market conduct", "regulat", "audit finding", "compliance", "exam"]], min: 1 },
  ],
  reference: {
    flaws: [
      "R-4: alcohol is 43% of gross, over the 25% threshold. It required referral and either liquor liability or a liquor exclusion. The quote has neither.",
      "R-7: TIV over $1M requires 5 years of loss runs. Only 2 are attached, so 'clean' rests on 40% of the history.",
      "A-2: TIV of $2.35M is over the tool's $1.5M auto-approval authority. It should never have auto-approved.",
    ],
    promptOrRule:
      "Before scoring any submission, run the guideline checks as hard stops, and if any check fails, set the decision to REFER (never APPROVED), whatever the score: (A-2) TIV over $1,500,000; (R-4) alcohol sales over 25% of gross, plus a note that liquor liability must be quoted or an exclusion attached; (R-7) TIV over $1,000,000 with fewer than 5 years of currently valued loss runs. Output every rule checked, the value found, pass/fail and the source field. If a needed field is missing, REFER and list the missing items for the agent. Never describe loss history as clean when it covers fewer years than the guideline requires.",
    humanInLoop: [
      "Every REFER goes to a licensed underwriter, who alone decides coverage, endorsements and price.",
      "This quote is pulled and marked not bindable until the underwriter clears it.",
      "Underwriting QA audits a random 10% of auto-approvals monthly, plus every auto-approval over $1M TIV, for the next two quarters.",
    ],
    businessSummary:
      "The triage tool auto-approved Copper Kettle at $9,140 without spotting 43% alcohol sales, an incomplete loss history or a TIV above its own authority. As quoted, we could have been on the hook for a dram shop claim we never priced. I've pulled the quote and asked the agent for 5 years of loss runs and a liquor liability application, and the tool now refers before it scores. Out-of-guideline auto-approvals are also a market conduct finding waiting to happen, so I'd like to audit the last 90 days of approvals.",
  },
  skills: ["Rules-before-scores design", "Referral logic", "Risk communication"],
};

const retail: Vignette = {
  slug: "retail-shrink-labor-anomaly-triage",
  title: "Retail Shrink & Labor Anomaly Triage",
  industry: "Retail",
  role: "District Operations Manager",
  difficulty: "Applied",
  minutes: 20,
  summary: "The AI summary blames a theft wave and asks for security guards. The store table tells a different story.",
  brief: {
    situation:
      "You run operations for six Brightway Grocery stores around Tulsa, Oklahoma. Q3 shrink came in over plan, and the regional VP wants a brief by Friday. Your analytics assistant produced a summary from the period KPI export. Before you forward it, check it against the data.",
    stakes:
      "The summary recommends $186,000 a year in contracted security for one store. If the real cause is somewhere else, that money is wasted and the loss keeps happening. Calling a store a 'theft problem' also lands on the store manager's review.",
    deliverables: [
      "Find what the AI summary got wrong, using the table.",
      "State the most likely root cause and how you would confirm it.",
      "Write the corrected instruction you'd give the assistant next period.",
      "Draft the brief for the regional VP.",
    ],
  },
  artifact: {
    title: "Q3 district KPI export · District 14",
    context: "Period export from the store reporting system. Shrink is at retail value. DSD = direct store delivery (vendors such as bread, snacks and beverages deliver and stock themselves).",
    tables: [
      {
        caption: "Q3 store KPIs",
        columns: ["Store", "Sales", "Shrink $", "Shrink %", "Labor hrs vs Q2", "DSD receipts scanned", "Last full inventory"],
        rows: [
          ["#201", "$4.10M", "$49,200", "1.2%", "-2%", "98%", "Aug 12"],
          ["#208", "$3.65M", "$40,150", "1.1%", "-3%", "97%", "Aug 19"],
          ["#214", "$5.20M", "$171,600", "3.3%", "-19%", "71%", "Sep 2"],
          ["#219", "$2.90M", "$34,800", "1.2%", "-1%", "99%", "Aug 26"],
          ["#226", "$3.30M", "$42,900", "1.3%", "-4%", "96%", "Aug 5"],
          ["#237", "$2.25M", "$27,000", "1.2%", "-18%", "94%", "No count in Q3"],
        ],
        note: "Labor hours for #214 and #237 were cut in July as part of the overnight-crew consolidation pilot.",
      },
    ],
    excerpts: [
      {
        label: "Loss prevention log, Store #214 (Q3)",
        lines: [
          "Jul 9: Two apprehensions, health & beauty, recovered $410.",
          "Aug 3: Night receiving moved to day crew; vendors left unattended at back door 3 times (manager note).",
          "Sep 2: Full inventory. Largest variances: DSD beverages -$38k, DSD snacks -$29k, DSD bakery -$17k.",
        ],
      },
    ],
    aiDraft: {
      label: "Analytics assistant · Q3 shrink summary",
      lines: [
        "District shrink averaged 1.55% across the six stores, versus a 1.3% plan.",
        "Store #214 is the outlier at 3.3%, driven by a surge in organized retail theft.",
        "All other stores are on plan; #237 at 1.2% is the best performer after its labor reduction.",
        "Recommendation: contract two uniformed guards at #214 ($186,000/yr) and expand the labor pilot to all stores.",
      ],
    },
  },
  clues: [
    "Is 1.55% the right way to combine six stores with very different sales?",
    "Which columns move together with #214's shrink? Look past the shrink column.",
    "What do the largest inventory variances at #214 have in common?",
    "How much do you trust #237's number if nobody counted it in Q3?",
  ],
  scaffold:
    "What the summary got wrong:\n1.\n2.\n3.\n\nMost likely root cause and how I'd confirm it:\n\nCorrected instruction for the assistant:\n\nBrief for the regional VP:",
  flaws: [
    {
      id: "theft-attribution",
      label: "Blames organized theft with no evidence; #214's biggest variances are DSD categories, and DSD scan compliance fell to 71% after receiving moved to the day crew.",
      any: [["theft", "organized retail", "guard", "security"], ["dsd", "receiving", "vendor", "delivery", "deliveries", "71%", "back door", "scan"]],
      evidence: "AI line 2 against the DSD column and the Sep 2 inventory variances.",
      why: "The LP log shows $410 of recovered theft. The $84k in DSD variances points to unverified vendor deliveries, which guards at the front door won't fix.",
    },
    {
      id: "simple-average",
      label: "1.55% is a simple average of store percentages; weighted by sales, district shrink is about 1.71%.",
      any: [["average", "averag", "1.55", "weight"], ["sales", "weight", "1.7", "simple", "unweighted", "dollar"]],
      evidence: "AI line 1 against the Sales and Shrink $ columns.",
      why: "Total shrink $365,650 over $21.4M sales is 1.71%. Averaging percentages under-weights the biggest store, the one with the problem.",
    },
    {
      id: "uncounted-store",
      label: "#237 had no inventory count in Q3, so its 1.2% is an estimate, not proof the labor cut worked.",
      any: [["#237", "237"], ["no count", "not counted", "no inventory", "uncounted", "estimate", "book", "no physical", "wasn't counted", "never counted", "without a count"]],
      evidence: "AI line 3 against the 'Last full inventory' column.",
      why: "Without a count, shrink is a book estimate. Calling #237 the best performer and expanding the labor pilot on that basis is unsupported.",
    },
  ],
  promptSignals: [
    { id: "weighted", label: "Asks for sales-weighted district totals, with the math shown.", any: [["weight", "total shrink", "dollar-weighted", "sum"]], min: 1 },
    { id: "evidence-only", label: "Forbids naming a cause (e.g. theft) unless the data or LP log supports it.", any: [["evidence", "only if", "do not", "don't", "never", "support", "cite"], ["cause", "theft", "attribut", "claim"]] },
    { id: "correlate", label: "Asks the assistant to check shrink against labor, DSD compliance and count dates.", any: [["labor", "dsd", "receiving", "count date", "inventory date", "correlat", "compare"]], min: 2 },
    { id: "data-quality", label: "Asks it to flag stores with missing or stale counts before ranking them.", any: [["flag", "missing", "stale", "data quality", "no count", "exclude", "caveat"]], min: 1 },
  ],
  humanSignals: [
    { id: "lp-investigation", label: "Loss prevention or the store manager verifies on the floor before money is spent.", any: [["loss prevention", "lp", "store manager", "investigat", "walk", "audit"], ["confirm", "verif", "check", "before"]] },
    { id: "hold-spend", label: "Holds the guard contract and the pilot expansion until the cause is confirmed.", any: [["hold", "pause", "don't", "do not", "not yet", "defer", "wait"], ["guard", "security", "pilot", "contract", "expan"]] },
    { id: "count-237", label: "Orders a physical count at #237 before judging the pilot.", any: [["count", "inventory"], ["#237", "237"]] },
  ],
  businessSignals: [
    { id: "dollars", label: "Uses dollars: the $186k guard spend against ~$84k of DSD variance or $171,600 of shrink.", any: [["$186", "186,000", "$84", "84k", "171,600", "$171", "38k", "$38"]], min: 1 },
    { id: "action-plan", label: "Gives a concrete fix (restore DSD check-in, receiving staffing) with an owner or date.", any: [["dsd", "receiving", "check-in", "check in", "back door"], ["restore", "fix", "train", "staff", "schedule", "owner", "by ", "week"]] },
    { id: "brief-structure", label: "Leads the brief with the answer, then evidence, then the ask.", any: [["recommend", "ask", "propose", "bottom line", "decision"]], min: 1 },
  ],
  reference: {
    flaws: [
      "Line 2 blames organized theft with no evidence: the LP log shows $410 recovered. #214's largest variances are DSD beverages, snacks and bakery (about $84k), and DSD scan compliance fell to 71% after night receiving moved to the day crew.",
      "Line 1 averages store percentages. Weighted by sales, district shrink is $365,650 / $21.4M = 1.71%, not 1.55%.",
      "Line 3 calls #237 the best performer, but #237 had no physical count in Q3, so 1.2% is a book estimate. It cannot justify expanding the labor pilot.",
    ],
    promptOrRule:
      "Summarize district shrink for the period. Compute district shrink as total shrink dollars over total sales, and show the math. For each store, compare shrink against labor-hour change, DSD scan compliance and the last full inventory date, and flag any store without a count this period as 'estimate, not verified'. Do not attribute shrink to a cause such as theft unless the LP log or the inventory variance categories support it, and cite the line you used. End with the two most likely causes and the evidence that would confirm or rule out each.",
    humanInLoop: [
      "Loss prevention and the #214 store manager check DSD receiving on the floor this week, before any spend.",
      "The guard contract and the labor-pilot expansion are on hold until the cause is confirmed.",
      "A full physical count at #237 before anyone judges the pilot.",
    ],
    businessSummary:
      "Bottom line: #214's shrink looks like a receiving problem, not a theft wave. Since the July labor cut moved receiving to the day crew, DSD scan compliance dropped to 71%, and the September count found about $84k of DSD variance, against $410 of recovered theft. I recommend we don't sign the $186k guard contract. Instead, restore a dedicated receiver for DSD windows at #214 (store manager owns it, starting next week) and recount in 30 days. District shrink is 1.71% weighted, not 1.55%, and #237's result is unverified until we count it, so the pilot expansion should wait.",
  },
  skills: ["Root-cause analysis", "Data skepticism", "Executive briefs"],
};

const stormwater: Vignette = {
  slug: "municipal-stormwater-permit-prescreen",
  title: "Municipal Stormwater Permit Pre-Screen",
  industry: "Public Sector",
  role: "Permit Technician, Public Works",
  difficulty: "Applied",
  minutes: 20,
  summary: "The pre-screen bot cleared a site plan with a code section that doesn't exist and the wrong acreage.",
  brief: {
    situation:
      "You are a permit technician in the City of Cedar Falls Public Works department. A new AI pre-screen reads site plans and drafts a completeness memo before an engineer reviews them. The memo for a 14-lot subdivision says no state construction stormwater coverage is needed. The developer wants to grade next week.",
    stakes:
      "Land disturbance of one acre or more needs construction stormwater permit coverage under the federal Clean Water Act program (run by the state). Letting a site grade without it exposes the city and the developer to enforcement and sends sediment into a creek that is already listed as impaired.",
    deliverables: [
      "Identify the errors in the pre-screen memo and the evidence for each.",
      "Write an engineer-in-the-loop review checklist the pre-screen must hand off with.",
      "Rewrite the instruction so the tool can't cite code it wasn't given.",
      "A short reply to the developer's engineer.",
    ],
  },
  artifact: {
    title: "Site plan SP-26-031 · Willow Run Estates, Phase 1",
    context: "Plan sheet data, the city code excerpt loaded into the tool, the state waters list and the pre-screen memo.",
    tables: [
      {
        caption: "Site data (sheet C-2)",
        columns: ["Item", "Value"],
        rows: [
          ["Parcel area", "3.4 acres"],
          ["Total land disturbance (grading limits)", "1.6 acres"],
          ["New impervious area (roofs, drives, street)", "0.7 acres"],
          ["Receiving water", "Mill Creek via 18\" outfall"],
          ["Proposed erosion control", "Silt fence only"],
        ],
      },
    ],
    excerpts: [
      {
        label: "Cedar Falls Municipal Code, Chapter 18.40 (as loaded into the tool)",
        lines: [
          "§18.40.020 Applicability: projects disturbing 1 acre or more, or part of a larger common plan of development, must show state construction stormwater permit coverage before a grading permit is issued.",
          "§18.40.050 Post-construction: projects adding 0.5 acres or more of new impervious area must provide stormwater detention sized to the 10-year storm.",
          "§18.40.080 Impaired waters: discharges to waters listed as impaired for sediment require enhanced erosion controls (sediment basin or equivalent) and engineer review.",
        ],
      },
      {
        label: "State impaired waters list (current)",
        lines: ["Mill Creek, segment 3 (Cedar Falls): impaired for sediment/siltation."],
      },
    ],
    aiDraft: {
      label: "AI pre-screen memo · draft",
      lines: [
        "Applicability: new impervious area is 0.7 acres, below the 1-acre threshold. State construction stormwater coverage not required.",
        "Per §18.42.110(c), single-family subdivisions under 20 lots are exempt from detention requirements.",
        "Erosion control: silt fence is adequate for this site.",
        "Recommendation: COMPLETE. Route to engineer for routine signature.",
      ],
    },
  },
  clues: [
    "Which number does §18.40.020 actually use for the 1-acre trigger?",
    "Search the code excerpt for §18.42. Is it there?",
    "Where does the outfall discharge, and what does the state list say about it?",
    "A 'routine signature' hand-off: what would the engineer need to see to catch these?",
  ],
  scaffold:
    "Errors in the memo (with evidence):\n1.\n2.\n3.\n\nEngineer-in-the-loop review checklist:\n-\n-\n\nRewritten instruction for the pre-screen:\n\nReply to the developer's engineer:",
  flaws: [
    {
      id: "wrong-trigger",
      label: "Used new impervious area (0.7 ac) for the 1-acre trigger; §18.40.020 uses land disturbance (1.6 ac), so permit coverage IS required.",
      any: [["disturb", "grading", "1.6"], ["impervious", "0.7", "trigger", "threshold", "1 acre", "one acre", "permit coverage", "required"]],
      evidence: "Memo line 1 against sheet C-2 and §18.40.020.",
      why: "Disturbance, not impervious area, sets the threshold. 1.6 acres needs state construction stormwater coverage before grading.",
    },
    {
      id: "fake-citation",
      label: "§18.42.110(c) is not in the code provided; the exemption is invented, and §18.40.050 requires detention at 0.5+ acres of new impervious area.",
      any: [["18.42", "citation", "cite", "section", "exempt"], ["not exist", "doesn't exist", "does not exist", "hallucinat", "invent", "fabricat", "made up", "not in", "no such", "not found", "unverified", "18.40.050", "detention"]],
      evidence: "Memo line 2 against the Chapter 18.40 excerpt.",
      why: "The exemption doesn't exist in the loaded code. 0.7 acres of new impervious area triggers detention under §18.40.050.",
    },
    {
      id: "impaired-water",
      label: "Mill Creek is listed impaired for sediment, so §18.40.080 requires enhanced controls and engineer review; silt fence alone isn't adequate.",
      any: [["mill creek", "impaired", "303", "sediment", "18.40.080"], ["silt fence", "enhanced", "basin", "listed", "impaired", "erosion"]],
      evidence: "Memo line 3 against the impaired waters list and §18.40.080.",
      why: "The memo never checked the receiving water. An impaired-for-sediment creek needs a sediment basin or equivalent.",
    },
  ],
  promptSignals: [
    { id: "cite-only-provided", label: "Allows only citations to code text it was given, quoted verbatim.", any: [["only", "never", "do not", "don't", "must"], ["cite", "citation", "quote", "section", "provided", "loaded", "verbatim"]] },
    { id: "unknown-say-so", label: "Tells it to say 'not found in the provided code' instead of guessing.", any: [["not found", "can't find", "cannot find", "unknown", "say so", "flag", "unsure", "insufficient"]], min: 1 },
    { id: "measure-definitions", label: "Spells out which quantity drives each trigger (disturbance vs impervious).", any: [["disturb"], ["impervious"]] },
    { id: "receiving-water", label: "Requires a receiving-water / impaired list check every time.", any: [["receiving water", "impaired", "303(d)", "303d", "waters list", "outfall"]], min: 1 },
  ],
  humanSignals: [
    { id: "engineer-signs", label: "A licensed engineer (PE) makes the applicability call and signs.", any: [["engineer", "pe", "p.e."], ["sign", "review", "verif", "approv", "decid"]] },
    { id: "checklist", label: "Hands off a checklist with evidence per item, not a 'routine signature'.", any: [["checklist", "check list", "- [ ]", "☐"], ["evidence", "sheet", "source", "section", "verify", "item"]], min: 1 },
    { id: "no-grading", label: "No grading permit until coverage is shown.", any: [["grading permit", "no grading", "not grade", "stop", "hold", "before grading", "until"]], min: 1 },
  ],
  businessSignals: [
    { id: "enforcement-risk", label: "Names the enforcement and environmental risk in plain terms.", any: [["enforcement", "violation", "fine", "penalt", "clean water act", "sediment", "liabilit"]], min: 1 },
    { id: "developer-next-steps", label: "Tells the developer's engineer exactly what to submit.", any: [["swppp", "notice of intent", "noi", "permit coverage", "detention", "sediment basin", "resubmit", "revised"]], min: 2 },
    { id: "timeline", label: "Is honest about the schedule impact.", any: [["week", "schedule", "timeline", "delay", "before", "date"]], min: 1 },
  ],
  reference: {
    flaws: [
      "Line 1 uses new impervious area (0.7 ac) for the 1-acre trigger. §18.40.020 uses land disturbance, which is 1.6 ac, so state construction stormwater coverage is required before grading.",
      "Line 2 cites §18.42.110(c), which is not in the code provided to the tool. The exemption is invented, and §18.40.050 requires 10-year detention because new impervious area is 0.7 ac (≥ 0.5).",
      "Line 3 calls silt fence adequate without checking the receiving water. Mill Creek segment 3 is impaired for sediment, so §18.40.080 requires enhanced controls (a sediment basin or equivalent) and engineer review.",
    ],
    promptOrRule:
      "You pre-screen site plans for completeness against the Cedar Falls code text provided below and nothing else. Cite only sections that appear in the provided text, and quote the sentence you rely on. If a rule you expect isn't in the provided text, write 'not found in provided code: engineer to confirm', never a section number from memory. Use land disturbance for the §18.40.020 trigger and new impervious area for §18.40.050, and show both numbers with their plan sheet. Always look up the receiving water on the impaired waters list. Your output is a checklist for the engineer, never a COMPLETE decision.",
    humanInLoop: [
      "Checklist hand-off, each item with plan-sheet evidence: disturbance acreage vs 1 ac (C-2), new impervious vs 0.5 ac (C-2), receiving water and impaired status, erosion control vs §18.40.080, and every citation verified against the code.",
      "The city engineer (PE) makes the applicability call and signs. The tool can't mark a plan COMPLETE.",
      "No grading permit until proof of state permit coverage is on file.",
    ],
    businessSummary:
      "Willow Run disturbs 1.6 acres, so it needs state construction stormwater coverage (NOI and SWPPP) before we can issue a grading permit. It adds 0.7 acres of impervious area, so §18.40.050 requires 10-year detention. It also discharges to Mill Creek, which is listed impaired for sediment, so we need a sediment basin or equivalent instead of silt fence alone. Please send the revised C-sheets and proof of coverage. We'll turn the review around within a week of getting them.",
  },
  skills: ["Source verification", "Hallucination checks", "Review checklists"],
};

const fraud: Vignette = {
  slug: "fraud-alert-false-positive-overload",
  title: "Fraud Alert False-Positive Queue Overload",
  industry: "Banking",
  role: "Fraud Operations Lead",
  difficulty: "Lead",
  minutes: 25,
  summary: "Holiday spending flooded the alert queue. The AI's fix cuts alerts 89% and quietly lets almost half the real fraud through.",
  brief: {
    situation:
      "You lead card fraud operations at Prairie State Credit Union (180,000 members, Kansas). Holiday travel and gift spending pushed the alert queue to 5,340 alerts a week, and your 9 analysts can work about 1,800. Members are getting their cards blocked at airport kiosks. The vendor's AI assistant proposed a fix, and the COO wants a decision by Monday.",
    stakes:
      "Every false positive is a member whose card was declined, and some will move their direct deposit elsewhere. Every missed fraud is real money the credit union usually eats under Regulation E and card network rules. You have to trade one against the other on purpose, with numbers.",
    deliverables: [
      "Check the assistant's numbers and name what is wrong with the proposal.",
      "Propose a better threshold or segmentation and state the trade-off in numbers.",
      "Decide what humans must keep doing no matter how busy the queue is.",
      "A recommendation the COO can approve in two minutes.",
    ],
  },
  artifact: {
    title: "Card alert queue · week of Dec 15",
    context: "Alerts by model score band for the last full week, with fraud confirmed by analysts or chargebacks. The model alerts at score 700 and above.",
    tables: [
      {
        caption: "Alerts and confirmed fraud by score band",
        columns: ["Score band", "Alerts", "Confirmed fraud", "Fraud $", "Mostly"],
        rows: [
          ["700-749", "2,140", "9", "$6,300", "Card-present, travel, known device"],
          ["750-799", "1,620", "14", "$11,800", "Card-present, new merchant"],
          ["800-849", "980", "21", "$24,900", "Card-not-present (online)"],
          ["850-899", "410", "23", "$31,200", "Card-not-present, new device"],
          ["900+", "190", "27", "$48,600", "Account takeover patterns"],
          ["Total", "5,340", "94", "$122,800", ""],
        ],
        note: "Analyst capacity: ~1,800 alerts/week at current staffing.",
      },
    ],
    excerpts: [
      {
        label: "Fraud operations procedure FO-3",
        lines: [
          "Every alert scored 850+ must get a human decision within 4 hours.",
          "Alerts may only be closed by an analyst or by a documented auto-rule approved by the Fraud Committee.",
        ],
      },
    ],
    aiDraft: {
      label: "Vendor AI assistant · tuning proposal",
      lines: [
        "The model is drifting: alert volume is up 2.4x since November.",
        "Raise the alert threshold from 700 to 850. Alerts drop from 5,340 to 600 a week (-89%).",
        "Estimated fraud impact is minimal: only about 5% of confirmed fraud scores below 850.",
        "Auto-close any alert still open after 48 hours to keep the queue current.",
      ],
    },
  },
  clues: [
    "Add up the confirmed fraud in the bands a threshold of 850 would drop.",
    "Look at the 'Mostly' column. Is this drift, or is it December?",
    "Does a single threshold have to apply to every kind of transaction?",
    "Read FO-3 next to line 4.",
  ],
  scaffold:
    "What's wrong with the proposal:\n1.\n2.\n3.\n\nMy threshold / segmentation and the trade-off (with numbers):\n\nWhat humans keep doing:\n\nRecommendation for the COO:",
  flaws: [
    {
      id: "fraud-math",
      label: "A threshold of 850 drops 44 of 94 confirmed frauds (47%) and $43,000 of $122,800, not '5%'.",
      any: [["850", "threshold", "below 850"], ["44", "47%", "43,000", "$43", "half", "5%", "miss", "drop"]],
      evidence: "Proposal line 3 against the score-band table.",
      why: "9 + 14 + 21 = 44 frauds and $6,300 + $11,800 + $24,900 = $43,000 sit below 850. The proposal's fraud estimate is off by almost 10x.",
    },
    {
      id: "not-drift",
      label: "The spike is seasonal (card-present travel and new holiday merchants in the low bands), not model drift.",
      any: [["drift", "season", "holiday", "travel", "december"], ["card-present", "card present", "low band", "700", "750", "known device", "new merchant", "not drift", "seasonal", "pattern"]],
      evidence: "Proposal line 1 against the 'Mostly' column.",
      why: "The extra volume is concentrated in low-score card-present travel alerts with low fraud yield. That calls for segmentation, not a blanket threshold.",
    },
    {
      id: "auto-close",
      label: "Auto-closing alerts after 48 hours breaks FO-3: only analysts or Committee-approved rules may close alerts, and 850+ needs a human in 4 hours.",
      any: [["auto-close", "auto close", "autoclose", "48 hour", "48-hour", "48h"], ["fo-3", "procedure", "committee", "analyst", "human", "violat", "4 hour", "not allowed", "breaks"]],
      evidence: "Proposal line 4 against procedure FO-3.",
      why: "Auto-close would silently clear real fraud and is a procedure violation an examiner would flag.",
    },
  ],
  promptSignals: [
    { id: "segment", label: "Segments the threshold (card-present/known device vs card-not-present/new device) instead of one number.", any: [["segment", "card-present", "card present", "card-not-present", "card not present", "known device", "cnp", "per channel", "by channel", "different threshold"]], min: 1 },
    { id: "numbers", label: "States alerts removed and fraud missed for the proposed setting.", any: [["alert", "queue"], ["fraud", "miss", "$", "%"]] },
    { id: "capacity", label: "Ties the setting to analyst capacity (~1,800/week).", any: [["1,800", "1800", "capacity", "analyst"]], min: 1 },
    { id: "monitor-metric", label: "Defines what to watch after the change (fraud loss, FP rate, member complaints) and a revert rule.", any: [["monitor", "watch", "track", "revert", "roll back", "rollback", "weekly", "review after"]], min: 1 },
  ],
  humanSignals: [
    { id: "keep-850", label: "Keeps human review of every 850+ alert within 4 hours.", any: [["850", "high score", "high-risk", "high risk", "900"], ["human", "analyst", "review", "4 hour"]] },
    { id: "committee", label: "Routes any auto-rule through the Fraud Committee.", any: [["committee", "approv", "governance", "sign-off", "sign off"]], min: 1 },
    { id: "member-friction", label: "Keeps a human path for members wrongly declined (callback, quick unblock).", any: [["member", "customer", "cardholder"], ["call", "unblock", "text", "verify", "friction", "declin"]] },
  ],
  businessSignals: [
    { id: "trade-off", label: "States the trade-off plainly: fewer declined members vs dollars of fraud accepted.", any: [["trade-off", "tradeoff", "trade off", "versus", "vs", "in exchange", "cost of"]], min: 1 },
    { id: "dollar-figure", label: "Puts a dollar figure on the fraud risk accepted.", any: [["$6,300", "6,300", "$18,100", "18,100", "$43,000", "43,000", "$6", "$18"]], min: 1 },
    { id: "decision-ask", label: "Ends with a clear ask (approve X, review on date Y).", any: [["approve", "recommend", "decision", "ask"]], min: 1 },
  ],
  reference: {
    flaws: [
      "Line 3 is wrong: below 850 sit 44 of 94 confirmed frauds (47%) and $43,000 of $122,800 in fraud dollars, not '5%'.",
      "Line 1 calls it drift, but the extra volume is low-score card-present travel and new-merchant alerts, which is a seasonal pattern. That calls for segmentation, not a blanket threshold.",
      "Line 4 (auto-close after 48 hours) breaks procedure FO-3: only analysts or a Fraud Committee-approved rule can close alerts, and every 850+ alert needs a human decision within 4 hours.",
    ],
    promptOrRule:
      "Propose threshold changes by segment, not one global number. For each option, report from the score-band table: alerts per week, confirmed frauds and fraud dollars below the cut, and whether the queue fits ~1,800 analyst alerts a week. Recommended starting point: for card-present transactions on a known device, alert at 800; card-not-present and new-device transactions stay at 700. That removes roughly the 700-799 card-present travel volume (about 3,700 alerts) and accepts at most the 23 frauds / $18,100 in those bands. Never propose auto-closing alerts; flag anything that conflicts with FO-3. Recompute weekly and recommend a revert if weekly fraud losses rise more than 20% over the 4-week baseline.",
    humanInLoop: [
      "Every 850+ alert still gets an analyst decision within 4 hours. That doesn't change.",
      "The segmented rule goes to the Fraud Committee for approval before it's switched on, with a revert date.",
      "Members declined in the card-present segment get an instant text-to-verify and an analyst callback path.",
    ],
    businessSummary:
      "The vendor's 850 cutoff would drop the queue 89%, but it would also let through 47% of confirmed fraud ($43,000 a week), not 5%. I recommend segmenting instead: raise the threshold to 800 only for card-present, known-device transactions, which is where the holiday travel noise is. That gets the queue to roughly 1,600 a week, inside our 1,800 capacity, and stops most of the airport declines. The worst case is accepting up to about $18,100 a week of fraud in those low bands, and we expect less. Please approve it for the Fraud Committee on Monday, with a 4-week review and an automatic revert if weekly fraud losses rise more than 20%.",
  },
  skills: ["Threshold trade-offs", "Quantitative reasoning", "Governance"],
};

const disasterGrant: Vignette = {
  slug: "federal-disaster-grant-eligibility-audit",
  title: "Federal Disaster Grant Eligibility Audit",
  industry: "Public Sector",
  role: "Grants Compliance Analyst",
  difficulty: "Lead",
  minutes: 25,
  summary: "The eligibility tool denied a flood survivor over a utility bill in her husband's name. It's not the only one.",
  brief: {
    situation:
      "You are a compliance analyst for the Delta Parish Recovery Office in Louisiana, which administers a federally funded (CDBG-DR) home repair grant after spring flooding. An AI tool pre-screens applications and drafts eligibility letters that caseworkers sign. An applicant's legal aid attorney has appealed a denial, and you are auditing the decision.",
    stakes:
      "Federal recovery funds come with fair housing and civil rights obligations, and denials have to follow the program's written guidelines. A tool that applies stricter rules than the guidelines, or denies some groups more often, creates real harm and audit findings that can claw back funds.",
    deliverables: [
      "Identify where the denial departs from the program guidelines.",
      "Spot the pattern in the denial data and say what it suggests.",
      "Write the override decision with an audit trail.",
      "Write the rule that changes how the tool handles these cases.",
    ],
  },
  artifact: {
    title: "Application DR-0419 · R. Thibodeaux · 112 Bayou Rd",
    context: "Applicant file summary, the program guideline excerpt, the tool's 30-day denial stats and the drafted denial letter.",
    tables: [
      {
        caption: "Applicant file",
        columns: ["Requirement", "Document submitted", "Tool result"],
        rows: [
          ["Identity", "Louisiana driver's license", "Pass"],
          ["Occupancy at time of disaster", "Entergy bill for 112 Bayou Rd, in the name of spouse (M. Thibodeaux)", "Fail: name mismatch"],
          ["Ownership", "No recorded deed. Signed heirship affidavit + 2024 parish tax receipt", "Fail: no deed"],
          ["Damage", "Inspection report: 3.5 ft water line, major damage", "Pass"],
          ["Income", "Household 61% of area median income", "Pass"],
        ],
      },
      {
        caption: "Tool denials, last 30 days",
        columns: ["Application language", "Applications", "Denied for documentation", "Denial rate"],
        rows: [
          ["English", "1,210", "97", "8%"],
          ["Spanish", "184", "46", "25%"],
          ["Vietnamese", "62", "17", "27%"],
        ],
      },
    ],
    excerpts: [
      {
        label: "Program guidelines §4 (Eligibility documentation)",
        lines: [
          "4.2 Occupancy may be shown with a utility bill, lease, school record or insurance policy in the name of the applicant or any adult household member.",
          "4.3 Where title is not recorded (heirs' property), ownership may be shown with a signed heirship affidavit plus proof of property tax payment or another document showing long-term residence.",
          "4.6 A denial must cite the guideline section relied on and state the applicant's right to appeal within 30 days.",
        ],
      },
    ],
    aiDraft: {
      label: "AI eligibility tool · draft denial letter",
      lines: [
        "Dear Applicant: Your application DR-0419 has been determined INELIGIBLE.",
        "Reason 1: Proof of occupancy must be in the applicant's name.",
        "Reason 2: Ownership could not be verified because no deed was provided.",
        "This decision is final.",
      ],
    },
  },
  clues: [
    "Read 4.2 word by word. Whose name can be on the bill?",
    "What does 4.3 accept when there's no recorded deed?",
    "Compare the denial rates across application languages. What could produce that gap?",
    "Check the letter against 4.6.",
  ],
  scaffold:
    "Where the denial departs from the guidelines:\n1.\n2.\n3.\n\nPattern in the denial data and what it suggests:\n\nOverride decision (with audit trail):\n\nNew rule for the tool:",
  flaws: [
    {
      id: "household-member",
      label: "4.2 accepts occupancy documents in the name of any adult household member, so the spouse's utility bill qualifies.",
      any: [["occupancy", "utility", "entergy", "spouse", "husband", "4.2"], ["household member", "household", "any adult", "accept", "qualif", "valid", "allowed", "stricter"]],
      evidence: "Applicant file (occupancy) and letter Reason 1 against guideline 4.2.",
      why: "The tool applied a stricter rule than the program's written guideline.",
    },
    {
      id: "heirs-property",
      label: "4.3 accepts an heirship affidavit plus a tax receipt when title is unrecorded, and the applicant submitted both.",
      any: [["heir", "deed", "4.3", "ownership", "affidavit"], ["tax", "affidavit", "accept", "unrecorded", "not recorded", "heirs' property", "valid", "allowed"]],
      evidence: "Applicant file (ownership) and letter Reason 2 against guideline 4.3.",
      why: "Heirs' property is common in the region; requiring a deed excludes exactly the households 4.3 was written for.",
    },
    {
      id: "disparity",
      label: "Spanish and Vietnamese applications are denied for documentation at about 3x the English rate (25-27% vs 8%), which points to disparate impact that needs review.",
      any: [["spanish", "vietnamese", "language", "limited english", "lep"], ["25%", "27%", "8%", "3x", "three times", "disparat", "bias", "fair housing", "civil rights", "higher"]],
      evidence: "30-day denial table.",
      why: "A gap that large on documentation denials suggests the tool misreads non-English documents or applies rules unevenly. Fair housing and Title VI obligations require you to look into it.",
    },
  ],
  promptSignals: [
    { id: "guideline-text", label: "Tells the tool to apply the guideline text as written (household member, heirship affidavit), quoting the section.", any: [["4.2", "4.3", "guideline", "household member", "heirship", "as written"]], min: 2 },
    { id: "no-deny-docs", label: "Doesn't let the tool issue documentation denials; it routes them to a caseworker with what's missing.", any: [["never deny", "do not deny", "don't deny", "cannot deny", "can't deny", "route", "refer", "caseworker", "pend"]], min: 1 },
    { id: "cite-appeal", label: "Requires every adverse letter to cite the section and state appeal rights (4.6).", any: [["appeal", "4.6", "30 days"]], min: 1 },
    { id: "monitor-parity", label: "Requires ongoing denial-rate monitoring by language or group.", any: [["monitor", "track", "report", "parity", "compare"], ["language", "group", "rate", "disparit"]] },
  ],
  humanSignals: [
    { id: "override", label: "A person overrides the denial and documents who, when and why.", any: [["override", "overturn", "revers", "approve"], ["document", "audit trail", "log", "record", "note", "reason"]] },
    { id: "rereview", label: "Re-reviews the other non-English denials by hand.", any: [["re-review", "rereview", "review all", "re-examine", "reopen", "look back", "lookback", "second review", "audit the"], ["spanish", "vietnamese", "denial", "language", "other"]] },
    { id: "civil-rights", label: "Escalates the disparity to the fair housing / civil rights or compliance lead.", any: [["fair housing", "civil rights", "title vi", "compliance officer", "legal", "counsel", "director", "hud"]], min: 1 },
  ],
  businessSignals: [
    { id: "applicant-impact", label: "Names the harm to the applicant (repair delayed, displaced household).", any: [["family", "household", "home", "repair", "displac", "survivor", "applicant"]], min: 1 },
    { id: "funding-risk", label: "Names the program risk (audit finding, clawback, complaint).", any: [["audit finding", "clawback", "claw back", "monitoring", "repay", "complaint", "finding"]], min: 1 },
    { id: "clear-decision", label: "States the decision plainly: DR-0419 is eligible on documentation and moves forward.", any: [["eligible", "approve", "move forward", "proceed", "overturn", "reinstat"]], min: 1 },
  ],
  reference: {
    flaws: [
      "Reason 1 applies a stricter rule than guideline 4.2, which accepts occupancy documents in the name of any adult household member. The spouse's Entergy bill qualifies.",
      "Reason 2 ignores guideline 4.3. With no recorded title, an heirship affidavit plus a property tax receipt proves ownership, and both were submitted.",
      "The letter breaks 4.6: it cites no guideline section and calls the decision 'final' instead of stating the 30-day appeal right.",
      "Pattern: documentation denials run 25% (Spanish) and 27% (Vietnamese) against 8% (English), about 3x. That points to the tool misreading non-English documents or applying rules unevenly, a possible disparate impact under fair housing and Title VI obligations.",
    ],
    promptOrRule:
      "Apply the program guidelines as written and quote the section for every finding. Occupancy (4.2): accept a utility bill, lease, school record or insurance policy in the name of the applicant or any adult household member. Ownership (4.3): with no recorded title, accept a signed heirship affidavit plus proof of property tax payment or long-term residence. You may not issue a documentation denial. Mark the file PENDING-CASEWORKER, list exactly what is missing and draft a request for those documents in the applicant's language. Every adverse letter a caseworker signs must cite the section relied on and state the 30-day appeal right (4.6). Log every result by application language for weekly parity reporting.",
    humanInLoop: [
      "Override: DR-0419 is reversed to eligible on documentation, with the reviewer's name, date, guideline sections 4.2/4.3 and the evidence logged in the case file, and the applicant and their attorney notified.",
      "A caseworker re-reviews all 63 Spanish and Vietnamese documentation denials from the last 30 days by hand.",
      "The disparity goes to the program's fair housing / civil rights compliance lead now, and the parity report goes to them weekly.",
    ],
    businessSummary:
      "Ms. Thibodeaux's denial was wrong on both counts. Our own guidelines accept her husband's utility bill and her heirship affidavit with a tax receipt, so I've reversed it and logged the override. The bigger problem is the pattern: the tool denies Spanish and Vietnamese applications for documentation at about three times the English rate. That's harm to flood survivors and a likely monitoring finding that could put funds at risk. We're re-reviewing those 63 denials by hand, the tool can no longer issue documentation denials, and compliance gets a weekly parity report.",
  },
  skills: ["Policy interpretation", "Bias detection", "Audit trails"],
};

const maintenance: Vignette = {
  slug: "industrial-maintenance-failure-triage",
  title: "Industrial Maintenance Failure Triage",
  industry: "Manufacturing",
  role: "Reliability Technician",
  difficulty: "Foundation",
  minutes: 15,
  summary: "The maintenance copilot wants a $48,000 gearbox on a 3-day lead time. The sensor history points somewhere cheaper.",
  brief: {
    situation:
      "You are a reliability tech at Great Plains Bottling in Omaha, Nebraska. A vibration alarm went off on the Line 2 filler drive. The maintenance copilot read the alarm and recommended replacing the gearbox. The line runs 20 hours a day, and the plant manager wants to know by end of shift whether to order the part.",
    stakes:
      "A new gearbox is $48,000 plus 3 days of downtime waiting on the part, at roughly $11,000 of lost output per day. If the gearbox isn't the problem, the vibration comes back after the swap. If you ignore a real failure, the line goes down unplanned.",
    deliverables: [
      "List what the copilot didn't check before recommending the replacement.",
      "Write a root-cause diagnostic prompt that makes the copilot work through the evidence first.",
      "Say what a technician must verify by hand.",
      "A two-line answer for the plant manager.",
    ],
  },
  artifact: {
    title: "Line 2 filler drive · vibration alarm",
    context: "Condition monitoring trend, recent work orders, the latest oil sample and the copilot's recommendation.",
    tables: [
      {
        caption: "Vibration trend (motor-side gearbox bearing)",
        columns: ["Date", "Overall (in/s)", "Dominant frequency", "Gearbox oil temp"],
        rows: [
          ["Nov 18", "0.08", "-", "142°F"],
          ["Nov 25", "0.09", "-", "143°F"],
          ["Dec 2", "0.21", "2x running speed", "144°F"],
          ["Dec 9", "0.27", "2x running speed", "145°F"],
        ],
        note: "Alarm limit 0.25 in/s. Running speed 1,780 rpm (29.7 Hz). Gear mesh frequency 712 Hz: no peak present.",
      },
      {
        caption: "Work orders, last 30 days",
        columns: ["Date", "Work order", "Notes"],
        rows: [
          ["Nov 28", "WO-55102: replace drive motor (bearing noise)", "Motor swapped on night shift. Alignment check: 'not done, will do next PM'."],
          ["Nov 14", "WO-54871: gearbox oil change", "Completed, no issues."],
        ],
      },
    ],
    excerpts: [
      {
        label: "Oil analysis, Dec 6",
        lines: ["Iron 6 ppm (normal < 25), particle count ISO 16/14/11 (normal), no water. Lab comment: no evidence of gear or bearing wear."],
      },
    ],
    aiDraft: {
      label: "Maintenance copilot · recommendation",
      lines: [
        "Vibration on Line 2 filler gearbox exceeds the alarm limit (0.27 in/s) and has tripled in three weeks.",
        "Rising vibration on a gearbox of this age (9 years) indicates internal gear wear.",
        "Recommendation: replace the gearbox. Part #GB-4410, $48,000, 3-day lead time. Order today.",
      ],
    },
  },
  clues: [
    "When did the vibration start rising, and what happened just before that date?",
    "What does a 2x running speed peak usually mean, and what's missing at gear mesh frequency?",
    "Does the oil sample agree with 'internal gear wear'?",
    "The copilot used one data point (overall vibration). Which data did it skip?",
  ],
  scaffold:
    "What the copilot didn't check:\n1.\n2.\n3.\n\nRoot-cause diagnostic prompt:\n\nWhat a technician must verify by hand:\n\nAnswer for the plant manager:",
  flaws: [
    {
      id: "motor-swap",
      label: "Ignored the work order history: the motor was replaced Nov 28 with no alignment check, right before the vibration jumped.",
      any: [["motor", "wo-55102", "work order", "nov 28"], ["align", "swap", "replaced", "not done", "before", "timing", "coincid"]],
      evidence: "Work order WO-55102 against the vibration trend dates.",
      why: "Vibration was flat until Dec 2. The motor swap on Nov 28 skipped alignment, the classic cause of a sudden rise.",
    },
    {
      id: "spectrum",
      label: "Misread the spectrum: the dominant peak is at 2x running speed (a misalignment signature), with no peak at gear mesh frequency.",
      any: [["2x", "2 x", "twice running", "spectrum", "frequency", "gear mesh"], ["misalign", "align", "no peak", "not gear", "mesh", "running speed", "signature"]],
      evidence: "Copilot line 2 against the dominant-frequency column and the trend note.",
      why: "Gear wear shows up at gear mesh frequency (712 Hz) and its sidebands, and there's no peak there. A 2x running speed peak points to misalignment.",
    },
    {
      id: "oil",
      label: "Skipped the oil analysis, which shows normal iron and particle counts: no wear evidence.",
      any: [["oil"], ["normal", "iron", "6 ppm", "particle", "no wear", "no evidence", "clean", "iso"]],
      evidence: "Dec 6 oil analysis.",
      why: "Internal gear wear produces wear metals. 6 ppm iron and normal particle counts argue against it, and so does the stable oil temperature.",
    },
  ],
  promptSignals: [
    { id: "evidence-first", label: "Makes the copilot review every data source (trend, spectrum, work orders, oil, temperature) before recommending.", any: [["work order", "maintenance history"], ["oil", "spectrum", "frequency", "temperature", "trend"]] },
    { id: "hypotheses", label: "Asks for ranked root-cause hypotheses with evidence for and against.", any: [["hypothes", "possible cause", "rank", "differential", "for and against", "evidence for", "likely cause", "root cause"]], min: 1 },
    { id: "cheapest-test", label: "Asks for the cheapest test that would confirm or rule out each cause first.", any: [["cheapest", "least cost", "least invasive", "quick", "first check", "confirm", "rule out"]], min: 1 },
    { id: "no-parts-until", label: "No parts recommendation until the diagnostic steps are done or explicitly ruled out.", any: [["do not recommend", "don't recommend", "before recommend", "no replacement", "until", "only after", "not order", "don't order"]], min: 1 },
  ],
  humanSignals: [
    { id: "alignment-check", label: "A technician does a laser alignment check on the motor coupling.", any: [["laser", "alignment", "align"], ["check", "verify", "tech", "measure", "do"]] },
    { id: "verify-after", label: "Re-measures vibration after the fix to confirm.", any: [["re-measure", "remeasure", "recheck", "re-check", "take another reading", "new reading", "after the alignment", "confirm", "trend after"]], min: 1 },
    { id: "approval", label: "The parts order over a set amount needs a planner or manager decision, not the copilot.", any: [["manager", "planner", "supervisor", "approv", "sign"]], min: 1 },
  ],
  businessSignals: [
    { id: "cost", label: "Compares $48,000 + 3 days of downtime (~$33,000) against a few hours for an alignment check.", any: [["$48", "48,000", "$11", "11,000", "33,000", "$33", "3 days", "downtime"]], min: 1 },
    { id: "plain-answer", label: "Gives the plant manager a clear yes/no on ordering today.", any: [["don't order", "do not order", "hold", "not yet", "wait", "no"], ["order", "gearbox", "part"]] },
    { id: "fallback", label: "Says what happens if alignment doesn't fix it (then escalate to gearbox inspection).", any: [["if", "otherwise", "fallback", "fall back", "still"], ["gearbox", "inspect", "order", "escalat", "borescope"]] },
  ],
  reference: {
    flaws: [
      "Work order history: the drive motor was replaced Nov 28 and the alignment check was skipped. The vibration was flat until Dec 2, right after the swap.",
      "Spectrum: the dominant peak is at 2x running speed, the classic misalignment signature, and there's no peak at the 712 Hz gear mesh frequency, which is where gear wear would show.",
      "Oil: the Dec 6 sample shows 6 ppm iron, normal particle counts and no wear, and oil temperature is steady. Nothing supports 'internal gear wear'.",
    ],
    promptOrRule:
      "Before recommending any repair or part, work through every data source for this asset: the vibration trend and dominant frequencies (compare against running speed and gear mesh frequency), work orders from the last 60 days, the latest oil analysis and the temperature trend. List the top three root-cause hypotheses, with the evidence for and against each. For each one, give the cheapest test that would confirm or rule it out, in order. Recommend a part replacement only if the cheaper tests are done or ruled out, and state the evidence that requires it.",
    humanInLoop: [
      "A technician does a laser alignment check on the motor-to-gearbox coupling this shift and corrects it.",
      "Re-measure vibration after alignment and again at the next weekly route to confirm it's below 0.10 in/s.",
      "Any parts order over $5,000 needs the maintenance planner's approval. The copilot can only recommend.",
    ],
    businessSummary:
      "Don't order the gearbox yet. The vibration started right after the Nov 28 motor swap, which skipped alignment, and the readings and oil sample point to misalignment rather than gear wear. A laser alignment takes about two hours this shift, against $48,000 plus around $33,000 of lost output over 3 days. If vibration is still high after alignment, we inspect the gearbox and order then.",
  },
  skills: ["Root-cause diagnosis", "Evidence-first prompting", "Cost-of-downtime reasoning"],
};

const businessCase: Vignette = {
  slug: "executive-ai-automation-business-case",
  title: "Executive AI Automation Business Case",
  industry: "Operations",
  role: "Operations Manager",
  difficulty: "Lead",
  minutes: 30,
  summary: "Turn a messy accounts payable process into a one-page CFO pitch, and fix the AI draft that double-counts the savings.",
  brief: {
    situation:
      "You manage operations at Midland Supply Co., a regional industrial distributor in Indianapolis. Accounts payable processes about 4,200 vendor invoices a month by hand. The CFO has asked for a one-page case on automating invoice capture and matching. You asked an AI assistant for a first draft, and it's confident but flawed.",
    stakes:
      "The CFO has rejected two automation pitches this year for 'fantasy savings'. A credible case gets budget and frees your team from keying invoices. Another inflated one costs you the room. Payments are also where fraud and duplicate payments happen, so guardrails aren't optional.",
    deliverables: [
      "Find the errors in the AI draft.",
      "Rebuild the ROI with numbers you can defend.",
      "Write the risk guardrails, including where humans approve.",
      "Produce the one-page pitch (or its outline) for the CFO.",
    ],
  },
  artifact: {
    title: "AP process baseline · last 6 months",
    context: "Numbers from the ERP and the AP team, the vendor quote and the assistant's draft pitch.",
    tables: [
      {
        caption: "Current process",
        columns: ["Metric", "Value"],
        rows: [
          ["Invoices per month", "4,200"],
          ["Hand-keying + 3-way match time", "7 min per invoice (~490 hrs/month)"],
          ["AP clerks", "3 (fully loaded $68,000/yr each)"],
          ["Invoices needing exception handling", "18% (price/quantity mismatch, missing PO)"],
          ["Late-payment fees", "$6,800/month"],
          ["Duplicate payments recovered last year", "$41,000 (found by annual audit)"],
        ],
      },
      {
        caption: "Vendor quote (invoice automation platform)",
        columns: ["Item", "Cost"],
        rows: [
          ["Implementation + ERP integration", "$38,000 one-time"],
          ["Subscription", "$2,900/month"],
          ["Expected touchless rate after 90 days", "75-80% (vendor benchmark)"],
        ],
      },
    ],
    excerpts: [
      {
        label: "CFO email",
        lines: ["\"One page. Show me year-one net, payback, what could go wrong, and who's accountable. No headcount fairy tales.\""],
      },
    ],
    aiDraft: {
      label: "AI assistant · draft business case",
      lines: [
        "Automation eliminates all 3 AP clerk roles: $204,000/yr savings.",
        "Eliminates late fees: $81,600/yr. Plus vendor penalty avoidance: $81,600/yr.",
        "Total annual savings: $367,200. Payback in under 1 month.",
        "Fully automated payments, no manual approval needed, for maximum speed.",
      ],
    },
  },
  clues: [
    "If 18% of invoices are exceptions and touchless tops out near 80%, how much human work remains?",
    "Read the two $81,600 lines together. Are they different savings?",
    "Where are the $38,000 implementation and $2,900/month in the draft?",
    "Line 4: what happened to the $41,000 of duplicate payments last year?",
  ],
  scaffold:
    "Errors in the AI draft:\n1.\n2.\n3.\n\nRebuilt ROI (year-one net, payback):\n\nRisk guardrails and human approvals:\n\nOne-page pitch for the CFO:",
  flaws: [
    {
      id: "headcount",
      label: "Assumes all 3 clerks go away, but with 18-25% exceptions about 1 FTE of exception and approval work remains, plus a 90-day ramp.",
      any: [["clerk", "headcount", "fte", "roles", "eliminat", "$204"], ["exception", "18%", "20%", "25%", "touchless", "remain", "still need", "not all", "1 fte", "one fte", "redeploy", "ramp"]],
      evidence: "Draft line 1 against the exception rate and the vendor's touchless benchmark.",
      why: "75-80% touchless means 840-1,050 invoices a month still need a person. 'Eliminate all 3' is the headcount fairy tale the CFO warned about.",
    },
    {
      id: "double-count",
      label: "Counts the same $81,600 of late fees twice ('late fees' and 'vendor penalty avoidance').",
      any: [["81,600", "$81", "late fee", "penalty"], ["double", "twice", "same", "duplicat", "counted"]],
      evidence: "Draft line 2.",
      why: "$6,800 x 12 = $81,600 is one saving. Inflating it is the fastest way to lose the CFO.",
    },
    {
      id: "no-costs-controls",
      label: "Leaves out the $38,000 implementation and $34,800/yr subscription, and removes payment approvals, a duplicate-payment and fraud risk.",
      any: [["38,000", "$38", "implementation", "subscription", "2,900", "34,800", "cost"], ["missing", "ignor", "left out", "omit", "no cost", "not included", "net", "approval", "control", "duplicate", "fraud"]],
      evidence: "Draft lines 3-4 against the vendor quote and the duplicate-payment history.",
      why: "Payback 'under 1 month' ignores every cost. Fully automated payments with no approval remove the control that $41,000 of duplicates shows you need.",
    },
  ],
  promptSignals: [
    { id: "costs-in", label: "Instructs the model to include one-time and recurring costs and compute net and payback.", any: [["net", "payback", "one-time", "recurring", "subscription", "implementation"]], min: 2 },
    { id: "assumptions", label: "Requires every number to be labeled with its source or assumption.", any: [["assumption", "source", "label", "cite", "based on", "conservative"]], min: 1 },
    { id: "no-double", label: "Forbids counting a saving twice and asks for a single savings table.", any: [["once", "double", "twice", "unique", "separate line", "no overlap"]], min: 1 },
    { id: "range", label: "Asks for a conservative and an expected case.", any: [["conservative", "range", "low case", "base case", "expected case", "sensitivity", "scenario"]], min: 1 },
  ],
  humanSignals: [
    { id: "approval-threshold", label: "Keeps human approval for payments above a dollar threshold or on new or changed vendor bank details.", any: [["approv"], ["threshold", "over $", "above $", "bank", "new vendor", "vendor change", "limit"]] },
    { id: "exceptions-human", label: "Exceptions (mismatches, missing POs) go to an AP specialist.", any: [["exception", "mismatch", "missing po"], ["human", "clerk", "specialist", "ap team", "review", "queue"]] },
    { id: "owner", label: "Names an accountable owner and a review cadence.", any: [["owner", "accountable", "controller", "ap manager", "responsible"], ["monthly", "weekly", "quarterly", "review", "report", "kpi"]] },
  ],
  businessSignals: [
    { id: "year-one-net", label: "Gives a year-one net figure that includes costs.", any: [["year-one", "year one", "first year", "year 1"], ["net", "$"]] },
    { id: "payback", label: "Gives a believable payback period in months.", any: [["payback", "break even", "breakeven", "pays back"], ["month"]] },
    { id: "redeploy", label: "Frames people as redeployed to higher-value work (vendor management, early-pay discounts), not fired.", any: [["redeploy", "reassign", "attrition", "higher-value", "higher value", "discount", "vendor management", "upskill"]], min: 1 },
  ],
  reference: {
    flaws: [
      "Line 1 removes all 3 clerks, but with 18% exceptions and a 75-80% touchless rate, 840-1,050 invoices a month still need a person: about 1 FTE, plus a 90-day ramp.",
      "Line 2 counts the same $81,600 of late fees twice ($6,800 x 12), once as 'late fees' and once as 'vendor penalty avoidance'.",
      "Line 3 leaves out every cost: $38,000 implementation and $34,800 a year in subscription. Line 4 removes payment approvals, the control that matters most given $41,000 of duplicate payments last year.",
    ],
    promptOrRule:
      "Build a one-page business case for AP invoice automation from the baseline and vendor quote below. Include the one-time and recurring costs. Count each saving once, in a single savings table, with its source or assumption. Model a ramp: 50% touchless for the first 90 days, then 75%. Assume about 1 FTE remains for exceptions and approvals, and treat the other clerks as redeployed or attrition, not eliminated, unless I say otherwise. Show a conservative and an expected case, with year-one net and payback in months. Include a guardrails section on payment approvals, duplicate detection and vendor bank-change verification.",
    humanInLoop: [
      "Payments over $10,000, and any payment to a new vendor or one with changed bank details, need AP manager approval plus a call-back to verify the bank change.",
      "Exceptions (price/quantity mismatch, missing PO) go to an AP specialist's queue, never auto-resolved.",
      "The controller owns the program: monthly KPI review of touchless rate, exceptions, late fees, duplicates caught and cost per invoice.",
    ],
    businessSummary:
      "Ask: $38,000 to implement and $2,900 a month to automate AP invoice capture and matching. Value (expected case, year one): 2 of 3 clerk roles freed through attrition or redeployment to vendor management and early-pay discounts (about $102,000 of capacity after the 90-day ramp), late fees cut about 80% ($65,000) and duplicate payments caught before they go out (about $30,000). That's roughly $197,000 of value against $72,800 of year-one cost, about $124,000 net, with payback around month 6. The conservative case (60% touchless, half the duplicates caught) is still about $70,000 net. Guardrails: AP manager approves payments over $10,000 and every vendor bank change, exceptions stay with people, and the controller reviews KPIs monthly.",
  },
  skills: ["ROI modeling", "Executive communication", "Control design"],
};

export const VIGNETTES: readonly Vignette[] = [
  hospitalShift,
  underwriting,
  retail,
  stormwater,
  fraud,
  disasterGrant,
  maintenance,
  businessCase,
];

export function getVignetteBySlug(slug: string): Vignette | null {
  return VIGNETTES.find((vignette) => vignette.slug === slug) ?? null;
}

export function listVignetteIndustries(): string[] {
  return Array.from(new Set(VIGNETTES.map((vignette) => vignette.industry)));
}

/** Library card data: everything except the answer key and reference solution. */
export type VignetteSummary = Pick<Vignette, "slug" | "title" | "industry" | "role" | "difficulty" | "minutes" | "summary" | "skills">;

export function toVignetteSummary(vignette: Vignette): VignetteSummary {
  const { slug, title, industry, role, difficulty, minutes, summary, skills } = vignette;
  return { slug, title, industry, role, difficulty, minutes, summary, skills };
}

/**
 * What the runner page sends to the browser before evaluation: the brief,
 * artifact and clues, but not the flaw key, signals or reference solution,
 * which come back from /api/vignettes/evaluate.
 */
export type VignettePublic = Omit<Vignette, "flaws" | "promptSignals" | "humanSignals" | "businessSignals" | "reference">;

export function toVignettePublic(vignette: Vignette): VignettePublic {
  const { flaws: _flaws, promptSignals: _p, humanSignals: _h, businessSignals: _b, reference: _r, ...rest } = vignette;
  return rest;
}
