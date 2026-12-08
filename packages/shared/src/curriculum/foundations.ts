import type { CurriculumModuleContent } from "../curriculum-types";

/**
 * Level 1 (Foundations): shared by every track. Each playbook asks the learner
 * to bring a real task from their own work, so the same module produces
 * field-specific evidence.
 */
export const FOUNDATION_MODULES: CurriculumModuleContent[] = [
  {
    id: "found-how-models-work",
    title: "How AI Models Actually Work",
    summary:
      "Learn what a language model does when it answers, why it sounds sure when it is wrong, and what that means for the tasks you give it.",
    minutes: 40,
    skills: [
      "Explaining tokens, context and prediction in plain words",
      "Telling tasks AI does well from tasks it does badly",
      "Choosing between chat, projects, agents and fine-tuning",
    ],
    lesson: {
      idea: [
        "A language model is trained on a very large amount of text to predict what comes next. When you send it a message, it reads everything in its context window (your instructions, any files and the conversation so far) and writes a reply one small piece at a time, each piece chosen because it is likely to fit what came before. It does not look facts up unless it has a search or file tool, and it does not know which of its sentences are true.",
        "That explains both its strengths and its failures. It is very good at tasks where the pattern matters: drafting, rewriting, summarizing what you gave it, classifying, extracting fields and explaining. It is unreliable when the answer depends on a fact it was not given: recent events, your company's numbers, exact citations, arithmetic over many figures. In those cases it can produce a confident, fluent answer that is simply made up, which is called a hallucination.",
        "Most of the control you have sits in the context. The same model gives better answers when you give it the source material, the goal, the audience and an example of a good result. Tools change what it can do: search lets it read current pages, code execution lets it calculate, and file access lets it work from your documents. Fine-tuning, which you will try in the Model Lab, changes the model's weights so it carries a style or pattern without being told each time.",
      ],
      terms: [
        { term: "Token", meaning: "A small piece of text, often part of a word, that the model reads and writes one at a time." },
        { term: "Context window", meaning: "Everything the model can see while it answers: instructions, files and the conversation so far." },
        { term: "Hallucination", meaning: "A fluent answer that states something false or invented as if it were true." },
        { term: "Grounding", meaning: "Giving the model the source material it must answer from, and asking it to stay within it." },
        { term: "Fine-tuning", meaning: "Further training that changes a model's weights so it learns a pattern without being told each time." },
      ],
      example:
        "Example: Dev, an analyst at the fictional firm Northbay Freight, asked an AI chat tool for last quarter's on-time delivery rate and got a precise figure that appeared nowhere in Northbay's data. When Dev pasted the delivery table and asked the same question, the model calculated it from the table and showed its working, which Dev checked in a spreadsheet.",
    mistakes: [
        "Asking the model for facts about your company or recent events without giving it the source leads to invented answers, so paste or attach the material it should use.",
        "Treating a confident tone as a sign of accuracy is risky, because fluency and correctness are separate, so check claims that matter.",
        "Reaching for fine-tuning to teach the model facts usually fails, because facts change and belong in the context, so fine-tune for style and patterns instead.",
      ],
    },
    playbook: {
      why: "Every later module depends on knowing what a model is doing when it answers. Learners who understand context and hallucination write better prompts and catch more errors.",
      expectedOutput: "A one-page AI task map for your own job: which tasks to give AI, how to give them, and where you must check the output.",
      proofChecklist: [
        "Paste your list of 10 weekly tasks with the AI fit rating for each.",
        "Paste the ungrounded and grounded answers to the same question side by side.",
        "Paste your plain-words explanation of tokens, context and hallucination.",
      ],
      steps: [
        'List your real tasks (7 min). Write down 10 tasks you did in the last two weeks. Paste this prompt: "Here are 10 tasks from my job as [your role]: [list]. For each, say whether a language model is a good fit, a partial fit or a poor fit, and why, based on whether the task depends on patterns in text or on facts the model would need to be given. Mark any task where a wrong answer would be costly." Paste the table into your evidence notes and correct any rating you disagree with.',
        'See a hallucination happen (8 min). Pick a question about your own work that has a checkable answer (a figure from a report, a date from a project, a detail from a policy). Ask it with no source: "[your question]". Then open a new chat, paste the source and ask again: "Answer only from the text below and quote the line you used. If the text does not answer it, say so. Text: [paste source]. Question: [your question]." Check both answers against the source and paste both, labelled, as evidence.',
        'Explain it in your own words (7 min). Paste this prompt: "Explain to a colleague with no technical background, in under 150 words, what tokens, a context window and hallucination are, using an example from [your field]. Then ask me three questions to check I understood." Answer the three questions yourself without looking, then paste the explanation and your answers as evidence.',
        'Match tools to tasks (10 min). Take the 3 tasks you rated as the best fit. Paste this prompt: "For each task below, recommend the simplest setup that would work: a single chat with pasted material, a saved project or custom assistant with files, a tool-using agent, an automation, or fine-tuning. Explain the choice in one sentence and name what I must check in the output. Tasks: [paste 3 tasks]." Paste the result into your evidence notes.',
        "Generate your task map (8 min). Ask the tutor to generate your one-page AI task map from your pasted task table, hallucination test, explanation and tool choices. Attach it as your final artifact.",
      ],
      tools: ["chatgpt", "claude"],
    },
  },
  {
    id: "found-briefing-ai",
    title: "Briefing AI Like a Colleague",
    summary:
      "Write prompts the way you would brief a capable new colleague: goal, context, source material, constraints and an example, then iterate on the result.",
    minutes: 45,
    skills: [
      "Writing a structured brief for an AI model",
      "Giving examples and source material",
      "Iterating with specific feedback",
      "Saving reusable prompt templates",
    ],
    lesson: {
      idea: [
        "The quality of an AI answer depends mostly on the brief. A one-line request leaves the model to guess the audience, length, tone and what good looks like, and it fills the gaps with the most generic choice. A good brief reads like the note you would give a smart new colleague on their first day: what the work is for, who will read it, what material to use, what to avoid and what a good result looks like.",
        "A reliable structure is goal, context, source, constraints, format and example. The example matters more than most people expect: one short sample of the output you want often does more than a paragraph of adjectives. Asking the model to raise questions before it starts, or to list its assumptions, surfaces misunderstandings early.",
        "The first draft is rarely the last. Specific feedback works better than starting over: say what to keep, what to change and why, the way you would mark up a colleague's draft. When a brief keeps producing good results, save it as a template with slots, so you and your team can reuse it instead of rewriting it from memory.",
      ],
      terms: [
        { term: "Brief", meaning: "The full set of instructions and material you give the model for one task." },
        { term: "Few-shot example", meaning: "One or more samples of the desired output included in the brief." },
        { term: "Constraint", meaning: "A rule the output must follow, such as a length limit, a tone or a thing it must not do." },
        { term: "Prompt template", meaning: "A saved brief with slots in square brackets that you fill in each time." },
      ],
      example:
        "Example: Rosa, an account manager at the fictional agency Linden Row, asked for \"a summary of the client call\" and got a long, generic recap. Rosa rewrote the brief with the goal (a recap the client's CFO can read in a minute), the transcript, a three-bullet format and one past recap the client liked, and the next draft needed one small edit.",
      mistakes: [
        "Leaving out the audience and the purpose makes the model write for nobody in particular, so say who reads it and what they will do with it.",
        "Starting a new chat after every weak draft throws away useful context, so give specific feedback on what to change and keep iterating.",
        "Pasting confidential material into a tool your company has not approved can break policy, so check which tools are approved before you add source material.",
      ],
    },
    playbook: {
      why: "Briefing is the skill under every AI workflow. A learner who briefs well gets usable first drafts and can hand the brief to a teammate or an automation.",
      expectedOutput: "A tested prompt template for a recurring task in your job, with a before-and-after comparison and usage notes.",
      proofChecklist: [
        "Paste the one-line prompt and its output, and your full brief and its output.",
        "Paste your feedback round and the improved draft.",
        "Paste the saved template with slots and usage notes.",
      ],
      steps: [
        'Pick a recurring task and try the lazy version (6 min). Choose a writing or analysis task you do every week. Remove personal or confidential details from any material. Ask for it in one line, for example "Write a [task] about [topic]." Paste the prompt and the output into your evidence notes and note three things wrong with it.',
        'Write a full brief (12 min). Paste this prompt, filling every slot: "Goal: [what this is for and what the reader should do after reading]. Audience: [who reads it and what they already know]. Source: [paste the material to work from]. Constraints: [length, tone, things to avoid, facts that must stay exact]. Format: [structure you want]. Example of a good result: [paste a past example you liked]. Before you write, list any assumptions you are making and ask me up to three questions." Answer its questions, let it write, then paste the brief and output as evidence.',
        'Give specific feedback (8 min). Mark up the draft the way you would a colleague\'s: paste this prompt: "Keep [what works]. Change [specific part] because [reason]. Cut [part]. Check that every number and name matches the source exactly and list any that do not." Paste the feedback and the improved draft as evidence.',
        'Turn it into a template (10 min). Paste this prompt: "Turn the brief I used into a reusable template. Replace task-specific details with [square-bracket slots], keep the structure, and add three short usage notes: when to use it, what to paste in, and what to check before sending the output." Test the template once on a different instance of the task, then paste the template and the test result as evidence.',
        "Generate your template pack (9 min). Ask the tutor to generate your prompt template pack from your pasted before-and-after outputs, feedback round and template, including what changed and why. Attach it as your final artifact.",
      ],
      tools: ["chatgpt", "claude"],
    },
  },
  {
    id: "found-checking-output",
    title: "Checking AI Output",
    summary:
      "Build the habit and the checklist for catching AI errors: verify facts against sources, test reasoning, and decide how much checking a task needs.",
    minutes: 45,
    skills: [
      "Verifying claims against sources",
      "Asking the model to critique its own output",
      "Matching review depth to the stakes",
      "Writing a reusable review checklist",
    ],
    lesson: {
      idea: [
        "AI output is a draft from a fast, capable colleague who never says \"I am not sure\" unless you ask. The skill is to check it in proportion to what a mistake would cost. An internal brainstorm needs a skim. A number in a client report, a legal clause or a customer-facing answer needs every claim traced to a source.",
        "Checking has a few dependable moves. Trace each factual claim, figure and quote to the source it should come from. Recalculate numbers yourself or with a spreadsheet. Ask the model to list its own assumptions and the claims it is least sure of, then check those first. Read for what is missing as well as what is wrong, because a summary can be accurate and still leave out the one point that matters.",
        "A second pass by a different prompt or model helps but does not replace you. Asking a model to critique a draft often finds weak reasoning and unclear wording, yet two models can share the same mistake. The final check on anything that leaves your desk is a person who knows the source.",
      ],
      terms: [
        { term: "Verification", meaning: "Tracing a claim back to a source and confirming the source says the same thing." },
        { term: "Self-critique", meaning: "Asking the model to review its own output for errors, gaps and assumptions." },
        { term: "Stakes", meaning: "What a mistake would cost if the output went out unchecked." },
        { term: "Omission", meaning: "Something important the output leaves out, even if everything it says is correct." },
      ],
      example:
        "Example: Kofi, a project coordinator at the fictional builder Saltmarsh Homes, used AI to summarize a 30-page subcontract. The summary read well, but tracing each line found that the payment terms had been swapped between two phases and a penalty clause was missing. Kofi now asks for a clause-by-clause table with page references and checks every row before sharing.",
      mistakes: [
        "Checking only whether the output sounds right misses invented details, so trace claims that matter to their source.",
        "Applying the same light review to everything lets high-stakes errors through, so decide the review depth from what a mistake would cost.",
        "Trusting a second AI review as the final check can repeat the first model's error, so keep a person who knows the source as the last reviewer.",
      ],
    },
    playbook: {
      why: "Employers want people who can use AI without passing its mistakes on. A visible checking habit is what makes AI-assisted work trustworthy.",
      expectedOutput: "A review checklist for AI output in your role, tested on a real piece of AI-assisted work, with an error log.",
      proofChecklist: [
        "Paste the AI output and your claim-by-claim verification table.",
        "Paste the self-critique output and which of its flags were real.",
        "Paste your stakes-based review checklist.",
      ],
      steps: [
        'Produce something worth checking (8 min). Take a real source from your work (a report, policy, transcript or dataset, with personal data removed). Paste this prompt: "Summarize this for [audience] in under 200 words, including the key figures and any deadlines. Source: [paste]." Paste the output into your evidence notes.',
        'Verify claim by claim (12 min). Paste this prompt: "Break your summary into individual claims. For each claim, quote the exact source line it comes from, or write NO SOURCE." Now check every row yourself against the source: mark it correct, wrong, unsupported or missing context, and recalculate any figure. Paste the table with your marks as evidence.',
        'Ask for a self-critique (7 min). In the same chat, paste: "Review your summary as a skeptical editor. List the three claims you are least confident in, any important point from the source you left out, and any assumption you made." Compare its flags with what you found. Paste the critique and a note on which flags were real and which you had already caught.',
        'Write your checklist (10 min). Paste this prompt: "Based on the errors found in this exercise, write a review checklist for AI output in my role as [role]. Group checks into three levels by stakes: low (internal drafts), medium (shared with colleagues), high (customers, money, legal or safety). Keep each level to five checks or fewer." Edit it so it matches how you really work, then paste it as evidence.',
        "Generate your review checklist pack (8 min). Ask the tutor to generate your review checklist pack from your pasted verification table, critique comparison and checklist, including an error log of what you caught. Attach it as your final artifact.",
      ],
      tools: ["chatgpt", "claude"],
    },
  },
  {
    id: "found-safe-ai-at-work",
    title: "Using AI Safely at Work",
    summary:
      "Know what you can and cannot put into AI tools, how to protect personal and confidential data, and when to disclose that you used AI.",
    minutes: 40,
    skills: [
      "Classifying data before using it with AI",
      "Removing personal and confidential details",
      "Reading a tool's data settings",
      "Deciding when to disclose AI use",
    ],
    lesson: {
      idea: [
        "Most AI risk at work comes from what goes in, not what comes out. Pasting customer records, employee details, unreleased financials or a client's documents into a tool your company has not approved can break privacy law, contracts or policy, even if the output is never shared. So the first question for any task is what kind of data it involves and which tools are approved for that kind.",
        "A simple habit covers most cases: classify the data (public, internal, confidential, personal), use only tools approved for that class, and remove or replace identifying details when they are not needed for the task. Business and enterprise versions of AI tools often have different data settings from personal accounts, such as whether your inputs can be used for training and how long they are kept. Read those settings for the tool you use, and ask your IT or security team when you are not sure.",
        "Disclosure is the other half. People reasonably expect to know when they are reading AI-generated content in some settings, such as customer messages, hiring decisions and anything presented as your personal expert judgment. Rules differ by company, industry and place, so the safe default is to follow your company's policy, and where there is none, to be open about how you used AI on work others rely on.",
      ],
      terms: [
        { term: "Data classification", meaning: "Sorting information into levels such as public, internal, confidential and personal, each with its own handling rules." },
        { term: "Redaction", meaning: "Removing or replacing identifying or confidential details before using material." },
        { term: "Approved tool", meaning: "An AI tool your organization has cleared for a given class of data." },
        { term: "Disclosure", meaning: "Telling the people who rely on your work that AI was used and how." },
      ],
      example:
        "Example: Mia, an HR generalist at the fictional retailer Copperleaf, wanted help drafting a performance improvement plan. Mia replaced the employee's name, team and dates with placeholders, used the company's approved AI workspace instead of a personal account, and put the real details back in only in the final document stored in the HR system.",
      mistakes: [
        "Assuming a personal AI account has the same data protections as your company's approved tool can expose confidential data, so check which tool is approved for the data you have.",
        "Redacting names but leaving details that still identify someone (a unique job title, a date and a location together) is not enough, so read the material as an outsider would.",
        "Waiting for a perfect policy before acting leaves you guessing, so write down your own working rules and check them with your manager or security team.",
      ],
    },
    playbook: {
      why: "Safe handling is what lets you use AI on real work at all. Hiring managers increasingly ask how candidates protect data when they use AI.",
      expectedOutput: "Your personal AI use rules for work: a data-class table, a redaction checklist and a disclosure guide, tested on a real task.",
      proofChecklist: [
        "Paste your data classification table for 6 of your common tasks.",
        "Paste a before-and-after redaction of a real piece of work material.",
        "Paste your one-page AI use rules.",
      ],
      steps: [
        'Classify your work data (8 min). List 6 tasks where you would like AI help. Paste this prompt: "For each task, help me identify the kinds of data involved and classify each as public, internal, confidential or personal. Flag anything that could identify a person or a client. Tasks: [list]." Correct the classifications using what you know about your company, then paste the table as evidence.',
        'Check your tool settings (8 min). Open the settings or data policy of the AI tool you use for work (or plan to). Note: whether inputs can be used to train models, how long chats are kept, whether you can turn history off, and whether your company has an approved business version. Paste your notes as evidence, and mark anything you need to ask your IT or security team.',
        'Redact a real document (10 min). Take a document from one of your medium-risk tasks. Paste this prompt with a version you have already stripped of obvious names: "List every remaining detail in this text that could identify a person, client or confidential deal, including combinations of details, and suggest a neutral placeholder for each. Text: [paste]." Apply the changes, read it once more as an outsider would, and paste the before-and-after (with the before also anonymized for the evidence) as evidence.',
        'Decide on disclosure (6 min). Paste this prompt: "For these situations in my job as [role], suggest whether and how to disclose AI use, noting that company policy and local rules come first: [list 4 situations, such as a client email, a report to my manager, a job posting, a customer reply]." Edit the suggestions to match your company policy where you know it, and paste them as evidence.',
        "Generate your AI use rules (8 min). Ask the tutor to generate your one-page AI use rules from your pasted classification table, tool settings notes, redaction example and disclosure decisions. Attach it as your final artifact.",
      ],
      tools: ["chatgpt", "claude"],
    },
  },
];

/** Level 3 modules shared by every track (alongside the track capstone). */
export const SHARED_BUILD_MODULES: CurriculumModuleContent[] = [
  {
    id: "build-evaluate-workflow",
    title: "Evaluate Your Workflow with Test Cases",
    summary:
      "Turn your AI workflow into something you can measure: a small test set, pass criteria and a before-and-after comparison when you change it.",
    minutes: 45,
    skills: [
      "Writing test cases with expected results",
      "Defining pass and fail criteria",
      "Comparing two versions on the same cases",
    ],
    lesson: {
      idea: [
        "A workflow that worked once is not yet a workflow you can rely on. Inputs vary, models are updated and prompts get edited, and each change can quietly break something that used to work. A test set is how you find out: a fixed list of real inputs, each with a description of what a good output must contain or avoid.",
        "Good test sets are small and varied rather than large and repetitive. Include typical cases, awkward edge cases, inputs that should be refused or escalated, and at least one case that broke before. For each, write pass criteria you could check without arguing: required facts, banned content, format, length, or the right decision.",
        "Once you have the set, every change gets the same treatment. Run the old version and the new version on all cases, grade both against the criteria, and keep the change only if it fixes more than it breaks. Writing the results down gives you evidence for your team and a record for the next person who edits the workflow.",
      ],
      terms: [
        { term: "Test case", meaning: "One fixed input with a written description of what a passing output must do." },
        { term: "Pass criteria", meaning: "Checks clear enough that two people grading the same output would agree." },
        { term: "Regression", meaning: "Something that used to work and broke after a change." },
        { term: "Eval", meaning: "Running a workflow on a test set and grading the results." },
      ],
      example:
        "Example: Jonah, a recruiter at the fictional studio Brightwell Games, built a prompt that drafts interview invitations. Jonah wrote eight test cases, including a candidate who had asked for an accessible venue and one with two time zones. A prompt edit that made the tone warmer dropped the accessibility line, and the test set caught it before any invitation went out.",
      mistakes: [
        "Testing only with easy, typical inputs hides the failures that matter, so include edge cases and inputs that should be refused.",
        "Writing vague criteria such as \"sounds good\" makes grading a matter of mood, so write checks you could tick or cross.",
        "Changing several things at once makes it impossible to tell which change helped, so change one thing and rerun the set.",
      ],
    },
    playbook: {
      why: "Teams trust AI workflows that come with evidence. A test set turns your build from a demo into something a manager can approve.",
      expectedOutput: "An eval report for your workflow: test set, criteria, results for two versions and a recommendation.",
      proofChecklist: [
        "Paste your test set with at least 8 cases and pass criteria.",
        "Paste the graded results for version A and version B.",
        "Paste your recommendation and the change log.",
      ],
      steps: [
        'Pick the workflow and its inputs (7 min). Choose the workflow you built in your track (or the prompt template from Foundations). Collect 8-10 real inputs, with personal data removed: about half typical, the rest edge cases, inputs that should be refused or escalated, and anything that failed before. To find gaps, paste: "Here is my workflow and my test inputs: [describe workflow, paste inputs]. Suggest 3 more edge cases it is likely to get wrong, such as missing data, unusual formats or requests it should refuse." Add the realistic ones, then paste the list into your evidence notes.',
        'Write pass criteria (10 min). Paste this prompt: "For each input below, help me write pass criteria for the output of my workflow, which does [describe]. Use checks a person could tick or cross: facts that must appear, things that must not appear, format, and the correct decision if there is one. Inputs: [paste]." Edit the criteria so they match your standards, then paste the test set as evidence.',
        'Run and grade version A (10 min). Run your current workflow on every case. Grade each output yourself against its criteria: pass, fail, or partial with a note. Paste the graded table as evidence and note the most common failure.',
        'Make one change and run version B (10 min). Change one thing aimed at the most common failure (an instruction, an example, a step or a model). Paste this prompt only if useful: "Suggest one change to this prompt that would fix [failure] without affecting [what works]. Prompt: [paste]." Rerun all cases, grade them the same way and paste the table, marking any regressions.',
        "Generate your eval report (8 min). Ask the tutor to generate your eval report from your pasted test set, both graded tables and the change you made, ending with a keep or revert recommendation. Attach it as your final artifact.",
      ],
      tools: ["chatgpt", "claude"],
    },
  },
  {
    id: "build-document-handoff",
    title: "Document and Hand Off Your Workflow",
    summary:
      "Write the run book that lets a teammate run, check and fix your AI workflow without you, and present it so a manager can approve it.",
    minutes: 40,
    skills: [
      "Writing a run book",
      "Documenting owners, limits and failure handling",
      "Presenting an AI workflow for approval",
    ],
    lesson: {
      idea: [
        "A workflow only one person can run is a risk, not an asset. If the person who built it is out, nobody knows which prompt is current, what inputs it expects, what to check before sending the output or what to do when it fails. A run book answers those questions in one place.",
        "A useful run book is short and practical: what the workflow does and does not do, the tools and accounts it uses, the steps to run it, the checks a person makes before any output is used, known failure modes and what to do about each, who owns it, and how to change it safely (rerun the test set). It also records the data it touches and the approval it has.",
        "The same material, cut down, becomes your pitch. A manager approving an AI workflow wants to know the problem, what the workflow does, the evidence it works (your eval results), the risks and how they are handled, and the time or quality change you measured yourself. Presenting it this way is also what makes it strong proof of skill for an employer.",
      ],
      terms: [
        { term: "Run book", meaning: "A short document that tells someone how to run, check and fix a workflow." },
        { term: "Owner", meaning: "The person responsible for keeping the workflow working and approving changes." },
        { term: "Failure mode", meaning: "A known way the workflow can go wrong, with what to do when it does." },
        { term: "Human checkpoint", meaning: "A step where a person reviews output before it is used or sent." },
      ],
      example:
        "Example: Lena, an operations analyst at the fictional distributor Harbor & Pine, built an automation that drafts weekly supplier summaries. Lena's two-page run book named the owner, the review step before summaries go out, what to do when a supplier file is missing, and the test set to rerun after edits. When Lena went on leave, a teammate ran it for three weeks without help.",
      mistakes: [
        "Writing the run book from memory after the fact misses steps you do by habit, so write it while running the workflow once more.",
        "Leaving out failure handling makes the first problem an emergency, so list the known failures and the fix for each.",
        "Pitching the workflow with promised savings you have not measured weakens trust, so present only numbers you measured yourself.",
      ],
    },
    playbook: {
      why: "Handing off is what turns personal AI use into team capability. A run book and a short approval brief are concrete proof that you can deploy AI responsibly.",
      expectedOutput: "A run book and a one-page approval brief for your workflow.",
      proofChecklist: [
        "Paste the run book draft with owner, steps, checks and failure modes.",
        "Paste notes from a teammate or a dry run following only the run book.",
        "Paste the one-page approval brief.",
      ],
      steps: [
        'Run it once and take notes (8 min). Run your workflow end to end on a real input and write down every step you take, including small ones you normally skip over: where inputs come from, which prompt version, what you check, where outputs go. Paste the notes as evidence.',
        'Draft the run book (10 min). Paste this prompt: "Turn these notes into a run book with these sections: purpose and limits, tools and access, data it touches, steps to run, human checkpoints before output is used, known failure modes and fixes, owner, and how to change it safely (including rerunning the test set). Mark any gap as TODO. Notes: [paste]. Eval results: [paste summary]." Fill every TODO yourself and paste the run book as evidence.',
        'Test the run book (10 min). Ask a teammate to run the workflow from the run book alone, or do a dry run yourself following only the document, step by step. Note every place they or you got stuck or had to guess. Then paste: "Here are the places someone got stuck following my run book: [paste notes]. Rewrite only those parts so a new person could follow them without asking me." Fix those parts and paste the notes and fixes as evidence.',
        'Write the approval brief (7 min). Paste this prompt: "Write a one-page brief for my manager to approve this workflow: the problem, what the workflow does, evidence from my test set, risks and how they are handled, data and tools used, and the time or quality change I measured: [paste my own measurements]. Do not add any number I did not give you." Edit and paste it as evidence.',
        "Generate your handoff pack (5 min). Ask the tutor to generate the final handoff pack from your pasted run book, test notes and approval brief. Attach it as your final artifact.",
      ],
      tools: ["chatgpt", "claude", "notion"],
    },
  },
];
