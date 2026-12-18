"use strict";
function careerEngine(db) {
  const norm = (t) =>
    String(t || "")
      .normalize("NFKD")
      .toLowerCase()
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/&/g, " and ")
      .replace(/[\W_]+/g, " ")
      .trim();
  const flags = {
    "wind turbine technician": ["o:49-9081.00"],
    admin: ["admin", "c:systems-administrator"],
    director: ["production", "ops", "marketing", "ld"],
    "security guard event staff": ["guard"],
    security: ["guard", "investigation", "c:cybersecurity-analyst"],
    "security professional": [
      "guard",
      "investigation",
      "c:cybersecurity-analyst",
    ],
    "security officer": ["guard", "c:cybersecurity-analyst"],
    "security analyst": ["investigation", "c:cybersecurity-analyst", "guard"],
    production: ["line", "production", "plant"],
    "head of production": ["production", "plant"],
    "production manager": ["production", "plant"],
    "production assistant": ["production", "line"],
    "case manager": ["relief", "c:care-coordinator"],
    "training manager": ["ld", "clinical"],
    operations: ["ops", "systems"],
    pm: ["project", "product"],
    "night auditor breakfast attendant": ["hotel", "food"],
    "hr specialist": ["hr", "talent"],
    "maintenance engineer": ["maintenance", "c:reliability-engineer"],
    "support specialist": ["support", "systems"],
    "line production": ["line", "production"],
    "ai trainer": ["eval", "ld"],
    manager: ["ops", "retail", "project", "ld", "lead"],
    analyst: ["business", "c:data-analyst", "investigation"],
    teacher: ["school", "esl"],
    chef: ["chef", "food"],
    cook: ["chef", "food"],
    "er technician": ["er"],
    warehouse: ["warehouse"],
    hr: ["hr", "talent"],
    "customer service": ["support"],
    student: [],
    none: [],
    unemployed: [],
    retired: [],
    "no experience": [],
  };
  const bridges = [
    [
      "Organizing work",
      "Project Coordinator",
      "Keep a timeline and follow up with owners",
      "Operations Coordinator",
      "Work across teams to resolve delays",
    ],
    [
      "Checking information",
      "Records Specialist",
      "Review incomplete records and document issues",
      "Quality Assurance Coordinator",
      "Investigate recurring errors and report patterns",
    ],
    [
      "Helping people",
      "Customer Service Representative",
      "Respond to questions and explain next steps",
      "Client Services Coordinator",
      "Coordinate requests with other teams",
    ],
    [
      "Teaching others",
      "Training Assistant",
      "Prepare learning materials and support learners",
      "Training Coordinator",
      "Plan sessions and report learning progress",
    ],
    [
      "Making or moving things",
      "Production Associate",
      "Document output and flag exceptions",
      "Inventory Clerk",
      "Verify counts and investigate missing items",
    ],
    [
      "Fixing things",
      "Service Technician",
      "Document service work and the result",
      "Maintenance Coordinator",
      "Review requests and schedule service",
    ],
    [
      "Using software or data",
      "Application Support Specialist",
      "Clarify what went wrong for users",
      "Business Analyst",
      "Help teams agree on what to change",
    ],
    [
      "Creating things",
      "Production Artist",
      "Adapt designs for the final format",
      "Creative Coordinator",
      "Manage briefs, approvals and handoffs",
    ],
    [
      "Leading teams",
      "Team Supervisor",
      "Resolve scheduling issues and coach staff",
      "Operations Manager",
      "Manage capacity, people and performance",
    ],
    [
      "Selling or advising",
      "Sales Associate",
      "Understand customer needs and explain options",
      "Account Representative",
      "Handle ongoing customer requests and renewals",
    ],
    [
      "Caring for people",
      "Patient Services Representative",
      "Help people navigate appointments",
      "Community Outreach Coordinator",
      "Connect people to services and follow up",
    ],
    ["Something else", "", "", "", ""],
  ];
  const hand = Object.fromEntries(db.interviews.map((c) => [c.key, c]));
  const all = {},
    idx = new Map();
  const add = (obj, type, key) => {
    const p = { ...obj, key, type };
    all[key] = p;
    for (const t of obj.titles) {
      const n = norm(t);
      if (!n) continue;
      if (!idx.has(n)) idx.set(n, []);
      const a = idx.get(n);
      if (!a.includes(key)) a.push(key);
    }
  };
  db.interviews.forEach((x) => add(x, "interview", x.key));
  db.families.forEach((x) => add(x, "family", "c:" + x.key));
  Object.values(db.occupations).forEach((x) =>
    add(x, "occupation", "o:" + x.key),
  );
  for (const o of Object.values(all))
    if (o.type === "occupation")
      for (const a of o.titles)
        if (a.includes(" (")) {
          let k = norm(a.split(" (")[0]);
          if (k.includes(" ") && !idx.has(k)) idx.set(k, [o.key]);
        }
  const byId = (id) => (Object.hasOwn(all, id) ? all[id] : undefined);
  const exact = (q) => {
    let n = norm(q);
    if (Object.hasOwn(flags, n)) return flags[n].map(byId).filter(Boolean);
    const matches = (idx.get(n) || []).map(byId);
    let best = matches.filter((x) => x.type === matches[0]?.type);
    return best;
  };
  function candidates(q) {
    const chunks = q.split(
      /(?:\s+(?:and also|then|and now|also|plus|formerly|now|and)\s+|[+;,|\n/])/i,
    );
    const full = exact(q);
    let found = full.length ? full : chunks.flatMap(exact);
    if (!found.length && norm(q).length >= 4) {
      const text = " " + norm(q) + " ";
      let hits = [];
      for (const [n, ids] of idx)
        if (n.includes(" ") && text.includes(" " + n + " ")) hits.push(n);
      hits.sort((a, b) => b.length - a.length);
      let seen = [];
      for (const n of hits)
        if (!seen.some((a) => (" " + a + " ").includes(" " + n + " "))) {
          seen.push(n);
          found.push(...exact(n));
        }
    }
    return [...new Set(found)].slice(0, 8);
  }
  function suggest(q) {
    let n = norm(q);
    if (n.length < 2) return [];
    let t = [];
    for (const [k, ids] of idx) {
      if (k.startsWith(n)) {
        t.push(all[ids[0]].titles.find((a) => norm(a) === k));
        if (t.length >= 7) break;
      }
    }
    return t;
  }
  const unknown = {
    key: "custom",
    type: "custom",
    tasks: [],
    titles: ["Your own description"],
  };
  function form(key, label) {
    const d = byId(key) || unknown;
    const t = d.type === "custom" ? label : d.titles[0];
    return {
      ...d,
      ...(key === "warehouse"
        ? {
            tasks: [
              ...d.tasks,
              "Updated inventory records",
              "Answered questions from coworkers",
              "Organized forms and files",
            ],
            match: [...d.match, 1, 2, 0],
            check: "Which records, requests or systems did you handle?",
          }
        : {}),
      search: d.titles.some((x) => norm(x.split(" (")[0]) === norm(label))
        ? label
        : "",
      label: t,
      ask:
        key === "product"
          ? "Which product decisions or tasks did you handle?"
          : d.ask ||
            (d.type === "custom"
              ? "What do you actually do?"
              : "Which of these tasks have you done?"),
      check:
        key === "product"
          ? "Which decisions could you make yourself?"
          : d.check ||
            "What did you do on your own? Include any special tools or qualifications if they matter.",
      practice:
        d.type === "interview"
          ? d.practice
          : "A colleague has to take over a task halfway through. Explain what is finished, what is uncertain and the next check.",
    };
  }
  const prompts = [
    "Which duties can you do today?",
    "What extra skills or responsibility does the employer ask for?",
    "How much time goes to solving unusual cases or working with people?",
  ];
  function routes(
    f,
    goal,
    b,
    own,
    avoid,
    picks = [],
    keep = "",
    level = 0,
    office = false,
  ) {
    if (office && f.key === "warehouse") {
      // The learner opts into a change of setting. Only use checked experience to explain the connection.
      const records = picks.includes(4),
        questions = picks.includes(5),
        forms = picks.includes(6);
      return [
        {
          i: 0,
          name: "Office Assistant",
          desc: "Keep office files in order, answer calls and follow up on requests",
          why: questions
            ? "You’ve helped coworkers find answers. Office assistants do the same for callers and visitors."
            : forms
              ? "Keeping forms organized is part of the job."
              : records
                ? "Updating inventory records gives you practice keeping files current."
                : "",
          check: "Look for entry-level openings that provide training.",
        },
        {
          i: 1,
          name: "Administrative Assistant",
          desc: "Keep records current, arrange meetings and follow up on requests",
          why: records
            ? "You already keep inventory records up to date."
            : forms
              ? "You can draw on your experience organizing forms."
              : "",
          check: "Look for the office software and typing skills required.",
        },
        {
          i: 2,
          name: "Customer Service Representative",
          desc: "Answer questions by phone or email and keep a record of each request",
          why: questions
            ? "This job often involves back-to-back phone calls. Your experience answering coworkers’ questions is a starting point."
            : "",
          check: "Check call volume, hours and training.",
        },
      ];
    }

    let opts = [];
    const bridge = bridges[b];
    if (f.type === "interview") {
      const step =
        f.key === "product" && Number(level) === 3
          ? [
              "Senior Product Manager",
              "Own a product area and guide a team from customer research through launch",
            ]
          : f.step;
      opts = [f.near, step, f.pivot].map(([name, desc], i) => ({
        name,
        desc,
        i,
      }));
    } else {
      const isCustom = f.type === "custom",
        isCat = f.type === "family";
      const o = isCat
        ? db.occupations[f.code] || db.occupations[f.code + ".00"]
        : db.occupations[f.key.slice(2)];
      const add = (name, desc, i) => {
        if (name && !opts.some((x) => norm(x.name) === norm(name)))
          opts.push({ name, desc, i });
      };
      if (!isCustom)
        add(
          f.search || f.label,
          isCat && picks.length
            ? "Look for " + picks.map((i) => f.skills[i]).join(" or ")
            : "Compare your daily tasks with the work in the posting",
          0,
        );
      if (own)
        add(
          own,
          "Use your own search term and verify the duties with an employer.",
          0,
        );
      if (bridge) {
        add(bridge[1], bridge[2], isCustom && !opts.length ? 0 : 1);
        add(bridge[3], bridge[4], 2);
      }
      if (o && opts.length < 3)
        for (const k of o.related) {
          let r = db.occupations[k];
          if (!r?.tasks?.length) continue;
          add(
            r.titles[0],
            r.tasks[0].replace(/\.$/, ""),
            opts.length === 1 ? 1 : 2,
          );
          if (opts.length === 3) break;
        }
      if (isCat && opts.length < 2)
        for (const a of f.titles.slice(1))
          add(
            a,
            "Another title to search. Check the actual responsibilities.",
            2,
          );
      if (!opts.length)
        add(
          own || f.label,
          "Your working title. Choose a related task to try other search terms.",
          0,
        );
    }
    const avoided = norm(avoid)
      .split(" ")
      .filter(
        (a) =>
          a.length >= 4 &&
          !/^(work|from|used|doing|with|more|want|less|tasks|need|about|this|that)$/.test(
            a,
          ),
      );
    return opts
      .slice(0, 3)
      .map((o) => {
        const direct = picks.filter((i) => f.match?.[i] === o.i),
          preserve = Boolean(keep && direct.some((i) => f.tasks[i] === keep));
        const overlap = avoided.some((a) =>
          norm(
            o.name +
              " " +
              o.desc +
              " " +
              direct.map((i) => f.tasks[i]).join(" "),
          ).includes(a.slice(0, 5)),
        );
        const score =
          (o.i === goal
            ? goal === 0
              ? 1
              : f.type === "interview"
                ? 3
                : 0
            : 0) +
          Math.min(direct.length, 2) * 2 +
          (preserve ? 6 : 0) +
          (Number(level) >= 3 && o.i === 1 ? 1 : 0) -
          (overlap ? 15 : 0);
        return {
          ...o,
          why: direct.length
            ? f.key === "product"
              ? [
                  picks.includes(2)
                    ? "You’ve led launches. Here you could own a feature from planning through release."
                    : "You’ve interviewed customers. That can help you identify which problems to solve.",
                  "You’ve prioritized features. A senior role may also involve choosing where to invest.",
                  "You’ve measured adoption. In product operations, you could help teams track usage across releases.",
                ][o.i]
              : f.why[o.i]
            : "",
          check: prompts[o.i],
          overlap,
          score,
        };
      })
      .sort((a, b) => b.score - a.score || a.i - b.i);
  }
  function pay(floor, unit, lo, hi, payUnit) {
    if (!(+floor > 0)) return "no-target";
    if (
      !(Number(lo) > 0 || Number(hi) > 0) ||
      unit !== payUnit ||
      (+lo > +hi && +hi > 0)
    )
      return "unknown";
    if (+lo >= +floor) return "meets";
    if (+hi > 0 && +hi < +floor) return "below";
    return +hi >= +floor ? "possible" : "unknown";
  }
  const links = (title, place, radius) => {
    const a = encodeURIComponent(title),
      l = encodeURIComponent(place || "");
    return [
      [
        "Indeed",
        "https://www.indeed.com/jobs?q=" +
          a +
          (l ? "&l=" + l + "&radius=" + Number(radius || 25) : ""),
      ],
      [
        "LinkedIn",
        "https://www.linkedin.com/jobs/search/?keywords=" +
          a +
          (l ? "&location=" + l + "&distance=" + Number(radius || 25) : ""),
      ],
      [
        "Google",
        "https://www.google.com/search?q=" +
          encodeURIComponent(title + " jobs" + (place ? " near " + place : "")),
      ],
    ];
  };
  function occupationCode(key,title) {
    const current=byId(key);
    if(!current||key==="custom") return null;
    if(key.startsWith("o:"))return current.key.slice(2);
    const id=current.code;
    if(id && db.occupations[id])return id;
    if(id && db.occupations[id+".00"])return id+".00";
    const choices=(idx.get(norm(title))||[]).filter(x=>x.startsWith("o:"));
    if(choices.length===1)return choices[0].slice(2);
    return ({warehouse:"53-7062.00",admin:"43-6014.00",register:"41-2011.00",retail:"41-2031.00",
      support:"43-4051.00",talent:"13-1071.00",hr:"13-1071.00",design:"27-1024.00",
      project:"13-1082.00",ld:"11-3131.00",instruction:"13-1151.00",hotel:"43-4081.00"})[key]||null;
  }
  function pathways(code,{higher=false}={}) {
    const queries={"43-5071.00":"Inventory Control Specialist","43-5032.00":"Dispatch Coordinator","43-3071.00":"Bank Teller"};
    const table=db.atlas;
    const items=table?.links[code];
    if(!Array.isArray(items))return [];
    return items.flatMap(([target,shared,gap,level])=>{
      const role=db.occupations[target];
      if(!role?.tasks?.length||(higher&&level<0))return [];
      const name=role.titles[0];
      const alias=role.titles.slice(1).find(t=>t.length<60&&!/[(),/]/.test(t)&&!/\b(chief|senior|lead|partner|principal|president|director|executive)\b/i.test(t));
      const query=queries[target]||(name.length>92?alias:null)||name;
      if(query.length>92)return [];
      return [{code:target,name,query,shared:table.skills[shared],gap:table.skills[gap],task:role.tasks[0],level}];
    });
  }
  // Time horizons describe a next action, never a claim of eligibility.
  const binary=(id,label,fact)=>({id,label,options:[["yes","Yes",fact],["no","No"]]});
  const changes={
    bank:{
      name:"Retail to branch banking",
      why:"Banks often look for people who can handle money accurately and put customers at ease.",
      questions:[
        binary("cash","Have you handled cash at work?","I handled cash in a customer-facing role."),
        binary("saturday","Can you work Saturdays?"),
        binary("registration","Would you complete a banking registration if the job requires it?")
      ],
      titles:["Bank Teller","Member Service Representative","Personal Banker"],
      codes:["43-3071.00","43-4051.00","43-4141.00"],
      now:"Compare teller and branch service jobs that accept retail experience. Check branch hours and any cash-handling minimum.",
      skill:"explaining a customer’s options at a branch",project:"A branch service note",
      brief:"A customer expected a deposit today. The account shows it as pending. You can see the deposit date, but the release time is unclear.",
      inputs:["What would you ask the customer?","How would you explain what you can confirm?","What follow-up would you record for the branch team?"],
      practice:["Draft a clear explanation of the pending deposit.","Turn it into a short handoff another teller could use.","Rehearse the conversation with a colleague. Remove any promises you cannot support.","Compare your note with the service duties in a real branch opening."],
      beyond:"Move from everyday transactions to longer conversations about accounts. Some banker roles require registration and sales experience.",
      evidence:"Prepare one example of identifying a customer need, explaining options and following up."
    },
    claims:{
      name:"Customer service to insurance claims",
      why:"Turning a difficult call into a clear record is part of opening a claim. Some employers train new hires and pay for licensing.",
      questions:[
        binary("calls","Have you handled customer calls and kept case notes?","I handled customer calls and recorded case notes."),
        binary("licensed","Do you currently hold an insurance adjuster license?","I hold an insurance adjuster license."),
        binary("weekend","Can you work rotating weekends?")
      ],
      titles:["Claims Customer Service Representative","Claims Adjuster Trainee","Claims Adjuster"],
      codes:["43-9041.00","13-1031.00","13-1031.00"],
      now:"Look for claims intake and policy support openings. Some require insurance experience or a license on day one.",
      skill:"taking a first report of a loss",project:"A claim intake summary",
      brief:"A customer calls about damage to a parked car. They have photos and an estimate but cannot say when the damage happened. A colleague will call back tomorrow.",
      inputs:["What facts can you record now?","What information should the next person collect?","What would you tell the caller about the next step?"],
      practice:["Separate what the caller saw from what is still unknown.","Write a short intake note with the missing details.","Practice explaining the callback without promising coverage.","Compare two trainee listings for paid study time, exams and starting pay."],
      beyond:"A trainee role can lead to handling claims independently. Licensing rules and employer exam deadlines vary.",
      evidence:"Ask a recruiter when licensing is required and whether the employer pays for the course, exam and study hours."
    },
    logistics:{
      name:"Warehouse to logistics",
      why:"Your knowledge of how orders move can transfer to a dispatch desk. Some clerk jobs still involve loading or lifting.",
      questions:[
        binary("systems","Have you recorded shipments in a spreadsheet or inventory system?","I recorded shipments in a spreadsheet or inventory system."),
        binary("contact","Have you coordinated with drivers or carriers?","I coordinated shipments with drivers or carriers."),
        binary("desk","Do you need a desk job without loading or lifting?")
      ],
      titles:["Logistics Clerk","Dispatch Coordinator","Logistics Coordinator"],
      codes:["43-5071.00","43-5032.00","13-1081.00"],
      now:"Check shipping records, order tracking and dispatch support roles. Compare how much time each job spends on the warehouse floor.",
      skill:"rescheduling orders and updating customers",project:"A dispatch handoff",
      brief:"Order 184 was due at 10 am. The driver now expects 11:30 am. The customer closes at noon and unloading takes 20 minutes. A second driver can arrive at 11 am.",
      inputs:["Which driver would you send and why?","What arrival time would you give the customer?","What should the next dispatcher confirm?"],
      practice:["Write a dispatch handoff for the delayed order.","Make a tracker for three shipments with promised times, drivers and status.","Rehearse a customer update. Check that the new time is clear.","Compare your tracker with a local job description and add one missing detail."],
      beyond:"Move from tracking one order to planning several shipments. Look for employers that count inventory or receiving work.",
      evidence:"Show how you would track overlapping pickups and record the impact of a delay."
    },
    health:{
      name:"Healthcare support to technical care",
      why:"Some clinics train new technicians on the clock. Other roles require certification before you can start.",
      questions:[
        {id:"credential",label:"Which credential do you currently hold?",options:[["emt","EMT","I have a current EMT credential."],["cna","CNA","I have a current CNA credential."],["phleb","Phlebotomy","I have a current phlebotomy certification."],["dialysis","Dialysis","I have a current dialysis technician certification."],["none","None of these"]]},
        binary("patient","Have you worked directly with patients?","I have worked directly with patients."),
        binary("early","Can you start a shift before 7 am?")
      ],
      titles:["Patient Care Technician","Phlebotomy Technician","Certified Hemodialysis Technician"],
      codes:["31-1131.00","31-9097.00","29-2099.00"],
      now:"Compare technician jobs by what they require on your first day. Look for paid training if you still need a credential.",
      skill:"organizing a visit and a handoff",project:"A clinic scheduling note",
      brief:"A clinic has an 8 am booking. The transport service changed pickup time and the front desk is waiting for a new arrival estimate. The next appointment is at 9 am.",
      inputs:["Which scheduling facts are confirmed?","Who should get the timing update?","What would you record for the next shift?"],
      practice:["Draft a handoff for the schedule change using fictional details.","Find a trainee opening and list the requirements for day one.","Ask a clinic which certification costs are covered and whether training is paid.","Save your handoff and compare it with the posting’s communication duties."],
      beyond:"Compare dialysis programs that provide supervised training. A scheduling sample can show communication skills. Clinical credentials require formal training.",
      evidence:"Ask about supervised hours, examination deadlines and whether the clinic pays certification costs."
    }
  };
  function transition(role,key){
    const s=norm(role)
    if(/\b(?:director|manager|educator|registered nurse|engineer|physician|supervisor)\b/.test(s))return null
    const id=/\b(?:medical assistant|patient care|emt|emergency medical|nursing assistant|paramedic|cna|healthcare support|clinical assistant)\b/.test(s)?"health":
      key==="warehouse"||/\b(?:warehouse|stock clerk|inventory clerk|shipping clerk|receiving clerk)\b/.test(s)?"logistics":
      ["register","retail"].includes(key)||/\b(?:retail|cashier|store associate)\b/.test(s)?"bank":
      /\b(?:customer service|call cent(?:er|re)|customer support|contact center|client service|front desk|hotel receptionist)\b/.test(s)?"claims":""
    return id?{id,...changes[id]}:null
  }
  function transitionFacts(id,raw={}){
    const answers={},facts=[]
    for(const q of Object.hasOwn(changes,id)?changes[id].questions:[]){
      const hit=q.options.find(([key])=>key===raw?.[q.id])
      if(hit){answers[q.id]=hit[0];if(hit[2])facts.push(hit[2])}
    }
    return {answers,facts,history:facts.join(" ")}
  }
  function transferPlan(t){
    return [
      {id:"now",title:t.titles[0],code:t.codes[0],description:t.now},
      {id:"month",title:t.titles[1],code:t.codes[1],description:t.skill,project:t.project,brief:t.brief,inputs:t.inputs,weeks:t.practice},
      {id:"future",title:t.titles[2],code:t.codes[2],description:t.beyond,steps:["Look at two local openings and separate required credentials from preferences.",t.evidence,"Compare first-day pay, training costs and the time needed to qualify before committing."]}
    ]
  }

  // A suggested skill is a question, never a résumé claim.
  const experience = {
    supportTwo: ["At least two years in customer service","I have at least two years of customer service experience."],
    tenKey: ["Entering data with a numeric keypad","I have used a numeric keypad for data entry at work."],
    brokerage3: ["At least three years in customs brokerage","I have at least three years of customs brokerage experience."],
    customsProcess: ["Customs procedures and import regulations","I am familiar with customs brokerage procedures and customs legislation."],
    corporateYear: ["A year in corporate reception, office administration or hospitality","I have at least a year of experience in reception, office administration or hospitality in a corporate setting."],
    cashYear: ["A year handling cash at work","I have at least one year of experience handling cash at work."],
    computerYear: ["A year of computer use for work or school","I have at least one year of computer-based work or education."],
    excel: ["Using Excel at work","I used Microsoft Excel at work."],
    office: ["Using Microsoft Office at work","I used Microsoft Office at work."],
    domestic: ["Six months coordinating domestic shipments","I have at least six months of domestic shipping operations experience."],
    imports: ["Working on air imports","I have worked on air imports."],
    customs: ["Transportation rules and customs paperwork","I am familiar with transportation regulations and customs requirements."],
    figma: ["Using Figma for design","I have used Figma for design work."],
    lending: ["Working in consumer lending","I have worked in consumer lending."],
    dispatch: ["Scheduling pickups","I coordinated pickups and confirmed arrival times."],
    records: ["Updating inventory records","I maintained inventory records."],
    handoff: ["Writing shift handoffs","I documented outstanding work for the next shift."],
    payments: ["Processing payments","I processed customer payments."],
    balance: ["Balancing a register","I balanced a register at the end of a shift."],
    recommend: ["Recommending products","I recommended products based on customer needs."],
    intake: ["Collecting claim details","I collected information for insurance claims."],
    calls: ["Resolving customer calls","I handled customer inquiries by phone."],
    caseNotes: ["Maintaining case notes","I kept case notes and tracked follow-up actions."],
    calendar: ["Managing calendars","I scheduled appointments and managed calendars."],
    invoice: ["Reconciling invoices","I reconciled invoices against payment records."],
    payroll: ["Processing payroll","I processed payroll records."],
    benefits: ["Managing benefit enrollment","I supported employee benefits enrollment."],
    sourcing: ["Screening candidates","I screened candidates for open positions."],
    registration: ["Registering patients","I registered patients for appointments."],
    clinical: ["Providing patient care","I provided direct patient care."],
    training: ["Training colleagues","I trained colleagues on workplace procedures."],
    lesson: ["Designing lessons","I designed lessons for learners."],
    progress: ["Measuring learner progress","I assessed learner progress."],
    systems: ["Supporting computer systems","I supported computer systems for users."],
    rollout: ["Planning software updates","I helped plan and coordinate software updates."],
    cloud: ["Managing cloud services","I managed cloud services."],
    risk: ["Reviewing controls","I reviewed controls and documented issues."],
    research: ["Interviewing customers","I interviewed customers about their needs."],
    releases: ["Planning releases","I planned product releases."],
    adoption: ["Measuring adoption","I tracked product adoption."],
    campaigns: ["Planning campaigns","I planned marketing campaigns."],
    brand: ["Developing brand guidelines","I developed brand guidelines."],
    budget: ["Tracking a budget","I monitored spending against a budget."],
    testing: ["Testing business requirements","I tested changes against business requirements."],
    reporting: ["Building spreadsheet reports","I created reports using spreadsheets."],
    estimates: ["Estimating materials","I estimated material needs for a project."],
    schedule: ["Coordinating schedules","I coordinated work schedules."],
    vendors: ["Working with suppliers","I coordinated orders with suppliers."],
    orders: ["Checking incoming orders","I checked incoming orders for accuracy."],
    shifts: ["Organizing shift coverage","I organized shift coverage."],
    delivery: ["Planning routes","I planned routes and arrival times."],
    people: ["Coordinating a team","I coordinated work across a team."],
    quality: ["Checking completed work","I checked completed work for errors."],
    customer: ["Helping customers","I assisted customers with their requests."]
  }
  function confirmed(values){
    if(!Array.isArray(values))return []
    return Object.keys(experience).filter(id=>values.includes(id)).map(id=>({id,label:experience[id][0],fact:experience[id][1]}))
  }
  function qualifications(role,history=""){
    const groups=[
      [/warehouse|shipping|inventory|logistics|dispatch|distribution/,"records dispatch handoff"],
      [/nurs.*educat|clinical educat/,"training lesson progress"],
      [/nurs|medical|patient|clinic|healthcare|phlebotom|paramedic|\bemt\b/,"clinical registration training"],
      [/teacher|instructor|learning and development|training manager/,"lesson training progress"],
      [/product (?:manager|owner)|growth manager/,"research releases adoption"],
      [/business analyst|business systems|project manager|program manager/,"testing budget reporting"],
      [/security analyst|cybersecurity|information security/,"risk systems cloud"],
      [/engineer|cloud|help desk|it support|technical support/,"systems rollout cloud"],
      [/marketing|design|creative/,"brand campaigns research"],
      [/retail|teller|cashier|banker|sales associate/,"payments balance recommend"],
      [/benefit|\bhr\b|human resources|recruit|talent/,"benefits payroll sourcing"],
      [/customer|service rep|support specialist|receptionist|claims/,"calls caseNotes intake"],
      [/admin|office|bookkeep|accounting|assistant/,"calendar reporting invoice"],
      [/construction|carpenter|electrician|plumb/,"estimates vendors schedule"],
      [/cook|chef|kitchen|restaurant/,"orders shifts vendors"],
      [/driver|transport/,"delivery dispatch customer"]
    ]
    const matched=text=>groups.find(([re])=>re.test(norm(text)))?.[1]
    return confirmed((matched(role)||matched(history)||"people quality customer").split(" "))
  }
  function needsContext(role,history){
    return /\b(?:unchanged example text|pasted marketing example|personal background unavailable|example text only)\b/i.test(history)||
      /\b(?:or|versus)\b/i.test(role)&&/\b(?:sample|example|conflict|scenario)\b/i.test(history)
  }
  function movePlan({key,role,history="",office=false,options=[],level=0,transition:chosen}) {
    if(chosen&&transition(role,key)?.id===chosen)return transferPlan(changes[chosen]);
    const code=occupationCode(key,role);
    const links=pathways(code,{higher:true});
    const primary=options[0]||role||"Office Assistant";
    const group=code?.slice(0,2);
    const who=norm(role);
    const desk=key==="warehouse"||code==="53-7062.00"||code==="43-5071.00"||/\b(?:warehouse inventory|inventory control|stock|inventory|shipping|receiving) clerk\b/.test(who);
    let now=primary,month=primary,future=links.find(v=>v.level>0)?.query||links[0]?.query||options[2]||"Operations Coordinator";
    let bridge=links.find(v=>v.query===future);
    let step=bridge?.gap||"Documenting a decision";
    let task=db.occupations[code]?.tasks?.[0]||history.split(".")[0]?.slice(0,130)||"Organize a real request from start to finish";
    let project="A one-page work sample",brief="Use this task as the starting point. "+task;
    let instructions=["Choose a recent example you can describe without private details.","Write the decision you faced and what you used to make it.","Show the result in a short sample and ask a colleague what is unclear.","Revise the sample. Match it to a requirement in a current opening."];
    let inputs=["What was requested?","What decision did you make and why?","What changed, or what would you measure?"];
    let proof=bridge?.task||"Compare the responsibilities of two employers and find a small project you could own.";
    let connection="Start with the work you already know. Check each employer’s minimum requirements.";
    let stretch="Compare training, credentials and pay before investing in a longer move.";
    let goalCode=bridge?.code, monthCode=code,nowCode=code;
    if(desk){
      now=office?"Administrative Assistant":"Inventory Control Specialist";
      nowCode=office?"43-6014.00":"43-5071.00";
      month="Dispatch Coordinator";monthCode="43-5032.00";
      future="Logistics Coordinator";goalCode="13-1081.00";
      connection=office?"Use the records, calls and paperwork from your shift in a desk role. Check typing and calendar requirements.":"Bring your stock checks and recordkeeping to inventory control. Check how much of each shift is on the floor.";
      if(office&&!/call|paperwork|file|record|excel/i.test(history))connection="Explore desk work near you. Confirm how much filing, phone and scheduling experience each role requires.";
      step="Rescheduling orders and updating customers";
      project="A dispatch handoff";
      brief="Order 184 was due at 10 am. The driver now expects 11:30 am. The customer closes at noon and unloading takes 20 minutes. A second driver can arrive at 11 am.";
      inputs=["Which driver would you send and why?","What arrival time would you give the customer?","What should the next dispatcher confirm?"];
      instructions=["Write a handoff for the delayed order below. Explain your timing.","Build a tracker for three orders with promised times, drivers and status.","Practice a phone update. Ask someone to repeat back the new arrival time.","Compare your tracker with two dispatch openings. Add one missing field and save a sample."];
      proof="Plan a day of deliveries in a spreadsheet. Show where delays would occur, who needs an update and what the change costs.";
      stretch="Move from tracking one order to coordinating several routes. Look for employers that accept operational experience in place of a degree.";
    }else if(key==="product"||/\bproduct manager\b/.test(who)){
      now="Product Manager";month="Growth Product Manager";future=Number(level)>=3?"Group Product Manager":"Senior Product Manager";
      nowCode=monthCode=goalCode=null;
      step="Making a case for a product investment";project="A decision memo";
      brief="A new account flow increased signups but fewer customers finished setup. A team can change one screen this week.";
      inputs=["Which segment or step would you investigate?","What would you change, and what would you leave alone?","How would you decide whether to keep the change?"];
      instructions=["Draft a decision memo using the example below.","Build a before-and-after funnel with clearly labeled example data.","Get a design or engineering critique and document the tradeoff.","Use the revised memo to rehearse a prioritization interview."];
      proof="Own a cross-team release and show what you changed after measuring adoption.";
      stretch="Collect evidence of decisions across teams, coaching and responsibility for outcomes.";
    }else if(key==="register"||key==="retail"||/^41-20/.test(code||"")){
      now=code==="41-2011.00"?"Bank Teller":"Personal Banker";nowCode=now==="Bank Teller"?"43-3071.00":null;month="Member Service Representative";monthCode="43-3071.00";
      future="Branch Operations Manager";goalCode="11-3031.00";
      connection="Retail experience can count toward branch customer service. Look for training and registration requirements.";
      step="Handling a customer request at a branch";project="A customer case note";
      brief="A member has a pending card charge they do not recognize. They want to know who will follow up and when.";
      inputs=["What question would you ask first?","What would you record without including private details?","Who should follow up and when?"];
      proof="Find an opportunity to coordinate a shift and train a new colleague. Compare branch leadership requirements.";
    }else if(group==="29"&&/nurs/.test(who)){
      now=role;month="Nurse Educator";monthCode="29-1141.00";future="Clinical Education Manager";goalCode="11-9111.00";
      step="Planning a teaching session";project="A lesson for a new colleague";
      brief="You have ten minutes to introduce the shift handoff process to a new team member. Use a fictional example.";
      inputs=["What should the learner be able to do?","How will you demonstrate it?","How will you check that they are ready?"];
      proof="Document a teaching session and learner feedback. Verify the license, degree and specialty requirements with the employer.";
      stretch="A teaching sample can demonstrate skill. Licensure, degrees and clinical experience must be met separately.";
    }else if(group==="43"||key==="admin"||key==="support"){
      now=options[0]||"Administrative Assistant";
      month="Patient Access Representative";monthCode="43-6013.00";
      future="Office Manager";goalCode="11-3012.00";step="Scheduling and insurance follow-up";
      project="A registration follow-up note";brief="A new patient is booked for Friday. A referral is missing and the referring office closes at 3 pm today. Use fictional details.";
      inputs=["Who do you need to reach first?","What needs to be confirmed before Friday?","What will you tell the next person covering the desk?"];
      proof="Run a small scheduling improvement and track cancellations or response time.";
    }else if(key==="design"||/designer/.test(who)){
      now=/senior/.test(who)?"Senior Graphic Designer":"Graphic Designer";month="Brand Designer";monthCode="27-1024.00";future="Art Director";goalCode="27-1011.00";
      step="Turning a brief into a consistent visual system";project="A small campaign brief";
      brief="A neighborhood store needs a window sign and a mobile announcement for a weekend event.";
      inputs=["Who should the campaign reach?","Which elements should stay the same across formats?","How will you know the message was clear?"];
      proof="Direct a campaign across three formats. Show how you interpreted feedback and guided another contributor.";
    }
    // Specialize by transferable work. A practice route can explore a different
    // employer title, but is never evidence of having held that position.
    const practice=(next,goal,skill,name,situation,questions,evidence)=>{
      month=next;future=goal;step=skill;project=name;brief=situation;inputs=questions;proof=evidence;
      nowCode=now===role?code:null;monthCode=null;goalCode=null;
      stretch=evidence;
    };
    const work=norm(history+" "+role);
    if(!desk&&key!=="product"){
      if(/clinical nurse educator|nurse educator|clinical education/.test(who)){
        now="Clinical Nurse Educator"
        practice("Nursing Professional Development Specialist","Clinical Education Manager","Evaluating a new staff orientation","An orientation review",
          "A new orientation class completed every lesson. Two weeks later staff still ask who handles schedule changes. Design a short follow-up for the next class.",
          ["What should staff be able to do?","What practice example would you use?","What would you look for two weeks later?"],
          "Document a teaching program you led and how you measured it. Confirm current state licensure and graduate degree requirements.")
      }else if(/(?:administrative|office) (?:support |staff )?assistant/.test(who)&&!/patient|clinical|medical|healthcare/.test(work)){
        now="Administrative Assistant"
        practice("Operations Coordinator","Office Manager","Reconciling office orders","A supplier follow-up",
          "A supplier sent an invoice for 18 chairs. Your order lists 20 and the delivery receipt lists 16. The invoice is due tomorrow.",
          ["What do the records agree on?","What would you ask the supplier to confirm?","Who needs an update before payment?"],
          "Own a monthly supplier reconciliation and show how you handled exceptions. Compare budget and supervision requirements.")
      }else if(/construction (?:helper|laborer)/.test(who)){
        now="Construction Helper"
        practice("Project Assistant","Construction Estimator","Estimating a materials order","A materials comparison",
          "A job calls for 120 tiles. One supplier sells boxes of 10 for $38 and another sells boxes of 12 for $44. Allow ten percent extra.",
          ["How many boxes would you order from each?","Which quote is less expensive?","What delivery details need confirmation?"],
          "Build a cost estimate using drawings and supplier quotes. Check software and site experience requirements.")
      }else if(/\b(?:route|delivery) driver\b/.test(who)){
        now="Delivery Driver";
        practice("Transportation Coordinator","Fleet Manager","Coordinating a route change","A routing note",
          "A road closure adds 40 minutes to two deliveries. One stop closes early and another driver is nearby.",
          ["Which stop would you move?","What should each driver know?","How will you update the customer?"],
          "Track a week of route changes and explain staffing and service tradeoffs. Check fleet size and supervision requirements.");
      }else if(code==="31-9092.00"||/^medical assistant$/.test(who)){
        now="Medical Assistant";
        practice("Patient Care Coordinator","Medical Office Manager","Coordinating a follow-up visit","A follow-up checklist",
          "A patient needs a follow-up visit next week. The referral is missing and the clinic has only two slots left. Use fictional details.",
          ["Who can confirm the referral?","What would you tell the patient?","How would you track the next call?"],
          "Show scheduling or staffing work you have owned. Confirm the clinic’s education and supervisory requirements.");
      }else if(code==="43-3031.00"||/\bbookkeeper\b/.test(who)){
        now="Bookkeeper";
        practice("Accounts Receivable Specialist","Accounting Supervisor","Resolving a disputed invoice","An account reconciliation",
          "A customer paid $450 against a $500 invoice and says the remaining $50 was a credit. The ledger shows no credit.",
          ["Which records will you compare?","What balance can you confirm?","What would you ask the customer before changing the ledger?"],
          "Lead a month-end reconciliation and show how you reviewed exceptions with another team member. Check degree requirements.");
      }else if(/\b(?:elementary|secondary|classroom|school) teacher\b/.test(who)&&!/executive|nonprofit/.test(work)){
        now="Elementary School Teacher";
        if(!/elementary/.test(who))now=role;
        practice("Training Specialist","Instructional Designer","Adapting a lesson for new employees","A short workplace lesson",
          "New staff can explain the returns policy but struggle to choose between a refund and an exchange.",
          ["What will you demonstrate?","What example will learners try on their own?","How will you know they can apply the policy?"],
          "Build a lesson for adult learners and show how you changed it after feedback. Check which authoring tools employers request.");
      }else if(/\b(?:it support technician|help desk technician|technical support technician)\b/.test(who)||code==="15-1232.00"){
        now="IT Support Specialist";
        practice("Desktop Support Technician","Systems Administrator","Planning a software rollout","A support checklist",
          "A department is updating its scheduling app. Five people need to keep answering calls during the update.",
          ["Who would test the update first?","How would you keep the phones staffed?","How would you check the team can work again?"],
          "Take responsibility for a small rollout. Record success checks, recovery steps and support requests.");
      }else if(code==="15-1244.00"&&!/cloud/.test(who)||/systems engineer/.test(who)&&/technical support|systems troubleshooting|network|it operations/.test(work)&&!/cloud|mechanical|industrial|aerospace|electrical/.test(who)){
        now="Systems Engineer";
        practice("Network Engineer","Infrastructure Manager","Planning a maintenance window","A maintenance plan",
          "A team needs to move a shared service over the weekend. One branch opens earlier than the others.",
          ["Who needs the service first?","What would you check before switching?","When would you switch back?"],
          "Show how you planned staffing, handled a service interruption and explained the cost of downtime.");
      }else if(code==="15-1241.00"||/cloud (?:infrastructure )?engineer/.test(who)){
        now="Cloud Engineer";
        practice("Platform Engineer","Cloud Architect","Comparing the cost of cloud services","A cost comparison",
          "A reporting system runs for two hours each night. Its monthly bill has doubled with no increase in reports.",
          ["What would you compare on the last two bills?","What change would you try first?","How would you check report delivery and savings?"],
          "Show a design decision that balanced cost, reliability and needs across teams.");
      }else if(code==="15-1211.00"||/business systems analyst/.test(who)){
        now=/lead|senior/.test(who)?"Senior Business Analyst":"Business Analyst";
        practice("Product Owner","Product Manager","Prioritizing customer requests","A release decision",
          "Two customers need a report at different times. There is room to make one change before renewal.",
          ["Which problem would you address first?","How would you test acceptance?","How would you explain the tradeoff to the other customer?"],
          "Own a release decision and document how customers used the result.");
      }else if(code==="15-1212.00"||/security analyst/.test(who)&&/cloud|cisco|cyber|computer|information security/.test(work)){
        now="Information Security Analyst";
        practice("IT Risk Analyst","Information Security Manager","Explaining risk to a business owner","A risk review",
          "A vendor has not sent its annual review documents. The renewal is due in one week.",
          ["What documents are missing?","Who can approve a delay?","What date would you set for follow-up?"],
          "Lead a review with business owners and show how you tracked agreed actions to completion.");
      }else if(code==="11-3131.00"||key==="ld"||/teacher/.test(who)&&/executive|nonprofit/.test(work)){
        const leader=/executive|nonprofit/.test(work);
        now=leader?"Program Director":"Training Manager";
        practice(leader?"Education Program Manager":"Instructional Designer",leader?"Director of Education":"Director of Learning and Development",
          "Measuring the effect of training","A program evaluation",
          "Attendance doubled at a workshop, but the same questions keep coming in afterward.",
          ["What should attendees be able to do?","Which activity will you change?","How would you check their progress a week later?"],
          leader?"Show how you managed a program budget, developed staff and tracked learning outcomes. Check program size and degree requirements.":"Show how you allocated a training budget and measured performance across teams.");
      }else if(code==="13-1071.00"||["talent","hr"].includes(key)){
        const benefits=/benefits|payroll/.test(work);
        now=benefits?"Benefits Specialist":"Human Resources Specialist";
        practice(benefits?"Benefits Analyst":"HR Generalist","Human Resources Manager","Reconciling employee records","A discrepancy report",
          "An enrollment list shows 52 new starters. The payroll report shows 49. Use fictional records only.",
          ["Which dates and records would you compare?","How would you handle the three unmatched entries?","Who should confirm the correction?"],
          "Lead an enrollment or hiring cycle and document how you improved accuracy. Check local employment law requirements.");
        goalCode="11-3121.00";
      }else if(code==="29-2042.00"||/emergency medical technician/.test(who)){
        now="Emergency Department Technician";
        practice("Patient Care Coordinator","EMS Supervisor","Coordinating a transfer","A transfer handoff",
          "A fictional transfer is delayed. The receiving team needs a new time and the transport desk needs confirmation.",
          ["Which time has changed?","Who needs the update?","How will you confirm receipt?"],
          "Document shift leadership and training. Check local certification and field experience requirements first.");
      }else if(code==="43-4051.00"||key==="support"){
        const claims=/claims|insurance/.test(work);
        const center=/call center|call centre/.test(work);
        now=/support/.test(who)?"Customer Support Specialist":"Customer Service Representative";
        practice(claims?"Claims Representative":center?"Claims Adjuster Trainee":"Client Services Specialist",
          claims||center?"Claims Supervisor":"Customer Service Supervisor",
          "Resolving a delayed request","A customer follow-up plan",
          claims||center?"A caller has sent a receipt twice. The claim still shows missing documents and a decision is due Friday.":"A customer has reported a billing error twice and is due to renew tomorrow. Two different teams replied.",
          ["What will you check before replying?","What can you promise today?","Who owns the next update and when?"],
          "Coach a colleague through a difficult case. Track repeat contacts and explain how you improved the handoff.");
      }
    }
    if(month===now){
      const second=options.find(t=>t&&norm(t)!==norm(now)&&norm(t)!==norm(future))||links.find(t=>t.query!==now&&t.query!==future)?.query;
      if(second){month=second;monthCode=links.find(t=>t.query===month)?.code||null;}
    }

    if(future===now)future=links.find(x=>x.query!==now)?.query||(now==="Operations Coordinator"?"Project Coordinator":"Operations Coordinator");
    // Never silently truncate a long occupation label in a provider request.
    // Prefer another published title for that occupation. Keep the selected
    // destination when it is also the middle suggestion.
    const concise=name=>{
      if(name.length<=92)return name;
      const entry=Object.values(db.occupations).find(o=>o.titles[0]===name);
      const alias=entry?.titles.slice(1).find(t=>t.length<=92&&!/executive|director/i.test(t));
      return alias?.replace(/ \([^)]+\)$/,"")||name;
    };
    now=concise(now);month=concise(month);future=concise(future);
    const alternate=(a,b)=>[...options,role,...links.map(p=>p.query),...pathways(code).map(p=>p.query)]
      .filter(Boolean).map(concise).find(t=>t.length<=92&&norm(t)!==norm(a)&&norm(t)!==norm(b));
    if(norm(month)===norm(future)||norm(month)===norm(now)){
      const candidate=alternate(now,future);
      if(candidate){month=candidate;monthCode=null;}
    }
    if(norm(now)===norm(future)){
      const target=alternate(now,month);
      if(target){future=target;goalCode=null;}
    }
    const jobCode=(name,candidate)=>{
      const hits=candidates(name);
      return hits.length===1?occupationCode(hits[0].key,name)||candidate:candidate;
    };
    if(!goalCode)goalCode=jobCode(future,null);
    if(now!==role&&(!nowCode||nowCode===code))nowCode=jobCode(now,null);
    if(month!==role&&(!monthCode||monthCode===code))monthCode=jobCode(month,null);
    const weeks=instructions;
    if(project!=="A one-page work sample"&&instructions[0].startsWith("Choose a recent")){
      weeks[0]="Draft "+project.toLowerCase()+" using the scenario below.";
      weeks[1]="Find two current openings and highlight where they mention "+step.toLowerCase()+".";
      weeks[2]="Ask a colleague to review the sample for clarity and missing information.";
    }
    return [
      {id:"now",title:now,code:nowCode,description:connection},
      {id:"month",title:month,code:monthCode,description:step,project,brief,inputs,weeks},
      {id:"future",title:future,code:goalCode,description:stretch,steps:[
        "Compare two "+future+" openings. List mandatory education, certifications and years of experience.",
        proof,
        "Ask a hiring manager or mentor to review your evidence. Check starting pay and training costs before committing."
      ]}
    ];
  }
  function comparisons(q){
    const distance=({5:10,10:15,15:25,25:35,35:50})[q.radius]
    const out=[]
    if(!q.related&&(q.currentTitle||q.skills.length||q.criteria.capabilities?.length))
      out.push({key:"skills",label:"Try related roles",title:"Other roles you could consider",cta:"Include related roles in alerts",change:{related:true}})
    if(distance&&q.location.includes(","))
      out.push({key:"distance",label:"Try "+distance+" miles",title:"Beyond "+q.radius+" miles, up to "+distance,cta:"Use "+distance+" miles for alerts",change:{radius:distance}})
    return out
  }
  function afterLogin(back,jobId,rows,authenticated){
    if(!authenticated)return null
    if(back==="watches")return "watches"
    if(!rows.length)return null
    if(jobId&&["draft","checkout"].includes(back)&&rows.some(d=>d.job.id===jobId))return "draft"
    return back==="checkout"&&jobId?"wall":"library"
  }
  function outcome(lane,action,index,source,id){
    if(!["now","month","future"].includes(lane)||!["view","results","choice","drafted","employer","save","unsave","wrong","interview","offer","handoff","applied","progress"].includes(action))return null;
    const posting=/^[a-f0-9]{32}$/.test(id||"")?Number.parseInt(id.slice(0,12),16):undefined;
    return {version:2,posting,rank:Math.max(0,Math.min(16,Number(index)+1||0)),now:lane==="now",month:lane==="month",future:lane==="future",
      ...(source==="Your posting"?{pasted:true}:{}),pipe:source==="JobsPipe",national:source==="Hirebase",direct:["Greenhouse Direct","Lever","Ashby"].includes(source),[action]:true};
  }

  return {
    afterLogin,comparisons,qualifications,confirmed,needsContext,transition,transitionFacts,movePlan,outcome,occupationCode,pathways,
    norm,
    flags,
    bridges,
    form,
    routes,
    candidates,
    byId,
    suggest,
    pay,
    links,
    exact,
  };
}
if (typeof module !== "undefined") module.exports = careerEngine;
