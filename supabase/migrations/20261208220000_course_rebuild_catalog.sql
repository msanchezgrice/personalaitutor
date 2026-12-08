-- Course rebuild (2026-12-08): sync career_paths and module_catalog with the
-- curriculum in packages/shared/src/curriculum. Additive and idempotent:
--   * adds the human-resources path and refreshes names and core skill domains
--   * renames pre-rebuild catalog rows to the module that replaced them, so
--     row ids (and any user_module_progress pointing at them) are kept
--   * inserts new modules, then moves progress off any leftover pre-rebuild
--     row onto its replacement before removing that row
-- No learner data is deleted; learner_profiles.career_path_id is untouched.


insert into career_paths (id, name, core_skill_domain) values
  ('product-management', 'Product Management', 'AI-assisted product discovery, prototyping and evaluation'),
  ('marketing-seo', 'Marketing & SEO', 'AI-assisted content systems, search and lifecycle marketing'),
  ('branding-design', 'Branding & Design', 'Generative design systems for brand, image, layout and video'),
  ('quality-assurance', 'Quality Assurance', 'Evaluating AI systems: test cases, rubrics, judges and release gates'),
  ('sales-revops', 'Sales / RevOps', 'AI-assisted account research, scoring and outreach'),
  ('customer-support', 'Customer Support', 'AI-assisted support operations: knowledge, triage and assistants'),
  ('operations', 'Operations (Ops)', 'Process mapping, document automation and agent workflows'),
  ('human-resources', 'Human Resources', 'Fair, transparent AI use in hiring, people operations and enablement'),
  ('software-engineering', 'Software Engineering', 'Building LLM features: APIs, retrieval, tools and evals')
on conflict (id) do update set name = excluded.name, core_skill_domain = excluded.core_skill_domain;

create temporary table course_rebuild_modules (career_path_id text, title text, summary text, order_index int, legacy_titles text[]);
insert into course_rebuild_modules values
  ('product-management', 'Synthetic User Research', 'Use AI-simulated personas to sharpen your research questions and hypotheses, then plan a real-user check for the riskiest one.', 0, array[]::text[]),
  ('product-management', 'AI Prototyping', 'Turn a product idea into a clickable prototype with an AI building tool and test it with three people in one session.', 1, array['AI Wireframing']::text[]),
  ('product-management', 'Spec an AI Feature', 'Write a PRD for an AI feature that defines the user problem, model behavior, failure modes, eval criteria, guardrails and launch metrics.', 2, array['PRD Generation']::text[]),
  ('product-management', 'Feedback Synthesis', 'Cluster real user feedback into themes with quotes, check the AI''s counts by hand and turn the result into a prioritized list.', 3, array['Sentiment Analysis']::text[]),
  ('product-management', 'Ship an AI Feature Prototype', 'Chain research, spec, prototype and evaluation into one working AI feature prototype, tested on 5 cases and described in a one-page launch brief.', 4, array[]::text[]),
  ('marketing-seo', 'AI Content Briefs and Voice Rules', 'Write brand voice rules and a reusable brief template, then generate and edit AI drafts against an editorial checklist.', 0, array['Copywriting Agents']::text[]),
  ('marketing-seo', 'Programmatic SEO', 'Plan and generate template pages from a structured dataset, with a quality bar and a human review sample that keep them useful and avoid thin or duplicate content.', 1, array[]::text[]),
  ('marketing-seo', 'Search and Answer-Engine Visibility', 'Cluster search queries by intent, check how AI assistants answer questions in your category, and plan content that search engines and assistants can cite.', 2, array['AI Keyword Clustering']::text[]),
  ('marketing-seo', 'Lifecycle Email Flows', 'Design an onboarding or nurture email sequence with segments, personalization rules and a test plan, drafted with AI and checked by you.', 3, array['Bulk Content Generation']::text[]),
  ('marketing-seo', 'Build a GTM Automation', 'Build a no-code automation that turns new content or a signup into AI drafts, routes them for human review and schedules them, tested on 5 inputs with a run book.', 4, array[]::text[]),
  ('branding-design', 'Style References and Brand Prompts', 'Turn written brand guidelines into a reusable prompt block and a licensed set of style references that keep AI-generated assets on brand.', 0, array['Style-consistent Training']::text[]),
  ('branding-design', 'Image Generation for Campaigns', 'Take a real campaign brief to a selected, consistent and rights-checked image set, iterating and editing until each image passes a quality check.', 1, array['Image Synthesis']::text[]),
  ('branding-design', 'Vector and Layout Generation', 'Generate icons, simple illustrations and layout variants with AI in or alongside Figma, then clean them up so they are ready for production.', 2, array['Vector Generation']::text[]),
  ('branding-design', 'AI Video Production', 'Produce a short AI-assisted video from script and storyboard to generated clips, edit and captions, with disclosure and consent handled.', 3, array['Video AI']::text[]),
  ('branding-design', 'Build a Generative Brand Kit', 'Combine your style block, references, image, layout and video workflows into one brand kit that a team can use to produce on-brand assets, tested on real generations.', 4, array[]::text[]),
  ('quality-assurance', 'Writing Eval Test Cases', 'Build a curated test set for an AI feature with typical, edge, adversarial and refusal cases, each with the expected behaviour written down.', 0, array['Edge-case Discovery via LLMs']::text[]),
  ('quality-assurance', 'Grading Rubrics and LLM Judges', 'Write a grading rubric, use an LLM as a judge, and calibrate it against your own grades on a sample, reporting agreement honestly.', 1, array['NLP-driven Test Scripts']::text[]),
  ('quality-assurance', 'Regression Gates for AI Releases', 'Compare two prompt or model versions on the same test set, agree pass thresholds with the team, gate a release on them and track results over time.', 2, array['Visual Regression']::text[]),
  ('quality-assurance', 'Build an Eval Suite', 'Combine a test set, rubric, judge and runner into one eval suite that compares two versions of a real AI feature and produces a release recommendation.', 3, array[]::text[]),
  ('sales-revops', 'Account Research and Enrichment', 'Build a repeatable AI research brief for target accounts from public sources, with every fact cited and checked.', 0, array['Deep Data Enrichment']::text[]),
  ('sales-revops', 'Lead Scoring with AI', 'Define ICP signals, score leads with an AI-assisted rubric and test the rubric against past won and lost deals, with checks for bias and bad data.', 1, array['Predictive Lead Scoring']::text[]),
  ('sales-revops', 'Personalized Outreach at Scale', 'Write outreach personalized from verified research, with no invented claims, human review and the opt-out and consent rules that apply.', 2, array['Hyper-personalized Cold Outreach']::text[]),
  ('sales-revops', 'Build a Pipeline Automation', 'Build an automation that takes a new lead through enrichment, scoring and an outreach draft to human approval and a CRM update, tested on 5 leads with a run book.', 3, array[]::text[]),
  ('customer-support', 'Knowledge Base for AI Answers', 'Restructure real help content so an AI assistant can answer from it, then test its answers against real customer questions and the sources it cites.', 0, array['RAG Document Retrieval']::text[]),
  ('customer-support', 'Ticket Triage and Routing', 'Classify incoming tickets by intent and priority with an AI prompt, measure it against your own hand-labelled sample, and set the rules for when a person takes over.', 1, array['Intelligent Ticket Routing']::text[]),
  ('customer-support', 'Conversation Design', 'Design how an AI support assistant talks, including tone rules, frustration signals, handoff to a person and what it must never say, and test the design with hard conversations.', 2, array['Tone & Sentiment Detection']::text[]),
  ('customer-support', 'Build an AI Support Assistant', 'Combine your knowledge base, triage rules and conversation design into one working support assistant, tested on real anonymised tickets and documented in a run book.', 3, array[]::text[]),
  ('operations', 'Map Work for Automation', 'Map a real process step by step, decide which steps suit AI, fixed rules or people, and choose one to automate using time you measured yourself.', 0, array[]::text[]),
  ('operations', 'Document Extraction', 'Pull structured fields from real invoices, forms or contracts into a spreadsheet using a fixed schema, confidence flags and a spot-check against the source documents.', 1, array['OCR Document Processing', 'Intelligent Extraction']::text[]),
  ('operations', 'Cross-app Data Sync', 'Build a no-code flow that moves data between two apps with an AI step in the middle, plus error handling, run logging and protection against duplicates.', 2, array['Cross-application Data Sync']::text[]),
  ('operations', 'Run an Agent Workflow', 'Run a multi-step workflow where an AI agent takes a real input, uses tools to do the work and hands the result to a person for approval, tested on five cases and documented in a run book.', 3, array[]::text[]),
  ('human-resources', 'Fair AI Screening Workflows', 'Design a screening workflow where AI helps reviewers apply job-related criteria and a structured rubric, with bias checks, candidate disclosure and people making every decision.', 0, array['Screening Workflow Automation']::text[]),
  ('human-resources', 'Interview Signal Summaries', 'Turn interview notes or consented transcripts into summaries mapped to the rubric, with an evidence quote for every claim and a check for anything the AI made up.', 1, array[]::text[]),
  ('human-resources', 'AI Policy and Enablement Playbook', 'Write a plain-language acceptable-use AI policy, build an FAQ assistant that answers only from it, and plan how to train a team to use AI well.', 2, array['Policy Assistant Copilot']::text[]),
  ('human-resources', 'Run an AI Enablement Pilot', 'Run a small AI enablement pilot with one team, from a baseline survey through policy, training and three use cases to measured adoption, a tested FAQ assistant and a pilot report.', 3, array[]::text[]),
  ('software-engineering', 'LLM API Integration', 'Call an LLM API from your own code with structured output, schema validation, retries, timeouts and cost logging, treating model failures as real errors.', 0, array['API Integration']::text[]),
  ('software-engineering', 'Retrieval (RAG) Setup', 'Build a retrieval pipeline over your own documents (chunk, embed, store, retrieve, cite) and measure retrieval quality on a small question set.', 1, array['RAG Setup']::text[]),
  ('software-engineering', 'Tool-Calling Agents', 'Give a model a small set of tools it can call, with validated arguments, limited permissions, trace logs and protection against loops.', 2, array['Prompt Engineering in Code']::text[]),
  ('software-engineering', 'AI System Architecture', 'Write a design doc for an LLM feature covering components, data flow, caching, fallbacks, guardrails, observability and a cost model built from your own estimates.', 3, array['System Architecture']::text[]),
  ('software-engineering', 'Ship an AI Feature with Evals', 'Build a working AI feature in a repo that combines a validated LLM call with retrieval or tools, backed by an eval set that runs as a script or in CI and a README run book.', 4, array[]::text[]);

-- 1. Rename one pre-rebuild row per new module when the new title is not there yet.
do $$
declare m record; legacy_id uuid;
begin
  for m in select * from course_rebuild_modules loop
    if not exists (select 1 from module_catalog where career_path_id = m.career_path_id and title = m.title) then
      select id into legacy_id from module_catalog
        where career_path_id = m.career_path_id and title = any(m.legacy_titles)
        order by order_index limit 1;
      if legacy_id is not null then
        update module_catalog set title = m.title where id = legacy_id;
      end if;
    end if;
  end loop;
end $$;

-- 2. Insert modules that are still missing.
insert into module_catalog (career_path_id, title, summary, order_index)
select m.career_path_id, m.title, m.summary, m.order_index
from course_rebuild_modules m
where not exists (select 1 from module_catalog c where c.career_path_id = m.career_path_id and c.title = m.title);

-- 3. Refresh summary and order for every current module.
update module_catalog c set summary = m.summary, order_index = m.order_index
from course_rebuild_modules m
where c.career_path_id = m.career_path_id and c.title = m.title;

-- 4. Leftover pre-rebuild rows: move any progress to the module that replaced them, then remove them.
update user_module_progress p set module_id = target.id
from module_catalog old
join course_rebuild_modules m on m.career_path_id = old.career_path_id and old.title = any(m.legacy_titles)
join module_catalog target on target.career_path_id = m.career_path_id and target.title = m.title
where p.module_id = old.id
  and not exists (select 1 from user_module_progress dup where dup.learner_profile_id = p.learner_profile_id and dup.module_id = target.id);

delete from module_catalog c
where not exists (select 1 from course_rebuild_modules m where m.career_path_id = c.career_path_id and m.title = c.title)
  and not exists (select 1 from user_module_progress p where p.module_id = c.id);

drop table course_rebuild_modules;

