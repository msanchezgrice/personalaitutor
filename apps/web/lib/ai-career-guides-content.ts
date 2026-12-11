import type { LearnArticle } from "./learn-content";

/**
 * Second batch of guides from the "train your own model" SEO/AEO content plan
 * (2026-12-08): pieces 4 and 6 to 12. Piece 5 (AI portfolio) is folded into
 * the existing `how-to-build-an-ai-portfolio` guide instead of a new page.
 *
 * Prices were checked on the providers' own pages on 2026-12-08:
 * - Together AI pricing page (together.ai/pricing, fine-tuning tables): Llama
 *   3.1 8B and Qwen3.5 9B supervised fine-tuning $0.34 per 1M tokens, Llama
 *   3.3 70B $2.03, $4.00 minimum charge per job; docs say failed jobs are
 *   refunded and hosting is billed separately.
 * - OpenAI API pricing page: gpt-4.1-mini training $5.00 per 1M tokens,
 *   gpt-4o-mini $3.00, and the note "Fine-tuning is closed to new users".
 * Recheck both when updating `updatedAt`.
 *
 * Model Lab facts come from the code (lib/model-lab/config.ts): LoRA on an
 * open-weight model through River, at least 5 samples, a held-out test and a
 * base-vs-tuned comparison, a monthly run limit. The first Model Lab test run
 * (2026-12-08) trained on 5,032 tokens in 8 steps; that is the only lab figure
 * quoted. Template and honesty rules as in train-model-guides-content.ts: team
 * byline, no personal names, no invented statistics, no job guarantees.
 */
export const aiCareerGuideArticles: LearnArticle[] = [
  {
    slug: "how-to-make-your-own-ai",
    category: "Skill Guide",
    title: "How to make your own AI that you actually own (2026)",
    metaTitle: "How to Make Your Own AI You Actually Own (2026 Guide)",
    description:
      "The three ways to make your own AI in 2026, what each one costs, and how to build one on top of an open model that you control, without coding.",
    heroSummary:
      "Making your own AI in 2026 almost never means building a model from scratch. You build on top of an existing model in one of three ways: a custom assistant with instructions, an assistant that reads your documents, or a fine-tuned open model. Only the third one gives you a model you own.",
    readingTime: "7 min read",
    publishedAt: "2026-12-08",
    updatedAt: "2026-12-08",
    takeaways: [
      "Building a model from scratch is out of reach for individuals; building on top of one is not.",
      "Custom assistants and document search change what the model sees, not the model itself.",
      "Fine-tuning an open model gives you weights you control and can test.",
      "Pick one narrow job and judge your AI against the untuned base model.",
    ],
    keywords: ["how to make your own ai", "how to create your own ai", "how to build your own ai", "make your own ai model", "own ai model"],
    sections: [
      {
        id: "short-answer",
        title: "Short answer",
        paragraphs: [
          "You don't build an AI from scratch. You build on top of an existing model in one of three ways: write instructions for a custom assistant, connect it to your documents, or fine-tune an open model on your own examples. Fine-tuning is the only one of the three that changes the model, so it's the one you actually own.",
        ],
      },
      {
        id: "three-ways",
        title: "Build from scratch vs. build on top",
        paragraphs: [
          "Training a large language model from scratch takes huge datasets and large clusters of specialized chips. That is work for AI labs. Everyone else builds on top of a model that already exists.",
        ],
        blocks: [
          {
            type: "table",
            columns: ["Way to make your own AI", "What you change", "Do you own a model?", "Typical cost to try"],
            rows: [
              ["Custom assistant (instructions)", "The instructions the model reads", "No", "Free to a monthly chat subscription"],
              ["Assistant over your documents (RAG)", "What the model can look up", "No", "Free to low, depending on the tool"],
              ["Fine-tuned open model (LoRA)", "A small add-on to the model's weights", "Yes, the adapter is yours", "A few dollars per training run on hosted services"],
              ["Model from scratch", "Everything", "Yes", "Far beyond an individual budget"],
            ],
          },
        ],
      },
      {
        id: "pick",
        title: "Which one to pick",
        paragraphs: [],
        bullets: [
          "Want answers from a fixed set of documents, like a handbook or a product manual? Build an assistant over those documents.",
          "Want a consistent voice, format or judgment, like replies that sound like you? Fine-tune an open model.",
          "Just testing an idea? Start with instructions in a custom assistant, then fine-tune once you know what good looks like.",
        ],
      },
      {
        id: "steps",
        title: "How to make your own AI on an open model, step by step",
        paragraphs: [],
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "Pick one narrow job, such as \"draft launch emails the way I write them\".",
              "Collect examples of that job from your own past work. Remove names and anything confidential.",
              "Choose a small open-weight model. Small models train faster and cost less.",
              "Fine-tune it with LoRA on a hosted service. You upload examples and get an adapter back.",
              "Hold back a few examples and compare your model with the untuned base on them.",
              "Write a one-page model card: the job, the base model, the data, the test and where it fails.",
            ],
          },
          {
            type: "paragraph",
            text: "The full walkthrough is in [How to train your own AI model without coding](/learn/how-to-train-your-own-ai-model).",
          },
        ],
      },
      {
        id: "model-lab",
        title: "Doing it in Model Lab",
        paragraphs: [
          "Model Lab, included in the paid plan, runs these steps for you: it trains a LoRA adapter on an open-weight model from at least five samples of your writing, then runs a held-out test and a side-by-side comparison with the base model. A free [Career Map](/map) first tells you which job your model should do.",
        ],
      },
    ],
    faq: [
      { question: "Can I build an AI for free?", answer: "You can build a custom assistant or a document assistant for free on many tools. Fine-tuning a model usually costs a few dollars per run on hosted services, because someone has to pay for the chips that train it." },
      { question: "Is creating an AI easy?", answer: "Building a model from scratch is hard and expensive. Building on top of an existing model is not: a custom assistant takes minutes, and a fine-tuned open model takes a weekend if your examples are good." },
      { question: "Is it illegal to make your own AI?", answer: "No. Check the license of the open model you start from, and only train on material you have the right to use. Leave out client data and anything your employer marked confidential." },
      { question: "Do I own an AI I make with a chatbot's custom assistant feature?", answer: "You own your instructions and files, not the model. The provider can change or retire the model underneath. A fine-tuned adapter on an open model is a file you can keep, test and explain." },
      { question: "What should my first AI do?", answer: "One narrow, repeated job from your own work, with a clear test of what good looks like. Rewriting updates in your voice or sorting requests into your categories are good first jobs." },
    ],
    relatedSlugs: ["how-to-train-your-own-ai-model", "fine-tuning-vs-prompt-engineering-vs-rag", "train-ai-on-your-own-writing"],
  },
  {
    slug: "jobs-safe-from-ai",
    category: "Career Proof",
    title: "Jobs safe from AI in 2026, and what your current job maps to",
    metaTitle: "Jobs Safe From AI in 2026: What Your Job Maps To",
    description:
      "Why \"safe\" is the wrong test for a job, which kinds of work AI changes least, and how to map your current job to an AI-era title that uses what you already do.",
    heroSummary:
      "No job is fully safe from AI, and few disappear overnight. AI takes over tasks, not whole jobs. The work that holds up best mixes judgment, trust, physical presence and accountability. The better question is which AI-era role your experience already fits, and what proof you need for it.",
    readingTime: "6 min read",
    publishedAt: "2026-12-08",
    updatedAt: "2026-12-08",
    takeaways: [
      "AI replaces tasks inside jobs more often than whole jobs.",
      "Work that needs judgment, trust, hands-on presence or sign-off holds up best.",
      "Most office jobs map to an AI-era title that keeps the expertise and changes the tools.",
      "Proof that you can run the new version of your work matters more than a list of safe jobs.",
    ],
    keywords: ["jobs that are safe from ai", "jobs safe from ai", "ai proof jobs", "will ai take my job", "careers ai can't replace"],
    sections: [
      {
        id: "short-answer",
        title: "Short answer",
        paragraphs: [
          "No job is fully safe from AI, but few vanish overnight: AI takes over tasks, not whole jobs. Work that mixes judgment, trust, hands-on presence and accountability holds up best. Instead of switching to a \"safe\" job, map your current one to the AI-era title it already fits, and build proof for that.",
        ],
      },
      {
        id: "what-holds-up",
        title: "What kinds of work hold up best",
        paragraphs: ["Look at the tasks in a job, not its title. Four kinds of task are hardest to hand to a model."],
        blocks: [
          {
            type: "table",
            columns: ["Kind of work", "Why AI struggles with it", "Examples"],
            rows: [
              ["Hands-on, physical work", "Models don't have hands, and robots are still narrow", "Trades, nursing, field service"],
              ["Judgment with accountability", "Someone has to sign off and own the outcome", "Managers, auditors, editors"],
              ["Trust and relationships", "People want a person they know on the other side", "Account management, care, teaching"],
              ["Setting goals and standards", "A model can draft, but not decide what good is", "Product, policy, quality leads"],
            ],
          },
        ],
      },
      {
        id: "remap",
        title: "Your job isn't obsolete, it's unmapped",
        paragraphs: [
          "Most office jobs now have an AI-era version that keeps the domain knowledge and changes the tools. The person who knows the work is the one best placed to run the AI that does parts of it.",
        ],
        bullets: [
          "QA tester to [AI Trainer](/remapped/qa-tester-to-ai-trainer): writing the test cases and grades that show where AI is wrong.",
          "Recruiter to [AI Trainer](/remapped/recruiter-to-ai-trainer): teaching models a domain by writing and grading examples.",
          "Support lead to [Support Operations Specialist](/remapped/support-lead-to-support-operations-specialist): running the tools, rules and checks behind a support team, AI included.",
          "Paralegals keep the [Paralegal](/roles/paralegal) title: the work now includes AI-assisted review, with checks a lawyer signs off.",
          "Financial analyst to [Financial Systems Analyst](/remapped/financial-analyst-to-financial-systems-analyst): running the finance software and checking what it produces.",
        ],
      },
      {
        id: "steps",
        title: "How to find your own route",
        paragraphs: [],
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "List the ten tasks you spend most of your week on.",
              "Mark each one: AI can draft it, AI can help, or it needs you.",
              "Look at what's left in the \"needs you\" column. That is your edge.",
              "Find the AI-era title built around that edge. A free [Career Map](/map) does this from your résumé.",
              "Build one piece of proof for that title, such as a small model trained on your own work.",
            ],
          },
        ],
      },
    ],
    faq: [
      { question: "Which jobs will AI not replace?", answer: "Jobs built on hands-on work, accountable judgment, trusted relationships or setting the standard for what good looks like hold up best. Even there, AI changes the tasks, so the people who learn to direct it keep the advantage." },
      { question: "Will AI take my job?", answer: "More likely it will take some of your tasks. What happens next depends on whether you move toward the parts that need you and learn to run the AI doing the rest. Mapping your tasks is the first step." },
      { question: "What jobs are growing because of AI?", answer: "Roles that build, test and run AI systems inside a business: AI trainers, AI specialists, automation specialists and AI product managers. Most of them value domain experience as much as technical skill." },
      { question: "Should I retrain for a completely new career?", answer: "Usually not first. Your domain knowledge is what makes you useful next to AI. Map your current job to its AI-era version before starting over from zero." },
    ],
    relatedSlugs: ["how-to-get-into-ai-without-a-degree", "how-to-become-an-ai-trainer", "ai-skills-for-resume"],
  },
  {
    slug: "how-to-get-into-ai-without-a-degree",
    category: "Career Proof",
    title: "How to get into AI without a CS degree (2026)",
    metaTitle: "How to Get Into AI Without a CS Degree (2026)",
    description:
      "The AI roles that don't need a computer science degree, what hiring managers look for instead, and a step-by-step plan to move from your current job into AI work.",
    heroSummary:
      "You can get into AI without a computer science degree by aiming at roles where domain knowledge matters as much as code: evaluation, AI training, AI operations, automation and AI product work. Hiring managers look for proof you can do the work, so build two or three small, real projects in your own field.",
    readingTime: "7 min read",
    publishedAt: "2026-12-08",
    updatedAt: "2026-12-08",
    takeaways: [
      "Many AI roles need domain experts, not researchers.",
      "Proof of work beats certificates for career switchers.",
      "Start from your current field; it's your advantage, not your baggage.",
      "One fine-tuned model or evaluation set from your own work is a strong first project.",
    ],
    keywords: ["how to get into ai", "how to get a job in ai", "ai jobs without a degree", "get into ai without coding", "career change to ai"],
    sections: [
      {
        id: "short-answer",
        title: "Short answer",
        paragraphs: [
          "Aim at AI roles where domain knowledge matters as much as code: model evaluation, AI training, AI operations, automation and AI product work. Skip the degree and build two or three small, real projects from your own field. Hiring managers trust proof of work more than certificates from career switchers.",
        ],
      },
      {
        id: "roles",
        title: "AI roles that don't need a CS degree",
        paragraphs: [],
        blocks: [
          {
            type: "table",
            columns: ["Role", "What you do", "Background that fits", "Code needed"],
            rows: [
              ["AI Trainer", "Write, grade and correct AI answers in your field, often against a written rubric", "QA, editing, compliance or any expert field", "None"],
              ["AI Specialist", "Set up AI tools for a team's daily work and support the people using them", "Operations, project management", "No-code tools"],
              ["Automation Specialist", "Build and maintain the automations that move work between systems", "Ops, admin, marketing ops", "Low-code"],
              ["AI Product Manager", "Decide what an AI feature does and when it ships", "Product, design, research", "Reading level"],
              ["AI Engineer", "Build features on top of models", "Any, with programming practice", "Yes"],
            ],
          },
        ],
      },
      {
        id: "steps",
        title: "How to get into AI, step by step",
        paragraphs: [],
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "Pick one target title that uses your current experience. A free [Career Map](/map) suggests one from your résumé.",
              "Learn the core ideas: prompting, retrieval, fine-tuning and evaluation. A few weeks is enough to be useful.",
              "Build a first project in your field, such as a small model fine-tuned on your own work and tested against the base model.",
              "Build a second project that shows judgment: an evaluation set that catches where AI gets your field wrong.",
              "Publish both with a short write-up of what you tried, what failed and what you changed.",
              "Rewrite your résumé around the new title without changing your past job titles.",
              "Apply inside your current industry first. Your domain knowledge counts most there.",
            ],
          },
        ],
      },
      {
        id: "proof",
        title: "What hiring managers look for",
        paragraphs: [
          "Certificates show you studied. Projects show you can do the work. The strongest proof from a career switcher is a real task from their field, done with AI, with an honest test of where it fails. See [how to prove AI skills to employers](/learn/prove-ai-skills-to-employers).",
        ],
      },
    ],
    faq: [
      { question: "Can I get into AI without a degree?", answer: "Yes. Many AI roles hire for domain knowledge and proof of work: evaluation, AI training, AI operations and automation. A degree helps for research and some engineering roles, but most career switchers don't need one." },
      { question: "How do I get a job in AI with no experience?", answer: "Use the experience you have. Pick an AI-era version of your current role, build two or three small projects from your own field, and apply inside your industry, where that knowledge is worth the most." },
      { question: "Do I need to learn to code to work in AI?", answer: "Not for evaluation, AI training, AI operations or most automation roles. AI engineering does need programming. Learn enough to read code and use no-code tools first, then decide." },
      { question: "How long does it take to get into AI?", answer: "It depends on the role and your starting point. Learning the core ideas takes weeks; building proof that gets interviews usually takes a few months of steady project work." },
      { question: "Are AI certifications worth it?", answer: "Some help for vendor-specific roles. For career switchers, a project that shows real work counts for more. See our guide to the [best AI certifications in 2026](/learn/best-ai-certifications-2026)." },
    ],
    relatedSlugs: ["best-ai-certifications-2026", "how-to-become-an-ai-trainer", "prove-ai-skills-to-employers"],
  },
  {
    slug: "fine-tuning-vs-prompt-engineering-vs-rag",
    category: "Skill Guide",
    title: "Fine-tuning vs prompt engineering vs RAG: which to learn first",
    metaTitle: "Fine-Tuning vs Prompt Engineering vs RAG (Plain English)",
    description:
      "What fine-tuning, prompt engineering and retrieval (RAG) each change, when to use which, and the order to learn them in if you're moving into AI work.",
    heroSummary:
      "Prompt engineering changes the instructions, RAG changes what the model can look up, and fine-tuning changes the model itself. Learn them in that order: prompting first because it costs nothing, RAG when answers must come from your documents, and fine-tuning when you need a consistent voice, format or judgment.",
    readingTime: "6 min read",
    publishedAt: "2026-12-08",
    updatedAt: "2026-12-08",
    takeaways: [
      "Prompting: change the instructions. Cheapest and fastest to try.",
      "RAG: give the model your documents to look up at answer time.",
      "Fine-tuning: change the model's weights with examples.",
      "Most real systems combine them; learn them in that order.",
    ],
    keywords: ["fine tuning vs prompt engineering", "rag vs fine tuning", "what is fine tuning", "fine tuning vs rag", "prompt engineering vs fine tuning"],
    sections: [
      {
        id: "short-answer",
        title: "Short answer",
        paragraphs: [
          "Prompt engineering changes the instructions, RAG changes what the model can look up, and fine-tuning changes the model itself. Learn them in that order: prompting costs nothing, RAG fixes answers that must come from your documents, and fine-tuning fixes a voice, format or judgment the model keeps getting wrong.",
        ],
      },
      {
        id: "compare",
        title: "The three side by side",
        paragraphs: [],
        blocks: [
          {
            type: "table",
            columns: ["", "Prompt engineering", "RAG (retrieval)", "Fine-tuning"],
            rows: [
              ["What changes", "The instructions", "What the model can look up", "The model's weights"],
              ["Fixes", "Unclear asks, missing context", "Out-of-date or private facts", "Voice, format, consistent judgment"],
              ["Doesn't fix", "Facts the model never saw", "Style and tone", "Facts that change often"],
              ["You need", "A chat tool", "Your documents and an index", "100 to 500 good examples"],
              ["Cost to try", "Free", "Low", "A few dollars per run"],
            ],
          },
        ],
      },
      {
        id: "when",
        title: "Which one to use",
        paragraphs: [],
        bullets: [
          "The model doesn't understand the task: improve the prompt first.",
          "The model gives wrong or old facts about your company: add retrieval over your documents.",
          "The model gets the facts right but never sounds like you, or breaks your format: fine-tune it on examples.",
          "Two of these at once is normal. A support assistant can be fine-tuned for tone and use retrieval for policy facts.",
        ],
      },
      {
        id: "learn",
        title: "The order to learn them in",
        paragraphs: [],
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "Prompting: write instructions with a role, examples and a clear output format. Test on ten real inputs.",
              "Evaluation: learn to score outputs against a fixed set of cases. Every later step depends on it.",
              "RAG: connect a model to a small set of your own documents and check which answers cite them.",
              "Fine-tuning: train a LoRA adapter on your own examples and compare it with the base model on held-out cases.",
            ],
          },
          {
            type: "paragraph",
            text: "To try step 4 without code, follow [How to train your own AI model](/learn/how-to-train-your-own-ai-model), or use Model Lab (included in the paid plan).",
          },
        ],
      },
    ],
    faq: [
      { question: "What is fine-tuning in simple terms?", answer: "Fine-tuning is extra training on a small set of your own examples, so a model that already knows language learns your specific task, voice or format. With LoRA, only a small add-on layer is trained, which keeps it cheap." },
      { question: "Is RAG better than fine-tuning?", answer: "Neither is better; they fix different problems. RAG keeps answers tied to current documents. Fine-tuning changes how the model writes and decides. Use RAG for facts and fine-tuning for behavior." },
      { question: "Is prompt engineering still worth learning?", answer: "Yes. It is the cheapest fix, it's the first thing to try on any task, and you need it to write good training examples and evaluation cases later." },
      { question: "Can fine-tuning teach a model new facts?", answer: "Only weakly and unreliably. For facts that change or must be cited, use retrieval. Fine-tune for style, format and repeated judgments." },
    ],
    relatedSlugs: ["how-to-train-your-own-ai-model", "lora-vs-full-fine-tuning", "prompt-engineering-for-workflows"],
  },
  {
    slug: "train-ai-on-your-own-writing",
    category: "Skill Guide",
    title: "Train an AI on your own writing: a model that sounds like you",
    metaTitle: "Train an AI on Your Own Writing (Sounds Like You, 2026)",
    description:
      "How to get an AI to write like you: the difference between giving a chatbot examples and fine-tuning a model on your writing, how many samples you need, and how to test it.",
    heroSummary:
      "There are two ways to make AI write like you. You can paste examples of your writing into a chatbot's instructions, which is fast but forgets and drifts. Or you can fine-tune an open model on your writing, which changes the model so your voice holds across every prompt. Start with 5 to 50 clean samples of one kind of writing.",
    readingTime: "6 min read",
    publishedAt: "2026-12-08",
    updatedAt: "2026-12-08",
    takeaways: [
      "Examples in a prompt imitate you; fine-tuning teaches the model your patterns.",
      "Train on one kind of writing at a time: emails, posts or briefs.",
      "Clean samples beat many samples. Remove names and private details.",
      "Test with prompts the model never saw, side by side with the base model.",
    ],
    keywords: ["how to train chatgpt to write like me", "how to train ai on your own data", "train ai on my writing", "ai that writes like me", "fine tune on my writing"],
    sections: [
      {
        id: "short-answer",
        title: "Short answer",
        paragraphs: [
          "You can paste samples of your writing into a chatbot's instructions, which is fast but drifts, or fine-tune an open model on your writing, which changes the model so your voice holds on every prompt. Either way, start with 5 to 50 clean samples of one kind of writing and test on prompts the model never saw.",
        ],
      },
      {
        id: "two-ways",
        title: "Two ways to make AI write like you",
        paragraphs: [],
        blocks: [
          {
            type: "table",
            columns: ["", "Examples in the instructions", "Fine-tuning on your writing"],
            rows: [
              ["What changes", "What the model reads before it answers", "The model's weights (a LoRA adapter)"],
              ["Setup", "Minutes, in any chatbot", "One training run on a hosted service"],
              ["Holds your voice", "For short tasks, then drifts", "Across prompts, once trained"],
              ["Samples needed", "3 to 10", "5 to start, more for a stronger result"],
              ["Cost", "Free with most chatbots", "A few dollars per run"],
            ],
          },
        ],
      },
      {
        id: "steps",
        title: "How to train an AI on your writing",
        paragraphs: [],
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "Pick one kind of writing: launch emails, LinkedIn posts, support replies or briefs.",
              "Collect your best samples of it. Use only writing you have the right to use.",
              "Remove names, client details and anything confidential.",
              "Hold back two or three samples as a test set.",
              "Fine-tune a small open model on the rest, or paste them into a custom assistant to start.",
              "Give the base model and your model the same new prompts, and compare them side by side.",
              "Watch for copying: a good model writes like you, it doesn't repeat your samples word for word.",
            ],
          },
        ],
      },
      {
        id: "model-lab",
        title: "In My AI Skill Tutor",
        paragraphs: [
          "The paid plan has both. The voice model in Proof Studio uses your samples as examples in context. Model Lab fine-tunes a LoRA adapter on an open-weight model from at least five of those samples, then runs a held-out test and a side-by-side comparison with the base model.",
        ],
      },
    ],
    faq: [
      { question: "Can I train ChatGPT to write like me?", answer: "You can give ChatGPT examples of your writing and instructions about your style, which works for short tasks. That doesn't change the underlying model. To change the model itself, fine-tune an open model on your writing." },
      { question: "How many writing samples do I need?", answer: "You can start a small fine-tune with as few as five samples, but expect it to overfit. A few dozen clean samples of one kind of writing give a steadier result. Quality and consistency matter more than volume." },
      { question: "Is it safe to train AI on my own data?", answer: "Read how the service stores your data and the model it produces, and leave out anything confidential or about other people. Only use writing you have the right to use." },
      { question: "How do I know it worked?", answer: "Give your model and the untuned base model the same new prompt and compare them side by side. If yours is closer to your real writing on prompts it never saw, it learned your voice." },
    ],
    relatedSlugs: ["how-to-train-your-own-ai-model", "how-to-make-your-own-ai", "fine-tuning-vs-prompt-engineering-vs-rag"],
  },
  {
    slug: "how-much-does-fine-tuning-cost",
    category: "Skill Guide",
    title: "How much does it cost to fine-tune a model in 2026?",
    metaTitle: "How Much Does Fine-Tuning Cost in 2026? Real Prices",
    description:
      "What fine-tuning a language model costs in 2026, how hosted services bill it, worked examples with current list prices, and the costs people forget.",
    heroSummary:
      "A small LoRA fine-tune of an open model costs a few dollars on hosted services in 2026. Together AI lists $0.34 per million training tokens for 8 to 9 billion parameter models, with a $4.00 minimum per job, so most beginner runs simply cost the minimum. Hosting the trained model is billed separately.",
    readingTime: "6 min read",
    publishedAt: "2026-12-08",
    updatedAt: "2026-12-08",
    takeaways: [
      "Training is billed per token processed: examples times passes over the data.",
      "Small runs on small open models usually land at the job minimum.",
      "Hosting a tuned model around the clock costs more than training it.",
      "Your time collecting clean examples is the biggest real cost.",
    ],
    keywords: ["how much does it cost to fine-tune a model", "fine tuning cost", "fine-tuning price", "llm fine tuning cost", "lora fine tuning cost"],
    sections: [
      {
        id: "short-answer",
        title: "Short answer",
        paragraphs: [
          "A small LoRA fine-tune of an open model costs a few dollars on hosted services in 2026. Together AI lists $0.34 per million training tokens for 8 to 9 billion parameter models, with a $4.00 minimum per job (checked December 8, 2026), so most beginner runs cost the minimum. Hosting the tuned model is billed separately.",
        ],
      },
      {
        id: "how-billed",
        title: "How fine-tuning is billed",
        paragraphs: [
          "Hosted services charge for the tokens processed in training. Tokens processed = tokens in your examples x the number of passes over them (epochs), plus any evaluation tokens. Many services add a minimum charge per job, and failed jobs are often refunded.",
        ],
      },
      {
        id: "prices",
        title: "List prices, December 2026",
        paragraphs: ["Per million training tokens, from each provider's own pricing page on December 8, 2026. Prices change; check before you budget."],
        blocks: [
          {
            type: "table",
            columns: ["Provider and model", "Training price", "Minimum per job", "Note"],
            rows: [
              ["Together AI, Llama 3.1 8B or Qwen3.5 9B (SFT)", "$0.34 per 1M tokens", "$4.00", "Open model; you can download the result"],
              ["Together AI, Llama 3.3 70B (SFT)", "$2.03 per 1M tokens", "$4.00", "Larger open model"],
              ["OpenAI, gpt-4o-mini", "$3.00 per 1M tokens", "None listed", "Pricing page says fine-tuning is closed to new users"],
              ["OpenAI, gpt-4.1-mini", "$5.00 per 1M tokens", "None listed", "Same note; tuned model stays on OpenAI"],
            ],
          },
        ],
      },
      {
        id: "examples",
        title: "Worked examples",
        paragraphs: [],
        bullets: [
          "200 examples of 300 tokens, 3 epochs: 180,000 tokens. At $0.34 per million that's about 6 cents, so you pay the $4.00 minimum.",
          "2,000 examples of 500 tokens, 3 epochs: 3 million tokens. About $1.02 at $0.34 per million, still under the minimum; about $6.09 on a 70B model.",
          "Our own first Model Lab test run trained on 5,032 tokens in 8 steps. Tiny runs like that cost fractions of a cent in compute.",
        ],
      },
      {
        id: "estimate",
        title: "How to estimate your own run",
        paragraphs: [],
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "Count your examples and their average length in tokens (roughly 1 token per 0.75 English words).",
              "Multiply by the number of epochs, usually 1 to 3.",
              "Divide by 1,000,000 and multiply by the provider's training price for your model.",
              "Compare the result with the minimum charge per job. You pay whichever is higher.",
              "Add hosting and test inference if you'll keep the model running.",
            ],
          },
        ],
      },
      {
        id: "forgotten",
        title: "The costs people forget",
        paragraphs: [],
        bullets: [
          "Hosting: a dedicated endpoint for your tuned model is billed by time until you stop it. Turn it off between tests.",
          "Inference: every test prompt you run costs tokens too, usually at a low per-token rate.",
          "Reruns: most first runs need a second try after you fix the data.",
          "Your time: collecting and cleaning examples takes far longer than training.",
        ],
      },
    ],
    faq: [
      { question: "Is fine-tuning expensive?", answer: "Not for small open models. A LoRA fine-tune of an 8 to 9 billion parameter model on a few hundred examples costs less than a coffee on hosted services. Large models, full fine-tuning and around-the-clock hosting are where costs climb." },
      { question: "Is fine-tuning cheaper than using a bigger model?", answer: "Often, for narrow repeated jobs. A small tuned model can match a larger general model on one task and costs less per answer. Test both on the same held-out cases before you decide." },
      { question: "Can I fine-tune for free?", answer: "Some notebooks and free cloud tiers let you run small LoRA jobs on your own, which takes some code. Hosted no-code services usually charge per run, with a small minimum." },
      { question: "What does Model Lab cost?", answer: "Model Lab is included in the 90-Day Career Switch ($99 one-time for 90 days) and in the monthly plan ($49.99/month with a 7-day trial), with a monthly limit on training runs. There is no separate charge per run." },
    ],
    relatedSlugs: ["how-to-train-your-own-ai-model", "lora-vs-full-fine-tuning", "fine-tuning-vs-prompt-engineering-vs-rag"],
  },
  {
    slug: "lora-vs-full-fine-tuning",
    category: "Skill Guide",
    title: "LoRA vs full fine-tuning in plain English",
    metaTitle: "LoRA vs Full Fine-Tuning, Explained in Plain English",
    description:
      "What LoRA is, how it differs from full fine-tuning, when each one makes sense, and why most people training their first model should use LoRA.",
    heroSummary:
      "Full fine-tuning updates every weight in a model. LoRA freezes the model and trains a small add-on (an adapter) next to it. LoRA needs far less memory and storage, trains faster and costs less, and for a narrow task it usually gets close to full fine-tuning. Start with LoRA.",
    readingTime: "5 min read",
    publishedAt: "2026-12-08",
    updatedAt: "2026-12-08",
    takeaways: [
      "Full fine-tuning changes all the weights; LoRA trains a small adapter.",
      "LoRA uses far less memory, storage and money.",
      "For narrow tasks, LoRA usually comes close to full fine-tuning.",
      "The adapter is a small file you can keep, swap and explain.",
    ],
    keywords: ["lora vs full fine tuning", "what is lora", "lora fine tuning explained", "lora adapter", "parameter efficient fine tuning"],
    sections: [
      {
        id: "short-answer",
        title: "Short answer",
        paragraphs: [
          "Full fine-tuning updates every weight in a model. LoRA freezes the model and trains a small adapter beside it. The LoRA paper (Hu et al., 2021) cut trainable parameters for GPT-3 by about 10,000 times. LoRA trains faster and costs less, and for a narrow task it usually gets close to full fine-tuning. Start with LoRA.",
        ],
      },
      {
        id: "compare",
        title: "LoRA vs full fine-tuning",
        paragraphs: [],
        blocks: [
          {
            type: "table",
            columns: ["", "LoRA", "Full fine-tuning"],
            rows: [
              ["What's trained", "A small adapter; the base model stays frozen", "Every weight in the model"],
              ["Memory needed", "Much lower", "High; needs large GPUs for big models"],
              ["What you keep", "A small adapter file", "A full copy of the model"],
              ["Cost", "Low", "Higher"],
              ["Best for", "Voice, format, one narrow task", "Big shifts in behavior or a new domain"],
            ],
          },
        ],
      },
      {
        id: "how-it-works",
        title: "How LoRA works, without the math",
        paragraphs: [
          "A model's knowledge sits in huge tables of numbers. LoRA assumes the change you need for one task is small and simple, so instead of rewriting those tables it learns two thin tables whose product is the change. At answer time the change is added on top of the frozen model.",
          "The \"rank\" setting decides how thin those tables are. A low rank, such as 8 or 16, is plenty for most narrow tasks.",
        ],
      },
      {
        id: "when",
        title: "When to pick which",
        paragraphs: [],
        bullets: [
          "Pick LoRA for your first model, for a voice or format, or when you want several small adapters on one base model.",
          "Pick full fine-tuning when LoRA has plateaued on a task that matters and you have the data and budget to justify it.",
          "Try QLoRA, LoRA on a compressed model, when you're training on your own limited hardware.",
        ],
      },
      {
        id: "first-run",
        title: "Your first LoRA run, step by step",
        paragraphs: [],
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "Pick a small open-weight base model and one narrow task.",
              "Prepare clean input and output examples, and hold a few back for testing.",
              "Train with a rank of 8 or 16 and a short run.",
              "Compare the adapter with the base model on the held-out examples.",
              "Raise the rank or add data only if the adapter clearly underfits.",
            ],
          },
        ],
      },
    ],
    faq: [
      { question: "What is LoRA in AI?", answer: "LoRA (Low-Rank Adaptation) is a way to fine-tune a model by training a small add-on called an adapter while the original model stays frozen. It makes fine-tuning cheaper and faster, and the adapter is a small file." },
      { question: "Is LoRA as good as full fine-tuning?", answer: "For narrow tasks like a writing style or a fixed format, LoRA usually comes close. For large changes, such as a new language or domain, full fine-tuning can do better. Test both on the same held-out cases if it matters." },
      { question: "What LoRA rank should I use?", answer: "Start with a rank of 8 or 16. Raise it only if the model clearly underfits on your test cases. Higher ranks train more parameters and can overfit small datasets." },
      { question: "Does Model Lab use LoRA?", answer: "Yes. Model Lab trains a LoRA adapter on an open-weight model from your own writing samples, then tests it against the untuned base model." },
    ],
    relatedSlugs: ["how-to-train-your-own-ai-model", "how-much-does-fine-tuning-cost", "fine-tuning-vs-prompt-engineering-vs-rag"],
  },
  {
    slug: "how-to-become-an-ai-engineer-from-a-non-tech-job",
    category: "Career Proof",
    title: "How to become an AI engineer from a non-tech job",
    metaTitle: "How to Become an AI Engineer From a Non-Tech Job (2026)",
    description:
      "What AI engineers actually do, the skills to learn in order, how long the switch takes, and the projects that show you can do the job when you come from outside tech.",
    heroSummary:
      "AI engineers build product features on top of language models: prompts, retrieval, tool use and evaluation. From a non-tech job, learn Python basics, then calling a model's API, retrieval, evaluation and fine-tuning, in that order, and ship three small projects from your own field. Plan on months of steady practice, not weeks.",
    readingTime: "7 min read",
    publishedAt: "2026-12-08",
    updatedAt: "2026-12-08",
    takeaways: [
      "AI engineering is software work on top of models, not model research.",
      "Learn in order: Python, model APIs, retrieval, evaluation, fine-tuning.",
      "Projects from your old field are your edge over other juniors.",
      "Consider a stepping-stone role like AI automation or model evaluation.",
    ],
    keywords: ["how to become an ai engineer", "ai engineer without degree", "become an ai engineer career change", "ai engineer roadmap", "ai engineer skills"],
    sections: [
      {
        id: "short-answer",
        title: "Short answer",
        paragraphs: [
          "AI engineers build product features on top of language models. From a non-tech job, learn Python, then model APIs, retrieval, evaluation and fine-tuning, in that order, and ship three small projects from your own field. Expect months of steady practice. A stepping-stone role such as automation or model evaluation can shorten the jump.",
        ],
      },
      {
        id: "what",
        title: "What AI engineers actually do",
        paragraphs: [],
        bullets: [
          "Write and test prompts and tool definitions for a product feature.",
          "Connect models to a company's data with retrieval.",
          "Build evaluation sets that catch regressions before release.",
          "Fine-tune smaller models when a general model is too slow, costly or inconsistent.",
          "Watch cost, speed and failures once the feature is live.",
        ],
      },
      {
        id: "roadmap",
        title: "The roadmap, in order",
        paragraphs: [],
        blocks: [
          {
            type: "table",
            columns: ["Stage", "Learn", "Project that proves it"],
            rows: [
              ["1. Foundations", "Python, the command line, Git", "A script that cleans a real file from your old job"],
              ["2. Model APIs", "Calling a model, structured output, tool use", "A tool that drafts one recurring document in your field"],
              ["3. Retrieval", "Embeddings, search, citing sources", "An assistant over a public document set from your industry"],
              ["4. Evaluation", "Test sets, grading, regression checks", "An eval that shows where the assistant is wrong"],
              ["5. Fine-tuning", "LoRA, data prep, held-out tests", "A small model tuned on your own work, compared with the base"],
            ],
          },
        ],
      },
      {
        id: "steps",
        title: "How to make the switch",
        paragraphs: [],
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "Check whether a stepping-stone role fits first. A free [Career Map](/map) shows the AI-era titles your experience already fits.",
              "Block regular hours each week for the roadmap above, and don't skip evaluation.",
              "Build every project on a real problem from your old field. That's what makes you different.",
              "Publish each project with a short write-up: the goal, the approach, the test results and what failed.",
              "Apply to teams in your old industry, where your domain knowledge counts most.",
            ],
          },
        ],
      },
    ],
    faq: [
      { question: "How long does it take to become an AI engineer?", answer: "From a non-tech job, plan on many months of steady practice, depending on your starting point and the hours you put in. Starting in a stepping-stone role, like automation or model evaluation, lets you earn while you keep learning." },
      { question: "What is required to become an AI engineer?", answer: "Solid Python, experience calling model APIs, retrieval, evaluation and some fine-tuning, plus projects that show you can ship a working feature. A degree helps but isn't required by every employer." },
      { question: "Can I become an AI engineer without a degree?", answer: "Yes, though it's harder than for roles like model evaluation or AI operations. Strong, public projects and domain knowledge from your old field are the usual way in." },
      { question: "Should I start with fine-tuning?", answer: "No, start with model APIs and evaluation. Fine-tuning makes sense once you can measure whether a model is getting better. Training a small model early is still a good way to understand what it involves." },
    ],
    relatedSlugs: ["how-to-get-into-ai-without-a-degree", "fine-tuning-vs-prompt-engineering-vs-rag", "how-to-train-your-own-ai-model"],
  },
];
