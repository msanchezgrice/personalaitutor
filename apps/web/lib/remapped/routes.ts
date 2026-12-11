import { describeCareerMapRole, getCareerMapTitle, type CareerMapRoleDescription, type CareerMapTitle, type RemappedRoute } from "@aitutor/shared";

/**
 * Remapped: the public library of career routes (old job -> a job title
 * employers post, from the career catalog).
 *
 * One route goes public each Monday. A route whose `publishAt` is in the future
 * is hidden everywhere: the index, the route page (404), the sitemap and the
 * landing page section. Dates are calendar days in UTC; a route becomes public
 * at 00:00 UTC on its date.
 *
 * Editorial rules for every route: no statistics, no salary figures, no hiring
 * demand claims, no named companies or products, and never a promise of a job.
 * Every `toTitleId` must be a live, offerable role family in the career
 * catalog (tests enforce this). Since 2026-12-10 the destinations are real
 * posted titles; routes renamed or dropped then redirect permanently (see
 * REMAPPED_REDIRECTS and next.config.ts).
 */

export const REMAPPED_ROUTES: readonly RemappedRoute[] = [
  {
    // Was "Marketing Manager" (slug marketing-manager-to-go-to-market-engineer, now a
    // redirect): the catalog lists Growth Marketing Manager, not Marketing Manager,
    // as a background for Go-to-Market Engineer (2026-12-11).
    slug: "growth-marketing-manager-to-go-to-market-engineer",
    publishAt: "2026-11-23",
    fromTitle: "Growth Marketing Manager",
    fromField: "Marketing",
    toTitleId: "gtm-engineer",
    intro:
      "A lot of what a growth marketing manager coordinated by hand, from launch checklists to weekly reports, is now run by automated workflows. Someone has to design those workflows and know when they are wrong. A good growth marketing manager already knows what they should do.",
    translations: [
      {
        before: "Planned launches across channels with briefs, timelines and sign-offs",
        now: "Builds AI launch workflows",
        explanation:
          "A launch plan is a sequence of briefs, assets and approvals with an owner for each. That sequence is what a workflow tool automates, and you already know where it stalls.",
      },
      {
        before: "Kept the brand voice consistent in every channel",
        now: "Writes brand-voice prompts and review rules",
        explanation:
          "You can already tell on-voice from off-voice. A system prompt and a short review checklist are that judgment written down so a model can follow it.",
      },
      {
        before: "Built target lists and audience segments in the CRM",
        now: "Runs enrichment and outreach pipelines",
        explanation:
          "Segmenting is deciding who gets which message. A pipeline now does the research and the first draft per account. You set the rules and check what comes out.",
      },
      {
        before: "Pulled the weekly campaign report from several dashboards",
        now: "Automates reporting and readouts",
        explanation:
          "The hard part of a weekly report was never the copying. It was knowing which number mattered. Automate the copying and keep the judgment.",
      },
    ],
    gaps: [
      {
        gap: "You have not built a workflow that runs without you.",
        closeWith: "Build one in a no-code automation tool and let it run for a week.",
      },
      {
        gap: "You have little practice checking AI output in bulk.",
        closeWith: "Write a small test set of good and bad outputs, with a rule for what passes.",
      },
      {
        gap: "Your best work lives in decks nobody outside your old team can open.",
        closeWith: "Publish one write-up with screenshots of the workflow and what broke.",
      },
    ],
    firstProject: {
      title: "Turn one launch checklist into a working workflow",
      steps: [
        "Pick a launch you know well. Write its checklist as numbered steps, each with an owner.",
        "Mark the steps that are copying, drafting or chasing people. Those are the ones to automate.",
        "In an automation tool, build the trigger and the first three steps, with a model drafting the brief and the announcement copy.",
        "Add a human approval step before anything is sent or published.",
        "Run it twice on a made-up launch and write down every place it failed.",
        "Write a one-page build log: the checklist, the workflow, what broke and what you changed.",
      ],
    },
    watchOuts: [
      "Postings with this title vary. Some mean marketing operations, some mean sales engineering. Read the tasks, not the title.",
      "Much of the job is fixing dull breakages: expired connections, renamed fields, tools that change. If that sounds tiring, try it for a month before you commit.",
      "A workflow you ran on a test launch is a start, not a track record. Do not describe it as if it ran a real one.",
    ],
  },
  {
    slug: "qa-tester-to-ai-trainer",
    publishAt: "2026-11-16",
    fromTitle: "QA Tester",
    fromField: "Game Studio",
    toTitleId: "ai-trainer",
    intro:
      "Automated checks now cover more of a test pass. What they still miss is the strange case. The instinct a good tester has, finding the input that breaks the thing, is exactly what teams building AI need when they test a model.",
    translations: [
      {
        before: "Wrote repro steps a developer could follow the first time",
        now: "Writes evaluation cases",
        explanation:
          "An eval case is a repro step for a model: an input, the expected behavior and a clear way to tell pass from fail.",
      },
      {
        before: "Ran regression passes on every new build",
        now: "Runs model regression suites",
        explanation:
          "A model update can break something that worked yesterday, just like a new build. You already know to re-check the old bugs first.",
      },
      {
        before: "Hunted edge cases: clipping, soft locks, strange input orders",
        now: "Red-teams AI behavior",
        explanation:
          "Pushing a model with odd or hostile prompts is the same habit as jumping at a wall until you fall through it.",
      },
      {
        before: "Triaged bugs by severity in the bug database",
        now: "Classifies model failures",
        explanation:
          "AI teams need failures sorted into kinds and ranked by harm. That is a severity scale, applied to answers instead of crashes.",
      },
    ],
    gaps: [
      {
        gap: "You have not graded model answers against a written rubric.",
        closeWith: "Write a short rubric for one task and grade a batch of answers against it.",
      },
      {
        gap: "You may not have scripted anything outside your test tools.",
        closeWith: "Learn enough scripting to send a batch of prompts and save the answers to a sheet.",
      },
      {
        gap: "Your test plans are under NDA, so nobody outside can see how you think.",
        closeWith: "Build a public eval on a task you choose.",
      },
    ],
    firstProject: {
      title: "Build a small public eval for one AI task",
      steps: [
        "Pick one narrow task, such as summarizing patch notes or answering questions about a board game's rules.",
        "Write thirty test cases: easy ones, edge cases and a few designed to trip the model.",
        "For each case, write what a passing answer must contain and what makes it fail.",
        "Run every case through two models and grade each answer against your rules.",
        "Sort the failures into kinds and rank them by how much harm they would do.",
        "Publish the cases, the grades and a short write-up of what failed and why.",
      ],
    },
    watchOuts: [
      "Some evaluation work is contract rating paid by the task. It is a real way in, but it is not the same as a salaried staff job. Know which one you are applying for.",
      "Grading is easy to do and hard to do consistently. Expect long debates about what pass means.",
      "Model teams expect some comfort with scripts and data. You do not need to be an engineer, but you cannot avoid it entirely.",
    ],
  },
  {
    slug: "producer-to-ai-product-manager",
    publishAt: "2026-11-02",
    fromTitle: "Producer",
    fromField: "Game Studio",
    toTitleId: "ai-product-manager",
    intro:
      "Producers keep a game moving through scope, schedule, risk and the people in between. AI features need someone who does that and also decides when a model is good enough to ship, which is most of an AI product manager's job.",
    translations: [
      {
        before: "Ran milestone reviews and cut scope to hit dates",
        now: "Sets ship criteria for AI features",
        explanation:
          "An AI feature is never perfect. Someone has to decide what good enough means and hold the line. You made that call at every milestone.",
      },
      {
        before: "Kept the risk list and escalated before things slipped",
        now: "Manages model risk and failure modes",
        explanation:
          "Models fail in new ways: wrong answers, odd tone, rising costs. A living risk list with owners is still the right tool.",
      },
      {
        before: "Ran playtests and turned feedback into priorities",
        now: "Runs evaluations and user tests",
        explanation:
          "Playtest notes and eval results are the same kind of input. Both tell you what to fix first, if you read them carefully.",
      },
      {
        before: "Coordinated art, design, engineering and outsource vendors",
        now: "Coordinates model, data and product work",
        explanation:
          "AI work adds new handoffs: data, evals, prompt changes, model updates. Keeping them in sync is producer work under new names.",
      },
    ],
    gaps: [
      {
        gap: "You have not written a spec for a feature that runs on a model.",
        closeWith: "Write one for a small feature, including how it will be tested.",
      },
      {
        gap: "You have not defined an evaluation yourself.",
        closeWith: "Build a short test set for that feature and agree the pass rules with someone else.",
      },
      {
        gap: "Product roles ask for user and business judgment, not only delivery.",
        closeWith: "In your spec, say who the feature is for and what would make you stop building it.",
      },
    ],
    firstProject: {
      title: "Spec and test one AI feature for a game you know",
      steps: [
        "Pick one feature, such as a patch-notes summary for players or a help bot inside a game launcher.",
        "Write a one-page spec: who it is for, what it must do, what it must never do, and the ship criteria.",
        "Build a rough version with a general-purpose model and a written prompt. No code is needed.",
        "Write twenty test cases and grade the outputs against your criteria.",
        "Decide ship or no ship, and write down why in one paragraph.",
        "Publish the spec, the test results and the decision as one short post.",
      ],
    },
    watchOuts: [
      "Product manager roles are competitive, and hiring teams often ask for software shipped outside games. Your spec and test results are how you close that distance.",
      "Producing and product management overlap but are not the same job. Expect questions about strategy, users and the business, not only schedules.",
      "Calling yourself an AI product manager before you have shipped an AI feature invites hard interview questions. Be exact about what you built and what you only planned.",
    ],
  },
  {
    slug: "concept-artist-to-graphic-designer",
    publishAt: "2026-10-26",
    fromTitle: "Concept Artist",
    fromField: "Game Studio",
    toTitleId: "graphic-designer",
    intro:
      "Generative tools now turn out early exploration images in bulk, and that has changed what studios ask of concept artists. What those tools cannot do is decide what a piece should look like, keep every image on one look and finish it into files a team can use. That is design work, and concept artists are trained for most of it.",
    translations: [
      {
        before: "Painted exploration sheets to find a game's look",
        now: "Directs generative exploration",
        explanation:
          "Making a hundred options is cheap now. Knowing which three to push, and why, is still the hard part.",
      },
      {
        before: "Built style guides and art bibles for the team",
        now: "Builds style references and prompt systems",
        explanation:
          "A style guide for a model needs reference images, banned traits and plain rules. You have already written the human version.",
      },
      {
        before: "Did paintovers on outsourced and junior work",
        now: "Curates and corrects generated output",
        explanation:
          "Most generated images need fixing before they are usable. Your paintover skill becomes quality control at speed.",
      },
      {
        before: "Gave feedback in art reviews that kept the look consistent",
        now: "Runs visual review for AI-assisted pipelines",
        explanation:
          "Someone has to reject the image that is almost right. Consistent review is what keeps a game from looking generated.",
      },
    ],
    gaps: [
      {
        gap: "You may have avoided generative tools, for good reasons.",
        closeWith: "Learn one image tool well enough to control style, composition and variation, so your critique of it is informed.",
      },
      {
        gap: "Design work means making decisions in writing, not only in paint.",
        closeWith: "Write a visual direction document that a model and a junior artist could both follow.",
      },
      {
        gap: "The rights questions around generated images are unsettled.",
        closeWith: "Learn your options: tools trained on licensed data, your own reference sets, and clear disclosure.",
      },
    ],
    firstProject: {
      title: "Direct one small asset set from brief to final",
      steps: [
        "Write a short visual brief for one location or character set, with a few reference images you made or own.",
        "Turn the brief into a style reference: rules, banned traits and a fixed prompt structure.",
        "Generate a batch of variations and pick the few worth pushing. Write one line on why for each.",
        "Paint over or correct the picks until they match the brief.",
        "Finish one piece as a layout a team could use, such as a store banner or a poster, with the type set.",
        "Publish the brief, the rejected batch, the picks and the final set side by side.",
      ],
    },
    watchOuts: [
      "Many artists object to generative tools on ethical and legal grounds, and some studios ban them. Decide where you stand before you build a portfolio around them.",
      "Graphic designer postings ask for finished pieces: layouts, brand materials and files ready to use, not only images. Art Director is also posted, but it is a senior title people usually reach after leading other artists.",
      "Your painting still matters. A designer who cannot fix an image by hand loses the room in reviews.",
    ],
  },
  {
    slug: "recruiter-to-ai-trainer",
    publishAt: "2026-10-19",
    fromTitle: "Recruiter",
    fromField: "Recruiting",
    toTitleId: "ai-trainer",
    intro:
      "Sourcing and first-round screening are now often done with AI tools. The judgment a recruiter uses every day, reading work against a clear standard and explaining the call, is what an AI trainer uses to teach a model a domain.",
    translations: [
      {
        before: "Screened résumés against a hiring scorecard",
        now: "Rates model answers against a rubric",
        explanation: "A scorecard is a rubric. Rating answers consistently against one is the core task of an AI trainer.",
      },
      {
        before: "Wrote job descriptions that hiring managers signed off",
        now: "Writes example prompts and ideal answers",
        explanation:
          "Models learn from clear examples of what good looks like. You have spent years turning a vague need into a clear description.",
      },
      {
        before: "Ran structured interviews and wrote candid debriefs",
        now: "Writes critiques that explain why an answer fails",
        explanation:
          "Trainers do not just mark an answer wrong. They explain what was wrong in a way the next round can use, like a good debrief.",
      },
      {
        before: "Flagged biased language and unfair screening criteria",
        now: "Checks model output for bias",
        explanation:
          "Hiring is a domain where model bias does real harm. Knowing what unfair looks like in practice is worth a lot here.",
      },
    ],
    gaps: [
      {
        gap: "Trainer work is usually matched to a clear area of expertise.",
        closeWith: "Name your domain: hiring, HR policy, or the industry you recruited for.",
      },
      {
        gap: "You have not rated model output in bulk.",
        closeWith: "Rate a batch of answers against a rubric you wrote, then rate them again a few days later and compare.",
      },
      {
        gap: "Writing a model's ideal answer is different from writing for a person.",
        closeWith: "Practice writing complete, checkable ideal answers to hard questions in your domain.",
      },
    ],
    firstProject: {
      title: "Build a hiring-domain training set of twenty examples",
      steps: [
        "Choose one task in your domain, such as writing interview questions for a role or checking a résumé against criteria.",
        "Write a rubric with four or five criteria and what each score means.",
        "Give a model the task twenty times with varied, made-up inputs and save every answer.",
        "Rate each answer, write a short critique, and rewrite the worst five as ideal answers.",
        "Rate the whole set again a few days later and note where you disagreed with yourself.",
        "Publish the rubric, the critiques and your consistency check.",
      ],
    },
    watchOuts: [
      "Much AI trainer work is contract work paid per task, and the volume can be uneven. It can be a useful bridge, but plan for income that varies.",
      "Never use real candidate data, even in practice. Make up your examples or remove every identifying detail.",
      "The work is repetitive and solitary. If the conversations were your favorite part of recruiting, you may miss them.",
    ],
  },
  {
    slug: "copywriter-to-content-manager",
    publishAt: "2026-11-30",
    fromTitle: "Copywriter",
    fromField: "Copywriting",
    toTitleId: "content-manager",
    intro:
      "First drafts are cheap now, and that changes what a writer is paid for. Someone still has to decide what gets written, in what voice, and what is good enough to publish. That is a content manager's job, and writers are well placed to do it.",
    translations: [
      {
        before: "Wrote from creative briefs on tight deadlines",
        now: "Writes the briefs AI drafts from",
        explanation:
          "A model is only as good as its brief. You know what a useful brief contains because you have suffered through the bad ones.",
      },
      {
        before: "Held a brand's tone of voice across every piece",
        now: "Defines voice rules and examples",
        explanation:
          "A voice guide for a model needs on-voice and off-voice lines side by side. Writers are the people who can choose them well.",
      },
      {
        before: "Edited drafts from other writers",
        now: "Edits and approves AI drafts",
        explanation:
          "Editing in volume means fast, consistent calls on what to fix and what to cut. You already make those calls every day.",
      },
      {
        before: "Wrote headline and subject line variants for tests",
        now: "Plans content tests",
        explanation:
          "Variants are easy to generate now. Choosing what to test and reading the result honestly is the skill.",
      },
    ],
    gaps: [
      {
        gap: "Strategy work asks why a piece exists, not only how it reads.",
        closeWith: "For one brand you know, write a short content plan that says who each piece is for and what it should do.",
      },
      {
        gap: "You may not have built a review process for drafts you did not write.",
        closeWith: "Write the checklist an AI draft must pass before it goes out, including a fact check.",
      },
      {
        gap: "Your portfolio shows finished pieces, not the system behind them.",
        closeWith: "Show the brief, the voice rules, the draft and your edit together.",
      },
    ],
    firstProject: {
      title: "Build a voice kit and test it on real drafts",
      steps: [
        "Pick a brand you know or invent one. Write a one-page voice guide with rules and paired examples.",
        "Write three briefs for different pieces using one template.",
        "Generate drafts from each brief, once with the voice guide and once without.",
        "Edit the best drafts and mark every change you made and why.",
        "Turn your most common edits into new rules in the guide, then generate again.",
        "Publish the kit, the before and after drafts, and what the guide still misses.",
      ],
    },
    watchOuts: [
      "A team usually needs one content manager, not several. Expect to compete with editors and marketers for the same seat.",
      "Fact-checking AI drafts is slow, unglamorous work, and you will own the mistakes that slip through.",
      "Some clients will still want you to write. Keep your craft sharp. It is what makes your edits credible.",
    ],
  },
  {
    slug: "support-lead-to-support-operations-specialist",
    publishAt: "2026-12-14",
    fromTitle: "Support Lead",
    fromField: "Customer Support",
    toTitleId: "support-operations-specialist",
    intro:
      "In many support teams, an AI agent now answers the first message. Someone has to decide what it may answer, keep its sources accurate, and catch the tickets it gets wrong. A support lead already does most of that for a team of people.",
    translations: [
      {
        before: "Wrote and maintained macros and help articles",
        now: "Maintains the knowledge base AI answers from",
        explanation:
          "An AI agent repeats whatever its sources say. Keeping help articles accurate is now the most direct way to fix its answers.",
      },
      {
        before: "Set routing rules and queue priorities",
        now: "Designs AI and human handoff rules",
        explanation: "Deciding which tickets the AI keeps and which go to a person is routing, with one new queue.",
      },
      {
        before: "Reviewed agent replies for quality",
        now: "Audits AI conversations",
        explanation:
          "Quality review still matters. The difference is volume, so you learn to sample well and look for patterns instead of single tickets.",
      },
      {
        before: "Trained new hires on tone and policy",
        now: "Writes the AI agent's instructions",
        explanation: "Agent instructions are onboarding notes for a model. They need the same clarity you gave new hires.",
      },
    ],
    gaps: [
      {
        gap: "You may not have graded an AI agent against a quality bar.",
        closeWith: "Write a short rubric for a good answer and grade a sample of AI replies against it.",
      },
      {
        gap: "Operations roles expect you to pull data and spot trends yourself.",
        closeWith: "Learn to export tickets and group them by topic and outcome.",
      },
      {
        gap: "You need a clear view on when AI should not answer at all.",
        closeWith: "Write a policy listing the topics that always go to a person, and why.",
      },
    ],
    firstProject: {
      title: "Audit an AI support agent and fix its worst failures",
      steps: [
        "Write ten short help articles for a product you know well or invent.",
        "Set up an AI answer agent that uses only those articles.",
        "Write thirty realistic customer messages, including angry, vague and out-of-scope ones.",
        "Grade each answer as right, wrong, or should have handed off to a person.",
        "Fix the articles or instructions behind the most common failures and grade again.",
        "Publish the rubric, the before and after grades and your handoff policy.",
      ],
    },
    watchOuts: [
      "Some companies use AI to shrink support teams rather than to improve support. Ask how a team measures success before you join it.",
      "You will be judged on the AI's mistakes as well as the team's. Make sure the role gives you the authority to fix its sources.",
      "Customers can tell when they are stuck with a bot. Good support operations people fight for an easy way to reach a person.",
    ],
  },
  {
    slug: "financial-analyst-to-financial-systems-analyst",
    publishAt: "2026-12-07",
    fromTitle: "Financial Analyst",
    fromField: "Finance",
    toTitleId: "financial-systems-analyst",
    intro:
      "Close work, variance notes and vendor contract reviews used to take days of copying between sheets and documents. Finance teams now automate the extraction and first-pass commentary while keeping deterministic math inside spreadsheets and ledgers. Someone has to build those checks and catch silent errors before leadership sees them.",
    translations: [
      {
        before: "Wrote monthly variance explanations from exported P&L tables",
        now: "Builds grounded variance-commentary workflows",
        explanation:
          "You already know which budget line needs explanation and which noise to ignore. Writing a structured prompt that cites ledger rows turns that judgment into a repeatable close step.",
      },
      {
        before: "Reconciled messy vendor invoices and department spend lines",
        now: "Automates categorization with audit thresholds",
        explanation:
          "Categorizing transactions is rule work paired with exception review. An automated workflow handles the standard lines and routes unusual items to a human checklist.",
      },
      {
        before: "Read vendor contracts for renewal dates, notice windows and fee caps",
        now: "Runs structured contract-extraction pipelines",
        explanation:
          "Pulling key terms into a clean table is tedious by hand. Defining the exact fields to extract and verifying citations turns contract review into an auditable workflow.",
      },
      {
        before: "Prepared quarterly board slides and executive Q&A notes",
        now: "Maintains automated executive-briefing templates",
        explanation:
          "Executives want clear drivers and traceable numbers. Keeping calculations in formulas while using a model for first-pass narrative keeps speed high and errors low.",
      },
    ],
    gaps: [
      {
        gap: "Your past models contain private company numbers you cannot show outside work.",
        closeWith: "Rebuild one close or variance workflow on public filings or a clean synthetic dataset.",
      },
      {
        gap: "You have not written automated verification checks for model-generated financial prose.",
        closeWith: "Add a reconciliation checklist that verifies every figure in the draft matches a source cell.",
      },
      {
        gap: "Hiring managers cannot inspect how you separate deterministic math from AI drafting.",
        closeWith: "Publish a build log showing the raw table, the prompt rules, the audit check and what broke.",
      },
    ],
    firstProject: {
      title: "Build a synthetic monthly variance commentary checker",
      steps: [
        "Create a clean synthetic two-month department budget table with twelve realistic expense lines.",
        "Calculate every variance in spreadsheet formulas so no language model ever performs arithmetic.",
        "Write a structured prompt that turns the formula output into a short executive summary citing row numbers.",
        "Add a written verification rubric that flags any invented driver, rounded mismatch or missing caveat.",
        "Run the workflow on two messy edge cases and document every error the rubric caught.",
        "Publish the table template, prompt rules and audit log as a one-page walkthrough.",
      ],
    },
    watchOuts: [
      "Finance leaders distrust any workflow that lets a language model invent or sum numbers. Always keep arithmetic in formulas, code or ledgers.",
      "Never upload real employer books or customer invoices into public demos. Use public filings or synthetic data for anything you share.",
      "Much of this role is documentation and exception handling rather than flashy demos. Expect to spend time on audit trails.",
    ],
  },
  {
    slug: "account-executive-to-sales-engineer",
    publishAt: "2026-12-07",
    fromTitle: "Account Executive",
    fromField: "Sales",
    toTitleId: "solutions-engineer",
    intro:
      "Buyers tune out generic cold outreach, yet enterprise teams still struggle to picture how an AI workflow fits their real day-to-day operations. An account executive who knows how to run discovery, uncover operational pain and map value already holds the hardest part of sales engineering.",
    translations: [
      {
        before: "Ran discovery calls to uncover workflow bottlenecks and buying criteria",
        now: "Scopes buyer workflows for AI proof-of-concept builds",
        explanation:
          "Technical demos fail when they solve the wrong problem. Your discovery habit of finding the real bottleneck and decision owner is the exact input a working prototype needs.",
      },
      {
        before: "Researched prospect accounts from filings, job posts and news before outreach",
        now: "Builds repeatable pre-call account-research workflows",
        explanation:
          "Good account research follows a repeatable checklist of buyer signals. Automating the gathering step gives every call a sharper point of view in minutes.",
      },
      {
        before: "Turned call notes into follow-up emails and mutual action plans",
        now: "Automates discovery synthesis and qualification hygiene",
        explanation:
          "Structured recaps keep deals moving between champions and stakeholders. Designing a reliable transcript-to-plan workflow shows operational discipline buyers notice.",
      },
      {
        before: "Handled security, adoption and rollout objections across buying committees",
        now: "Designs guardrails and pilot evaluation criteria with buyers",
        explanation:
          "AI deals stall on trust and risk questions. Turning buyer objections into concrete pilot pass-fail checks is core sales engineering work.",
      },
    ],
    gaps: [
      {
        gap: "You have demoed finished slides but have not assembled a working prototype yourself.",
        closeWith: "Build one end-to-end buyer workflow prototype using realistic public data and test it live.",
      },
      {
        gap: "Your past win stories live inside a private CRM nobody outside your team can verify.",
        closeWith: "Publish a sanitized discovery-to-prototype walkthrough showing the problem, workflow and review checks.",
      },
      {
        gap: "You have not documented failure modes or handoff limits for an AI workflow.",
        closeWith: "Include a short risk and guardrail section explaining where human sign-off stays required.",
      },
    ],
    firstProject: {
      title: "Build a pre-call account dossier and discovery prototype",
      steps: [
        "Pick a public company and list the five signals you always checked before an enterprise call.",
        "Build a workflow that takes public text inputs and drafts a one-page account brief with source citations.",
        "Add a second step that converts a mock discovery transcript into a buyer-ready mutual action plan.",
        "Define three failure cases, such as unsupported claims or vague next steps, and test the workflow against them.",
        "Write a concise build log showing the brief, the action plan and what you revised after testing.",
      ],
    },
    watchOuts: [
      "Sales engineering postings vary widely in coding depth. Some expect scripting and API work while others center on workflow prototyping and buyer discovery.",
      "Avoid showcasing generic cold-email generators. Hiring managers look for buyer preparation, qualification accuracy and tailored proof-of-concept judgment.",
      "Do not publish real prospect transcripts or customer names. Use public companies and synthetic call notes.",
    ],
  },
  {
    slug: "project-manager-to-ai-specialist",
    publishAt: "2026-12-07",
    fromTitle: "Project Manager",
    fromField: "Operations",
    toTitleId: "ai-specialist",
    intro:
      "Project managers already spend their weeks turning scattered updates, unclear handoffs and shifting priorities into repeatable delivery systems. Moving repeatable coordination onto AI workflows requires the same clarity about owners, inputs, review gates and edge cases.",
    translations: [
      {
        before: "Tracked cross-team risks, assumptions, issues and dependencies across meetings",
        now: "Builds automated risk-and-dependency triage workflows",
        explanation:
          "A dependency log only works when definitions are crisp. Writing extraction rules that pull owners, blockers and dates from raw notes turns manual chasing into a steady workflow.",
      },
      {
        before: "Compiled weekly executive status digests from tickets and standup notes",
        now: "Automates audience-specific status reporting with review gates",
        explanation:
          "You already know what an executive needs to read versus what belongs in a team thread. Encoding that structure into a workflow keeps reporting clear without manual rewriting.",
      },
      {
        before: "Documented team handoffs, intake forms and standard operating procedures",
        now: "Designs AI-assisted operational runbooks with human checkpoints",
        explanation:
          "Every reliable automation starts as a clear procedure. Your experience spotting ambiguous handoffs prevents workflows from breaking silently.",
      },
      {
        before: "Ran retrospectives and translated recurring friction into process changes",
        now: "Audits workflow reliability and iterates on failure patterns",
        explanation:
          "Keeping an automated process healthy requires tracking where outputs miss the mark and tightening rules step by step.",
      },
    ],
    gaps: [
      {
        gap: "You have managed people running a process, not an automated workflow running on a schedule.",
        closeWith: "Automate one recurring status or intake workflow and log its outputs across several test runs.",
      },
      {
        gap: "Your process docs live in internal workspaces hiring teams cannot inspect.",
        closeWith: "Publish a sanitized workflow diagram, sample input notes and resulting risk log in public.",
      },
      {
        gap: "You have not measured where an automated summary drops critical context.",
        closeWith: "Create a short pass-fail checklist comparing raw notes against the generated digest.",
      },
    ],
    firstProject: {
      title: "Automate a weekly risk log and executive status digest",
      steps: [
        "Write three short synthetic team standup notes containing buried scope changes and unowned blockers.",
        "Build a workflow that extracts a structured risk-and-dependency table with explicit owner and status fields.",
        "Add a second step that drafts a concise five-line leadership summary calling out unknowns separately.",
        "Insert a human sign-off checklist verifying that no blocker was dropped or softened.",
        "Run the workflow on messy inputs, log every omission you found and refine the prompt rules.",
        "Publish the sample notes, final digest and lessons learned as a public build log.",
      ],
    },
    watchOuts: [
      "Operations teams care about reliability more than novelty. A simple workflow with clear error handling beats a fragile chain of ten tools.",
      "Some AI Specialist postings actually want a full-time software engineer. Check the daily tools and coding expectations early.",
      "Do not treat an internal test run as a company-wide rollout. Be plain about the scope you tested.",
    ],
  },
  {
    slug: "hr-business-partner-to-ai-enablement-manager",
    publishAt: "2026-12-07",
    fromTitle: "HR Business Partner",
    fromField: "Human Resources",
    toTitleId: "ai-enablement-manager",
    intro:
      "Most companies buy AI tools and then watch adoption stall because teams lack safe playbooks, role-specific training and clear boundaries. HR business partners already know how to coach managers, roll out change across departments and balance speed with fairness and compliance.",
    translations: [
      {
        before: "Coached department managers through reorganizations and new ways of working",
        now: "Leads practical AI adoption and change-management programs",
        explanation:
          "Tool rollouts fail when training ignores daily work. Your habit of translating company goals into manager playbooks and office hours is the core of enablement.",
      },
      {
        before: "Turned messy hiring-manager requests into structured role scorecards and rubrics",
        now: "Builds human-in-the-loop workflow templates for non-technical teams",
        explanation:
          "Clear rubrics make both people decisions and AI prompts sharper. Packaging repeatable templates with explicit human review raises quality across teams.",
      },
      {
        before: "Wrote workplace policies and reviewed processes for compliance and fairness",
        now: "Defines safe-use guidelines, privacy rules and review gates",
        explanation:
          "Enablement stalls when employees are afraid of breaking rules. Writing concrete do-and-do-not examples with clear data boundaries gives teams confidence to practice safely.",
      },
      {
        before: "Synthesized employee survey themes and onboarding feedback into action plans",
        now: "Measures workflow adoption and curates internal proof libraries",
        explanation:
          "Spotting where teams get stuck and sharing working internal examples turns scattered experiments into durable habits.",
      },
    ],
    gaps: [
      {
        gap: "You have supported change programs but have not built and documented hands-on AI workflows yourself.",
        closeWith: "Build three safe, de-identified People workflows and publish how each review gate works.",
      },
      {
        gap: "Your past training materials and policies are internal documents nobody can inspect.",
        closeWith: "Publish a public role-enablement playbook with sample exercises and privacy guardrails.",
      },
      {
        gap: "You have not shown how you test an AI workflow for bias or privacy leaks.",
        closeWith: "Write a short red-team checklist testing de-identification and human sign-off rules.",
      },
    ],
    firstProject: {
      title: "Publish a safe role-intake and onboarding enablement kit",
      steps: [
        "Draft synthetic hiring-manager intake notes for one realistic role with zero personal candidate data.",
        "Build a structured workflow that turns those notes into a competency rubric and interview scorecard.",
        "Add a second template that generates a thirty-day onboarding plan grounded in role expectations.",
        "Write an explicit safe-use guardrail section stating why hiring decisions stay strictly human-led.",
        "Test the templates on a second role, note where outputs felt generic and tighten the rubric.",
        "Publish the full kit, guardrails and revision notes on your public proof site.",
      ],
    },
    watchOuts: [
      "Never build or showcase automated candidate-rejection workflows. Responsible HR teams keep hiring decisions human-led and focus AI on structure, preparation and onboarding.",
      "Enablement roles disappear fast if they look like slide decks instead of working habits. Show concrete workflows teams can actually run.",
      "Expect to partner closely with legal and security teams; clear privacy boundaries are part of the craft.",
    ],
  },
];

/**
 * Other stations on each destination's line, drawn on the route map and listed
 * under it. Hand-picked per route; every id is a live family on the same line
 * as `toTitleId` (the creative line has only two families, so one stop there).
 */
const NEARBY_STOPS: Readonly<Record<string, readonly string[]>> = {
  "growth-marketing-manager-to-go-to-market-engineer": ["marketing-operations-manager", "revenue-operations-manager"],
  "qa-tester-to-ai-trainer": ["qa-analyst", "ai-governance-manager"],
  "producer-to-ai-product-manager": ["product-manager", "ai-program-manager"],
  "concept-artist-to-graphic-designer": ["video-editor"],
  "recruiter-to-ai-trainer": ["qa-analyst", "ai-governance-manager"],
  "copywriter-to-content-manager": ["social-media-manager", "communications-specialist"],
  "support-lead-to-support-operations-specialist": ["technical-writer", "automation-specialist"],
  "financial-analyst-to-financial-systems-analyst": ["accountant", "automation-specialist"],
  "account-executive-to-sales-engineer": ["ai-solutions-engineer", "revenue-operations-manager"],
  "project-manager-to-ai-specialist": ["automation-specialist", "operations-analyst"],
  "hr-business-partner-to-ai-enablement-manager": ["hr-generalist", "ai-specialist"],
};

/**
 * Slugs retired on 2026-12-10, when the destinations moved to real posted
 * titles. Each one redirects permanently (next.config.ts keeps a copy, so the
 * config does not import app code; a unit test checks the two match).
 *
 * Renamed routes go to their new slug. The five dropped routes ended at coined
 * titles that are not in the catalog (each old id is retired), so none could
 * be restored. Each goes to the published route that ends at the job its old
 * id now resolves to in the catalog, or to /remapped when no route does.
 */
export const REMAPPED_REDIRECTS: ReadonlyArray<{ from: string; to: string }> = [
  { from: "qa-tester-to-model-evaluator", to: "/remapped/qa-tester-to-ai-trainer" },
  { from: "concept-artist-to-ai-art-director", to: "/remapped/concept-artist-to-graphic-designer" },
  { from: "copywriter-to-ai-content-strategist", to: "/remapped/copywriter-to-content-manager" },
  { from: "support-lead-to-ai-support-operations-lead", to: "/remapped/support-lead-to-support-operations-specialist" },
  { from: "financial-analyst-to-finance-automation-analyst", to: "/remapped/financial-analyst-to-financial-systems-analyst" },
  { from: "account-executive-to-ai-sales-engineer", to: "/remapped/account-executive-to-sales-engineer" },
  { from: "project-manager-to-ai-operations-lead", to: "/remapped/project-manager-to-ai-specialist" },
  { from: "hr-business-partner-to-ai-enablement-lead", to: "/remapped/hr-business-partner-to-ai-enablement-manager" },
  // Renamed 2026-12-11: the old title now matches the catalog's listed background.
  { from: "marketing-manager-to-go-to-market-engineer", to: "/remapped/growth-marketing-manager-to-go-to-market-engineer" },
  // Dropped routes (coined destinations, retired ids).
  // AI Environment Designer -> AI Trainer: the games QA route ends at AI Trainer.
  { from: "game-designer-to-ai-environment-designer", to: "/remapped/qa-tester-to-ai-trainer" },
  // AI Community Lead -> AI Enablement Manager: the HR business partner route ends there.
  { from: "community-manager-to-ai-community-lead", to: "/remapped/hr-business-partner-to-ai-enablement-manager" },
  // Generative Brand Designer -> Graphic Designer.
  { from: "brand-designer-to-generative-brand-designer", to: "/remapped/concept-artist-to-graphic-designer" },
  // Legal AI Operations Specialist -> Paralegal: no route ends at Paralegal.
  { from: "paralegal-to-legal-ai-operations-specialist", to: "/remapped" },
  // Agent Operations Lead -> AI Specialist: the project manager route ends there.
  { from: "product-manager-to-agent-operations-lead", to: "/remapped/project-manager-to-ai-specialist" },
];

/** Milliseconds at which a route goes public (00:00 UTC on its publish date). */
export function remappedRoutePublishTime(route: Pick<RemappedRoute, "publishAt">): number {
  return Date.parse(`${route.publishAt.slice(0, 10)}T00:00:00Z`);
}

export function isRemappedRoutePublished(route: Pick<RemappedRoute, "publishAt">, now: Date = new Date()): boolean {
  const publishTime = remappedRoutePublishTime(route);
  return Number.isFinite(publishTime) && publishTime <= now.getTime();
}

/** Routes whose publishAt is on or before `now`, newest first. */
export function listRemappedRoutes(now: Date = new Date()): RemappedRoute[] {
  return REMAPPED_ROUTES.filter((route) => isRemappedRoutePublished(route, now)).sort(
    (a, b) => remappedRoutePublishTime(b) - remappedRoutePublishTime(a),
  );
}

export function getRemappedRoute(slug: string, now: Date = new Date()): RemappedRoute | null {
  const route = REMAPPED_ROUTES.find((entry) => entry.slug === slug);
  if (!route || !isRemappedRoutePublished(route, now)) return null;
  return route;
}

/**
 * False only for a link to a /remapped/{slug} route page that is not live yet
 * (scheduled or unknown), so content can show the title without linking to a
 * 404. Every other href is left alone.
 */
export function isLinkableRemappedHref(href: string, now: Date = new Date()): boolean {
  const match = /^\/remapped\/([a-z0-9-]+)\/?(?:[?#].*)?$/.exec(href);
  if (!match) return true;
  return getRemappedRoute(match[1], now) !== null;
}

/** Catalog entry for a route's destination title. Throws if the catalog is missing it (tests guard this). */
export function getRemappedDestination(route: RemappedRoute): CareerMapTitle {
  const title = getCareerMapTitle(route.toTitleId);
  // Retired ids resolve for old maps, but a route must name a live family directly.
  if (!title || title.retired) throw new Error(`REMAPPED_UNKNOWN_TITLE:${route.toTitleId}`);
  return title;
}

/**
 * The destination as employers post it: posted title, dated posting count,
 * reach and barrier, from the career catalog. Read counts only after
 * `await ensureLiveTitleCounts()` on the server page.
 */
export function getRemappedDestinationRole(route: RemappedRoute): CareerMapRoleDescription {
  const role = describeCareerMapRole({ titleId: route.toTitleId });
  if (!role) throw new Error(`REMAPPED_UNKNOWN_TITLE:${route.toTitleId}`);
  return role;
}

/** Other catalog titles on the destination's line, for the route map. */
export function getRemappedNearbyStops(route: RemappedRoute): CareerMapTitle[] {
  const destination = getRemappedDestination(route);
  return (NEARBY_STOPS[route.slug] ?? [])
    .map((id) => getCareerMapTitle(id))
    .filter((title): title is CareerMapTitle => title !== null && title.line === destination.line && title.id !== destination.id);
}

/** Other published routes to read next: same destination line first, then newest. */
export function getRelatedRemappedRoutes(route: RemappedRoute, now: Date = new Date(), limit = 3): RemappedRoute[] {
  const line = getCareerMapTitle(route.toTitleId)?.line;
  const others = listRemappedRoutes(now).filter((entry) => entry.slug !== route.slug);
  const sameLine = others.filter((entry) => getCareerMapTitle(entry.toTitleId)?.line === line);
  const rest = others.filter((entry) => !sameLine.includes(entry));
  return [...sameLine, ...rest].slice(0, limit);
}

/** "November 23, 2026" for a route's publish date. */
export function formatRemappedDate(publishAt: string): string {
  return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${publishAt.slice(0, 10)}T12:00:00Z`),
  );
}

/** One-line description used in metadata and JSON-LD. */
export function describeRemappedRoute(route: RemappedRoute): string {
  const destination = getRemappedDestinationRole(route);
  return `${route.fromTitle} to ${destination.postedTitle}: the skills that carry over, the gaps to close, and a first project you can finish in a week.`;
}
