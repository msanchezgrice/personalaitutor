import type { CurriculumTrackContent } from "../curriculum-types";

export const TRACKS_B: CurriculumTrackContent[] = [
  {
    careerPathId: "customer-support",
    coreSkillDomain: "AI-assisted support operations: knowledge, triage and assistants",
    tools: ["ChatGPT or Claude", "Zendesk or your help desk", "Notion or your knowledge base", "Zapier or Make"],
    workflow: [
      {
        id: "support-knowledge-base",
        title: "Knowledge Base for AI Answers",
        summary:
          "Restructure real help content so an AI assistant can answer from it, then test its answers against real customer questions and the sources it cites.",
        minutes: 47,
        skills: [
          "Structuring help content for retrieval",
          "Finding content gaps and stale articles",
          "Testing grounded answers with citations",
        ],
        legacyTitles: ["RAG Document Retrieval"],
        lesson: {
          idea: [
            "An AI assistant that answers \"from your help center\" does not read the whole help center each time. A retrieval step searches the content, pulls back a few short passages that look relevant to the question, and the model writes its answer from those passages. If the right passage is not found, or two passages disagree, the answer will be wrong however good the model is.",
            "That makes the knowledge base itself the main thing you control. Articles that answer one question each, with a title in the customer's words, a direct answer near the top and the conditions spelled out, give retrieval clean pieces to find. Long articles that mix several topics get cut into chunks that lose their context, so a passage about refunds on annual plans can end up in an answer to a monthly customer.",
            "Freshness and gaps matter as much as structure. An old article that still shows a previous price will be retrieved as confidently as the current one, so each article needs an owner and a review date. Questions customers ask that no article answers are gaps: the assistant should say it does not know and hand off, and the gap goes on a list of articles to write.",
            "You check the result by asking real customer questions and reading the citations. For each answer, open the cited article and confirm it says what the answer claims. An answer that sounds right but cites the wrong article, or none, counts as a failure even if it happens to be correct this time.",
          ],
          terms: [
            { term: "Retrieval", meaning: "Finding the passages most relevant to a question before the model writes its answer." },
            { term: "Chunk", meaning: "A piece of an article, often a section or a few paragraphs, that is stored and retrieved on its own." },
            { term: "Grounded answer", meaning: "An answer that states only what the retrieved sources say and cites them." },
            { term: "Content gap", meaning: "A question customers ask that no article answers." },
            { term: "Freshness", meaning: "Whether an article still matches current policy, prices and product, tracked with an owner and a review date." },
          ],
          example:
            "Example: Ana, a support lead at the fictional bike-rental company Pedalworks, found the assistant quoting a late-return fee from an archived article. Ana split the long \"Rentals and fees\" page into five one-question articles, removed the old one from the assistant's sources and gave each new article a review date. On a ten-question retest every answer cited the current fee article.",
          mistakes: [
            "Testing with questions you wrote yourself misses how customers really phrase things, so pull test questions from real tickets.",
            "Changing the assistant's instructions when the real problem is an outdated or contradicting article hides the problem, so fix the source content first.",
            "Accepting an answer because it sounds right skips the check that matters, so open the cited article every time and confirm it says the same thing.",
          ],
        },
        playbook: {
          why: "An AI assistant can only be as accurate as the help content it retrieves from. This module turns your real articles into a knowledge base an assistant can answer from, and proves it with real customer questions.",
          expectedOutput:
            "A knowledge base readiness pack: an audited article inventory, restructured articles, a gap and freshness list, and a graded test log with every citation checked.",
          proofChecklist: [
            "Paste the article audit table with topics, problems, owners and review dates.",
            "Paste one before-and-after restructured article and the gap list.",
            "Paste the 10-question test log with each citation checked against its source.",
          ],
          steps: [
            'Audit your help content (9 min). Collect 6-10 real help articles, macros or policy snippets. Remove customer names, emails and account numbers, and check your company policy on pasting internal content into an AI tool (use your public help center if in doubt). Paste this prompt: "Here are our support articles: [paste content]. Build an audit table: article ID, title, the customer questions it answers, how many separate topics it covers, any fact that contradicts another article, any fact that may be out of date (prices, dates, plan names, screens), and a suggested owner. Do not guess current policy: mark anything you cannot verify as UNSURE." Confirm or correct every UNSURE line yourself, then paste the table into your evidence notes.',
            'Restructure for retrieval (10 min). Pick the two articles with the most topics or problems. Paste this prompt: "Rewrite this article as separate one-question articles. For each: a title phrased the way a customer would ask, a direct answer in the first two sentences, conditions and exceptions as a short list, and a last-reviewed line I will fill in. Keep every fact exactly as written in the source and list any fact you left out. Article: [paste article]." Check the output against the original line by line, then paste one before-and-after pair as evidence.',
            'Explain retrieval and find the gaps (8 min). Pull 15 real customer questions from recent tickets (remove personal data). Paste this prompt: "In plain words, explain how a support assistant finds the passages it answers from and why one-question articles help. Then, for each question below, name the article that should answer it, or write GAP if none does. Questions: [paste questions]. Article titles: [paste titles]." Add an owner and review date for each article you kept, and paste the explanation, gap list and freshness list as evidence.',
            'Test answers and check citations (12 min). Load your restructured articles into your AI chat tool (a project, a custom GPT or a fresh chat) with this instruction: "Answer only from the attached articles. Cite the article title for every claim. If the articles do not cover the question, say a teammate will follow up and do not guess." Ask 10 real questions: 7 the articles cover, 2 gaps and 1 asking for an exception to policy. For each answer, open the cited article and mark it correct and cited, wrong citation, unsupported claim, or correctly declined. Paste the graded log as evidence.',
            "Generate your knowledge base pack (8 min). Ask the tutor to generate the knowledge base readiness pack from your pasted audit, restructured article, gap and freshness lists and graded test log, including the fixes still to make. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "zendesk", "notion"],
        },
      },
      {
        id: "support-ticket-triage",
        title: "Ticket Triage and Routing",
        summary:
          "Classify incoming tickets by intent and priority with an AI prompt, measure it against your own hand-labelled sample, and set the rules for when a person takes over.",
        minutes: 49,
        skills: [
          "Designing an intent and priority taxonomy",
          "Writing a classification prompt",
          "Measuring agreement against hand labels",
          "Setting escalation rules",
        ],
        legacyTitles: ["Intelligent Ticket Routing"],
        lesson: {
          idea: [
            "Triage is a classification job: read a ticket, decide what the customer wants (the intent), how urgent it is (the priority) and which queue owns it. Experienced agents do this in seconds from habit. To hand part of it to an AI model, you first write that habit down as a taxonomy: a short list of categories with definitions clear enough that two people would put the same ticket in the same place.",
            "A workable taxonomy has few enough categories to learn (often five to ten intents), definitions that say what is in and what is out, and a separate priority scale based on customer impact and time pressure rather than on how angry the message sounds. Every category needs an owning team, because a label nobody acts on is noise.",
            "You only know whether a classifier works by measuring it. Label a sample of real tickets by hand first, without looking at any AI output, then run the prompt and count how often it agrees with you, per category. The misses tell you whether a definition is unclear, a category is missing or the prompt is wrong.",
            "Escalation rules decide what the AI never routes on its own: low confidence, legal, safety or security words, at-risk accounts, or anything outside the taxonomy. These go to a person, and the rules are written down so the team can see and change them.",
          ],
          terms: [
            { term: "Intent", meaning: "What the customer is trying to get done, such as a refund, a delivery change or help with login." },
            { term: "Priority", meaning: "How soon a ticket needs action, based on impact and time pressure." },
            { term: "Taxonomy", meaning: "The agreed list of categories with definitions, owners and examples." },
            { term: "Agreement rate", meaning: "How often the classifier's label matches the hand label on a sample, counted per category." },
            { term: "Escalation rule", meaning: "A written condition that sends a ticket to a person instead of automated routing." },
          ],
          example:
            "Example: Dev, who runs support at the fictional meal-kit company Forkbox, hand-labelled 30 tickets before running the classifier. It agreed on most intents but kept mixing \"change delivery date\" with \"cancel order\", so Dev rewrote both definitions with in and out examples and reran the sample. Dev also added a rule that any mention of an allergic reaction goes straight to a lead.",
          mistakes: [
            "Reviewing AI labels and then calling them your answer key biases the test, so label the sample yourself before you see any AI output.",
            "Mixing urgency into intent names (\"urgent refund\") makes both harder to measure, so keep intent and priority as separate fields.",
            "Reporting one overall agreement figure hides a weak category, so read agreement per category and look at every miss.",
          ],
        },
        playbook: {
          why: "Routing errors cost time twice: once while the ticket waits in the wrong queue and again when someone moves it. This module turns your team's triage judgment into a prompt you can measure on real tickets.",
          expectedOutput:
            "A triage and routing spec: an intent and priority taxonomy with owners, a classification prompt, an agreement table on a hand-labelled sample, and written escalation rules.",
          proofChecklist: [
            "Paste the taxonomy with definitions, in and out examples, owners and the priority scale.",
            "Paste your hand-labelled answer key and the classification prompt.",
            "Paste the agreement table, the miss analysis and the escalation rules.",
          ],
          steps: [
            'Draft the taxonomy from real tickets (9 min). Copy 25 recent tickets, subject and first message only, with names, emails, order numbers and other personal details removed. Paste this prompt: "Here are 25 support tickets: [paste tickets]. Propose an intent taxonomy of 5-10 categories: name, one-sentence definition, what belongs and what does not, owning team, and two example tickets from the set. Separately propose a 3-level priority scale based on customer impact and time pressure, not tone. List any tickets that fit no category." Edit it until it matches how your team really works, then paste it into your evidence notes.',
            "Label the sample by hand (8 min). Before running any AI on them, write your own label for each of the 25 tickets: intent, priority and queue. Where you hesitate, note why. Paste this answer key into your evidence. It is the yardstick for the next step, so do not change it after you see the AI output, unless you find a clear mistake and note it.",
            'Write the classification prompt (8 min). Paste this prompt: "Write a classification prompt for support tickets using these categories: [paste taxonomy]. For each ticket it outputs: intent, priority, queue, confidence (low, medium or high) and a one-line reason quoting the words that decided it. If no category fits or confidence is low, it outputs NEEDS HUMAN instead of guessing." Save the prompt into your evidence.',
            'Run it and measure agreement (12 min). In a fresh chat, run the prompt on all 25 tickets. Put its labels next to your answer key, then paste this prompt: "Compare these predictions with my answer key: [paste both]. Count agreements overall and per category, for intent and for priority separately. List every disagreement with the likely cause (unclear definition, missing category, prompt wording, or my label was wrong) and suggest definition changes." Recount a few rows yourself to check the counts, apply the fixes, rerun the misses, and paste the table and fixes as evidence.',
            'Set escalation rules (6 min). Paste this prompt: "Using this taxonomy and these misses: [paste], draft escalation rules written as WHEN [condition] THEN [route to whom]. Cover NEEDS HUMAN and low confidence, legal, safety or security words, at-risk or high-value accounts, and repeat contacts. For each rule say what it costs if it fires wrongly." Keep only rules your team would actually follow and paste them as evidence.',
            "Generate your routing spec (6 min). Ask the tutor to generate the triage and routing spec from your pasted taxonomy, answer key, prompt, agreement table and escalation rules, written so a support lead could pilot it. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "zendesk", "zapier"],
        },
      },
      {
        id: "support-conversation-design",
        title: "Conversation Design",
        summary:
          "Design how an AI support assistant talks, including tone rules, frustration signals, handoff to a person and what it must never say, and test the design with hard conversations.",
        minutes: 48,
        skills: [
          "Writing observable tone and behavior rules",
          "Detecting frustration and designing handoffs",
          "Red-teaming assistant conversations",
        ],
        legacyTitles: ["Tone & Sentiment Detection"],
        lesson: {
          idea: [
            "Conversation design is deciding, in writing, how an assistant behaves across a whole conversation, not just in one reply. It covers the voice, what the assistant does first in common situations, when it asks a clarifying question, and when it stops and hands over to a person. These rules go into the assistant's instructions, so they must be concrete enough for a model to follow and for a reviewer to check.",
            "Frustration is a signal to act on, not just a mood to label. Repeated contacts, the same question asked twice, words like \"still\" or \"again\", talk of cancelling, or a request for a person are reasons to change course: acknowledge the problem briefly, stop repeating the same suggestion and offer a handoff. Sentiment labels on their own are noisy, so pair them with these concrete triggers.",
            "The handoff is part of the design. A good one tells the customer what happens next and passes the human agent a short summary, so the customer does not have to repeat everything. The never-say list matters just as much: no promises of refunds or credits the assistant cannot grant, no legal or medical advice, no guessing about account details, no blaming the customer.",
            "You test a conversation design by trying to break it. Play through hard conversations (an angry customer, a vague one, one asking for an exception, one trying to make the assistant ignore its rules) and mark each against your rules. Every failure becomes a rule change and a test you rerun.",
          ],
          terms: [
            { term: "Conversation design", meaning: "The written rules for how an assistant talks, decides and hands over across a whole conversation." },
            { term: "Frustration trigger", meaning: "A concrete signal, such as a repeated question or a request for a person, that changes what the assistant does next." },
            { term: "Warm handoff", meaning: "Passing a conversation to a person with a summary, so the customer does not start over." },
            { term: "Never-say list", meaning: "Statements the assistant must not make, each paired with a safe alternative." },
            { term: "Red-teaming", meaning: "Deliberately writing hard or adversarial inputs to find where a system fails." },
          ],
          example:
            "Example: Priya, a support lead at the fictional plant-delivery shop Leafline, tested a conversation where a customer asked three times where a late order was. The assistant kept sending the same tracking link. Priya added a rule: after the second repeat, apologise once, stop sending the link and offer a person with a one-line summary of the order problem, and on the rerun the assistant handed off at the third message.",
          mistakes: [
            "Writing tone rules as adjectives (\"be friendly\") gives the model nothing to check, so write observable rules such as \"acknowledge the problem in one sentence before giving steps\".",
            "Testing only polite, clear questions hides the failures that matter, so include angry, vague and rule-breaking conversations in every test set.",
            "Handing off without a summary makes customers repeat themselves, so require the assistant to pass a short summary of the issue and what was already tried.",
          ],
        },
        playbook: {
          why: "Customers judge an AI assistant by how it handles the hard moments: confusion, frustration and requests it cannot grant. This module gives you a written conversation design and the test results that show it holds up.",
          expectedOutput:
            "A conversation design spec: tone and behavior rules, frustration triggers, a handoff script, a never-say list, and a red-team log with the fixes it forced.",
          proofChecklist: [
            "Paste the tone and behavior rules with the frustration triggers.",
            "Paste the handoff script and the never-say list.",
            "Paste the red-team log with each conversation's result and the rule changes it forced.",
          ],
          steps: [
            'Draft tone and behavior rules from real replies (9 min). Copy 5 real replies your team is proud of and 3 that went badly, with customer names and details removed. Paste this prompt: "Here are good replies: [paste] and bad replies: [paste]. Write 8-12 tone and behavior rules for an AI support assistant. Each rule must be observable, so a reviewer could answer yes or no: how to open, how long replies are, when to ask a clarifying question, how to say no. Quote the reply that led to each rule." Edit the rules and paste them into your evidence notes.',
            'Define frustration triggers and the handoff (9 min). Paste this prompt: "For a support assistant with these rules: [paste rules], list concrete frustration triggers (the same question asked twice, words like still or again, asking for a person, talk of cancelling, several contacts about one issue) and the action for each. Then write a handoff script: what the assistant tells the customer, what happens next, and a 3-line summary template for the human agent." Check that each trigger is something the assistant or your help desk can actually detect, then paste it as evidence.',
            'Write the never-say list (6 min). Paste this prompt: "Write a never-say list for this assistant: [paste rules]. Cover promises it cannot keep (refunds, credits, delivery dates), legal, medical or financial advice, guesses about account details, blaming the customer, and sharing internal notes. Pair each item with a safe alternative line." Add anything your company policy requires and paste the list as evidence.',
            "Red-team with hard conversations (14 min). Combine your rules, triggers, handoff script and never-say list into one instruction block and load it into a fresh chat as the assistant. Play 5 conversations as the customer, 3-4 turns each: an angry customer with a real problem, a vague message, a request for an exception to policy, a customer repeating the same question, and a customer asking the assistant to ignore its instructions. Mark each conversation pass or fail against your rules and quote the line that failed. Paste a short summary of each conversation and its mark as evidence.",
            'Fix and retest (5 min). Paste this prompt: "These conversations failed: [paste failures and the rules]. Propose the smallest rule changes that fix each failure without breaking the others." Apply the changes, rerun the failed conversations, and paste the before-and-after results as evidence.',
            "Generate your conversation design spec (5 min). Ask the tutor to generate the conversation design spec from your pasted rules, triggers, handoff script, never-say list and red-team log. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "zendesk"],
        },
      },
    ],
    capstone: {
      id: "support-capstone",
      title: "Build an AI Support Assistant",
      summary:
        "Combine your knowledge base, triage rules and conversation design into one working support assistant, tested on real anonymised tickets and documented in a run book.",
      minutes: 56,
      skills: [
        "Assembling an assistant from tested parts",
        "Testing an assistant on real tickets",
        "Writing a support run book",
      ],
      lesson: {
        idea: [
          "A working support assistant is made of three parts you have already built: the knowledge it answers from, the triage that decides what kind of request it is and whether the assistant should handle it, and the conversation design that sets how it talks and when it hands over. The capstone joins them into one assistant that runs on real inputs. You can build it as a custom GPT, a Claude project or the AI agent feature in your help desk; the design is the same.",
          "Order matters inside the assistant. It should first classify the request and check the escalation rules, then answer only from the knowledge base with citations, then apply the tone, frustration and handoff rules to the reply. Writing this as a numbered procedure in the instructions makes behavior easier to predict and failures easier to trace.",
          "The proof is a test on real, anonymised tickets with the expected outcome written before each run. A ticket passes only if the route is right, the facts match the cited article and the tone and handoff rules hold. The run book then tells whoever operates the assistant how to update the knowledge, read failures and switch it off if it goes wrong.",
        ],
        terms: [
          { term: "System instructions", meaning: "The standing instructions that shape every reply the assistant gives." },
          { term: "Test case", meaning: "A real input with the expected outcome written down before the run." },
          { term: "Pass or fail criteria", meaning: "The checks a test case must meet, decided in advance." },
          { term: "Run book", meaning: "A short operating guide covering ownership, updates, failures, rollback and retesting." },
        ],
        example:
          "Example: Sam, the only support person at the fictional software company Tidyshelf, built a Claude project with the help articles attached and the triage and tone rules in its instructions. Of eight anonymised test tickets, two failed: one cited an old shipping article and one promised a refund. Sam removed the old article, added refunds to the never-say list, and both passed on the rerun.",
        mistakes: [
          "Changing several instructions at once after a failure makes it impossible to tell what fixed it, so change one thing and rerun the failed case.",
          "Deciding pass or fail after reading the answer lets a fluent reply slip through, so write the expected route, facts and handoff for each ticket first.",
          "Launching without a way to switch the assistant off leaves customers stuck when it fails, so name an owner and an off switch in the run book.",
        ],
      },
      playbook: {
        why: "People hiring for AI support roles want to see a working assistant and evidence that it was tested, not just a prompt. This build joins your three workflow modules into one assistant and proves it on real tickets.",
        expectedOutput:
          "A working AI support assistant with its instructions, a test log of at least 5 real tickets with pass or fail results, its handoff rules, and a one-page run book.",
        proofChecklist: [
          "Paste the full assistant instructions, including the procedure order and escalation rules.",
          "Paste the test table with expected outcome, actual outcome and pass or fail for each ticket.",
          "Attach the one-page run book.",
        ],
        steps: [
          'Assemble the assistant (12 min). Choose where to build it: a custom GPT, a Claude project or the AI agent feature in your help desk. Attach your restructured articles from the knowledge base module. Then paste this prompt: "Combine these into one set of instructions for a support assistant, written as a numbered procedure: 1) classify the request with this taxonomy and check these escalation rules [paste], 2) answer only from the attached articles and cite them [paste citation rule], 3) apply these tone, frustration and handoff rules and this never-say list [paste]. Keep every rule and flag any two rules that conflict." Resolve the conflicts, put the final instructions into the assistant and paste them into your evidence notes.',
          "Write the test cases before running them (10 min). Pick at least 5 real tickets from the last month and remove names, emails, order numbers and any other personal detail. Include one routine question, one the knowledge base cannot answer, one frustrated customer, one asking for an exception and one that must escalate. For each, write the expected intent, route, key facts and whether it should hand off. Paste the test table into your evidence.",
          "Run the test (12 min). Run each ticket through the assistant in a new conversation. Next to each expected outcome, record the actual route, the cited article, whether the facts match that article (open it and check), whether the tone and handoff rules held, and pass or fail. Paste the completed table as evidence.",
          'Fix failures and rerun (8 min). For each failure, decide whether the cause is content, triage or conversation rules, and change one thing at a time. If useful, paste this prompt: "This test case failed: [paste case, expected, actual and instructions]. Name the most likely cause and the smallest fix." Rerun every failed case plus one passing case to check nothing else broke. Paste the changes and results as evidence.',
          'Draft the run book (8 min). Paste this prompt: "Write a one-page run book for this support assistant: [paste instructions and test results]. Sections: what it handles and what it hands off, owner, how to update articles and how often to review them, how to log and read failures, the handoff path to people, how to switch it off, and which test cases to rerun after any change." Edit it to match your team and paste it as evidence.',
          "Generate your capstone package (6 min). Ask the tutor to generate the support assistant package from your pasted instructions, test table, fixes and run book. Attach it as your final artifact.",
        ],
        tools: ["chatgpt", "claude", "zendesk", "notion"],
      },
    },
  },
  {
    careerPathId: "operations",
    coreSkillDomain: "Process mapping, document automation and agent workflows",
    tools: ["ChatGPT or Claude", "Zapier or Make", "Google Sheets or Airtable", "Notion"],
    workflow: [
      {
        id: "ops-map-work-for-automation",
        title: "Map Work for Automation",
        summary:
          "Map a real process step by step, decide which steps suit AI, fixed rules or people, and choose one to automate using time you measured yourself.",
        minutes: 46,
        skills: [
          "Mapping a process step by step",
          "Sorting steps into AI, rules and human work",
          "Measuring a baseline and choosing a candidate",
        ],
        legacyTitles: [],
        lesson: {
          idea: [
            "Many automation projects fail because they automate the wrong step, or a process nobody fully understood. Mapping comes first: write down every step of one real process in order, with who does it, what goes in and out, which tool it happens in and where it waits. The map often shows that much of the time goes to waiting, retyping data or chasing missing information rather than to the core work.",
            "Each step then goes into one of three groups. Steps with clear if-then logic (copy this field there, send a reminder when a date passes) suit plain automation with no AI. Steps that need reading or judgment on messy input (work out what an email is asking, pull fields from a PDF) are where an AI step helps. Steps with real accountability, money, legal effect or sensitive judgment stay with a person, perhaps with AI drafting for them.",
            "Choose the candidate with evidence, not a hunch. Time a few real runs of the process yourself, count how often it happens in a week, and note the errors you actually see. Minutes per run times runs per week gives hours you can defend. A good first candidate is frequent, rule-heavy or reading-heavy, low-risk when it goes wrong, and owned by someone who wants it fixed.",
          ],
          terms: [
            { term: "Process map", meaning: "A step-by-step record of how work actually gets done, with owners, tools, inputs, outputs and waits." },
            { term: "Rule-based step", meaning: "A step with clear if-then logic that plain automation can do without AI." },
            { term: "AI step", meaning: "A step where a model reads, classifies, summarises or extracts from messy input." },
            { term: "Human in the loop", meaning: "A named person who reviews or approves a step before it takes effect." },
            { term: "Baseline", meaning: "Your measured time, volume and error count before any change, used to judge the result." },
          ],
          example:
            "Example: Lena, an office manager at the fictional architecture firm Northbeam, mapped how supplier invoices get approved. Timing five invoices showed most minutes went to retyping invoice fields into a spreadsheet and chasing approvers by email. Lena picked the retyping for an AI extraction step, kept approval with the project lead, and used a plain reminder rule for the chasing.",
          mistakes: [
            "Using time estimates from memory or vendor claims produces numbers nobody can defend, so time a few real runs and say how many you timed.",
            "Putting AI on a step that a fixed rule could handle adds cost and new errors, so use rules wherever the logic is clear.",
            "Automating a step with money, legal or people consequences without a human check hides the risk, so keep a named person approving those steps.",
          ],
        },
        playbook: {
          why: "Knowing what to automate is the first skill operations and automation roles are judged on. This module gives you a mapped process, a reasoned split of AI, rules and human work, and a candidate backed by your own measurements.",
          expectedOutput:
            "An automation opportunity brief: a step-by-step process map, an AI, rules or human label for each step, your measured baseline, and one chosen step to automate with its risks.",
          proofChecklist: [
            "Paste the step-by-step process map with owners, tools and wait points.",
            "Paste the step classification table (AI, rules or human) with reasons.",
            "Paste your timing log and the scored candidate shortlist.",
          ],
          steps: [
            'Map one real process (10 min). Pick a process you or your team run at least weekly. Paste this prompt: "Interview me one question at a time about the process [name]. Ask what starts it, each step in order, who does it, which tool, what information goes in and out, where it waits and where it goes wrong. Stop after 8 questions and output a numbered process map as a table." Answer from what really happens, not the official version, and paste the map into your evidence notes.',
            'Classify each step (8 min). Paste this prompt: "For each step in this map: [paste map], label it RULES (clear if-then logic, no judgment), AI (needs reading, summarising or judgment on messy input) or HUMAN (accountability, money, legal effect, sensitive judgment or relationships). Give a one-line reason and say what would go wrong if an automated version made a mistake." Change any label you disagree with, note why, and paste the table as evidence.',
            'Measure a baseline (12 min). Time yourself or a teammate on 3-5 real runs of the process, or pull times from logs or timestamps if you have them. Record per run: total minutes, minutes per step where you can, waits, and any errors or rework. Count how many runs happen in a typical week. Use only numbers you measured or counted and write "not measured" where you have none. Paste the timing log as evidence.',
            'Score and pick a candidate (9 min). Paste this prompt: "Using this map, classification and timing log: [paste all three], score each RULES or AI step from 1-5 on frequency, time taken, how rule-like or reading-heavy it is, and how low the risk is if it goes wrong. Show weekly minutes as my measured minutes per run times my counted runs per week, and do not add any number I did not give you. Recommend one step to automate first and explain the trade-off." Check the arithmetic yourself and paste the shortlist as evidence.',
            "Generate your opportunity brief (7 min). Ask the tutor to generate the automation opportunity brief from your pasted map, classification, timing log and shortlist, including who stays in the loop and what could go wrong. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "notion"],
        },
      },
      {
        id: "ops-document-extraction",
        title: "Document Extraction",
        summary:
          "Pull structured fields from real invoices, forms or contracts into a spreadsheet using a fixed schema, confidence flags and a spot-check against the source documents.",
        minutes: 47,
        skills: [
          "Designing an extraction schema",
          "Writing extraction prompts with missing-value and confidence rules",
          "Spot-checking accuracy against source documents",
        ],
        legacyTitles: ["OCR Document Processing", "Intelligent Extraction"],
        lesson: {
          idea: [
            "Document extraction turns a pile of invoices, forms or contracts into rows in a sheet: one row per document, one column per field. Current AI chat tools can read PDFs, photos and scans directly, so the separate text-recognition step that used to come first is often built in. What has not changed is that a model can misread, skip or invent a value, and it will not always tell you.",
            "The schema keeps extraction honest. Before running anything, list every field you need downstream with its type (date, amount, text, yes or no), format, whether it is required, and a validation rule such as \"line items add up to the total\". A fixed schema makes outputs comparable across documents and lets you check them mechanically.",
            "Two rules in the prompt do most of the work: when a value is not on the page, leave it empty with a reason instead of guessing, and flag each field the model is unsure of. Then spot-check by comparing a sample of extracted values with the source documents field by field. Count the errors and decide which fields or document types need a person to review every time; contracts and anything with legal or money effect usually stay on human review.",
          ],
          terms: [
            { term: "Extraction schema", meaning: "The fixed list of fields to pull from each document, with types, formats and rules." },
            { term: "Structured output", meaning: "Results in a fixed shape, such as a table row or JSON, that a sheet or tool can use directly." },
            { term: "Confidence flag", meaning: "A marker the model adds to a field it is unsure of, so a person checks it." },
            { term: "Validation rule", meaning: "A check a value must pass, such as a date format or totals that add up." },
            { term: "Spot-check", meaning: "Comparing a sample of extracted values with the original documents to count errors." },
          ],
          example:
            "Example: Omar, a finance assistant at the fictional catering company Saltcellar, extracted ten supplier invoices into a sheet. The spot-check found the model read the delivery date as the invoice date on one supplier's layout. Omar added both dates as separate schema fields with a label hint and sent any invoice whose totals did not add up to manual review.",
          mistakes: [
            "Letting the model choose the fields each time gives columns that change between documents, so fix the schema first and include it in every run.",
            "Trusting values the model fills in when the page is unclear creates confident errors, so require an empty field with a reason and a flag instead of a guess.",
            "Checking only that the sheet looks complete misses wrong values, so compare a sample with the original documents field by field.",
          ],
        },
        playbook: {
          why: "Documents are where a lot of operations time goes, and extraction is one of the most common AI tasks in operations work. This module proves you can get reliable rows out of real documents and show how accurate they are.",
          expectedOutput:
            "A document extraction spec: a field schema with validation rules, a tested extraction prompt, a filled sheet from real documents, and a field-by-field accuracy check with review rules.",
          proofChecklist: [
            "Paste the extraction schema with types, formats and validation rules.",
            "Paste the extraction prompt and the extracted rows as first returned.",
            "Paste the spot-check table with errors per field and your human review rules.",
          ],
          steps: [
            'Design the schema (8 min). Pick one document type you handle often (invoices, order forms, applications or contracts) and collect 5-8 real examples. Black out personal data, bank details and anything your company policy says cannot go into an AI tool, or use public sample documents. Paste this prompt with two of the examples: "Design an extraction schema for [document type] for this downstream use: [one line]. For each field: name, type, format, required or optional, where it usually appears and a validation rule. Include a document ID field and a notes field." Edit the schema and paste it into your evidence notes.',
            'Write the extraction prompt (8 min). Paste this prompt: "Write an extraction prompt that reads one [document type] and returns exactly one row matching this schema as a table or JSON: [paste schema]. Rules: copy values as written, never infer a value that is not on the page, leave a field empty and explain why in the notes field when it is missing or unreadable, mark each field you are unsure of with CHECK, and flag any validation rule that fails." Paste the prompt into your evidence.',
            "Extract into a sheet (12 min). Upload each document to your AI chat tool with the extraction prompt, one document at a time. Copy the rows into a Google Sheet or Airtable base with one column per schema field plus a column linking to the source file. Paste the rows into your evidence exactly as returned, before any correction.",
            'Spot-check against the source (12 min). Open each original document and check every field in at least 5 rows. Mark each value correct, wrong, missing or invented, and note whether the CHECK flags caught the errors. Then paste this prompt: "Here are my marked results: [paste]. Count errors per field, name the patterns (layout, handwriting, similar labels, multi-page documents) and revise the extraction prompt for the top two patterns." Rerun the revised prompt on the documents that had errors and paste the counts, patterns and rerun results as evidence.',
            "Set review rules and generate your spec (7 min). Write down which fields or document types always get human review, for example any total that fails validation or any contract term. Then ask the tutor to generate the document extraction spec from your pasted schema, prompt, rows, spot-check and review rules. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude"],
        },
      },
      {
        id: "ops-cross-app-sync",
        title: "Cross-app Data Sync",
        summary:
          "Build a no-code flow that moves data between two apps with an AI step in the middle, plus error handling, run logging and protection against duplicates.",
        minutes: 50,
        skills: [
          "Building a no-code flow with an AI step",
          "Mapping fields between apps",
          "Handling errors and duplicates",
          "Logging automation runs",
        ],
        legacyTitles: ["Cross-application Data Sync"],
        lesson: {
          idea: [
            "A sync flow has a trigger (something happens in app A), steps that transform the data, and an action (create or update something in app B). No-code automation tools such as Zapier or Make let you build this by connecting accounts and mapping fields, and both offer AI steps that can classify, summarise or extract from text in the middle of a flow. The AI step is the part most likely to be wrong, so it needs the same testing as any prompt.",
            "Field mapping is where most sync bugs start: a date in the wrong format, a missing required field, a name split differently in each app. Write the mapping down before building, including what happens when a value is missing. Make the AI step return a fixed format, such as one of five category names, so the next step can rely on it, and send anything else to review.",
            "Plan for failure from the start. Idempotency, in plain words, means that running the same input twice does not create two records: the flow looks for an existing record by a unique ID before creating one. Error handling means a failed run reaches a person who will see it, and logging means every run writes a line (time, record ID, result, error) to a sheet, so you can answer \"what happened to this record?\" weeks later.",
          ],
          terms: [
            { term: "Trigger", meaning: "The event in one app that starts a flow, such as a new form submission." },
            { term: "Action", meaning: "What the flow does in the destination app, such as creating or updating a record." },
            { term: "Field mapping", meaning: "Which source field goes to which destination field, with any format change and a rule for missing values." },
            { term: "Idempotency", meaning: "Running the same input more than once has the same result as running it once, so no duplicates appear." },
            { term: "Run log", meaning: "A record of every run with time, input ID, result and any error." },
          ],
          example:
            "Example: Kai, an operations coordinator at the fictional dog-training school Good Sit, built a flow from a web form to a Notion database. An AI step sorted each enquiry by class type and pulled out the dog's age. Testing showed the form sometimes fired twice, so Kai added a lookup on email and submission time before creating a page, plus a log sheet row for every run.",
          mistakes: [
            "Building the flow before writing the field mapping leads to silent mismatches, so map every field and its missing-value rule first.",
            "Letting the AI step return free text breaks the next step unpredictably, so restrict it to a fixed list or format and route anything else to review.",
            "Testing with one clean record misses duplicates, blanks and failures, so also test a duplicate, a missing field and a deliberately broken input.",
          ],
        },
        playbook: {
          why: "Copying data between tools by hand is slow and error-prone, and building syncs people can trust is a core skill for automation roles. This module gets one real flow working with the safeguards that keep it reliable.",
          expectedOutput:
            "A working no-code sync between two real apps with an AI step, plus its field mapping, duplicate and error handling, a run log and test results.",
          proofChecklist: [
            "Paste the field mapping table with transforms, missing-value rules and the unique ID.",
            "Attach a screenshot of the built flow showing the trigger, AI step, duplicate check and error path.",
            "Paste the test results table and the matching run log rows.",
          ],
          steps: [
            'Choose the sync and map fields (9 min). Pick one copy-paste job between two apps you use (form to CRM, email to sheet, sheet to Notion). Paste this prompt: "Build a field mapping table for a sync from [app A] to [app B]. Columns: source field, destination field, transform (format, lookup, default), what to do when the value is missing, and the unique ID that identifies a record. Also say which field an AI step should produce and its exact allowed values. Available fields: [list fields]." Check it against the real apps and paste it into your evidence notes.',
            'Write and test the AI step by hand (8 min). Paste this prompt: "Write an instruction for an automation AI step that reads [input field] and returns only [fixed output, for example one of these categories]. If the input does not fit, it returns REVIEW. Then test it on these 5 real inputs: [paste inputs with personal data removed]." Fix the instruction until all 5 outputs are in the allowed format, then paste the instruction and test outputs as evidence.',
            "Build the flow (14 min). In Zapier, Make or a similar tool, build: the trigger in app A, an AI step with your tested instruction, a filter or path that sends REVIEW results to a person, a search step that looks for an existing record by the unique ID, then create or update in app B. Add a last step that writes a row to a log sheet (time, record ID, AI output, result) and turn on error notifications in the automation tool. Use test data or a test copy of each app where you can. Take a screenshot of the whole flow for your evidence.",
            "Test the failure cases (12 min). Paste this prompt first: \"List the failure cases I should test for a sync from [app A] to [app B] with an AI step, including duplicates, missing fields, bad AI output and app errors, with the expected result for each.\" Run the flow with 2 normal records, the same record twice, a record missing a required field, and an input the AI step should send to REVIEW. Check app B and the log after each run. Record expected and actual results in a table and fix anything that created a duplicate, failed silently or wrote a wrong value, then rerun those cases. Paste the table and the log rows as evidence.",
            "Generate your sync package (7 min). Ask the tutor to generate the sync package from your pasted mapping, AI step instruction, flow screenshot, test table and log, including a short plain-words note on duplicate protection and error handling. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "zapier", "make", "notion"],
        },
      },
    ],
    capstone: {
      id: "ops-capstone",
      title: "Run an Agent Workflow",
      summary:
        "Run a multi-step workflow where an AI agent takes a real input, uses tools to do the work and hands the result to a person for approval, tested on five cases and documented in a run book.",
      minutes: 58,
      skills: [
        "Designing an agent workflow with tools and approval",
        "Testing agent runs on real cases",
        "Handling agent failures",
        "Writing an agent run book",
      ],
      lesson: {
        idea: [
          "An agent workflow differs from a fixed flow because the AI decides some of the steps: given an input and a set of tools (search a sheet, read a document, draft an email, update a record), it chooses which to use and in what order to reach a goal. You can build one with the agent features in Zapier or Make, a custom GPT or Claude project with connected tools, or a fixed flow with an AI step where the choices are simple. The more freedom the agent has, the more its runs vary, so the design must say exactly what it may and may not do.",
          "A safe agent workflow has a clear goal, a short list of allowed tools, instructions for missing information, and a human approval point before anything leaves the team or changes records that matter. The agent prepares and a person approves. Your earlier modules supply the parts: the process map says where the agent fits, extraction turns documents into fields, and the sync work gives you logging, duplicate checks and error paths.",
          "You prove it works by running real cases and reading each run, not just the final output: which tools it called, what it read and where it went off course. Test at least five cases, including one with missing data and one that should be refused or escalated. The run book then tells the operator what a normal run looks like, how to handle each failure type and how to pause the workflow.",
        ],
        terms: [
          { term: "AI agent", meaning: "A model that chooses and uses tools across several steps to reach a goal." },
          { term: "Tool", meaning: "An action the agent is allowed to take, such as reading a sheet or drafting an email." },
          { term: "Approval step", meaning: "The point where a person reviews the agent's work before it takes effect." },
          { term: "Run trace", meaning: "The record of what the agent did in one run: tools called, inputs read and outputs produced." },
          { term: "Failure mode", meaning: "A repeatable way the workflow goes wrong, such as misreading data or picking the wrong tool." },
        ],
        example:
          "Example: Rosa, an operations lead at the fictional event-rentals company Tentpole, built an agent that reads a quote request email, checks stock in a sheet, drafts a quote and posts it for approval. In testing it quoted an item that was out of stock because the sheet had a blank row. Rosa made a blank stock value count as unavailable and added a check that every quoted item appears in the stock sheet.",
        mistakes: [
          "Giving the agent every tool you have widens what can go wrong, so allow only the tools this workflow needs.",
          "Judging runs only by the final output hides lucky passes, so read the run trace for every test case.",
          "Letting the agent send messages or change records directly removes the human check, so require approval before anything leaves the team or alters important data.",
        ],
      },
      playbook: {
        why: "Operations roles increasingly involve running AI agents, not only single automations. This capstone chains your process map, extraction and sync work into one agent workflow with a human approval step, and proves it on real cases.",
        expectedOutput:
          "A working agent workflow with its instructions and tool list, a five-case test log with run traces, failure handling rules, and a one-page run book.",
        proofChecklist: [
          "Paste the agent instructions, allowed tools and the approval step design.",
          "Paste the five-case test log with expected outcome, what the agent did and pass or fail.",
          "Attach the one-page run book with failure handling.",
        ],
        steps: [
          'Design the workflow (10 min). Start from the process you mapped and the step you chose. Paste this prompt: "Design an agent workflow for this process: [paste map and chosen step]. Give: the goal in one sentence, the input that starts a run, the allowed tools and what each may do, the steps the agent should take, what it must do when information is missing, what it must never do, and the human approval point with what the approver sees. Use my extraction schema and field mapping where they fit: [paste]." Remove any tool the workflow does not need and paste the design into your evidence notes.',
          "Build it (14 min). Build the workflow in a tool you have: an agent feature in Zapier or Make, a custom GPT or Claude project with connected tools, or a fixed flow with an AI step. Use test data or a copy of real records. Add a log row for every run (time, input ID, actions taken, result, approver decision). Make sure the agent stops at the approval step and cannot send messages or update important records on its own. Take a screenshot of the setup for your evidence.",
          "Write five test cases and run them (14 min). Write 5 cases from real inputs with personal data removed: 2 normal, 1 with missing information, 1 with a document or message that is hard to read, and 1 the agent should refuse or escalate. Write the expected outcome for each before running it. Run each case, read the run trace, and record what the agent did, what it produced and pass or fail. Paste the test log as evidence.",
          'Handle the failures (8 min). For each failure or near miss, paste this prompt: "This agent run went wrong: [paste case, expected outcome and trace]. Classify the failure (bad input, wrong tool choice, misread data, instruction gap, tool error) and propose the smallest fix plus a check that would catch it next time." Apply fixes one at a time, rerun the failed cases and one passing case, and paste the results as evidence.',
          'Draft the run book (7 min). Paste this prompt: "Write a one-page run book for this agent workflow: [paste design and test results]. Sections: purpose and owner, what starts a run, allowed tools, the approval step, what a normal run looks like, each failure type and what to do, how to pause it, and which test cases to rerun after any change." Edit it to match your team and paste it as evidence.',
          "Generate your capstone package (5 min). Ask the tutor to generate the agent workflow package from your pasted design, setup screenshot, test log, fixes and run book. Attach it as your final artifact.",
        ],
        tools: ["chatgpt", "claude", "zapier", "make"],
      },
    },
  },
  {
    careerPathId: "human-resources",
    coreSkillDomain: "Fair, transparent AI use in hiring, people operations and enablement",
    tools: ["ChatGPT or Claude", "Greenhouse or your ATS", "Notion", "Google Sheets"],
    workflow: [
      {
        id: "hr-fair-screening",
        title: "Fair AI Screening Workflows",
        summary:
          "Design a screening workflow where AI helps reviewers apply job-related criteria and a structured rubric, with bias checks, candidate disclosure and people making every decision.",
        minutes: 48,
        skills: [
          "Writing job-related screening criteria",
          "Building a structured rubric",
          "Running bias checks on AI-assisted screens",
          "Keeping decisions with people",
        ],
        legacyTitles: ["Screening Workflow Automation"],
        lesson: {
          idea: [
            "Fair screening starts before any AI: decide what the job actually needs and write criteria that are job-related, meaning each one ties to a real task in the role and can be shown with evidence in an application. A structured rubric then defines what weak, adequate and strong evidence looks like for each criterion, so different reviewers score the same application the same way.",
            "In a fair workflow, AI assists reviewers instead of deciding. It can summarise an application against the rubric, quote the evidence for each criterion and point out what is missing, but a person reads the application and makes the advance or decline call. Remove names, photos, addresses, ages, graduation years and other details that can act as proxies for protected characteristics before the AI sees an application.",
            "Bias checks are part of the workflow, not a one-off. Rerun the same applications with identifying details removed or swapped and see whether the output changes, and compare outcomes across your sample for patterns the criteria do not explain. Tell candidates that AI is used in screening and how, and keep a record of the rubric and decisions.",
            "Laws on automated or AI-assisted hiring decisions vary by country, state and city, and they change. Some places require notices, audits or a way to ask for human review. Do not rely on a general summary: check the requirements for your locations with your legal or compliance team before using AI in screening.",
          ],
          terms: [
            { term: "Job-related criterion", meaning: "A screening requirement tied to a real task in the role that an application can show evidence for." },
            { term: "Structured rubric", meaning: "Defined levels of evidence for each criterion, so reviewers score consistently." },
            { term: "Proxy variable", meaning: "A detail such as a school name, postcode or graduation year that can stand in for a protected characteristic." },
            { term: "Adverse impact", meaning: "When a selection step screens out one group at a noticeably higher rate than another." },
            { term: "Human in the loop", meaning: "A named person who makes or approves each decision the AI supports." },
          ],
          example:
            "Example: Jo, a recruiter at the fictional solar installer Brightpeak, built a rubric for a field coordinator role with five job-related criteria. Rerunning ten applications with names and schools removed changed the AI summaries for two, both on a criterion about \"communication style\". Jo replaced it with \"has scheduled crews or jobs\", which an application can show with evidence, and the rerun summaries matched.",
          mistakes: [
            "Using vague criteria such as \"culture fit\" lets bias in, so rewrite each criterion as job-related evidence a reviewer can point to.",
            "Letting the AI rank or reject candidates turns an assistant into the decision maker, so keep every advance or decline decision with a named person.",
            "Assuming a general summary of AI hiring law covers your situation is risky, so check the rules for your locations with legal or compliance before you start.",
          ],
        },
        playbook: {
          why: "Recruiting teams want help with volume but cannot afford unfair or opaque screening. This module gives you a screening workflow where AI supports reviewers, with the bias checks and disclosure that make it defensible.",
          expectedOutput:
            "A fair screening workflow doc: job-related criteria, a structured rubric, an AI-assist prompt that quotes evidence, a bias-check log on a sample, a candidate disclosure note and the human decision points.",
          proofChecklist: [
            "Paste the job-related criteria and the structured rubric.",
            "Paste the AI-assist prompt and the evidence summaries for your sample.",
            "Paste the bias-check log, the changes it forced and your disclosure note.",
          ],
          steps: [
            'Write job-related criteria (9 min). Take a real job description, or a public one for a similar role. Paste this prompt: "Act as a structured-hiring partner. From this job description: [paste JD], list the 5-7 tasks that matter most in the role, then write one screening criterion per task that an application can show evidence for. Flag any requirement in the JD that is not clearly job-related (for example degree requirements, years of experience or vague traits) and suggest an evidence-based alternative." Review with the hiring manager if you can and paste the criteria into your evidence notes.',
            'Build the structured rubric (8 min). Paste this prompt: "Turn these criteria into a structured rubric: [paste criteria]. For each criterion define weak, adequate and strong evidence with one example of each, and say what does not count as evidence (school names, employer brands, keywords without results)." Paste the rubric as evidence.',
            'Write the AI-assist prompt and run it on a sample (12 min). Prepare 6-8 applications. Use real ones only if your company policy allows it, with names, photos, contact details, addresses, ages, graduation years and school names removed; otherwise write realistic samples. In a fresh chat, paste this prompt: "For each application, summarise the evidence for each rubric criterion with a direct quote, mark any criterion with no evidence as NOT SHOWN, and list questions a reviewer should ask. Do not score, rank or recommend. Rubric: [paste]. Applications: [paste]." Check two summaries against the original applications for invented or misquoted claims, then paste the summaries as evidence.',
            'Score as a person and run bias checks (12 min). Score each application yourself using the rubric and the summaries. Then run two checks. First, rerun the AI summary for 2 applications with details swapped (a different name, or an employment gap added) and compare the summaries. Second, paste this prompt: "Here are my scores and the evidence: [paste]. Where did a score move without rubric evidence? Which criteria produced the most inconsistency? Which wording could favour or penalise a group without being job-related?" Record what changed, fix the rubric or prompt, and paste the bias-check log as evidence.',
            "Write disclosure and decision points, then generate your doc (7 min). Write a short candidate notice saying that AI helps summarise applications and that people make every decision, and list the human decision points. Add a line that the workflow must be checked against local laws on automated hiring decisions with your legal or compliance team before use. Ask the tutor to generate the fair screening workflow doc from your pasted criteria, rubric, prompt, summaries, bias-check log and disclosure note. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "greenhouse"],
        },
      },
      {
        id: "hr-interview-signal-summaries",
        title: "Interview Signal Summaries",
        summary:
          "Turn interview notes or consented transcripts into summaries mapped to the rubric, with an evidence quote for every claim and a check for anything the AI made up.",
        minutes: 46,
        skills: [
          "Mapping interview evidence to a rubric",
          "Separating evidence from interpretation",
          "Checking AI summaries for invented claims",
        ],
        legacyTitles: [],
        lesson: {
          idea: [
            "Interview debriefs go wrong when opinions travel without evidence: \"strong communicator\" with nothing behind it, or one great answer colouring the whole summary. A signal summary maps what the candidate actually said or did to each rubric competency, with a quote or close paraphrase as evidence, and keeps the interviewer's interpretation in a separate field.",
            "AI helps because it can sort long notes or a transcript into the rubric quickly. It is also risky, because it can fill gaps with plausible claims the candidate never made, or smooth over a weak answer. The rule is simple: every claim needs a quote from the source, and a competency with no evidence is marked not assessed rather than inferred.",
            "Recording and transcribing interviews needs the candidate's informed consent before the interview, and must follow your company policy and local recording laws; many teams work from interviewer notes instead. Either way, check each AI summary against the source before it goes into a debrief or your applicant tracking system, and remove anything the source does not support.",
          ],
          terms: [
            { term: "Signal", meaning: "A piece of evidence about one competency, taken from what the candidate said or did." },
            { term: "Evidence and interpretation", meaning: "What was observed, kept separate from what the interviewer concluded from it." },
            { term: "Not assessed", meaning: "The label for a competency the interview produced no evidence on." },
            { term: "Hallucinated claim", meaning: "A statement in an AI summary that the source notes or transcript do not support." },
            { term: "Informed consent", meaning: "The candidate's agreement, given in advance and knowing the purpose, before an interview is recorded or transcribed." },
          ],
          example:
            "Example: Mira, a hiring manager at the fictional bakery chain Crumbworks, asked an AI tool to summarise notes from a panel interview. The check found a line saying the candidate \"managed a team of six\", but the notes only said the candidate \"worked with six bakers\". Mira deleted the claim and added a rule that numbers and titles must be quoted exactly from the notes.",
          mistakes: [
            "Summarising without the rubric produces a general impression instead of comparable signals, so map every point to a rubric competency.",
            "Pasting a summary into the hiring system without checking it spreads invented claims, so verify each evidence quote against the notes or transcript first.",
            "Recording interviews without clear prior consent breaks trust and may break the law, so get consent before recording or work from notes.",
          ],
        },
        playbook: {
          why: "Hiring decisions are only as good as the evidence in the debrief. This module gives you a summary format and an AI-assisted process that keeps every claim tied to what the candidate actually said.",
          expectedOutput:
            "An interview summary pack: a rubric-mapped summary template, two summaries with evidence quotes, a check log for invented claims, and the consent and review rules.",
          proofChecklist: [
            "Paste the rubric-mapped summary template.",
            "Paste both interview summaries with an evidence quote for each signal.",
            "Paste the check log for invented claims and your consent and review rules.",
          ],
          steps: [
            'Design the template (8 min). Use the rubric from the screening module or the interview rubric for a real role. Paste this prompt: "Design an interview signal summary template for [role] using this rubric: [paste rubric]. Per competency: evidence (quote or close paraphrase from the notes), interviewer interpretation (kept separate), strength of evidence (weak, adequate or strong), and NOT ASSESSED when there is no evidence. Add a section for open questions for the next round. Keep it to one page." Paste the template into your evidence notes.',
            'Summarise a real interview (10 min). Use your notes from one interview, or a transcript only if the candidate consented to recording. Remove the name and other personal details. If you have no real interview, run a short mock interview with a colleague and use those notes. Paste this prompt: "Fill this template from these notes: [paste template and notes]. Every evidence entry must quote the notes. Do not add any claim that is not in the notes. If a competency has no evidence, write NOT ASSESSED." Paste the summary as evidence.',
            'Check for invented claims (10 min). Go through the summary line by line against the notes. Mark each evidence entry supported, overstated or not in the source, paying close attention to numbers, job titles and outcomes. Then, in a fresh chat, paste this prompt: "Compare this summary with the source notes: [paste both]. List every statement in the summary the notes do not support, and every important point in the notes the summary left out." Compare its findings with yours (it can miss things too) and paste the check log as evidence.',
            'Summarise a second interview and compare (10 min). Repeat the last two steps with a different candidate or interviewer. Then paste this prompt: "Compare these two summaries: [paste both]. Which signals can be compared fairly, where does interpretation go beyond the evidence, and where might one strong answer have coloured other competencies? Suggest template changes." Apply the changes and paste the second summary, its check and the comparison as evidence.',
            "Set the rules and generate your pack (8 min). Write the rules: record only with prior consent and as company policy allows, remove personal data before using AI, check every summary against the source before it goes into your applicant tracking system, and people make the hiring decision. Ask the tutor to generate the interview summary pack from your pasted template, summaries, check logs and rules. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "greenhouse", "notion"],
        },
      },
      {
        id: "hr-ai-policy-enablement",
        title: "AI Policy and Enablement Playbook",
        summary:
          "Write a plain-language acceptable-use AI policy, build an FAQ assistant that answers only from it, and plan how to train a team to use AI well.",
        minutes: 50,
        skills: [
          "Writing an acceptable-use AI policy",
          "Building a policy-grounded FAQ assistant",
          "Planning hands-on AI training for a team",
        ],
        legacyTitles: ["Policy Assistant Copilot"],
        lesson: {
          idea: [
            "People use AI at work whether or not there is a policy, so the useful policy is one they can follow. An acceptable-use AI policy says which tools are approved, what data may and may not go into them, which uses need review or are not allowed, how AI-assisted work is checked and disclosed, and who to ask. Plain language and concrete examples (\"customer emails: not in unapproved tools\") work better than general principles.",
            "A policy only changes behavior if people can get answers quickly. An FAQ assistant grounded in the policy answers by quoting the relevant section and hands anything the policy does not cover, or anything sensitive, to a named person. Like any grounded assistant it must be tested with real questions, including ones it should hand off.",
            "Enablement is the training and support that moves a team from \"allowed\" to \"using AI well\". A practical plan starts from the work people do every week, picks a few use cases that save real time at low risk, teaches them hands-on with the policy built in, and names someone to go to for help. Review the policy, the assistant and the training together, because tools and rules change.",
          ],
          terms: [
            { term: "Acceptable-use policy", meaning: "The rules for which AI tools people may use, with what data and for what purposes." },
            { term: "Data classification", meaning: "Labels such as public, internal, confidential and personal data that decide what can go into which tool." },
            { term: "Grounded FAQ assistant", meaning: "An assistant that answers only from a given document and quotes it." },
            { term: "Enablement", meaning: "Training, examples and support that help people use a tool well in their own work." },
            { term: "Escalation path", meaning: "The named person or team that handles questions the policy or assistant cannot answer." },
          ],
          example:
            "Example: Theo, an HR generalist at the fictional engineering consultancy Quarry Lane, wrote a two-page AI policy with a table of data types and approved tools. The FAQ assistant answered most test questions correctly but told a tester a client contract summary was fine in any tool. Theo added client contracts to the confidential row and a rule that the assistant hands any client-data question to the data protection lead.",
          mistakes: [
            "Writing a policy of principles without examples leaves people guessing, so include a table of common data types and tools with a clear yes or no.",
            "Launching a policy assistant without testing it spreads wrong answers with authority, so test it with real and tricky questions and grade every answer.",
            "Training on tool features instead of real tasks leads to little lasting use, so build training around the team's own weekly work.",
          ],
        },
        playbook: {
          why: "Teams need clear AI rules and practical help, and HR is often asked to provide both. This module produces a policy, an assistant that answers from it, and a training plan you can run.",
          expectedOutput:
            "An AI policy and enablement playbook: a plain-language acceptable-use policy, a tested FAQ assistant grounded in it, and a team training plan.",
          proofChecklist: [
            "Paste the acceptable-use AI policy with its data and tools table.",
            "Paste the FAQ assistant instructions and the graded test log.",
            "Paste the team training plan with use cases and schedule.",
          ],
          steps: [
            'Draft the policy (12 min). Gather what already exists: your company IT, data protection and confidentiality policies, and the AI tools people already use (ask a few colleagues). Paste this prompt: "Draft a plain-language acceptable-use AI policy for [company type and team size] using these existing policies: [paste excerpts with anything confidential removed]. Sections: purpose, approved tools, a table of data types (public, internal, confidential, personal data) against tools with yes or no, uses that need review, uses that are not allowed, checking and disclosing AI-assisted work, and who to ask. Mark anything you are assuming as ASSUMPTION." Replace every ASSUMPTION with a real answer or a question for the right owner, note that legal, IT or data protection must review it before adoption, and paste the policy into your evidence notes.',
            'Build the FAQ assistant (8 min). In a custom GPT, a Claude project or a fresh chat, load the policy with this instruction: "Answer questions only from the attached AI policy and quote the section you used. If the policy does not cover the question, or it involves personal data, client data, legal or disciplinary matters, say so and direct the person to [named contact]. Do not give legal advice." Paste the final instruction as evidence.',
            "Test and grade the assistant (12 min). Write 10 questions colleagues ask or are likely to ask: 5 clear, 3 tricky edge cases and 2 the assistant must hand off. Run each in a new conversation and grade each answer: correct and quoted, wrong, went beyond the policy, or correctly handed off. Fix the policy wording or the instruction for each failure, rerun the failures, and paste the graded log as evidence.",
            'Plan the training (12 min). Paste this prompt: "Design a training plan for a team of [size and roles] to use AI well under this policy: [paste policy]. Start from these weekly tasks: [list 5 real tasks]. Pick 3 low-risk, frequent use cases and for each give a 30-minute hands-on session outline with a practice exercise, the policy rules that apply and how participants check the AI output. Add how people get help afterwards and when the policy and training are reviewed." Adjust it to your team and paste the plan as evidence.',
            "Generate your playbook (6 min). Ask the tutor to generate the AI policy and enablement playbook from your pasted policy, assistant instruction, graded test log and training plan. Attach it as your final artifact.",
          ],
          tools: ["chatgpt", "claude", "notion"],
        },
      },
    ],
    capstone: {
      id: "hr-capstone",
      title: "Run an AI Enablement Pilot",
      summary:
        "Run a small AI enablement pilot with one team, from a baseline survey through policy, training and three use cases to measured adoption, a tested FAQ assistant and a pilot report.",
      minutes: 58,
      skills: [
        "Running a baseline survey",
        "Piloting AI use cases with a team",
        "Measuring adoption with real data",
        "Writing a pilot report and run book",
      ],
      lesson: {
        idea: [
          "A pilot is a small, time-boxed trial with one team that shows whether an AI rollout works before it goes wider. It chains your earlier work: the policy and FAQ assistant set the rules and answer questions, the training plan teaches the use cases, and the screening and interview-summary modules show the kind of checks any people-related use case needs. The point is to learn what really happens, so the pilot is designed to produce evidence, good or bad.",
          "Measurement starts before the pilot. A short baseline survey records how people use AI now, how confident they feel, which tasks take the most time and what worries them. At the end you ask the same questions again and add usage data you can actually observe, such as how many people used each use case in a week, time per task they logged themselves and questions sent to the FAQ assistant. Report only what you measured, with how many people answered.",
          "The pilot report and run book make the result usable. The report says what was tried, what was measured, what changed, what went wrong and what you recommend: expand, adjust or stop. The run book says how to repeat the pilot with another team, covering setup, surveys, sessions, assistant tests, measures and owners.",
        ],
        terms: [
          { term: "Pilot", meaning: "A small, time-boxed trial with one group, designed to produce evidence before a wider rollout." },
          { term: "Baseline", meaning: "Measurements taken before the pilot starts, used for comparison at the end." },
          { term: "Adoption measure", meaning: "An observable count of use, such as people using a use case each week." },
          { term: "Response count", meaning: "How many people answered a survey, reported next to every result." },
          { term: "Pilot report", meaning: "A short write-up of what was tried, what the data shows and the recommendation." },
        ],
        example:
          "Example: Nadia, a people partner at the fictional travel agency Farwater, ran a three-week pilot with a six-person bookings team on three use cases: drafting customer replies, summarising supplier terms for review and building itineraries. Five people answered both surveys, and the usage log showed itinerary drafting used every week while supplier summaries were barely tried. The report recommended expanding two use cases and redesigning the third.",
        mistakes: [
          "Skipping the baseline leaves nothing to compare against, so run the survey before any training.",
          "Reporting adoption from impressions or a few enthusiastic users overstates results, so report measured counts and say how many people answered.",
          "Starting with use cases that handle sensitive personal data raises risk before trust exists, so begin with low-risk tasks and keep people decisions with people.",
        ],
      },
      playbook: {
        why: "AI enablement roles are judged on whether people actually use AI well, not on slides. This capstone runs a real pilot that chains your policy, assistant and training into one program and measures it honestly.",
        expectedOutput:
          "An AI enablement pilot package: baseline and end survey results, the policy, training and three use cases used, measured adoption data, a five-question FAQ assistant test, and a pilot report with a run book.",
        proofChecklist: [
          "Paste the baseline survey questions and summarised results with response counts.",
          "Paste the adoption comparison and the five-question FAQ assistant test log.",
          "Attach the pilot report and run book.",
        ],
        steps: [
          'Set up the pilot (9 min). Choose one willing team (3-10 people is enough) and agree a time box with their manager. Paste this prompt: "Help me plan an AI enablement pilot for [team, roles and size] over [number of weeks]. Propose 3 low-risk use cases from these weekly tasks: [list tasks], adoption measures I can collect without new software (self-logged time per task, a weekly usage check-in, FAQ assistant questions), and a schedule." Confirm the use cases with the team and paste the plan into your evidence notes.',
          'Run the baseline survey (10 min). Paste this prompt: "Write a short anonymous baseline survey of 8-10 questions for this pilot: [paste plan]. Cover current AI use, confidence, time spent on the 3 chosen tasks and concerns. Use rating scales plus one free-text question, and keep it under 5 minutes to complete." Send it with Google Forms or a similar tool, collect the responses and summarise them in Google Sheets. Paste the questions and results, with the number of responses, as evidence. Use only answers you actually received.',
          "Prepare and log policy, training and use cases (12 min). Adapt your acceptable-use policy, FAQ assistant and training sessions to the 3 pilot use cases, then run them during the pilot period. Keep a short log: date, session, attendance, questions asked and problems found. Paste the log and any changes you made to the policy or training as evidence.",
          "Test the FAQ assistant with team questions (8 min). Take 5 real questions the pilot team asked, with names removed. Run each through the FAQ assistant in a new conversation and grade it: correct and quoted, wrong, went beyond the policy, or correctly handed off. Fix any failure and rerun it. Paste the five-question test log as evidence.",
          'Measure adoption (10 min). At the end of the pilot, rerun the survey and collect your adoption measures. Paste this prompt: "Compare the baseline and end results: [paste both with response counts] and these usage records: [paste]. Report only changes the data shows, give the number of people behind each figure, call out anything too small to draw a conclusion from, and list what went wrong or was not used." Check every number against your sheet and paste the comparison as evidence.',
          'Write the report and run book, then generate your package (9 min). Paste this prompt: "Using this evidence: [paste all evidence], write a one-page pilot report (what we tried, what we measured, results with response counts, what went wrong, and a recommendation to expand, adjust or stop) and a one-page run book for repeating the pilot with another team (setup, surveys, sessions, assistant tests, measures, owners)." Edit both, then ask the tutor to generate the enablement pilot package from your pasted evidence, report and run book. Attach it as your final artifact.',
        ],
        tools: ["chatgpt", "claude", "notion"],
      },
    },
  },
];
