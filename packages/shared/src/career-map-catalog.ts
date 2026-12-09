/**
 * Curated Career Map role metadata & verified US BLS OEWS occupational wage benchmarks.
 *
 * Every wage figure below comes from U.S. Bureau of Labor Statistics (BLS)
 * Occupational Employment and Wage Statistics (OEWS), May 2025 national release
 * queried directly from api.bls.gov/publicAPI/v1/timeseries/data/ on 2026-12-09.
 */

export type BlsWageBenchmark = {
  socCode: string;
  socTitle: string;
  p25: number;
  p50: number;
  p75: number;
  source: string;
  asOf: string;
};

export const BLS_OEWS_BENCHMARKS: Record<string, BlsWageBenchmark> = {
  "11-3021": { socCode: "11-3021", socTitle: "Computer and Information Systems Managers", p25: 138060, p50: 175140, p75: 220730, source: "BLS OEWS", asOf: "May 2025" },
  "15-1252": { socCode: "15-1252", socTitle: "Software Developers", p25: 105210, p50: 135980, p75: 171980, source: "BLS OEWS", asOf: "May 2025" },
  "15-1211": { socCode: "15-1211", socTitle: "Computer Systems Analysts", p25: 82860, p50: 105850, p75: 134110, source: "BLS OEWS", asOf: "May 2025" },
  "15-2051": { socCode: "15-2051", socTitle: "Data Scientists", p25: 85660, p50: 120230, p75: 158880, source: "BLS OEWS", asOf: "May 2025" },
  "15-2031": { socCode: "15-2031", socTitle: "Operations Research Analysts", p25: 68360, p50: 88940, p75: 125990, source: "BLS OEWS", asOf: "May 2025" },
  "15-1253": { socCode: "15-1253", socTitle: "Software Quality Assurance Analysts and Testers", p25: 80310, p50: 104300, p75: 133180, source: "BLS OEWS", asOf: "May 2025" },
  "13-1111": { socCode: "13-1111", socTitle: "Management Analysts", p25: 77950, p50: 101860, p75: 133370, source: "BLS OEWS", asOf: "May 2025" },
  "13-1151": { socCode: "13-1151", socTitle: "Training and Development Specialists", p25: 50110, p50: 69280, p75: 95050, source: "BLS OEWS", asOf: "May 2025" },
  "13-1161": { socCode: "13-1161", socTitle: "Market Research Analysts and Marketing Specialists", p25: 58350, p50: 78760, p75: 108310, source: "BLS OEWS", asOf: "May 2025" },
  "13-1199": { socCode: "13-1199", socTitle: "Business Operations Specialists, All Other", p25: 62640, p50: 83050, p75: 114010, source: "BLS OEWS", asOf: "May 2025" },
  "11-2021": { socCode: "11-2021", socTitle: "Marketing Managers", p25: 123020, p50: 166790, p75: 216410, source: "BLS OEWS", asOf: "May 2025" },
  "13-2051": { socCode: "13-2051", socTitle: "Financial and Investment Analysts", p25: 79290, p50: 102740, p75: 133340, source: "BLS OEWS", asOf: "May 2025" },
  "41-9031": { socCode: "41-9031", socTitle: "Sales Engineers", p25: 92890, p50: 124900, p75: 161230, source: "BLS OEWS", asOf: "May 2025" },
  "27-1011": { socCode: "27-1011", socTitle: "Art Directors", p25: 82480, p50: 114850, p75: 162640, source: "BLS OEWS", asOf: "May 2025" },
  "27-1024": { socCode: "27-1024", socTitle: "Graphic Designers", p25: 49040, p50: 62960, p75: 81830, source: "BLS OEWS", asOf: "May 2025" },
  "27-3043": { socCode: "27-3043", socTitle: "Writers and Authors", p25: 58230, p50: 76910, p75: 101950, source: "BLS OEWS", asOf: "May 2025" },
  "27-2012": { socCode: "27-2012", socTitle: "Producers and Directors", p25: 62670, p50: 90360, p75: 134800, source: "BLS OEWS", asOf: "May 2025" },
  "23-2011": { socCode: "23-2011", socTitle: "Paralegals and Legal Assistants", p25: 50340, p50: 62890, p75: 80080, source: "BLS OEWS", asOf: "May 2025" },
  "13-1071": { socCode: "13-1071", socTitle: "Human Resources Specialists", p25: 58610, p50: 75940, p75: 99380, source: "BLS OEWS", asOf: "May 2025" },
  "13-1082": { socCode: "13-1082", socTitle: "Project Management Specialists", p25: 78440, p50: 102320, p75: 133100, source: "BLS OEWS", asOf: "May 2025" },
  "13-1041": { socCode: "13-1041", socTitle: "Compliance Officers", p25: 61280, p50: 80730, p75: 109010, source: "BLS OEWS", asOf: "May 2025" },
  "43-4051": { socCode: "43-4051", socTitle: "Customer Service Representatives", p25: 36870, p50: 44770, p75: 51780, source: "BLS OEWS", asOf: "May 2025" },
};

/** O*NET-aligned transferable capabilities vocabulary (Stage 2). */
export const TRANSFERABLE_CAPABILITIES = [
  "root-cause analysis",
  "quality assurance",
  "regulated documentation",
  "rule-based adjudication",
  "audit trail management",
  "queue triage",
  "sop authoring",
  "workflow automation",
  "process improvement",
  "vendor and contractor coordination",
  "cross-functional delivery",
  "stakeholder alignment",
  "risk escalation",
  "requirements specification",
  "acceptance testing",
  "exception handling",
  "field data collection",
  "asset lifecycle management",
  "reporting and analytics",
  "data hygiene and structuring",
  "training delivery",
  "coaching and onboarding",
  "knowledge base curation",
  "policy and safety review",
  "customer escalation",
  "fraud and anomaly investigation",
  "case management",
  "compliance verification",
  "budget and resource tracking",
  "scheduling and readiness",
  "scripting and tooling",
  "technical troubleshooting",
  "campaign orchestration",
  "audience segmentation",
  "editorial review",
  "creative direction",
  "research synthesis",
  "buyer discovery and demos",
] as const;

export type RoleProfileMetadata = {
  titleVariants: string[];
  blsSocCode: string;
  defaultSearchStrings: string[];
  requiredCapabilities: string[];
};

export const CAREER_MAP_ROLE_PROFILES: Record<string, RoleProfileMetadata> = {
  "gtm-engineer": {
    titleVariants: ["GTM Operations Lead", "Marketing Automation Engineer", "Growth Systems Specialist"],
    blsSocCode: "13-1161",
    defaultSearchStrings: ['"GTM engineer" OR "growth operations" automation remote', '"marketing operations" AI workflows HubSpot OR Clay', '"revenue operations" automation specialist'],
    requiredCapabilities: ["workflow automation", "campaign orchestration", "audience segmentation", "reporting and analytics"],
  },
  "lifecycle-automation-lead": {
    titleVariants: ["Lifecycle Marketing Manager", "Retention Automation Specialist", "CRM Automation Lead"],
    blsSocCode: "11-2021",
    defaultSearchStrings: ['"lifecycle marketing" automation AI remote', '"CRM manager" retention workflows', '"lifecycle automation" specialist'],
    requiredCapabilities: ["campaign orchestration", "audience segmentation", "editorial review", "reporting and analytics"],
  },
  "ai-content-strategist": {
    titleVariants: ["Content Operations Lead", "Editorial AI Strategist", "Brand Content Systems Lead"],
    blsSocCode: "27-3043",
    defaultSearchStrings: ['"content strategist" AI workflows remote', '"content operations" editorial lead', '"brand voice" content strategist AI'],
    requiredCapabilities: ["editorial review", "knowledge base curation", "training delivery", "research synthesis"],
  },
  "creative-ops-engineer": {
    titleVariants: ["Creative Operations Manager", "Marketing Production Automation Lead", "Ad Ops Systems Lead"],
    blsSocCode: "27-2012",
    defaultSearchStrings: ['"creative operations" automation remote', '"creative ops" AI workflow', '"ad operations" production automation'],
    requiredCapabilities: ["workflow automation", "creative direction", "quality assurance", "cross-functional delivery"],
  },
  "revops-automation-lead": {
    titleVariants: ["Revenue Operations Manager", "RevOps Systems Analyst", "Sales Operations Automation Lead"],
    blsSocCode: "13-1111",
    defaultSearchStrings: ['"revenue operations" automation remote', '"RevOps" analyst AI OR Zapier OR n8n', '"sales operations" workflow specialist'],
    requiredCapabilities: ["workflow automation", "reporting and analytics", "data hygiene and structuring", "stakeholder alignment"],
  },
  "ai-sales-engineer": {
    titleVariants: ["Solutions Consultant", "Technical Account Manager", "Pre-Sales Solutions Engineer"],
    blsSocCode: "41-9031",
    defaultSearchStrings: ['"solutions engineer" AI SaaS remote', '"solutions consultant" implementation workflow', '"technical account manager" automation'],
    requiredCapabilities: ["buyer discovery and demos", "requirements specification", "stakeholder alignment", "technical troubleshooting"],
  },
  "ai-community-lead": {
    titleVariants: ["Community Operations Lead", "Member Experience Manager", "Trust & Community Lead"],
    blsSocCode: "13-1199",
    defaultSearchStrings: ['"community operations" manager remote', '"community lead" moderation automation', '"member support" operations lead'],
    requiredCapabilities: ["customer escalation", "policy and safety review", "knowledge base curation", "risk escalation"],
  },
  "ai-product-manager": {
    titleVariants: ["Product Manager, AI Workflows", "Product Operations Manager", "Technical Product Manager"],
    blsSocCode: "11-3021",
    defaultSearchStrings: ['"product manager" AI workflows remote', '"product operations" manager AI', '"technical product manager" evaluation'],
    requiredCapabilities: ["requirements specification", "cross-functional delivery", "stakeholder alignment", "acceptance testing"],
  },
  "agent-ops-lead": {
    titleVariants: ["AI Workflow Operations Lead", "Automation Operations Manager", "Systems Operations Lead"],
    blsSocCode: "15-1211",
    defaultSearchStrings: ['"AI operations" workflow manager remote', '"automation operations" lead', '"agent operations" OR "workflow operations"'],
    requiredCapabilities: ["queue triage", "exception handling", "root-cause analysis", "sop authoring"],
  },
  "forward-deployed-engineer": {
    titleVariants: ["Implementation Engineer", "Customer Solutions Engineer", "Technical Deployment Lead"],
    blsSocCode: "15-1252",
    defaultSearchStrings: ['"forward deployed" OR "solutions engineer" AI remote', '"implementation engineer" customer workflows', '"deployment engineer" SaaS'],
    requiredCapabilities: ["technical troubleshooting", "requirements specification", "scripting and tooling", "stakeholder alignment"],
  },
  "ai-solutions-architect": {
    titleVariants: ["Solutions Architect", "Enterprise Systems Architect", "Integration Architect"],
    blsSocCode: "15-1211",
    defaultSearchStrings: ['"solutions architect" AI integration remote', '"systems architect" workflow automation', '"enterprise architect" AI tooling'],
    requiredCapabilities: ["requirements specification", "asset lifecycle management", "technical troubleshooting", "stakeholder alignment"],
  },
  "ai-solutions-specialist": {
    titleVariants: ["Solutions Specialist", "Implementation Consultant", "Technical Solutions Specialist"],
    blsSocCode: "15-1211",
    defaultSearchStrings: ['"solutions specialist" software implementation remote', '"implementation consultant" workflow automation', '"solutions engineer" asset OR operations software'],
    requiredCapabilities: ["requirements specification", "process improvement", "vendor and contractor coordination", "stakeholder alignment"],
  },
  "conversation-designer": {
    titleVariants: ["AI Interaction Designer", "Support Flow Designer", "UX Content Designer (AI)"],
    blsSocCode: "27-3043",
    defaultSearchStrings: ['"conversation designer" AI assistant remote', '"UX writer" AI chatbot workflows', '"dialogue designer" customer support'],
    requiredCapabilities: ["editorial review", "customer escalation", "sop authoring", "policy and safety review"],
  },
  "ai-product-designer": {
    titleVariants: ["Senior Product Designer (AI)", "UX Systems Designer", "Workflow Experience Designer"],
    blsSocCode: "27-1024",
    defaultSearchStrings: ['"product designer" AI workflows remote', '"UX designer" enterprise tools AI', '"systems designer" workflow'],
    requiredCapabilities: ["requirements specification", "creative direction", "acceptance testing", "stakeholder alignment"],
  },
  "ai-engineer": {
    titleVariants: ["Applied AI Engineer", "AI Automation Developer", "LLM Integration Engineer"],
    blsSocCode: "15-1252",
    defaultSearchStrings: ['"AI engineer" OR "applied AI" python remote', '"LLM engineer" workflows', '"automation engineer" python APIs'],
    requiredCapabilities: ["scripting and tooling", "acceptance testing", "technical troubleshooting", "workflow automation"],
  },
  "model-evaluator": {
    titleVariants: ["AI Quality Analyst", "LLM Evaluation Specialist", "AI Testing Analyst"],
    blsSocCode: "15-1253",
    defaultSearchStrings: ['"model evaluator" OR "AI quality" analyst remote', '"QA analyst" LLM evaluation', '"AI testing" specialist'],
    requiredCapabilities: ["acceptance testing", "quality assurance", "root-cause analysis", "reporting and analytics"],
  },
  "ai-quality-lead": {
    titleVariants: ["AI Quality & Evaluation Lead", "Quality Assurance Operations Lead", "Model QA Lead"],
    blsSocCode: "15-1253",
    defaultSearchStrings: ['"quality lead" AI evaluation remote', '"QA manager" AI testing', '"quality assurance" operations lead automation'],
    requiredCapabilities: ["quality assurance", "acceptance testing", "root-cause analysis", "risk escalation"],
  },
  "ai-trainer": {
    titleVariants: ["Domain AI Trainer", "Subject-Matter AI Reviewer", "Model Rubric Specialist"],
    blsSocCode: "13-1151",
    defaultSearchStrings: ['"AI trainer" domain specialist remote', '"subject matter expert" AI evaluation', '"data annotation" specialist rubric'],
    requiredCapabilities: ["quality assurance", "editorial review", "regulated documentation", "training delivery"],
  },
  "ai-environment-designer": {
    titleVariants: ["Task & Eval Designer", "Simulation Systems Designer", "Benchmark Designer"],
    blsSocCode: "15-2031",
    defaultSearchStrings: ['"eval designer" OR "benchmark" AI remote', '"task designer" AI agents', '"simulation designer" testing'],
    requiredCapabilities: ["requirements specification", "acceptance testing", "rule-based adjudication", "sop authoring"],
  },
  "annotation-program-lead": {
    titleVariants: ["Data Operations Lead", "Quality Review Program Manager", "Labeling Operations Manager"],
    blsSocCode: "13-1082",
    defaultSearchStrings: ['"data operations" manager quality review remote', '"program manager" annotation OR review team', '"operations lead" review queue'],
    requiredCapabilities: ["queue triage", "quality assurance", "training delivery", "vendor and contractor coordination"],
  },
  "ai-policy-analyst": {
    titleVariants: ["Trust & Safety Policy Analyst", "AI Governance Analyst", "Risk & Policy Specialist"],
    blsSocCode: "13-1041",
    defaultSearchStrings: ['"trust and safety" policy analyst remote', '"AI governance" OR "AI policy" analyst', '"compliance analyst" AI risk'],
    requiredCapabilities: ["policy and safety review", "regulated documentation", "risk escalation", "compliance verification"],
  },
  "ai-operations-lead": {
    titleVariants: ["Operations & Reliability Lead", "Process & Automation Operations Manager", "AI Operations Manager"],
    blsSocCode: "13-1111",
    defaultSearchStrings: ['"AI operations" lead remote', '"operations manager" workflow automation', '"reliability" OR "operations" program manager AI'],
    requiredCapabilities: ["process improvement", "root-cause analysis", "sop authoring", "scheduling and readiness"],
  },
  "ai-operations-analyst": {
    titleVariants: ["Operations Systems Analyst", "Business Operations Analyst (Automation)", "Workflow Analyst"],
    blsSocCode: "15-2031",
    defaultSearchStrings: ['"operations analyst" automation python OR no-code remote', '"business systems analyst" workflow', '"operations support" data analyst'],
    requiredCapabilities: ["reporting and analytics", "data hygiene and structuring", "root-cause analysis", "process improvement"],
  },
  "ai-automation-specialist": {
    titleVariants: ["Operations Automation Specialist", "Business Systems Analyst (AI)", "Workflow Automation Consultant"],
    blsSocCode: "15-1211",
    defaultSearchStrings: ['"automation specialist" operations remote', '"workflow automation" Zapier OR Make OR n8n', '"operations analyst" python automation'],
    requiredCapabilities: ["workflow automation", "scripting and tooling", "process improvement", "exception handling"],
  },
  "ai-risk-review-analyst": {
    titleVariants: ["Fraud & Risk Operations Analyst", "Trust & Safety Review Analyst", "AI Model Review Analyst"],
    blsSocCode: "13-1041",
    defaultSearchStrings: ['"fraud analyst" remote "machine learning" alerts', '"trust and safety" analyst investigations', '"risk operations" analyst fraud'],
    requiredCapabilities: ["fraud and anomaly investigation", "queue triage", "rule-based adjudication", "risk escalation"],
  },
  "ai-program-manager": {
    titleVariants: ["Technical Program Manager, AI/Automation", "Modernization Program Manager", "Digital Delivery Program Lead"],
    blsSocCode: "13-1082",
    defaultSearchStrings: ['"program manager" automation OR AI remote', '"digital delivery" program manager', '"technical program manager" operations'],
    requiredCapabilities: ["cross-functional delivery", "budget and resource tracking", "vendor and contractor coordination", "stakeholder alignment"],
  },
  "ai-compliance-ops-lead": {
    titleVariants: ["Grants & Eligibility Operations Lead", "Program Compliance Analyst", "Intake & Audit Operations Manager"],
    blsSocCode: "13-1041",
    defaultSearchStrings: ['"grants compliance" analyst remote', '"eligibility" operations lead automation', '"program operations" intake OR compliance'],
    requiredCapabilities: ["compliance verification", "regulated documentation", "case management", "audit trail management"],
  },
  "knowledge-ops-lead": {
    titleVariants: ["Knowledge Management Lead", "Documentation & Search Operations Lead", "Content Systems Manager"],
    blsSocCode: "13-1199",
    defaultSearchStrings: ['"knowledge management" lead AI remote', '"knowledge operations" manager', '"documentation operations" specialist'],
    requiredCapabilities: ["knowledge base curation", "sop authoring", "data hygiene and structuring", "editorial review"],
  },
  "ai-support-ops-lead": {
    titleVariants: ["Customer Support Operations Lead", "Support Automation Manager", "Service Desk Operations Lead"],
    blsSocCode: "43-4051",
    defaultSearchStrings: ['"support operations" lead automation remote', '"customer operations" manager AI', '"service desk" operations lead'],
    requiredCapabilities: ["queue triage", "customer escalation", "sop authoring", "knowledge base curation"],
  },
  "ai-talent-partner": {
    titleVariants: ["Talent Operations Specialist", "Recruiting Systems & Sourcing Partner", "People Sourcing Analyst"],
    blsSocCode: "13-1071",
    defaultSearchStrings: ['"talent operations" AI sourcing remote', '"recruiting operations" specialist automation', '"talent partner" HR systems'],
    requiredCapabilities: ["rule-based adjudication", "process improvement", "stakeholder alignment", "reporting and analytics"],
  },
  "ai-enablement-lead": {
    titleVariants: ["AI Enablement & Training Specialist", "Learning & Development Specialist (AI)", "Workplace AI Adoption Lead"],
    blsSocCode: "13-1151",
    defaultSearchStrings: ['"AI enablement" OR "AI adoption" specialist', '"learning and development" AI training remote', '"people operations" training specialist'],
    requiredCapabilities: ["training delivery", "coaching and onboarding", "sop authoring", "stakeholder alignment"],
  },
  "legal-ai-ops-specialist": {
    titleVariants: ["Legal Operations Specialist", "Legal Tech & Review Analyst", "Contract Operations Specialist"],
    blsSocCode: "23-2011",
    defaultSearchStrings: ['"legal operations" AI review remote', '"legal ops" specialist automation', '"contract operations" analyst'],
    requiredCapabilities: ["regulated documentation", "compliance verification", "audit trail management", "quality assurance"],
  },
  "finance-automation-analyst": {
    titleVariants: ["Finance Systems & Automation Analyst", "Financial Operations Analyst", "FP&A Automation Specialist"],
    blsSocCode: "13-2051",
    defaultSearchStrings: ['"finance operations" automation analyst remote', '"financial systems" analyst workflow', '"FP&A" automation analyst'],
    requiredCapabilities: ["reporting and analytics", "audit trail management", "data hygiene and structuring", "exception handling"],
  },
  "ai-art-director": {
    titleVariants: ["Creative Direction & Brand Systems Lead", "Visual Design Lead", "Art Direction Lead (AI Pipelines)"],
    blsSocCode: "27-1011",
    defaultSearchStrings: ['"art director" generative AI remote', '"creative lead" brand systems', '"visual director" design systems'],
    requiredCapabilities: ["creative direction", "quality assurance", "editorial review", "stakeholder alignment"],
  },
  "generative-brand-designer": {
    titleVariants: ["Brand Systems Designer", "Production Design Systems Lead", "Visual Brand Technologist"],
    blsSocCode: "27-1024",
    defaultSearchStrings: ['"brand designer" AI systems remote', '"design systems" production designer', '"visual designer" campaign automation'],
    requiredCapabilities: ["creative direction", "sop authoring", "quality assurance", "campaign orchestration"],
  },
  "ai-video-producer": {
    titleVariants: ["Video Operations Producer", "Post-Production Workflow Producer", "Media Automation Producer"],
    blsSocCode: "27-2012",
    defaultSearchStrings: ['"video producer" AI workflow remote', '"media producer" automation', '"post production" workflow producer'],
    requiredCapabilities: ["creative direction", "cross-functional delivery", "quality assurance", "scheduling and readiness"],
  },
  "ai-technical-artist": {
    titleVariants: ["Technical Art Pipeline Specialist", "Asset Pipeline Specialist", "Creative Tooling Specialist"],
    blsSocCode: "27-1011",
    defaultSearchStrings: ['"technical artist" pipeline automation remote', '"asset pipeline" specialist', '"creative technologist" tools'],
    requiredCapabilities: ["scripting and tooling", "technical troubleshooting", "creative direction", "quality assurance"],
  },
  "ai-narrative-designer": {
    titleVariants: ["Interactive Systems Writer", "Conversation & Narrative Designer", "Editorial Systems Designer"],
    blsSocCode: "27-3043",
    defaultSearchStrings: ['"narrative designer" AI dialogue remote', '"interactive writer" systems', '"content designer" guardrails'],
    requiredCapabilities: ["editorial review", "requirements specification", "policy and safety review", "research synthesis"],
  },
};

export function getCareerMapRoleProfile(titleId: string): RoleProfileMetadata | null {
  return CAREER_MAP_ROLE_PROFILES[titleId] ?? null;
}

export function getBlsBenchmarkForTitle(titleId: string): BlsWageBenchmark | null {
  const profile = getCareerMapRoleProfile(titleId);
  if (!profile) return null;
  return BLS_OEWS_BENCHMARKS[profile.blsSocCode] ?? null;
}

const usdFormatter = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function formatBlsBenchmark(titleId: string): {
  rangeText: string;
  citationText: string;
  socCode: string;
  socTitle: string;
} | null {
  const bench = getBlsBenchmarkForTitle(titleId);
  if (!bench) return null;
  return {
    rangeText: `${usdFormatter.format(bench.p25)}–${usdFormatter.format(bench.p75)}`,
    citationText: `US 25th–75th pct (${bench.source}, ${bench.socTitle} SOC ${bench.socCode}, ${bench.asOf})`,
    socCode: bench.socCode,
    socTitle: bench.socTitle,
  };
}
