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
  return {
    occupationCode,pathways,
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
