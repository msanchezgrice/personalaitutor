import type { CurriculumTrackContent } from "../curriculum-types";

/**
 * Level 2 workflow modules and Level 3 capstones for the product management,
 * marketing and SEO, and sales and RevOps tracks.
 */
export const TRACKS_A: CurriculumTrackContent[] = [
  {
    careerPathId: "product-management",
    coreSkillDomain: "AI-assisted product discovery, prototyping and evaluation",
    tools: ["ChatGPT or Claude", "Figma", "Cursor or v0", "Notion"],
    workflow: [
      {
        id: "pm-synthetic-user-research",
        title: "Synthetic User Research",
        summary:
          "Use AI-simulated personas to sharpen your research questions and hypotheses, then plan a real-user check for the riskiest one.",
        minutes: 45,
        skills: [
          "Writing an ideal customer profile",
          "Running synthetic persona interviews",
          "Separating hypotheses from evidence",
          "Planning real-user validation",
        ],
        lesson: {
          idea: [
            "Synthetic user research means asking an AI model to role-play people in your target market so you can rehearse interviews and surface possible needs quickly. It is useful because it is cheap and immediate: in half an hour you can stress-test an interview script, spot questions you forgot and list hypotheses worth checking.",
            "The catch is that a model has never used your product or lived your users' constraints. It produces plausible answers stitched from patterns in its training data, so it tends to sound reasonable, agree with your framing and miss the odd details real people reveal. Treat every synthetic answer as a hypothesis, never as evidence.",
            "The honest workflow has two halves. First, use personas to widen your thinking: vary seniority, industry and context, and ask for skepticism and workarounds. Then rank the hypotheses by risk and design a small real-user check (a few interviews, one survey question or a search of support tickets) that could prove the riskiest one wrong.",
          ],
          terms: [
            { term: "Ideal customer profile (ICP)", meaning: "A short description of the people most likely to need your product: role, context, jobs, pains and the trigger that makes them look for help." },
            { term: "Synthetic persona", meaning: "An AI model prompted to answer as a specific type of user, useful for rehearsal and hypotheses but not a source of evidence." },
            { term: "Hypothesis", meaning: "A belief about users stated so that a real-world check could prove it wrong." },
            { term: "Leading question", meaning: "A question that hints at the answer you want, which produces agreeable but unreliable responses." },
          ],
          example:
            "Example: Priya, a PM at the fictional invoicing startup Ledgerly, ran five synthetic interviews with finance managers. The personas all complained about chasing late payments, so she wrote that down as a hypothesis, not a finding. Three real calls later, two managers said late payments were manageable and the real pain was reconciling partial payments, which changed her roadmap question.",
          mistakes: [
            "Quoting synthetic persona answers in a deck as if they were user evidence misleads your team; label them as hypotheses and pair each with a real-user check.",
            "Running every persona in the same chat lets earlier answers bleed into later ones; open a fresh chat per persona and vary one trait at a time.",
            "Asking leading questions such as whether they would love your tool gets agreeable answers; ask about past behavior and current workarounds instead.",
          ],
        },
        playbook: {
          why: "Synthetic interviews let you rehearse research and generate sharper hypotheses in one session, and the validation plan keeps you honest about what only real users can confirm.",
          expectedOutput:
            "A research brief for one real product question: your ICP, five synthetic interviews labelled as hypotheses, a ranked hypothesis table and a real-user validation plan.",
          proofChecklist: [
            "Paste your ICP and the interview script you used.",
            "Paste the five synthetic interview transcripts (or summaries with key quotes).",
            "Paste the ranked hypothesis table and your real-user validation plan.",
          ],
          steps: [
            'Define your ICP and question (7 min). Pick a real product question from your work, or a public product you know well. Paste this prompt into your AI chat tool: "Act as my product research partner. My product is [one line] and my open question is [one line]. Draft an ideal customer profile: role, company size or context, top 3 jobs to be done, top 3 pains and the trigger that makes them look for a solution. Ask me up to 3 clarifying questions before you answer." Paste the final ICP into your evidence notes.',
            'Write a non-leading interview script (6 min). Prompt: "Using this ICP: [paste ICP], write an 8-question interview script about their current workflow, recent examples, workarounds and what they have already tried. Ask about past behavior, not opinions about my idea. Flag any question that leads the answer." Fix the flagged questions and save the script.',
            'Run 5 synthetic interviews (12 min). Open a fresh chat for each persona and paste: "You are a [role from my ICP] at a [context]. Stay in character with realistic constraints, limited time and skepticism. If you would not care about something, say so. I will interview you about [topic]." Ask your 8 questions, vary one trait per persona (seniority, industry, team size, comfort with technology) and copy each transcript into your evidence notes.',
            'Turn answers into ranked hypotheses (8 min). Prompt: "Here are 5 synthetic interview transcripts: [paste]. These are simulated, so treat every pattern as a hypothesis, not a finding. List the top 5 hypotheses with: the hypothesis in one sentence, supporting quotes, contradictions between personas, how risky it is if wrong (high, medium or low) and what real evidence would confirm or kill it." Paste the table as evidence.',
            'Plan the real-user check (6 min). Pick the riskiest hypothesis. Prompt: "Design the smallest real-world test of this hypothesis: [paste]. Options include 3-5 short calls with real users, one survey question, or a search of support tickets and sales notes. Give me who to ask, the exact questions or search terms, and the result that would prove me wrong." Paste the plan. If you can, run one real conversation this week and add what you learned.',
            "Generate your research brief (6 min). Ask the tutor to generate the research brief from your pasted ICP, transcripts, hypothesis table and validation plan. Check that every synthetic insight is labelled as a hypothesis and nothing is presented as user evidence, then attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "notion"],
        },
      },
      {
        id: "pm-ai-prototyping",
        title: "AI Prototyping",
        summary:
          "Turn a product idea into a clickable prototype with an AI building tool and test it with three people in one session.",
        minutes: 45,
        skills: [
          "Writing a flow spec for an AI builder",
          "Prompting a working prototype",
          "Running quick usability tests",
          "Iterating from test findings",
        ],
        legacyTitles: ["AI Wireframing"],
        lesson: {
          idea: [
            "AI prototyping tools turn a written description into working screens. Tools such as v0, Cursor, the AI features in Figma or artifacts in Claude can produce a clickable flow from a prompt, so a PM can show an idea instead of describing it. A prototype gets sharper reactions than a document, because people respond to what they can see and click.",
            "The quality of the prototype depends on the spec you give the tool. Describe one flow, the user, the goal of each screen, the primary action, and the empty and error states. Build in small rounds: get the skeleton working, then change one thing per prompt rather than asking for everything at once.",
            "A prototype is a question, not a product. Its job is to find out whether people understand the flow and can finish the task. Short tests with a few people who resemble your users usually reveal the biggest points of confusion, and you should write down what they did, not only what they said.",
          ],
          terms: [
            { term: "Clickable prototype", meaning: "A set of linked screens that people can click through to try a flow before it is built for real." },
            { term: "Flow spec", meaning: "A screen-by-screen description of a flow: goal, key elements, primary action, and empty and error states." },
            { term: "Happy path", meaning: "The route through a flow when everything goes as intended." },
            { term: "Think-aloud test", meaning: "A usability test where the person does a task while saying what they are thinking, and the observer does not help." },
          ],
          example:
            "Example: Marco, a PM at the fictional gym-booking app Spotlift, described a three-screen class waitlist flow to an AI builder and had a clickable version in twenty minutes. In tests, two of three people missed the button that joined the waitlist because it looked like a label. He changed it to a full-width button and the next tester finished without help.",
          mistakes: [
            "Asking the tool for a whole app in one prompt produces a tangle you cannot steer; build one flow and change one thing per prompt.",
            "Polishing visuals before testing spends time on screens that may change; test the rough flow first.",
            "Helping testers when they get stuck hides the problem; stay quiet, note where they hesitate and ask afterwards what they expected.",
          ],
        },
        playbook: {
          why: "A working prototype lets you test an idea with people the same day, which surfaces confusion far earlier and more cheaply than a spec review.",
          expectedOutput:
            "A prototype report for one real flow: the spec, a link or screenshots of the clickable prototype, an iteration log and findings from three tests.",
          proofChecklist: [
            "Paste the flow spec you gave the AI building tool.",
            "Attach the prototype link or screenshots of each screen.",
            "Paste your notes from the three tests and the changes you made.",
          ],
          steps: [
            'Spec one real flow (8 min). Pick one flow from your product or an idea you are working on. Paste this prompt into your AI chat tool: "Act as a senior product designer. I want to prototype this flow: [user, problem and happy path in 2-3 sentences]. Write a screen-by-screen spec: the goal of each screen, key elements top to bottom, the primary action, and empty and error states. Keep it to 3-5 screens. Ask me up to 3 clarifying questions first." Paste the final spec into your evidence notes.',
            'Generate the first prototype (12 min). Open an AI building tool (v0, Cursor, Figma\'s AI features or a Claude artifact). Use made-up sample data, not real customer data, and check your company policy before pasting internal designs. Prompt: "Build a clickable prototype of this flow as a single web page: [paste spec]. Use simple, neutral styling. Every primary action must move to the next screen. Include one empty state and one error state." Save the link or screenshots as evidence.',
            'Iterate in small rounds (7 min). Click through the whole flow yourself. For each problem, send one focused prompt such as: "On the [screen name] screen, change [one thing] because [reason]. Do not change anything else." Make 2-3 changes and paste each prompt and its result into your evidence notes.',
            'Test with 3 people (12 min). Find three people who resemble your users (colleagues outside your team are fine if users are not available). Give each the same task: "Imagine you want to [goal]. Show me how you would do it, and say what you are thinking as you go." Do not help. For each person note where they hesitated, what they clicked by mistake, whether they finished and one quote. Paste your notes.',
            "Generate your prototype report (6 min). Ask the tutor to generate a prototype report from your pasted spec, prototype link or screenshots, iteration log and test notes: what you built, what testers did, the top 3 issues ranked by severity and the change you would make next. Attach it as your final artifact.",
          ],
          tools: ["claude", "cursor", "figma"],
        },
      },
      {
        id: "pm-spec-an-ai-feature",
        title: "Spec an AI Feature",
        summary:
          "Write a PRD for an AI feature that defines the user problem, model behavior, failure modes, eval criteria, guardrails and launch metrics.",
        minutes: 45,
        skills: [
          "Specifying model behavior with examples",
          "Mapping failure modes and guardrails",
          "Writing eval criteria",
          "Defining launch metrics",
        ],
        legacyTitles: ["PRD Generation"],
        lesson: {
          idea: [
            "An AI feature needs everything a normal PRD has, plus a description of how the model should behave. Ordinary software does the same thing every time; a model can give a different, sometimes wrong, answer to the same input. So the spec has to say what good output looks like, what bad output looks like and what the product does when the model gets it wrong.",
            "Start from the user problem, then write the model behavior as concrete examples: inputs, the ideal output and outputs that are not acceptable. From those examples, list failure modes (wrong facts, unsafe content, refusing valid requests, leaking private data, slow or costly responses) and the guardrail for each, such as a confidence threshold, a human review step or a fallback message.",
            "Eval criteria turn the behavior into something you can test before launch: a set of test cases, each with a pass rule. Launch metrics say how you will know the feature works in real use. Define each metric and how it is measured, and leave targets to be set from a baseline, because invented target numbers give false confidence.",
          ],
          terms: [
            { term: "Model behavior spec", meaning: "The part of a PRD that shows, with example inputs and outputs, what the model should and should not produce." },
            { term: "Failure mode", meaning: "A specific way the AI feature can go wrong, such as inventing a fact or exposing private data." },
            { term: "Guardrail", meaning: "A product or model control that limits the harm of a failure, such as human review, a citation requirement or a fallback message." },
            { term: "Eval criteria", meaning: "Test cases with pass rules that decide whether the model's behavior is good enough to ship." },
            { term: "Launch metric", meaning: "A defined measure of real-world use, with how it is collected and the decision it informs." },
          ],
          example:
            "Example: Dana, a PM at the fictional HR software company Roster, specced an AI feature that drafts replies to employee leave questions. The spec listed failure modes such as quoting the wrong leave policy and promising approvals, and added a guardrail that every draft cites the policy section it used and goes to a person before sending. The eval set used anonymized real questions, each with a pass rule.",
          mistakes: [
            "Writing model behavior as adjectives such as helpful and accurate gives engineers nothing to test; write input and output examples with pass and fail rules.",
            "Inventing launch targets before you have a baseline sets the team up to argue about numbers; define the metric and how it is measured, then set targets from real data.",
            "Listing failure modes without a product response leaves users stuck when the model is wrong; pair each failure mode with a guardrail or fallback.",
          ],
        },
        playbook: {
          why: "AI features fail in ways ordinary features do not, and a spec that defines behavior, failure modes and evals is what lets a team build, test and ship one responsibly.",
          expectedOutput:
            "A red-teamed PRD for one real AI feature: problem, users, model behavior examples, failure modes with guardrails, eval criteria, launch metrics and open risks.",
          proofChecklist: [
            "Paste the context brief and the model behavior examples.",
            "Paste the failure mode table and the eval plan with test cases and launch metrics.",
            "Paste the red-team gap list and how you resolved or rejected each gap.",
          ],
          steps: [
            'Build the context brief (7 min). Pick a real AI feature idea from your product, or one for a public product you use. Paste this prompt: "Interview me one question at a time to build a context brief for an AI feature. Cover: the user problem, who has it, evidence it matters, what the model will receive as input, what it should produce, and constraints (data, cost, speed, policy). Stop after 6 questions and output the brief." Paste the brief into your evidence notes.',
            'Specify model behavior with examples (9 min). Prompt: "From this brief: [paste], write the model behavior section of a PRD. Give 5 example inputs and, for each, the ideal output, an acceptable output and an unacceptable output with the reason. Then write 5 rules the model must follow." Check the examples against what real users would send, edit them and paste the result.',
            'Map failure modes and guardrails (9 min). Prompt: "List the ways this AI feature could fail: [paste behavior section]. Cover wrong or made-up facts, harmful or biased output, refusing valid requests, exposing private data, prompt injection, and slow or costly responses. For each: how likely, how bad, how we would detect it, and the guardrail or fallback (human review, confidence threshold, citation requirement, fallback message)." Paste the table as evidence.',
            'Write eval criteria and launch metrics (10 min). Prompt: "Turn this into an evaluation plan: [paste behavior section and failure table]. Write 10 test cases (input, expected behavior, pass rule), including at least 3 edge cases and 2 misuse cases. Then define launch metrics: for each, what it measures, how it is collected and the decision it informs. Do not invent target numbers; write TARGET: set from baseline." Paste the plan.',
            'Red-team the spec (5 min). In a fresh chat: "You are a skeptical engineering lead and a trust and safety reviewer. Here is a PRD for an AI feature: [paste all sections]. List the 8 most important gaps, unclear requirements or missing guardrails, ranked by risk." Resolve or reject each gap with a reason and paste your notes.',
            "Generate your AI feature PRD (5 min). Ask the tutor to generate the final PRD from your pasted brief, behavior examples, failure table, eval plan and red-team notes: problem, users, model behavior, failure modes and guardrails, eval criteria, launch metrics and open risks. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "notion"],
        },
      },
      {
        id: "pm-feedback-synthesis",
        title: "Feedback Synthesis",
        summary:
          "Cluster real user feedback into themes with quotes, check the AI's counts by hand and turn the result into a prioritized list.",
        minutes: 45,
        skills: [
          "Preparing and anonymizing feedback data",
          "Clustering feedback into themes",
          "Verifying AI counts on a sample",
          "Prioritizing from evidence",
        ],
        legacyTitles: ["Sentiment Analysis"],
        lesson: {
          idea: [
            "Feedback synthesis means turning a pile of reviews, tickets, survey answers and call notes into a short list of themes a team can act on. AI is good at the first pass: it can read hundreds of comments, propose themes and pull quotes much faster than a person. Its weak spots are counting accurately, merging themes that should stay separate and quietly rewording or inventing quotes.",
            "The reliable method is to number every piece of feedback, ask the model to tag each line with a theme and sentiment, and require every quote to cite its line number. Then check a random sample by hand: re-read 10 or more lines, see whether you agree with the tags and recount one theme yourself. If your numbers differ from the AI's, fix the theme definitions and run it again.",
            "Themes become priorities when you combine how often something appears, how much it hurts and who it affects. A theme raised by a few important customers can matter more than a common minor annoyance. Write the priority reasoning down so others can see it and disagree with it.",
          ],
          terms: [
            { term: "Theme", meaning: "A recurring topic in feedback, defined clearly enough that two people would tag the same line the same way." },
            { term: "Codebook", meaning: "The list of themes with a definition and an example of what does and does not belong in each." },
            { term: "Verbatim", meaning: "A word-for-word quote from the original feedback, cited by its line number." },
            { term: "Sample check", meaning: "Re-reading a random subset of AI-tagged lines by hand to measure how far you can trust the tagging." },
          ],
          example:
            "Example: Lena, a PM at the fictional meal-kit company Basil Box, pasted 60 numbered app reviews into an AI tool and got six themes. When she hand-checked 12 lines, she found the model had lumped delivery delays and missing items together, so she split them in the codebook. The rerun showed missing items as a separate theme with fewer mentions but much angrier comments.",
          mistakes: [
            "Trusting AI counts without a hand check can put the wrong theme on top; sample at least 10 tagged lines and recount one theme yourself.",
            "Pasting raw tickets with names, emails or order numbers exposes customer data; remove personal details and check your company's AI policy first.",
            "Accepting quotes without line numbers lets reworded or invented quotes into the memo; require a line number for every quote and spot-check them.",
          ],
        },
        playbook: {
          why: "Teams act on feedback only when the themes are clear and trustworthy, and a hand-checked synthesis gives you a read on users that holds up when someone asks how you know.",
          expectedOutput:
            "A one-page feedback synthesis memo built from 30-60 real, anonymized feedback items: a codebook, verified theme counts, cited quotes and the top 3 priorities.",
          proofChecklist: [
            "Paste the numbered, anonymized feedback list you analysed.",
            "Paste the codebook and tagged table, plus your hand-check results.",
            "Paste the verified counts, cited quotes and your top 3 priorities.",
          ],
          steps: [
            "Collect and anonymize 30-60 real feedback items (8 min). Pull from support tickets, app store reviews, survey answers or sales notes (public app reviews of a product you know work if you lack access). Remove names, emails, phone numbers, order numbers and anything else that identifies a person, and check your company AI policy. Number each line and paste the list into your evidence notes.",
            'Build a codebook and tag every line (10 min). Prompt: "Read these numbered feedback items: [paste]. Propose up to 7 themes, each with a one-sentence definition and what does not belong in it. Then tag every line: number, theme, sentiment (positive, neutral or negative), severity 1-3 and whether it is quote-worthy. Put lines that fit no theme in an Other bucket." Paste the codebook and tagged table.',
            'Verify by hand (9 min). Pick 10 random line numbers and check each tag yourself, then recount one theme manually and compare it with the AI count. Prompt: "My hand check found these disagreements: [paste]. Tighten the theme definitions to fix them and re-tag only the affected lines." Paste your check results (how many tags you agreed with, your recount against the AI count) and the fixes.',
            'Quantify and pull quotes (8 min). Prompt: "From the corrected tagged table: [paste], output counts by theme and sentiment, the top themes ranked by frequency times severity, and 2 verbatim quotes per top theme with their line numbers. Quote exactly; do not reword." Spot-check three quotes against the original lines and paste the summary.',
            'Prioritize (5 min). Prompt: "Using this summary: [paste] and this context about our users and goals: [one or two lines], rank the top 3 themes to act on. For each: the evidence, who is affected, one recommended action and what we still do not know." Edit the ranking where you disagree and note why.',
            "Generate your feedback synthesis memo (5 min). Ask the tutor to generate a one-page memo from your pasted codebook, verified counts, quotes and priorities. Every quote must cite its line number and the memo must say how you checked the counts. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "notion"],
        },
      },
    ],
    capstone: {
      id: "pm-capstone",
      title: "Ship an AI Feature Prototype",
      summary:
        "Chain research, spec, prototype and evaluation into one working AI feature prototype, tested on 5 cases and described in a one-page launch brief.",
      minutes: 55,
      skills: [
        "Taking a feature from evidence to prototype",
        "Building a prototype that calls a model",
        "Testing AI behavior on cases",
        "Writing a launch brief",
      ],
      lesson: {
        idea: [
          "An AI product manager carries a feature from a user problem to something that works and can be judged. This capstone chains the four workflow modules: research and feedback pick the problem, a spec defines the behavior, an AI building tool makes a working prototype that calls a model, and test cases decide whether it is good enough.",
          "The prototype must run on real inputs. That can be a Claude artifact, a v0 or Cursor app that sends the user's input to a model with your system prompt, or a custom GPT or Claude Project set up with your instructions. What matters is that someone else can try it and that its behavior matches the spec you wrote.",
          "Five test cases are a minimum, not a full eval: a typical case, two edge cases, a case the model should refuse or hand off, and a misuse attempt. Record pass or fail against the rules in your spec. The launch brief then states what works, what failed, the guardrails and the metrics you would watch, so a team can decide the next step.",
        ],
        terms: [
          { term: "Working prototype", meaning: "A rough but real version of the feature that runs on actual inputs and calls a model." },
          { term: "System prompt", meaning: "The standing instructions the model receives with every user input, where most of the feature's behavior is set." },
          { term: "Test case", meaning: "An input with the expected behavior and a pass rule, run the same way every time you change the prompt." },
          { term: "Launch brief", meaning: "A one-page summary of what the feature does, how it tested, its guardrails, metrics, risks and how to run it." },
        ],
        example:
          "Example: Sam, a PM at the fictional travel app Wayfare, prototyped an AI feature that turns a pasted booking email into a trip summary. Four of five test cases passed, but the model invented a gate number when the email had none. Sam added a rule to write Unknown for missing fields, reran the case and listed it as a launch risk in the brief.",
        mistakes: [
          "Building a mock that only fakes AI output hides how the model really behaves; make the prototype call a model with your actual system prompt.",
          "Testing only happy paths makes the feature look ready when it is not; include edge, refusal and misuse cases.",
          "Writing a launch brief that leaves out failed cases damages trust; report every failure with its fix or guardrail.",
        ],
      },
      playbook: {
        why: "Shipping a tested AI feature prototype is the core proof that you can do the AI product manager job: decide what the feature should do, make it real and judge whether it is good enough.",
        expectedOutput:
          "A working AI feature prototype with a one-page launch brief covering the problem, spec, 5 test results, guardrails, launch metrics, risks and how to run it.",
        proofChecklist: [
          "Paste the chosen problem with its evidence and the lean spec with your system prompt.",
          "Attach the prototype link or screenshots of it running on a real input.",
          "Paste the 5-case test table, including failures and the fixes you made.",
        ],
        steps: [
          'Pick the problem from evidence (7 min). Reuse your synthetic research and feedback synthesis outputs, or gather 10 real feedback items now. Prompt: "Here is my research and feedback evidence: [paste]. Propose 3 AI feature ideas that address a real, repeated problem. For each: the user, the job, why AI fits better than ordinary software, and the main risk. Recommend one." Paste the chosen idea and your reasoning.',
          'Write a lean spec (10 min). Reuse the Spec an AI Feature format. Prompt: "Write a one-page spec for this AI feature: [paste idea]. Include the user problem, model behavior as 3 input and ideal-output examples, the system prompt the model will use, 4 failure modes with guardrails, and 3 launch metrics defined without invented targets." Paste the spec and the system prompt.',
          'Build a working prototype (15 min). In a Claude artifact, v0, Cursor or a custom GPT, build a simple interface that sends the user input to a model with your system prompt and shows the result. Prompt your builder: "Build a single-page app where a user [does the task]. Send their input to the model with this system prompt: [paste]. Show the output, a loading state and an error message." Use sample or anonymized inputs, never real customer data. Save the link or screenshots as evidence.',
          "Run 5 test cases (10 min). Prepare 5 inputs: one typical, two edge cases, one that should be refused or handed to a person, and one misuse attempt (for example an input that tells the model to ignore its rules). Run each through the prototype and record the input, the output, the expected behavior, pass or fail and why. Fix the system prompt for any failure, rerun and note what changed. Paste the test table.",
          "Get one outside reaction (6 min). Ask one person who resembles the user to try the prototype with their own input. Note what they tried, whether the output helped them and one quote. Paste your notes.",
          "Generate your launch brief (7 min). Ask the tutor to generate a one-page launch brief from your pasted evidence: problem and user, what the prototype does, the test table with failures shown, guardrails, launch metrics and how to measure them, open risks, how to run and update the prototype, and the recommended next step. Attach the brief with your prototype link or screenshots as your final artifact.",
        ],
        tools: ["claude", "chatgpt", "cursor"],
      },
    },
  },
  {
    careerPathId: "marketing-seo",
    coreSkillDomain: "AI-assisted content systems, search and lifecycle marketing",
    tools: ["ChatGPT or Claude", "Google Search Console", "HubSpot", "Zapier or Make"],
    workflow: [
      {
        id: "mkt-content-briefs-voice",
        title: "AI Content Briefs and Voice Rules",
        summary:
          "Write brand voice rules and a reusable brief template, then generate and edit AI drafts against an editorial checklist.",
        minutes: 45,
        skills: [
          "Writing testable voice rules",
          "Building a content brief template",
          "Editing AI drafts against a checklist",
          "Fact-checking AI copy",
        ],
        legacyTitles: ["Copywriting Agents"],
        lesson: {
          idea: [
            "AI drafts are only as good as the instructions behind them. Without voice rules and a clear brief, a model falls back on generic, overconfident marketing copy that sounds like everyone else. Voice rules and a brief template turn your team's taste into instructions a model, a freelancer or a new hire can follow.",
            "Good voice rules are specific and testable: words to use and avoid, sentence length, how you address the reader, how you make claims, and paired examples of on-voice and off-voice lines. A good brief states the reader, the one job the piece does, the key message, proof you can actually back up, the call to action and what must not be said.",
            "The draft is the start of the work. Edit every AI draft against a checklist: does it follow the voice rules, is every claim true and sourced, does it answer the brief, and would a real reader act on it. Models confidently invent statistics, customer stories and product features, so checking facts is part of the job, not an extra.",
          ],
          terms: [
            { term: "Voice rules", meaning: "Specific, checkable instructions for how your brand writes, including banned phrases and on-voice and off-voice examples." },
            { term: "Content brief", meaning: "A one-page plan for a piece: reader, job, key message, sourced proof, call to action and what not to say." },
            { term: "Editorial checklist", meaning: "A short list of yes or no checks an editor runs on every draft before it is approved." },
            { term: "Unsupported claim", meaning: "A statement of fact, number or result in copy that has no source you can show." },
          ],
          example:
            "Example: Ama, a content lead at the fictional bike-repair chain Spoke and Chain, wrote voice rules from three of her best emails: short sentences, plain mechanic talk and no hype words. Her first AI draft of a spring tune-up email claimed a customer satisfaction figure the company had never measured. Her checklist caught it, and she replaced it with a real review quote that the customer had agreed could be shared.",
          mistakes: [
            "Voice rules made only of adjectives such as friendly and bold do not change the output; add banned words, sentence rules and paired examples.",
            "Publishing AI drafts without a fact check lets invented numbers and features reach customers; verify every claim against a source or remove it.",
            "Asking for a finished piece without a brief produces generic copy; fill in the brief first, then generate.",
          ],
        },
        playbook: {
          why: "Voice rules, briefs and an editorial checklist are what let a team use AI for drafting without losing quality or accuracy, and they are the system an AI content strategist is hired to run.",
          expectedOutput:
            "A content kit: voice rules, a reusable brief template, a 10-item editorial checklist and one edited sample piece with its change log.",
          proofChecklist: [
            "Paste your voice rules and the filled brief for a real piece.",
            "Paste both AI drafts and their scores against the editorial checklist.",
            "Paste the final edited piece with your list of changes and fact checks.",
          ],
          steps: [
            'Extract voice rules from your best work (8 min). Gather 2-3 pieces your team considers on-brand (emails, pages or posts). Paste this prompt into your AI chat tool: "Here are samples of our best content: [paste]. Write voice rules: tone in 3 words with what each means in practice, sentence length, how we address the reader, words to prefer, words and phrases to ban, how we make claims, and 3 pairs of on-voice and off-voice lines." Edit anything that does not match how your team really writes and paste the rules into your evidence notes.',
            'Build the brief template (7 min). Prompt: "Create a one-page content brief template with slots for: audience, the one job this piece does, key message, proof points (each with its source), call to action, format and length, search target if any, and a do-not-say list. Then fill it in for this real piece I need: [describe]." Check that every proof point has a real source and paste the filled brief.',
            'Generate two drafts (8 min). In a fresh chat, paste the voice rules and the filled brief, then: "Write two drafts of this piece with different angles. Follow the voice rules exactly. Use only the proof points in the brief; if you need a fact you do not have, write [NEED SOURCE] instead of inventing one." Paste both drafts.',
            'Write the editorial checklist and score the drafts (10 min). Prompt: "Turn these voice rules and this brief into a 10-item editorial checklist an editor can run in 5 minutes: [paste]. Cover voice, accuracy, fit with the brief, clarity and call to action. Then score both drafts against it, item by item." Paste the checklist and scores.',
            "Edit and verify (7 min). Pick the stronger draft and edit it yourself using the checklist. Check every fact, number and product claim against a source, and resolve or cut each [NEED SOURCE]. Paste the final version with a short list of what you changed and why.",
            "Generate your content kit (5 min). Ask the tutor to generate a content kit from your pasted evidence: voice rules, brief template, editorial checklist and the edited sample piece with its change log. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "notion"],
        },
      },
      {
        id: "mkt-programmatic-seo",
        title: "Programmatic SEO",
        summary:
          "Plan and generate template pages from a structured dataset, with a quality bar and a human review sample that keep them useful and avoid thin or duplicate content.",
        minutes: 45,
        skills: [
          "Finding a repeatable search pattern",
          "Structuring a page dataset",
          "Designing a page template and quality bar",
          "Reviewing generated pages before publishing",
        ],
        lesson: {
          idea: [
            "Programmatic SEO means publishing many pages from one template and a structured dataset, such as one page per integration, location or use case. It works when each page answers a real search with facts specific to that page. It fails when the only difference between pages is a swapped keyword.",
            "Search engines treat pages with little unique value as thin or duplicate content, and a large number of them can lower trust in a whole site. So the dataset decides everything: each row needs enough true, distinct information to justify its own page. Rows without that should be merged, held back or left out.",
            "AI helps at three points: proposing patterns, filling the template from the dataset and reviewing the output. Tell the model to use only facts in the row and to mark gaps, then have a person review a sample of pages before anything goes live. Publish in small batches and watch how they perform in Google Search Console before scaling.",
          ],
          terms: [
            { term: "Page pattern", meaning: "A repeatable query shape, such as a product for an industry or a service in a city, that one template can serve." },
            { term: "Dataset row", meaning: "The structured facts for one future page; its quality decides whether that page is worth publishing." },
            { term: "Thin content", meaning: "A page with little original, useful information, often one where only a keyword changes from page to page." },
            { term: "Quality bar", meaning: "The checks every generated page must pass before it is published." },
          ],
          example:
            "Example: Theo, a marketer at the fictional scheduling tool Slotwise, planned one page per integration. His dataset showed that 12 of the 40 integrations had only a name and a logo, so he held those back and published 28 pages with real setup steps and limits. He reviewed five pages by hand before launch and found two with copied paragraphs, which he rewrote.",
          mistakes: [
            "Publishing pages where only the keyword changes creates thin content that can hurt the whole site; require unique facts per row and hold back weak rows.",
            "Letting the model fill gaps with plausible details puts false claims on live pages; tell it to write [MISSING] and fill gaps from real sources.",
            "Launching hundreds of pages at once makes problems hard to spot; publish a small batch, review it and check Search Console before scaling.",
          ],
        },
        playbook: {
          why: "Programmatic SEO can reach many long-tail searches from one template, but only with real data and a quality bar; this session gives you both and three tested sample pages.",
          expectedOutput:
            "A programmatic SEO plan: a chosen page pattern, a graded dataset, a template with a quality bar, three reviewed sample pages and a batch rollout plan.",
          proofChecklist: [
            "Paste the chosen pattern with its example queries and the graded dataset.",
            "Paste the page template and the quality bar.",
            "Paste the three sample pages with your review scores and the rows that power them.",
          ],
          steps: [
            'Find a repeatable pattern (8 min). Paste this prompt into your AI chat tool: "I run [business, one line]. Propose 5 programmatic page patterns (such as [product] for [industry], [product] with [integration], or [service] in [city]) that my audience searches for and that I can answer with data I actually have. For each: the pattern, 10 example queries, the data each page would need and the risk of thin content. Ask me what data I have first." Pick one and paste it with its example queries. If you have Google Search Console, check whether similar queries already bring impressions.',
            'Build the dataset (9 min). List the real facts you have for the pattern (features, integrations, locations, prices, setup steps). Prompt: "Turn these facts into a dataset table for [pattern]: [paste]. One row per future page, one column per fact. Add a column that rates each row strong, weak or too thin to publish, with the reason." Paste the table, then remove or merge rows rated too thin.',
            'Design the template and quality bar (9 min). Prompt: "Design a page template for [pattern] with variable slots in {curly braces}: title tag, meta description, H1, intro, 3-5 body sections, FAQ and call to action. Mark which sections must come from unique row data. Then write a quality bar of 6-8 checks a page must pass before publishing (unique facts, no duplicate paragraphs, accurate claims, answers the query, useful without the keyword)." Paste the template and the quality bar.',
            'Generate 3 sample pages (9 min). Prompt: "Fill the template with these 3 rows: [paste rows]. Use only facts from the rows. Where data is missing, write [MISSING]. Do not invent numbers, reviews or features." Paste the pages, then replace each [MISSING] with a real fact or cut the section.',
            'Review against the quality bar (5 min). Score each sample page against your quality bar yourself. Then prompt: "Compare these 3 pages and list any sentences or sections that are near-duplicates across pages: [paste pages]." Note what you rewrote and your rule for which rows get published.',
            "Generate your programmatic SEO plan (5 min). Ask the tutor to generate the plan from your pasted pattern, dataset, template, quality bar, sample pages and review notes, including a rollout in small batches and what you will check in Search Console after each one. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "google-analytics"],
        },
      },
      {
        id: "mkt-search-answer-engines",
        title: "Search and Answer-Engine Visibility",
        summary:
          "Cluster search queries by intent, check how AI assistants answer questions in your category, and plan content that search engines and assistants can cite.",
        minutes: 45,
        skills: [
          "Clustering queries by search intent",
          "Auditing AI assistant answers",
          "Planning citable content",
          "Mapping clusters to pages",
        ],
        legacyTitles: ["AI Keyword Clustering"],
        lesson: {
          idea: [
            "People now look for answers in two places: classic search results and AI assistants such as ChatGPT, Claude, Gemini and the AI answers shown in search engines. Keyword clustering still matters for the first: you group queries by the intent behind them, then build one strong page per cluster instead of many thin ones.",
            "Answer-engine optimization (AEO) is the practice of making your content easy for AI assistants to find, understand and cite. You start by asking assistants the questions your buyers ask and recording what they say: which brands they mention, which sources they cite and what they get wrong. Results vary by tool, by wording and over time, so treat one check as a snapshot and repeat it.",
            "Content that gets cited tends to answer a specific question directly, state facts clearly with sources, and stay consistent across your own site and other reputable places that mention you. There is no guaranteed method, so plan pages that are genuinely the best answer for a cluster, then recheck both search results and assistant answers after publishing.",
          ],
          terms: [
            { term: "Search intent", meaning: "What the searcher is trying to do: learn something, compare options or buy." },
            { term: "Keyword cluster", meaning: "A group of queries with the same intent that one page can answer well." },
            { term: "Answer-engine optimization (AEO)", meaning: "Making content easy for AI assistants to find, understand and cite when they answer questions." },
            { term: "Snapshot check", meaning: "A dated record of how a tool answered a fixed question, repeated later to see what changed." },
          ],
          example:
            "Example: Rosa, a marketer at the fictional accounting app Tallybook, clustered 70 queries and asked two assistants the same ten buyer questions. The assistants often cited a competitor's comparison guide and described Tallybook's pricing from two years earlier. She planned an up-to-date pricing FAQ and a clear comparison page, and set a monthly recheck of the same questions.",
          mistakes: [
            "Asking an assistant for search volumes gives made-up numbers; take volumes from Search Console or a keyword tool, or leave them out.",
            "Checking an AI assistant once and treating the answer as fixed misleads your plan; record the date, tool and wording and repeat the same questions later.",
            "Creating one page per keyword splits your effort and confuses search engines; map each intent cluster to one page and update existing pages where they already fit.",
          ],
        },
        playbook: {
          why: "Buyers find you through search results and, more and more, through AI assistants; this session shows where you stand in both and gives you a page plan built to be the answer.",
          expectedOutput:
            "A search and answer-engine visibility plan: intent clusters, a dated AI assistant audit, a gap list and a page plan for the top 5 clusters with a recheck schedule.",
          proofChecklist: [
            "Paste the query list you started from and the intent cluster table.",
            "Paste the AI assistant audit table with dates, tools and questions.",
            "Paste the gap list and the page plan for your top 5 clusters.",
          ],
          steps: [
            'Assemble 40-80 real queries (7 min). Export queries from Google Search Console or a keyword tool if you have access. If not, prompt: "List 60 realistic search queries a [audience] would type when researching [topic]. Mix informational, comparison and buying intent. One per line. Do not invent search volumes." Add questions you hear from customers or sales, and paste the final list into your evidence notes.',
            'Cluster by intent (9 min). Prompt: "Cluster these queries by search intent and subtopic: [paste]. Output a table: cluster name, intent (informational, comparison or transactional), the queries, and the one page type that should serve it (guide, comparison, landing page or FAQ). Put queries that do not fit in an Unclustered bucket." Check a few clusters by hand, move misplaced queries and paste the table.',
            "Audit AI assistant answers (11 min). Pick 6-8 buyer questions from your top clusters. Ask each one in at least two AI assistants (for example ChatGPT and Claude, or an AI answer in a search engine), each in a fresh chat. For each answer record the date, tool, exact question, brands mentioned, sources cited, and anything wrong or outdated about you or your category. Paste the audit table.",
            'Find the gaps (6 min). Prompt: "Here is my cluster table: [paste] and my AI assistant audit: [paste]. For each top cluster, say where we are missing, where assistants describe us inaccurately, and what kind of source they seem to rely on. Separate what the audit shows from your guesses." Paste the gap list.',
            'Plan citable content (7 min). Prompt: "For the top 5 clusters, plan one page each: URL slug, title tag under 60 characters, H1, the direct answer to put in the first paragraph, 4-6 H2s, the facts we must state with their source, and whether to update an existing page ([paste our URLs or none]) or create a new one." Edit the plan and add a recheck date for the audit questions.',
            "Generate your visibility plan (5 min). Ask the tutor to generate a search and answer-engine visibility plan from your pasted queries, clusters, audit table, gap list and page plan, including how and when you will recheck. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "google-analytics"],
        },
      },
      {
        id: "mkt-lifecycle-email",
        title: "Lifecycle Email Flows",
        summary:
          "Design an onboarding or nurture email sequence with segments, personalization rules and a test plan, drafted with AI and checked by you.",
        minutes: 45,
        skills: [
          "Mapping a lifecycle journey",
          "Defining segments and triggers",
          "Writing personalization rules with fallbacks",
          "Planning email tests",
        ],
        legacyTitles: ["Bulk Content Generation"],
        lesson: {
          idea: [
            "Lifecycle email is the set of automated messages a person gets based on what they do or do not do: signing up, trying a feature, going quiet or renewing. A good flow sends the right next step to the right person at the right moment, which matters more than clever copy. AI speeds up the drafting, but the system design is the skill.",
            "Design starts with the journey: the goal of the flow, the trigger that starts it, the steps and delays, and the exit conditions that stop it (such as completing the goal or unsubscribing). Segments split people by facts you actually have, like plan, role or behavior, and personalization rules say what changes for each segment and what the fallback is when data is missing.",
            "Every flow needs a test plan before it goes live: run each branch with test contacts, confirm the unsubscribe link and sender details, and decide what you will A/B test and how you will judge it. Follow the consent and email rules that apply in the regions you send to, and do not personalize with data people would not expect you to use.",
          ],
          terms: [
            { term: "Trigger", meaning: "The event that starts a flow for a person, such as signing up or not logging in for a set number of days." },
            { term: "Exit condition", meaning: "The event that removes a person from a flow, such as reaching the goal or unsubscribing." },
            { term: "Segment", meaning: "A group of people defined by a rule on data you hold, used to vary what they receive." },
            { term: "Personalization fallback", meaning: "The default text used when the data a personalization rule needs is missing." },
          ],
          example:
            "Example: Jonah, a lifecycle marketer at the fictional design-asset site Pixelcrate, built a four-email onboarding flow that branched on whether a new user had downloaded anything within two days. Users who had downloaded got tips on collections; those who had not got a short guide to search. His test contacts showed the second branch kept sending after a download, so he added an exit condition.",
          mistakes: [
            "Writing emails before mapping triggers and exits leads to people getting messages that no longer fit; design the flow first, then draft.",
            "Personalizing with a field that is often empty produces broken greetings; write a fallback for every personalization rule.",
            "Declaring a test winner after a handful of opens is guesswork; decide the metric and how long the test runs before you launch.",
          ],
        },
        playbook: {
          why: "Lifecycle flows run every day without anyone watching, so designing them with clear triggers, segments and tests is what makes AI-drafted email safe and effective at scale.",
          expectedOutput:
            "A lifecycle flow spec for one real onboarding or nurture flow: journey map, segments, personalization rules with fallbacks, reviewed email drafts and a test plan.",
          proofChecklist: [
            "Paste the journey map with triggers, delays, branches and exit conditions.",
            "Paste the segments, personalization rules and the email drafts.",
            "Paste the red-team fixes and the test plan.",
          ],
          steps: [
            'Map the journey (8 min). Pick a real flow you own or need (onboarding, trial nurture or re-engagement). Paste this prompt: "Act as my lifecycle marketing partner. The flow is [type] for [product, one line]. The goal action is [action]. Map the journey: trigger, 4-6 steps with delays, branch points based on behavior, and exit conditions. Ask me first what user data and events we can actually track." Paste the journey map into your evidence notes.',
            'Define segments and personalization rules (8 min). Prompt: "Using this journey: [paste] and the data we have: [list fields and events], define 2-4 segments with the rule for each. Then write personalization rules: what changes per segment (subject, example, call to action), the data field used, and the fallback when the field is empty." Remove any rule that uses data people would not expect you to use, and paste the result.',
            'Draft the emails (11 min). If you have voice rules from the content module, paste them first. Prompt: "Write each email in this flow: [paste journey and segments]. For each: subject line, preview text, a body under 150 words, one call to action and the segment variations. Do not invent statistics, testimonials or features; write [NEED FACT] where a fact is missing." Paste the drafts and resolve each [NEED FACT].',
            'Red-team the flow (6 min). In a fresh chat: "Review this email flow as a busy, skeptical new user and as a compliance reviewer: [paste]. Find messages that could arrive at the wrong time, broken personalization, unclear calls to action, missing unsubscribe or sender details, and anything that might break email consent rules in [your regions]." Fix the issues and note what changed.',
            'Write the test plan (7 min). Prompt: "Write a test plan for this flow: [paste]. Include test contacts for each branch and segment, checks before launch (links, personalization fallbacks, unsubscribe, sender details), one A/B test with its hypothesis and primary metric, and how long to run it before deciding." If you use HubSpot or another email tool, set up the test contacts there. Paste the plan.',
            "Generate your lifecycle flow spec (5 min). Ask the tutor to generate the flow spec from your pasted journey map, segments, personalization rules, emails, red-team fixes and test plan. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "hubspot"],
        },
      },
    ],
    capstone: {
      id: "mkt-capstone",
      title: "Build a GTM Automation",
      summary:
        "Build a no-code automation that turns new content or a signup into AI drafts, routes them for human review and schedules them, tested on 5 inputs with a run book.",
      minutes: 55,
      skills: [
        "Designing a trigger-to-publish workflow",
        "Building no-code automations",
        "Adding human review gates",
        "Writing a run book",
      ],
      lesson: {
        idea: [
          "A go-to-market automation connects the systems a marketing team already uses so routine work happens without copy-pasting. In this capstone, a trigger (a new blog post, a new signup or a form fill) starts a flow in a no-code automation tool such as Zapier or Make. The flow drafts content with an AI step using your voice rules and briefs, sends the draft to a person for review, and schedules or sends it once approved.",
          "The human review gate is not optional. AI steps can misread inputs, invent facts or produce off-brand copy, and an automation repeats a mistake every time it runs. Put a review step before anything reaches customers, keep a log of every run, and make it easy for the reviewer to reject a draft and say why.",
          "Test the flow on at least five real inputs, including awkward ones: a very short post, a post with no clear call to action, a signup with missing fields. Record what happened at each step. A one-page run book then tells a teammate what triggers the flow, what each step does, where the logs are, how to pause it and who owns it.",
        ],
        terms: [
          { term: "Trigger", meaning: "The event in one app that starts the automation, such as a new post in an RSS feed or a new contact in a CRM." },
          { term: "Review gate", meaning: "A step where a person must approve or reject the AI output before the flow continues." },
          { term: "Run history", meaning: "The automation tool's log of each run, showing the data at every step and any errors." },
          { term: "Run book", meaning: "A one-page guide that lets someone else operate, pause and fix the automation." },
        ],
        example:
          "Example: Mei, a marketer at the fictional pet-insurance startup Pawsure, built a Make scenario that fires when a blog post is published. An AI step drafts a LinkedIn post and a newsletter blurb using her voice rules, a message asks her editor to approve, and approved drafts go into the scheduling queue. Her fifth test input, a post with no images, broke the formatting step, so she added a fallback and wrote it into the run book.",
        mistakes: [
          "Letting the automation publish without review lets one bad AI output reach every channel; add an approval step before anything goes out.",
          "Testing only with a perfect input hides failures; include missing fields, very short or very long content and an off-topic input.",
          "Sending customer personal data into AI steps without checking policy creates privacy risk; pass only the fields each step needs and confirm your company's rules.",
        ],
      },
      playbook: {
        why: "Building a working, reviewed automation is the clearest proof of go-to-market engineering skill: it shows you can design a system, connect real tools and keep people in control of what goes out.",
        expectedOutput:
          "A working GTM automation in Zapier or Make with an AI drafting step and a human review gate, tested on 5 inputs, plus a one-page run book.",
        proofChecklist: [
          "Paste the flow design and the AI step prompt.",
          "Attach screenshots of each step of the built automation and its run history.",
          "Paste the 5-input test table and the one-page run book.",
        ],
        steps: [
          'Design the flow (8 min). Choose one trigger you really have (a new blog post through RSS, a new signup in your CRM or a new form fill). Paste this prompt into your AI chat tool: "Design a no-code automation for [goal]. Trigger: [trigger]. Steps: an AI step that drafts [outputs] using my voice rules, a human review step, then scheduling or sending in [tool]. For each step list the app, the input fields, the output and what happens on failure. Keep it to 5-7 steps." Paste the design into your evidence notes.',
          'Write the AI step prompt (8 min). Reuse your voice rules and brief template. Prompt: "Write the prompt for the AI step in this automation: [paste design and voice rules]. It receives these fields: [list]. It must produce [outputs] in a fixed format, use only facts from the input, and put NEEDS REVIEW at the top if any required field is missing." Test it by hand on one real input and paste the prompt and the result.',
          "Build it in Zapier or Make (15 min). Create the flow on a free plan: the trigger, the AI step (the tool's built-in AI action or a ChatGPT or Claude integration), a review step (an approval email, a Slack or Teams message, or a sheet row with an Approved column), and a final step that schedules, sends or saves the approved output. Pass only the fields the AI step needs and make sure run history is on. Paste screenshots of each step.",
          "Test on 5 inputs (12 min). Run the flow on 5 real inputs: 2 typical, 1 very short or very long, 1 with a missing field and 1 messy or off-topic. For each record the input, the AI output, whether it followed the voice rules and facts, what the reviewer decided and any step that failed. Fix the prompt or flow for each failure and rerun. Paste the test table.",
          'Write the run book (6 min). Prompt: "Write a one-page run book for this automation: [paste design and test table]. Include what triggers it, each step and its owner, where the run history is, how to pause it, known failure cases and fixes, what data it handles and who can see it, and how to change the AI prompt safely." Edit it so a teammate could run it without you.',
          "Generate your GTM automation package (6 min). Ask the tutor to generate the package from your pasted design, AI step prompt, build screenshots, test table and run book. Attach it as your final artifact.",
        ],
        tools: ["chatgpt", "zapier", "make", "hubspot"],
      },
    },
  },
  {
    careerPathId: "sales-revops",
    coreSkillDomain: "AI-assisted account research, scoring and outreach",
    tools: ["ChatGPT or Claude", "HubSpot or your CRM", "Clay or a similar enrichment tool", "Zapier or Make"],
    workflow: [
      {
        id: "sales-account-research",
        title: "Account Research and Enrichment",
        summary:
          "Build a repeatable AI research brief for target accounts from public sources, with every fact cited and checked.",
        minutes: 45,
        skills: [
          "Designing an enrichment schema",
          "Writing a cited research prompt",
          "Verifying AI research against sources",
          "Summarizing account fit",
        ],
        legacyTitles: ["Deep Data Enrichment"],
        lesson: {
          idea: [
            "Account research is the work of learning enough about a company to decide whether it fits and what to say. AI tools with web search can gather public information quickly: what the company does, recent news, hiring, the tools it appears to use and the people in relevant roles. The risk is that a model fills gaps with confident guesses, including made-up news and wrong job titles.",
            "Make research repeatable with a schema: a fixed list of fields that each answer a qualifying question, a note on where each is usually found, and a label for whether it is verified or inferred. Then write one research prompt that fills the schema, cites a source for every field and writes Unknown instead of guessing.",
            "Verification is the step that makes the output usable. Check a few fields per account against the source itself (the company site, a press release, a job post or a filing), track what was wrong and tighten the prompt. Enrichment tools such as Clay can run the same schema across many accounts once the prompt holds up on a handful.",
          ],
          terms: [
            { term: "Enrichment schema", meaning: "The fixed set of fields you research for every account, each tied to a qualifying or messaging question." },
            { term: "Ideal customer profile (ICP)", meaning: "The description of the companies most likely to buy, which the schema is designed to test." },
            { term: "Source citation", meaning: "A link to where a fact was found, so anyone can check it." },
            { term: "Verified vs inferred field", meaning: "A verified field was confirmed in a source; an inferred field is a reasoned guess and must be labelled as one." },
          ],
          example:
            "Example: Kofi, an SDR at the fictional warehouse-software company Stackline, ran his research prompt on five target accounts. It reported that one company had opened a new distribution center and cited a news article. When he opened the article it was about a different company with a similar name, so he added a rule to confirm the company domain on every source.",
          mistakes: [
            "Trusting AI research without opening the sources sends reps into calls with wrong facts; check at least three fields per account against the original source.",
            "Collecting every field you can find makes briefs slow to read; keep only fields that answer a qualification or messaging question.",
            "Pasting private CRM notes or contact details into an AI tool can break policy; use public sources and check your company's rules for internal data.",
          ],
        },
        playbook: {
          why: "Good outreach and scoring depend on accurate account facts, and a cited, verified research workflow is what lets you trust AI research and scale it.",
          expectedOutput:
            "An account research pack: an enrichment schema, a reusable cited research prompt, five account briefs and a verification table showing what you checked and fixed.",
          proofChecklist: [
            "Paste the enrichment schema with the question each field answers.",
            "Paste the five account briefs with sources and every UNKNOWN left visible.",
            "Paste the verification table and the revised research prompt.",
          ],
          steps: [
            'Define the fields that matter (8 min). Paste this prompt into your AI chat tool: "Act as my sales research lead. I sell [product, one line] to [buyer, one line] and qualify accounts on [criteria]. Design an enrichment schema of 8-12 fields that would let a rep decide fit and angle in 60 seconds. For each field: the question it answers, where it is usually found publicly, and whether it is usually verifiable or inferred." Cut fields you would not act on and paste the schema into your evidence notes.',
            'Write the research prompt (8 min). Prompt: "Write a reusable research prompt that takes a company name and domain and fills this schema: [paste]. Rules: cite a source link for every field, confirm each source is about the same company and domain, write UNKNOWN instead of guessing, and end with a 2-sentence fit summary against my criteria and one suggested conversation angle." Save the prompt and paste it.',
            "Research 5 real target accounts (12 min). Pick 5 accounts from your territory or target list, or 5 public companies in your market. Run the prompt once per account in a fresh chat, using an AI tool with web search. Paste each brief, keeping every UNKNOWN visible.",
            'Verify against sources (10 min). For each account, open the sources for at least 3 fields and check them. Record the field, the AI answer, what the source says, and correct or wrong. Then prompt: "Here are my verification results: [paste]. Revise the research prompt so these errors are less likely: tighten sourcing rules, add checks, or mark fields as inferred." Paste the verification table and the revised prompt.',
            "Generate your account research pack (7 min). Ask the tutor to generate the pack from your pasted schema, revised prompt, five briefs and verification table, including which fields were wrong most often and how you changed the prompt. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "hubspot"],
        },
      },
      {
        id: "sales-lead-scoring",
        title: "Lead Scoring with AI",
        summary:
          "Define ICP signals, score leads with an AI-assisted rubric and test the rubric against past won and lost deals, with checks for bias and bad data.",
        minutes: 45,
        skills: [
          "Defining ICP signals",
          "Building a scoring rubric",
          "Backtesting against past deals",
          "Checking data quality and bias",
        ],
        legacyTitles: ["Predictive Lead Scoring"],
        lesson: {
          idea: [
            "Lead scoring ranks leads so reps spend time where a sale is most likely. A rubric makes the ranking explicit: a short list of signals (fit, such as industry and company size, and intent, such as a demo request or repeat pricing page visits), each with points and an exact rule. AI helps you propose signals, apply the rubric consistently to messy lead records and explain each score.",
            "A rubric is only a guess until you test it against outcomes. Score past deals you already won and lost with the same rubric and see whether the wins land higher than the losses. Where they do not, adjust the weights or drop signals, and write down what you changed and why.",
            "Scoring can go wrong in quiet ways. Missing or stale CRM data makes leads look worse than they are, and signals tied to things like location or company type can push whole groups down for reasons unrelated to fit. Check how much data is missing per signal, look at who ends up at the bottom, and let a person override a score with a stated reason.",
          ],
          terms: [
            { term: "ICP signal", meaning: "A piece of data about a lead that suggests how well it matches your ideal customer profile." },
            { term: "Fit vs intent signal", meaning: "Fit signals describe who the company is; intent signals describe what it is doing that suggests it may buy now." },
            { term: "Scoring rubric", meaning: "The list of signals, points and exact rules used to score every lead the same way." },
            { term: "Backtest", meaning: "Scoring past deals with known outcomes to see whether the rubric would have ranked them correctly." },
          ],
          example:
            "Example: Elena, a RevOps analyst at the fictional HR platform Crewbase, built a rubric that gave high points to companies with over 200 employees. When she scored ten past deals, three won deals from smaller companies came out as low priority. She found the employee field was blank for many small accounts, so she added a rule to score missing data as unknown rather than zero.",
          mistakes: [
            "Weighting signals you cannot observe in your data produces scores nobody can reproduce; use only fields you actually have and say where each comes from.",
            "Skipping the backtest means you never learn whether the rubric predicts anything; score past wins and losses before rolling it out.",
            "Treating missing data as a low score punishes leads for bad records; score unknown separately and fix the data source.",
          ],
        },
        playbook: {
          why: "A tested scoring rubric gives a sales team a shared, explainable way to prioritize, and the backtest and data checks are what make it trustworthy.",
          expectedOutput:
            "A lead scoring brief: ICP signals, a weighted rubric with missing-data rules, 15-20 scored leads, a backtest against past deals and a data quality and bias review.",
          proofChecklist: [
            "Paste the ICP signals and the scoring rubric.",
            "Paste the scored lead table with the three scores you checked by hand.",
            "Paste the backtest results, the revised rubric and your data quality and bias notes.",
          ],
          steps: [
            'Define ICP signals (8 min). Paste this prompt into your AI chat tool: "Act as my RevOps partner. I sell [product, one line] to [buyer, one line]. List signals we could score a lead on: fit signals (firmographic) and intent signals (behavior). For each: the CRM field or source, how often it is filled in our data (ask me), and why it might predict a sale. Ask me up to 3 questions about our pipeline first." Keep the 6-8 signals you can actually observe and paste them into your evidence notes.',
            'Build the rubric (8 min). Prompt: "Turn these signals into a scoring rubric: [paste]. Each signal gets points out of 100 total and an exact rule (thresholds, not judgment). Add a rule for missing data (score as unknown, not zero) and tiers A, B and C with cutoffs." Paste the rubric.',
            'Score 15-20 current leads (9 min). Export 15-20 recent leads from your CRM or a list, removing personal contact details and keeping only the fields the rubric needs. Prompt: "Score each lead with this rubric: [paste rubric and leads]. Output a table: lead, points per signal, total, tier, unknown fields and a one-line reason." Check 3 scores by hand and paste the table.',
            'Backtest on past deals (10 min). Gather 5-10 closed-won and 5-10 closed-lost deals with the same fields. Prompt: "Score these past deals with the same rubric: [paste]. Compare scores for won and lost deals. Where do wins score low or losses score high? Propose specific weight changes and the tradeoff of each." Apply the changes you agree with, then paste the backtest table and the revised rubric.',
            'Check data quality and bias (5 min). Prompt: "Using the scored leads and deals: [paste], show how often each field was missing, and which kinds of companies or regions cluster in tier C. Flag any signal that could push a group down for reasons unrelated to fit." Note what you will fix and how a rep can override a score with a reason.',
            "Generate your lead scoring brief (5 min). Ask the tutor to generate the brief from your pasted signals, rubric, scored leads, backtest and data checks. It must state the rubric so a rep can apply it in under a minute. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "hubspot"],
        },
      },
      {
        id: "sales-personalized-outreach",
        title: "Personalized Outreach at Scale",
        summary:
          "Write outreach personalized from verified research, with no invented claims, human review and the opt-out and consent rules that apply.",
        minutes: 45,
        skills: [
          "Choosing a verified personalization angle",
          "Drafting short outreach sequences",
          "Reviewing AI drafts for accuracy",
          "Applying outreach compliance basics",
        ],
        legacyTitles: ["Hyper-personalized Cold Outreach"],
        lesson: {
          idea: [
            "Personalized outreach works when the first line shows you understand the prospect's situation and the rest connects it to a problem you solve. AI can draft quickly once you have verified research, but it will also invent compliments, mutual connections and results you cannot prove. Personalization built on a wrong fact does more damage than a plain message.",
            "Base each angle on one fact you have checked, such as a public announcement, a job post or something the person wrote, and be careful about what you infer from it. Keep messages short, make one clear ask and use proof points you can back up. A person reads every draft before it is sent.",
            "Outreach is regulated, and the rules vary by country and channel. Many places require an easy opt-out, accurate sender details and honest subject lines, and some require consent before you email individuals. Check the rules for the regions you sell into and your company's policy, and keep a suppression list of people who opted out.",
          ],
          terms: [
            { term: "Personalization angle", meaning: "One verified fact about the prospect, connected to a problem your offer solves." },
            { term: "Proof point", meaning: "A claim about your product or results that you can back up with something you could show the prospect." },
            { term: "Suppression list", meaning: "The list of people who opted out or must not be contacted, checked before every send." },
            { term: "Human review", meaning: "A person reading and approving each AI-drafted message before it goes out." },
          ],
          example:
            "Example: Nadia, an account executive at the fictional fleet-tracking company Routewise, found that a prospect's company had posted jobs for three dispatch managers. Her AI draft opened by congratulating the prospect on a funding round that never happened, so she deleted that line. The sent version opened with the hiring and asked whether dispatch scheduling was getting harder as the team grew.",
          mistakes: [
            "Letting the model add compliments or news you did not verify risks embarrassing errors; use only facts from your checked research.",
            "Mentioning results or customer names you cannot back up is an unsupported claim; use proof you can show or leave it out.",
            "Ignoring opt-out and consent rules can break the law in some regions; include an opt-out, honor it and check local rules before sending.",
          ],
        },
        playbook: {
          why: "Outreach that is personal, accurate and compliant earns replies and protects your company's reputation, and AI only helps when the research and review steps are built in.",
          expectedOutput:
            "An outreach pack for five real prospects: verified research, an angle for each, reviewed three-touch sequences and a send checklist covering opt-out and consent.",
          proofChecklist: [
            "Paste the verified research for five prospects with source links.",
            "Paste the angle table and the three-touch sequences.",
            "Paste the review scores, your edits and the send checklist.",
          ],
          steps: [
            "Gather verified research on 5 prospects (8 min). Use your account research pack, or research 5 real prospects now using public sources only. For each, list 2-3 facts with their source links and mark each fact verified (you opened the source) or unverified. Paste the list into your evidence notes, and do not use unverified facts in the next steps.",
            'Choose the angle for each (8 min). Prompt: "For each prospect below, propose the strongest personalization angle using only the verified facts: [paste]. Connect it to [your offer, one line]. Reject generic flattery. Output: prospect, angle, the fact it relies on, what we are inferring, and what goes wrong if the inference is wrong." Paste the angle table.',
            'Draft short sequences (10 min). Prompt: "Write a 3-touch email sequence for each prospect using their angle: [paste]. Rules: under 90 words per email, the first line is about them, one proof point taken only from this list: [paste proof points you can back up], one low-effort ask, no invented facts, results, customer names or mutual connections, and a plain opt-out line." Paste the sequences.',
            'Review for accuracy and tone (8 min). Read every draft yourself and check each factual claim against your research. Then, in a fresh chat: "You are a busy [prospect role] who deletes most cold email. Score each message 1-5 on: would you keep reading, does the personalization feel real, is the ask easy. Flag anything that sounds invented or pushy. Messages: [paste]." Rewrite the weakest messages and paste the scores and edits.',
            'Check compliance (6 min). Prompt: "I am sending cold email to prospects in [countries or regions]. List the main rules to check for consent, opt-out, sender identification and subject lines, and name the official source for each. Mark anything you are unsure of." Confirm the key points against the official sources or with your legal or compliance team, then write your send checklist (opt-out, sender details, suppression list, review sign-off). Paste it.',
            "Generate your outreach pack (5 min). Ask the tutor to generate the pack from your pasted research, angles, reviewed sequences and send checklist. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "hubspot"],
        },
      },
    ],
    capstone: {
      id: "sales-capstone",
      title: "Build a Pipeline Automation",
      summary:
        "Build an automation that takes a new lead through enrichment, scoring and an outreach draft to human approval and a CRM update, tested on 5 leads with a run book.",
      minutes: 55,
      skills: [
        "Designing a lead-to-CRM workflow",
        "Chaining AI steps in a no-code tool",
        "Adding approval gates and confidence routing",
        "Writing a run book",
      ],
      lesson: {
        idea: [
          "A pipeline automation turns the three workflow modules into one system. When a new lead arrives, the flow researches the account, scores it with your rubric, drafts outreach for good fits, waits for a person to approve, and updates the CRM with the score, the reasons and the approved message. Built in a no-code tool such as Zapier or Make, it removes copy-paste work while keeping judgment with people.",
          "Each AI step needs a tight prompt and a structured output, such as fixed fields, so the next step can use it. Low-confidence results, such as many unknown fields or a borderline score, should route to a person instead of moving on. Nothing goes to a prospect without approval.",
          "Test on at least five real leads, including a strong fit, a poor fit, a lead with missing data and a duplicate. Record what each step produced and whether the CRM ended up correct. A one-page run book explains the trigger, each step, the owner, how to pause the flow, what data goes where and how to fix common failures.",
        ],
        terms: [
          { term: "Structured output", meaning: "AI output in fixed fields, often JSON, so later steps can map each value reliably." },
          { term: "Approval gate", meaning: "A step where a person must approve the AI output before the flow continues." },
          { term: "Confidence routing", meaning: "Sending uncertain results, such as many unknown fields, to a person instead of letting them continue automatically." },
          { term: "Field mapping", meaning: "Connecting each output field from one step to the right input field in the next app, such as the CRM." },
          { term: "Run book", meaning: "A one-page guide that lets someone else operate, pause and fix the automation." },
        ],
        example:
          "Example: Ravi, a RevOps lead at the fictional solar-installer software company Brightgrid, built a Zapier flow that fires on a new HubSpot contact. It enriches the company, scores it, drafts an email for A-tier leads and posts the draft to a review channel. His duplicate-lead test created a second CRM record, so he added a lookup step before the create step and noted it in the run book.",
        mistakes: [
          "Sending AI-drafted outreach automatically lets errors reach prospects at scale; require a person to approve every message.",
          "Passing free-text AI output between steps breaks field mapping; ask each AI step for fixed fields and check them before the next step.",
          "Writing to the live CRM before testing can corrupt records; test with a sandbox, test records or a copy of the pipeline first.",
        ],
      },
      playbook: {
        why: "A working lead-to-CRM automation with approval gates is the kind of system a RevOps automation lead is hired to build, and it shows you can chain AI steps safely on real data.",
        expectedOutput:
          "A working pipeline automation in Zapier or Make that enriches, scores and drafts outreach for new leads, with human approval and a CRM update, tested on 5 leads, plus a one-page run book.",
        proofChecklist: [
          "Paste the flow design and the three AI step prompts with their structured outputs.",
          "Attach screenshots of each step of the built automation and its run history.",
          "Paste the 5-lead test table and the one-page run book.",
        ],
        steps: [
          'Design the flow (8 min). Paste this prompt into your AI chat tool: "Design a no-code automation in [Zapier or Make] for this sales pipeline: trigger on a new lead in [CRM or form]; enrich the account with my research prompt; score it with my rubric; for A and B tier, draft outreach; send the draft for human approval; update the CRM with score, reasons and approved message. For each step list the app, input fields, output fields, and what happens on failure or low confidence." Paste the design into your evidence notes.',
          'Prepare the AI step prompts (9 min). Reuse your research prompt, scoring rubric and outreach rules. Prompt: "Rewrite these three prompts as automation steps that return fixed fields in JSON: [paste]. Research returns the schema fields with sources and UNKNOWN for gaps. Scoring returns points per signal, total, tier and reasons. Outreach returns subject, body and the fact used. Each must return NEEDS REVIEW if inputs are missing." Test each prompt by hand on one lead and paste the prompts and results.',
          "Build it (15 min). In Zapier or Make, build the flow using test records or a sandbox CRM where you can. Add a duplicate lookup, the three AI steps, a routing rule that sends NEEDS REVIEW results or borderline scores to a person, an approval step (an email, a Slack or Teams message, or a sheet with an Approved column) and the CRM update. Send only the fields each step needs. Paste screenshots of each step.",
          "Test on 5 leads (12 min). Run 5 real or realistic leads: a strong fit, a poor fit, one with missing data, a duplicate and one with a common company name. For each record research accuracy (check 2 fields against sources), score and tier, outreach draft quality, the approval decision and the final CRM record. Fix failures and rerun. Paste the test table.",
          'Write the run book (6 min). Prompt: "Write a one-page run book for this automation: [paste design and test table]. Include the trigger, each step and its owner, where to find run history, how to pause it, the approval rule, what data goes to AI steps and why, known failures and fixes, and the outreach compliance checks." Edit it so a teammate could run it without you.',
          "Generate your pipeline automation package (5 min). Ask the tutor to generate the package from your pasted design, prompts, build screenshots, test table and run book. Attach it as your final artifact.",
        ],
        tools: ["chatgpt", "hubspot", "zapier", "make"],
      },
    },
  },
];
