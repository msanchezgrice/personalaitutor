import type { LearnArticle } from "./learn-content";

/**
 * SEO/AEO guides from the "train your own model" content plan (2026-12-08).
 *
 * Published 2026-12-08 after the prices and pay rates were rechecked on
 * the providers' own pages (AWS, Coursera, DataAnnotation). Recheck them
 * when updating `updatedAt`. Set `draft: true` on a guide to hide it in
 * production again. Model Lab is live in Proof Studio since 2026-12-08; the first
 * guide's `resource` sends readers to /train-your-own-model (the trial).
 *
 * Template: answer-first short answer (40-60 words), one comparison table,
 * numbered steps, an FAQ from Google's "People also ask", and the team byline
 * (no personal names). The article page adds Article + FAQPage schema and the
 * Career Map calls to action.
 */
export const trainModelGuideArticles: LearnArticle[] = [
  {
    slug: "how-to-train-your-own-ai-model",
    category: "Skill Guide",
    title: "How to train your own AI model without coding (2026 guide for career switchers)",
    metaTitle: "How to Train Your Own AI Model Without Coding (2026)",
    description:
      "What training your own AI model really means in 2026, what you need, the steps to fine-tune an open model on your own work, what it costs, and how to use it in a job search.",
    heroSummary:
      "You don't build an AI model from scratch. You take an open model that already exists and teach it your task with 100 to 500 good examples. This is called fine-tuning. Hosted services handle the hardware, and a small run usually costs a few dollars and takes under an hour.",
    readingTime: "7 min read",
    publishedAt: "2026-12-08",
    updatedAt: "2026-12-08",
    takeaways: [
      "Prompting and retrieval leave the model unchanged; fine-tuning changes its weights.",
      "Start with one narrow job and 100 to 500 examples from your own past work.",
      "Hold back a test set and compare your model against the untuned base.",
      "A model card with a before-and-after test is proof a hiring manager can check.",
    ],
    keywords: [
      "how to train your own ai model",
      "train your own ai model",
      "how to train an ai model",
      "train ai model",
      "fine-tuning without coding",
    ],
    sections: [
      {
        id: "short-answer",
        title: "Short answer",
        paragraphs: [
          "You don't build an AI model from scratch. You take an open model that already exists and teach it your task with 100 to 500 good examples. This is called fine-tuning. Hosted services handle the hardware, and a small run usually costs a few dollars and takes under an hour.",
        ],
      },
      {
        id: "what-training-means",
        title: "What \"training your own model\" means in 2026",
        paragraphs: ["Three things get called training. Only one of them changes the model."],
        blocks: [
          {
            type: "table",
            columns: ["Approach", "What changes", "What you need", "Good for"],
            rows: [
              ["Prompting", "Nothing. You write better instructions.", "A chat tool", "Quick tasks, testing ideas"],
              ["Retrieval (RAG)", "Nothing. The model looks up your documents.", "Your files and a tool that indexes them", "Answering from a knowledge base"],
              ["Fine-tuning", "The model's weights, through a small add-on layer (LoRA)", "100 to 500 example pairs", "A consistent voice, format or judgment"],
            ],
          },
          {
            type: "paragraph",
            text: "If you want a model that writes in your style, sorts support tickets your way, or follows a format every time, fine-tuning is the one that fits.",
          },
        ],
      },
      {
        id: "what-you-need",
        title: "What you need before you start",
        paragraphs: [],
        bullets: [
          "A narrow job. \"Rewrite product updates in our brand voice\" works. \"Be good at marketing\" does not.",
          "Examples. Each one is an input and the output you wanted. Start with 100. Quality beats quantity.",
          "A base model. Pick a small open model. Small models train faster, cost less and are easier to test.",
          "A hosted fine-tuning service. You upload a file, press start and get a model back. No GPU or code needed. Model Lab in My AI Skill Tutor is one: it fine-tunes an open model on your own writing samples.",
          "A test set. Hold back 20 examples the model never sees, so you can check it honestly.",
        ],
      },
      {
        id: "steps",
        title: "How to train your own model, step by step",
        paragraphs: [],
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "Write down the job in one sentence. Name the input, the output and what \"good\" looks like.",
              "Collect 100 to 500 examples from your own past work: emails you wrote, briefs you edited, tickets you answered. Remove names and private details.",
              "Put them in a simple file. Most services take one example per line, with the input and the ideal output.",
              "Split off a test set. Keep about 10 to 20 percent aside.",
              "Run a small LoRA job. Start with the service's default settings and two or three passes over the data.",
              "Compare before and after. Run your test inputs through the base model and your tuned model, and score each output side by side.",
              "Fix the data, not the settings. Most bad results come from unclear or inconsistent examples.",
              "Write a model card: the job, the base model, how many examples, how you tested it and where it fails.",
            ],
          },
        ],
      },
      {
        id: "cost",
        title: "What it costs",
        paragraphs: [
          "Hosted services bill by the amount of text processed in training, often with a small minimum per job. A few hundred short examples usually lands in the single-digit dollars. Keeping a tuned model online around the clock is billed separately, so turn it off between tests.",
        ],
      },
      {
        id: "job-search",
        title: "Why this matters for your job search",
        paragraphs: [
          "Hiring managers see the same certificates over and over. A model you tuned on a real task, with a before-and-after test and a model card, shows you can do the work. It also gives you a concrete story for interviews: what you tried, what failed and what you changed.",
        ],
        bullets: [
          "A marketer tunes a model on approved campaign copy and shows it matches the brand voice better than the base model.",
          "A recruiter tunes a model to draft outreach that follows the team's format.",
          "A paralegal tunes a model to summarize documents in a fixed template.",
          "A QA tester tunes a model to turn bug notes into clean, reproducible reports.",
        ],
      },
      {
        id: "next-step",
        title: "Next step",
        paragraphs: [
          "Not sure which task to tune a model for? Map your career for free. It shows which AI roles fit your experience and the proof each one needs.",
        ],
      },
    ],
    faq: [
      { question: "Can I train my own AI model?", answer: "Yes. You can fine-tune an open model on your own examples without writing code, using a hosted service." },
      { question: "How is an AI model trained?", answer: "A base model learns from huge amounts of text. Fine-tuning then adjusts it with a small set of examples for one task." },
      { question: "Can I build an AI for free?", answer: "You can test ideas for free with prompting. Fine-tuning usually costs a few dollars per run on hosted services." },
      { question: "Is creating an AI easy?", answer: "Building a model from scratch is hard and expensive. Fine-tuning an existing model is a weekend project if your examples are good." },
      { question: "Is it legal to make your own AI?", answer: "Yes, in general. Check the license of the base model you use and only train on data you have the right to use." },
      { question: "How long does it take?", answer: "Collecting examples takes the most time. The training run itself often finishes in under an hour." },
    ],
    resource: {
      href: "/train-your-own-model",
      label: "Try it in Model Lab",
      description:
        "Model Lab fine-tunes a real open model on your own writing samples, then shows its answers next to the untuned base so you can see what changed. You can prepare samples for free.",
    },
    relatedSlugs: ["best-ai-certifications-2026", "how-to-become-an-ai-trainer", "how-to-build-an-ai-portfolio"],
  },
  {
    slug: "best-ai-certifications-2026",
    category: "Comparison",
    title: "Best AI certifications in 2026, and the proof hiring managers trust more",
    metaTitle: "Best AI Certifications in 2026 (and What to Build After)",
    description:
      "The AI certifications worth a career switcher's time in 2026, what each costs and tells an employer, and the proof of work that carries an interview.",
    heroSummary:
      "For career switchers, the best value AI certifications in 2026 are Google AI Essentials (no coding, under 10 hours) and AWS Certified AI Practitioner ($100 exam, valid for 3 years). A certificate gets you past a keyword filter. A small project you built, with results you can show, is what gets you through the interview.",
    readingTime: "6 min read",
    publishedAt: "2026-12-08",
    updatedAt: "2026-12-08",
    takeaways: [
      "Google AI Essentials suits non-technical roles; AWS AI Practitioner suits AWS-heavy employers.",
      "Pick one certificate for the filter, not five.",
      "A project with a before-and-after result carries the interview.",
    ],
    keywords: ["best ai certifications", "ai certifications 2026", "google ai essentials", "aws certified ai practitioner", "ai certification without coding"],
    sections: [
      {
        id: "short-answer",
        title: "Short answer",
        paragraphs: [
          "For career switchers, the best value AI certifications in 2026 are Google AI Essentials (no coding, under 10 hours) and AWS Certified AI Practitioner ($100 exam, valid for 3 years). A certificate gets you past a keyword filter. A small project you built, with results you can show, is what gets you through the interview.",
        ],
      },
      {
        id: "certifications",
        title: "The certifications worth a look",
        paragraphs: [],
        blocks: [
          {
            type: "table",
            columns: ["Certification", "Best for", "Cost", "Time", "Coding needed"],
            rows: [
              ["Google AI Essentials (Coursera)", "Anyone starting out who uses AI at work", "Coursera subscription, $49/month in the US after a 7-day trial", "Under 10 hours, 5 short courses", "No"],
              ["AWS Certified AI Practitioner", "People who want a recognized exam on AI and generative AI basics", "$100 exam, 65 questions in 90 minutes", "A few weeks of study", "No"],
            ],
          },
          { type: "paragraph", text: "Prices from coursera.org and aws.amazon.com, checked December 2026." },
        ],
      },
      {
        id: "what-they-tell-employers",
        title: "What each one tells an employer",
        paragraphs: ["Neither one shows that you have built something. That gap is where most career switchers stall."],
        bullets: [
          "Google AI Essentials says you know how to use AI tools well: prompting, productivity and responsible use. It suits marketers, recruiters, operations staff and managers.",
          "AWS Certified AI Practitioner says you understand how AI and machine learning work, and how companies run them in the cloud. It carries weight at companies that already use AWS.",
        ],
      },
      {
        id: "certificates-vs-proof",
        title: "Certifications vs proof of work",
        paragraphs: [],
        blocks: [
          {
            type: "table",
            columns: ["Signal", "What it shows", "How long it takes", "How a hiring manager checks it"],
            rows: [
              ["Certificate", "You studied the basics", "Days to weeks", "A badge on LinkedIn"],
              ["Portfolio project", "You can apply AI to a real task", "One to three weekends", "A link they can open"],
              ["A model you tuned, with a before-and-after test", "You can improve how AI performs on a job", "A weekend or two", "A model card and sample outputs"],
            ],
          },
          { type: "paragraph", text: "The strongest profile has one certificate for the filter and one or two projects for the conversation." },
        ],
      },
      {
        id: "how-to-pick",
        title: "How to pick, step by step",
        paragraphs: [],
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "Start from the job you want. Read five job posts for that role and note which certificates they name.",
              "Pick one certificate, not five. Stacking badges looks like studying instead of doing.",
              "Plan a project in your field. A marketer might build a brand-voice writer. A recruiter might build an outreach drafter.",
              "Show the result. Put the before-and-after on a simple page with a short write-up of what you tried.",
              "Lead with the project in interviews. Mention the certificate when asked.",
            ],
          },
        ],
      },
      {
        id: "next-step",
        title: "Next step",
        paragraphs: ["Find out which AI roles fit your experience and what proof each one needs. The Career Map is free."],
      },
    ],
    faq: [
      { question: "Which AI certification is best for beginners?", answer: "Google AI Essentials is the easiest start. It needs no coding and takes under 10 hours." },
      { question: "Is the AWS AI Practitioner worth it?", answer: "It is a good choice if your target companies use AWS. The exam costs $100 and the certification lasts 3 years." },
      { question: "Do AI certifications get you a job?", answer: "They help you pass filters. Interviews usually turn on what you have built and can explain." },
      { question: "Can I get an AI certification without coding?", answer: "Yes. Both certifications in the table above need no coding." },
      { question: "What should I build after a certification?", answer: "Pick one task from your current job and show how AI does it better, with a before-and-after." },
    ],
    relatedSlugs: ["how-to-train-your-own-ai-model", "how-to-build-an-ai-portfolio", "prove-ai-skills-to-employers"],
  },
  {
    slug: "how-to-become-an-ai-trainer",
    category: "Career Proof",
    title: "How to become an AI trainer, and how to move past rating chatbots",
    metaTitle: "How to Become an AI Trainer in 2026 (and Move Up)",
    description:
      "What AI trainers do, what the work pays by level, how to get started with no degree, and how to move from rating chatbots to building models.",
    heroSummary:
      "An AI trainer writes, rates and corrects AI answers so models get better. You can start on a freelance platform with no degree. Pay rises with expertise: one major platform lists up to $50 an hour for generalists and $125 or more for specialists. The trainers who move up learn to improve models themselves.",
    readingTime: "6 min read",
    publishedAt: "2026-12-08",
    updatedAt: "2026-12-08",
    takeaways: [
      "Your past job is your edge: field experience qualifies you for specialist work.",
      "Quality scores on early projects decide who gets better-paid work.",
      "Tuning and testing one model of your own turns rating experience into building experience.",
    ],
    keywords: ["how to become an ai trainer", "ai trainer", "ai trainer jobs", "ai trainer pay", "ai training jobs no degree"],
    sections: [
      {
        id: "short-answer",
        title: "Short answer",
        paragraphs: [
          "An AI trainer writes, rates and corrects AI answers so models get better. You can start on a freelance platform with no degree. Pay rises with expertise: one major platform lists up to $50 an hour for generalists and $125 or more for specialists. The trainers who move up learn to improve models themselves.",
        ],
      },
      {
        id: "what-they-do",
        title: "What AI trainers actually do",
        paragraphs: [],
        bullets: [
          "Write prompts and ideal answers so a model learns what good looks like.",
          "Rate and compare responses for accuracy, tone and safety.",
          "Correct mistakes and explain why an answer is wrong.",
          "Test models in their own field, such as checking legal reasoning or financial math.",
        ],
      },
      {
        id: "levels",
        title: "The three levels of AI training work",
        paragraphs: [],
        blocks: [
          {
            type: "table",
            columns: ["Level", "Typical work", "What it pays (platform's own claims)", "What moves you up"],
            rows: [
              ["Generalist", "Rating and writing everyday answers", "Up to $50/hr on DataAnnotation", "Strong writing and careful judgment"],
              ["Specialist", "Checking answers in law, finance, medicine, STEM or coding", "Up to $125+/hr, coding up to $150+/hr on DataAnnotation", "Real experience in that field"],
              ["Model builder", "Designing the examples and tests that tune a model for a job", "Salaried roles on AI teams", "Proof you have tuned and tested a model yourself"],
            ],
          },
          { type: "paragraph", text: "Rates from dataannotation.tech, checked December 2026. Platforms set rates per project and may change them." },
        ],
      },
      {
        id: "steps",
        title: "How to become an AI trainer, step by step",
        paragraphs: [],
        blocks: [
          {
            type: "list",
            ordered: true,
            items: [
              "Pick your angle. A paralegal, nurse, accountant or teacher qualifies for specialist work faster than a generalist.",
              "Apply to two or three platforms. Most start with an assessment that tests writing and reasoning. Take it slowly.",
              "Do the first projects carefully. Quality scores decide who gets more and better-paid work.",
              "Keep notes on what you learn. Which answers failed and why is exactly what model teams care about.",
              "Build one model of your own. Tune a small open model on examples from your field, and test it before and after.",
              "Show it. Put the model card and sample outputs on a simple page you can link from your résumé.",
            ],
          },
        ],
      },
      {
        id: "move-past-rating",
        title: "How to move past rating chatbots",
        paragraphs: [
          "Rating work is a good way in, but it is gig work, and it can dry up between projects. The next step is the work behind it: choosing examples, writing evaluation tests and tuning models for a specific job. Those skills show up in product, operations and AI team roles, not only on gig platforms.",
          "The fastest proof is a small project in your own field. For example, a former paralegal could tune a model to summarize contracts in a fixed format, then show how often it beats the base model on 20 test documents.",
        ],
      },
      {
        id: "next-step",
        title: "Next step",
        paragraphs: ["See which AI roles your experience maps to, from trainer to AI product roles. The Career Map is free."],
      },
    ],
    faq: [
      { question: "Do you need a degree to be an AI trainer?", answer: "No, for generalist work. Specialist projects usually ask for experience or credentials in the field." },
      { question: "How much do AI trainers make?", answer: "It varies by platform and project. One large platform lists up to $50 an hour for generalists and $125 or more for specialists." },
      { question: "Is AI training a real job?", answer: "Yes, but most of it is freelance and project-based. Steady hours are not guaranteed." },
      { question: "What skills do AI trainers need?", answer: "Clear writing, careful fact-checking and good judgment. Field expertise raises your pay." },
      { question: "What comes after AI trainer?", answer: "Learning to tune and test models yourself. That opens roles on AI teams instead of gig projects." },
    ],
    relatedSlugs: ["how-to-train-your-own-ai-model", "best-ai-certifications-2026", "prove-ai-skills-to-employers"],
  },
];
