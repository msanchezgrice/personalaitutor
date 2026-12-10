import { z } from "zod";
import type { CareerMapLineId, CareerMapTitle } from "./career-map";

/**
 * Broad AI-era career taxonomy (researched 2026-12-09).
 *
 * Why this exists: the original 33-title catalog leans Silicon Valley. Mid-career
 * people from maintenance engineering, fraud investigation, warehouse security,
 * hospital scheduling, disaster case management or civil engineering collapsed
 * into the same two generic titles ("AI Operations Lead" / "AI Automation
 * Specialist"). This module adds 50 roles across 12 real-world US industry
 * clusters, each with:
 *   - title variants employers actually post on LinkedIn / Indeed,
 *   - the legacy backgrounds that map naturally into it,
 *   - O*NET-style transferable work activities,
 *   - concrete two-week AI skill gaps (no buzzwords),
 *   - job-search query strings (suggested searches, NOT scraped openings),
 *   - the closest 2018 SOC occupation (code + official BLS title). We attach
 *     NO salary or pay figures: only the SOC reference, so a reader can look
 *     up BLS OEWS data themselves via buildBlsOewsUrl().
 *   - a recommended proof (one of the four hosted interactive proof tools, or a
 *     concrete sandbox mini-app idea tailored to the role),
 *   - an honest note on the real hiring obstacle.
 *
 * Generation code should call selectCandidateRolesForBackground(inputText) to
 * pre-score the catalog deterministically and inject 8–12 cross-cluster
 * candidates into the Career Map prompt, plus buildRoleDiversityRules().
 */

// ---------------------------------------------------------------------------
// Clusters
// ---------------------------------------------------------------------------

export const BROAD_CAREER_CLUSTERS = [
  { id: "industrial-maintenance", label: "Industrial, Maintenance, Field Engineering & Reliability" },
  { id: "civil-infrastructure-utilities", label: "Civil, Environmental, Infrastructure & Utilities" },
  { id: "healthcare-ops", label: "Healthcare Operations, Clinical Coordination & Revenue Cycle" },
  { id: "fraud-risk-insurance", label: "Fraud, Risk, Security, Underwriting & Claims" },
  { id: "public-sector-compliance", label: "Public Sector, Disaster Recovery, Grants & Legal Ops" },
  { id: "supply-chain-logistics", label: "Supply Chain, Logistics, Fleet & Warehouse" },
  { id: "retail-hospitality", label: "Retail, Multi-Unit Ops, Hospitality & Workforce Scheduling" },
  { id: "finance-accounting", label: "Finance, Accounting, FP&A & Audit" },
  { id: "hr-learning-education", label: "HR, Recruiting, L&D & Adult Education" },
  { id: "customer-support-implementation", label: "Customer Support, Service Ops & Implementation" },
  { id: "sales-revops", label: "Sales, RevOps, Account Management & Solutions" },
  { id: "marketing-content-media", label: "Marketing, Content, Media & Communications" },
] as const;

export type BroadCareerClusterId = (typeof BROAD_CAREER_CLUSTERS)[number]["id"];

export const BROAD_CAREER_CLUSTER_IDS = BROAD_CAREER_CLUSTERS.map((cluster) => cluster.id) as BroadCareerClusterId[];

/** Neighbouring clusters a background often bridges into; used to keep candidate sets diverse. */
export const BROAD_CAREER_CLUSTER_ADJACENCY: Record<BroadCareerClusterId, readonly BroadCareerClusterId[]> = {
  "industrial-maintenance": ["supply-chain-logistics", "civil-infrastructure-utilities", "customer-support-implementation", "sales-revops"],
  "civil-infrastructure-utilities": ["public-sector-compliance", "industrial-maintenance", "supply-chain-logistics", "sales-revops"],
  "healthcare-ops": ["finance-accounting", "customer-support-implementation", "public-sector-compliance", "hr-learning-education"],
  "fraud-risk-insurance": ["finance-accounting", "public-sector-compliance", "customer-support-implementation", "retail-hospitality"],
  "public-sector-compliance": ["healthcare-ops", "fraud-risk-insurance", "finance-accounting", "marketing-content-media"],
  "supply-chain-logistics": ["industrial-maintenance", "retail-hospitality", "finance-accounting", "customer-support-implementation"],
  "retail-hospitality": ["supply-chain-logistics", "hr-learning-education", "customer-support-implementation", "sales-revops"],
  "finance-accounting": ["fraud-risk-insurance", "public-sector-compliance", "sales-revops", "supply-chain-logistics"],
  "hr-learning-education": ["customer-support-implementation", "marketing-content-media", "healthcare-ops", "retail-hospitality"],
  "customer-support-implementation": ["sales-revops", "hr-learning-education", "marketing-content-media", "healthcare-ops"],
  "sales-revops": ["customer-support-implementation", "marketing-content-media", "finance-accounting", "industrial-maintenance"],
  "marketing-content-media": ["sales-revops", "customer-support-implementation", "hr-learning-education", "public-sector-compliance"],
};

// ---------------------------------------------------------------------------
// Role shape
// ---------------------------------------------------------------------------

/** Mirrors ProofToolTemplateId in apps/web/components/proof/proof-tool-templates.ts (shared cannot import apps/web). */
export const BROAD_PROOF_TOOL_IDS = [
  "ops-triage-analyzer",
  "workflow-audit-checker",
  "risk-review-auditor",
  "scheduling-workflow-optimizer",
] as const;

export type BroadProofToolId = (typeof BROAD_PROOF_TOOL_IDS)[number];

export type RecommendedProofTool =
  | { kind: "interactive-tool"; toolId: BroadProofToolId; angle: string }
  | { kind: "sandbox-mini-app"; idea: string };

export type BroadCareerRole = {
  slug: string;
  title: string;
  industryCluster: BroadCareerClusterId;
  /** One plain sentence on what the job is (CareerMapTitle-compatible blurb). */
  blurb: string;
  /** Career Map line + matrix CAREER_PATHS id, so a role converts cleanly into a CareerMapTitle. */
  careerMapLine: CareerMapLineId;
  careerPathId: string;
  /** 3–5 titles employers actually post on LinkedIn / Indeed. */
  titleVariants: readonly string[];
  /** Legacy, mostly non-tech roles that map naturally here. */
  sourceBackgrounds: readonly string[];
  /** O*NET-style transferable work activities. */
  coreCapabilities: readonly string[];
  /** 3–4 concrete AI skills polishable in about two weeks. */
  typicalGaps: readonly string[];
  /** 2–3 suggested LinkedIn / Indeed search strings (suggestions, not scraped openings). */
  searchQueries: readonly string[];
  /** Closest 2018 SOC occupation. No salary data is attached on purpose. */
  blsSocCode: string;
  blsOccupationTitle: string;
  recommendedProofTool: RecommendedProofTool;
  honestObstacleNote: string;
  /** Lowercase résumé phrases used by the deterministic pre-scorer. */
  signals: readonly string[];
};

const trimmedString = (min: number, max: number) => z.string().trim().min(min).max(max);

export const broadCareerRoleSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: trimmedString(6, 80),
  industryCluster: z.enum(BROAD_CAREER_CLUSTER_IDS as [BroadCareerClusterId, ...BroadCareerClusterId[]]),
  blurb: trimmedString(30, 200),
  careerMapLine: z.enum(["growth", "product", "evals", "operations", "creative"]),
  careerPathId: z.enum([
    "branding-design",
    "customer-support",
    "human-resources",
    "marketing-seo",
    "operations",
    "product-management",
    "quality-assurance",
    "sales-revops",
    "software-engineering",
  ]),
  titleVariants: z.array(trimmedString(4, 80)).min(3).max(5),
  sourceBackgrounds: z.array(trimmedString(4, 80)).min(3).max(8),
  coreCapabilities: z.array(trimmedString(12, 160)).min(3).max(6),
  typicalGaps: z.array(trimmedString(20, 200)).min(3).max(4),
  searchQueries: z.array(trimmedString(6, 100)).min(2).max(3),
  blsSocCode: z.string().regex(/^\d{2}-\d{4}$/),
  blsOccupationTitle: trimmedString(6, 140),
  recommendedProofTool: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("interactive-tool"), toolId: z.enum(BROAD_PROOF_TOOL_IDS), angle: trimmedString(20, 220) }),
    z.object({ kind: z.literal("sandbox-mini-app"), idea: trimmedString(30, 260) }),
  ]),
  honestObstacleNote: trimmedString(30, 300),
  signals: z.array(z.string().regex(/^[a-z0-9][a-z0-9 ]*[a-z0-9]$/)).min(6),
});

// Small constructors keep the catalog readable.
const tool = (toolId: BroadProofToolId, angle: string): RecommendedProofTool => ({ kind: "interactive-tool", toolId, angle });
const sandbox = (idea: string): RecommendedProofTool => ({ kind: "sandbox-mini-app", idea });

// ---------------------------------------------------------------------------
// Catalog (50 roles, 12 clusters)
// ---------------------------------------------------------------------------

export const BROAD_CAREER_TAXONOMY: readonly BroadCareerRole[] = [
  // ── Industrial / Maintenance / Field Engineering / Reliability ─────────────
  {
    slug: "predictive-maintenance-reliability-analyst",
    title: "Predictive Maintenance & Reliability Analyst",
    industryCluster: "industrial-maintenance",
    blurb: "Uses sensor, work-order and failure data to predict equipment breakdowns and decide what gets maintained before it fails.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Reliability Engineer", "Predictive Maintenance Analyst", "Condition Monitoring Analyst", "Asset Reliability Specialist", "Maintenance Reliability Engineer"],
    sourceBackgrounds: ["Maintenance Engineer", "Naval / Marine Engineering Officer", "Industrial Machinery Mechanic", "Millwright", "Vibration Analysis Technician", "Plant Maintenance Supervisor"],
    coreCapabilities: [
      "Diagnosing root causes of repeat equipment failures (RCFA / FMEA)",
      "Setting preventive maintenance intervals from run-hours and failure history",
      "Reading condition-monitoring data: vibration, oil analysis, thermography",
      "Prioritising repairs by safety, downtime and cost impact",
    ],
    typicalGaps: [
      "Cleaning a CMMS work-order export in Python/pandas or Sheets to compute MTBF and MTTR per asset",
      "Prompting an LLM to cluster free-text failure notes into failure modes, then spot-checking 20 by hand",
      "Building a simple anomaly flag (rolling z-score) on one sensor time series and explaining false alarms",
      "Writing a one-page model card: data used, failure modes missed, who signs off before a work order is raised",
    ],
    searchQueries: ["\"reliability engineer\" predictive maintenance", "\"condition monitoring\" analyst", "\"maintenance reliability\" CMMS data"],
    blsSocCode: "17-2141",
    blsOccupationTitle: "Mechanical Engineers",
    recommendedProofTool: tool("ops-triage-analyzer", "Load a de-identified work-order log and show the Pareto of failure modes plus a ranked repair list with your severity weights."),
    honestObstacleNote: "Many reliability postings ask for a CRE/CMRP certification or an engineering degree; hands-on shipboard or plant experience counts, but expect to show data work, not just wrench time.",
    signals: ["reliability", "predictive maintenance", "preventive maintenance", "vibration analysis", "condition monitoring", "root cause failure analysis", "rcfa", "mtbf", "mttr", "fmea", "failure mode", "rotating equipment", "pumps", "compressors", "turbines", "diesel engines", "marine engineering", "naval", "navy", "shipboard", "machinery", "millwright", "maintenance engineer", "oil analysis", "thermography", "equipment failures"],
  },
  {
    slug: "cmms-maintenance-planner",
    title: "CMMS & Maintenance Planning Specialist",
    industryCluster: "industrial-maintenance",
    blurb: "Plans and schedules maintenance work in the CMMS, keeps the backlog and spare parts straight, and automates the reporting around it.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Maintenance Planner", "Maintenance Planner/Scheduler", "CMMS Administrator", "CMMS Analyst", "Work Order Planner"],
    sourceBackgrounds: ["Maintenance Technician", "Maintenance Supervisor", "Facilities Coordinator", "Naval Maintenance Petty Officer", "Plant Storeroom Clerk"],
    coreCapabilities: [
      "Building job plans with parts, labour hours and safety steps",
      "Scheduling weekly maintenance around production windows",
      "Managing backlog, spare-parts stock and work-order history in a CMMS",
      "Reporting PM compliance and schedule attainment",
    ],
    typicalGaps: [
      "Using an LLM to draft standard job plans from old free-text work orders, with a review checklist",
      "Building a backlog-ageing and PM-compliance dashboard from a Maximo/SAP PM export",
      "Writing a reusable prompt that turns technician notes into clean failure/cause/remedy codes",
    ],
    searchQueries: ["\"maintenance planner\" CMMS", "\"CMMS administrator\" Maximo", "\"planner scheduler\" maintenance"],
    blsSocCode: "43-5061",
    blsOccupationTitle: "Production, Planning, and Expediting Clerks",
    recommendedProofTool: tool("ops-triage-analyzer", "Turn a messy weekly work-order CSV into a ranked Monday planning sheet with backlog age and repeat-failure flags."),
    honestObstacleNote: "Planner roles are often filled internally from senior technicians; outsiders need to show CMMS fluency (Maximo, SAP PM, Fiix) and a clean planning artefact.",
    signals: ["cmms", "maximo", "sap pm", "work order", "maintenance planner", "maintenance planning", "maintenance scheduling", "spare parts", "backlog", "pm schedule", "planner scheduler", "fiix", "upkeep", "eam", "asset register", "maintenance logs", "maintenance technician", "maintenance supervisor"],
  },
  {
    slug: "remote-diagnostics-field-service-engineer",
    title: "Remote Diagnostics & Field Service Engineer",
    industryCluster: "industrial-maintenance",
    blurb: "Troubleshoots customer equipment remotely using telemetry, fault codes and AI-searchable manuals before anyone rolls a truck.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Field Service Engineer", "Remote Support Engineer", "Field Service Technician", "Technical Support Engineer", "Service Engineer"],
    sourceBackgrounds: ["Field Service Technician", "Electronics Technician", "HVAC / Controls Technician", "Instrumentation Technician", "Avionics or Shipboard Electrical Technician"],
    coreCapabilities: [
      "Troubleshooting electrical, mechanical and control faults systematically",
      "Reading schematics, PLC logic and equipment manuals",
      "Explaining fixes to non-technical customers",
      "Documenting service calls so the next tech can repeat the fix",
    ],
    typicalGaps: [
      "Indexing a stack of equipment manuals into a retrieval assistant and testing it on 15 real fault codes",
      "Writing a structured troubleshooting prompt that asks for symptoms before suggesting a fix",
      "Logging where the assistant was wrong and adding a 'call a human' rule for safety-critical faults",
    ],
    searchQueries: ["\"field service engineer\" remote diagnostics", "\"remote support engineer\" equipment", "\"service engineer\" troubleshooting PLC"],
    blsSocCode: "49-2094",
    blsOccupationTitle: "Electrical and Electronics Repairers, Commercial and Industrial Equipment",
    recommendedProofTool: sandbox("Fault-code assistant: pick an equipment type, enter a fault code and symptoms, get a ranked checklist with the manual section cited and a 'stop and escalate' rule for safety faults."),
    honestObstacleNote: "Travel (often 50%+) is common even in 'remote' service roles, and OEMs prefer experience on their own equipment line.",
    signals: ["field service", "service technician", "troubleshooting", "troubleshoot", "fault codes", "plc", "electrical systems", "hvac", "controls technician", "electronics technician", "equipment repair", "diagnostics", "instrumentation", "calibration", "service calls", "schematics", "avionics"],
  },
  {
    slug: "continuous-improvement-quality-engineer",
    title: "Continuous Improvement & Quality Engineer",
    industryCluster: "industrial-maintenance",
    blurb: "Finds and removes defects, scrap and waste on a production floor using data, and now AI-assisted root cause analysis.",
    careerMapLine: "operations",
    careerPathId: "quality-assurance",
    titleVariants: ["Quality Engineer", "Continuous Improvement Engineer", "Process Improvement Engineer", "Lean Six Sigma Engineer", "Manufacturing Engineer"],
    sourceBackgrounds: ["Production Supervisor", "Quality Inspector", "Quality Technician", "Manufacturing Technician", "Process Technician"],
    coreCapabilities: [
      "Running root-cause investigations (5 Whys, fishbone, 8D, CAPA)",
      "Monitoring processes with SPC and capability data",
      "Leading kaizen and value-stream improvements with floor teams",
      "Writing work instructions and control plans",
    ],
    typicalGaps: [
      "Using an LLM to group nonconformance reports by likely cause, then validating against SPC data",
      "Building a defect Pareto and control chart from a raw inspection CSV",
      "Drafting 8D reports with AI and adding a human-verified containment section",
    ],
    searchQueries: ["\"continuous improvement engineer\" lean six sigma", "\"quality engineer\" manufacturing CAPA", "\"process improvement engineer\""],
    blsSocCode: "17-2112",
    blsOccupationTitle: "Industrial Engineers",
    recommendedProofTool: tool("ops-triage-analyzer", "Load a defect/scrap log and show the Pareto, a ranked fix list and the cost-weighted priority you'd defend to a plant manager."),
    honestObstacleNote: "Engineer-titled roles often require a degree; a Green/Black Belt plus a documented savings story can substitute at smaller plants, but not everywhere.",
    signals: ["lean", "six sigma", "kaizen", "continuous improvement", "quality engineer", "spc", "statistical process control", "iso 9001", "corrective action", "capa", "8d", "defects", "scrap", "manufacturing", "production line", "yield", "value stream", "quality inspector", "nonconformance"],
  },
  {
    slug: "ehs-safety-data-specialist",
    title: "EHS & Safety Data Specialist",
    industryCluster: "industrial-maintenance",
    blurb: "Runs a site's safety programme with better data: incident trends, inspection follow-up and AI-drafted but human-approved reports.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["EHS Specialist", "Safety Specialist", "EHS Coordinator", "Environmental Health and Safety Specialist", "Safety Manager"],
    sourceBackgrounds: ["Safety Officer", "Warehouse Safety Coordinator", "Security Supervisor", "Military Safety NCO", "Construction Foreman"],
    coreCapabilities: [
      "Investigating incidents and near misses",
      "Running safety inspections, audits and corrective-action follow-up",
      "Training crews on OSHA requirements and safe work procedures",
      "Tracking injury rates and leading indicators",
    ],
    typicalGaps: [
      "Classifying a year of near-miss reports with an LLM into hazard categories and checking the misfires",
      "Building an OSHA 300-style incident trend dashboard from a spreadsheet",
      "Drafting job safety analyses with AI and marking which steps a competent person must verify",
    ],
    searchQueries: ["\"EHS specialist\"", "\"safety specialist\" OSHA warehouse", "\"EHS coordinator\" manufacturing"],
    blsSocCode: "19-5011",
    blsOccupationTitle: "Occupational Health and Safety Specialists",
    recommendedProofTool: tool("risk-review-auditor", "Treat near-miss reports as flagged cases: tune the threshold for 'escalate to safety manager' and show what gets missed."),
    honestObstacleNote: "Many employers screen for OSHA 30, CSP/ASP or a safety degree; AI skills help you stand out but do not replace those credentials.",
    signals: ["osha", "ehs", "safety program", "safety officer", "safety manager", "safety coordinator", "workplace safety", "safety training", "safety inspection", "incident investigation", "near miss", "hazard", "job safety analysis", "lockout tagout", "loto", "industrial hygiene", "msha", "osha 30"],
  },

  // ── Civil / Environmental / Infrastructure / Utilities ──────────────────────
  {
    slug: "infrastructure-asset-management-analyst",
    title: "Infrastructure Asset Management Analyst",
    industryCluster: "civil-infrastructure-utilities",
    blurb: "Scores the condition and risk of roads, bridges, pipes and facilities so capital money goes to the right projects first.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Asset Management Engineer", "Infrastructure Asset Analyst", "Capital Planning Analyst", "Asset Management Specialist", "Civil Engineer – Asset Management"],
    sourceBackgrounds: ["Civil Engineer", "Bridge Inspector", "Public Works Engineer", "Transportation Engineer", "Civil Engineering Technician"],
    coreCapabilities: [
      "Assessing condition of civil assets from inspections and field data",
      "Ranking capital projects by risk, consequence of failure and cost",
      "Reading plans, specs and inspection reports",
      "Presenting capital plans to councils, boards or clients",
    ],
    typicalGaps: [
      "Extracting condition ratings from scanned inspection PDFs with an LLM and verifying a sample",
      "Building a likelihood × consequence risk score for a pipe or pavement inventory in Sheets/Python",
      "Writing a plain-language capital-plan summary with AI, citing each asset record it used",
    ],
    searchQueries: ["\"asset management engineer\" infrastructure", "\"capital planning\" analyst public works", "\"infrastructure asset\" analyst"],
    blsSocCode: "17-2051",
    blsOccupationTitle: "Civil Engineers",
    recommendedProofTool: tool("ops-triage-analyzer", "Load a de-identified asset condition log and show a ranked capital-repair list with your risk and cost weights exposed."),
    honestObstacleNote: "Public agencies hire on civil-service schedules (slow, test-based) and senior roles often require a PE; consultancies move faster but bill by the hour.",
    signals: ["civil engineer", "civil engineering", "infrastructure", "capital improvement", "bridge", "bridge inspection", "roadway", "pavement", "stormwater", "culvert", "asset management", "condition assessment", "public works", "municipal", "transportation engineering", "professional engineer", "civil 3d", "structural"],
  },
  {
    slug: "gis-digital-twin-analyst",
    title: "GIS & Digital Twin Analyst",
    industryCluster: "civil-infrastructure-utilities",
    blurb: "Builds and maintains the maps and spatial models of physical assets that planners, crews and AI tools now query.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["GIS Analyst", "GIS Specialist", "Geospatial Analyst", "Digital Twin Engineer", "GIS Technician"],
    sourceBackgrounds: ["Surveyor", "CAD Drafter", "Civil Engineering Technician", "Military Geospatial Analyst", "Planning Technician"],
    coreCapabilities: [
      "Creating and editing spatial data layers",
      "Turning field surveys and drawings into accurate asset records",
      "Running spatial analysis (buffers, overlays, network tracing)",
      "Producing maps and dashboards for non-GIS users",
    ],
    typicalGaps: [
      "Using an LLM to write and debug ArcPy or QGIS Python snippets for a repetitive edit",
      "Building a natural-language-to-SQL query helper over an asset attribute table and testing 20 questions",
      "Publishing a simple web map dashboard with a data-quality notes panel",
    ],
    searchQueries: ["\"GIS analyst\" utilities", "\"geospatial analyst\" Python", "\"digital twin\" GIS"],
    blsSocCode: "15-1299",
    blsOccupationTitle: "Computer Occupations, All Other",
    recommendedProofTool: sandbox("Asset-query map: a small SVG map of synthetic pipe segments where visitors filter by age/material/condition and see the plain-English query and result count."),
    honestObstacleNote: "Entry GIS roles are crowded and often contract-based; the step up is scripting and data engineering, not just map-making.",
    signals: ["gis", "arcgis", "esri", "geospatial", "mapping", "surveying", "surveyor", "lidar", "qgis", "spatial", "parcel", "autocad", "drafting", "cad drafter", "digital twin"],
  },
  {
    slug: "grid-modernization-analyst",
    title: "Grid Modernization & Smart Grid Analyst",
    industryCluster: "civil-infrastructure-utilities",
    blurb: "Analyses smart-meter, outage and distributed-energy data to help a utility plan, interconnect and run a more automated grid.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Grid Modernization Analyst", "Smart Grid Engineer", "Distribution Planning Engineer", "DER Interconnection Analyst", "Utility Data Analyst"],
    sourceBackgrounds: ["Electrical Engineer", "Substation Technician", "Lineworker", "Power Plant Operator", "Utility Field Technician"],
    coreCapabilities: [
      "Understanding distribution and transmission system operation",
      "Analysing outage, load and meter data",
      "Reviewing interconnection requests against technical criteria",
      "Working within NERC/PUC regulatory and safety rules",
    ],
    typicalGaps: [
      "Cleaning AMI / smart-meter interval data and building a load profile in Python",
      "Using an LLM to pre-screen interconnection applications against a published checklist, logging every flag",
      "Explaining an outage trend to non-engineers in a one-page AI-assisted brief with sources",
    ],
    searchQueries: ["\"grid modernization\" analyst", "\"DER interconnection\" analyst", "\"distribution planning engineer\""],
    blsSocCode: "17-2071",
    blsOccupationTitle: "Electrical Engineers",
    recommendedProofTool: tool("workflow-audit-checker", "Run sample interconnection requests against configurable technical thresholds and show pass/flag/override decisions with the audit trail."),
    honestObstacleNote: "Utilities are conservative, unionised and slow to hire; engineering-titled roles usually need an EE degree, while analyst roles are the realistic door for technicians.",
    signals: ["utility", "utilities", "electric utility", "substation", "distribution system", "transmission", "power grid", "smart grid", "smart meter", "ami", "outage", "der", "interconnection", "load forecasting", "lineman", "lineworker", "power plant", "scada", "relay"],
  },
  {
    slug: "environmental-compliance-data-specialist",
    title: "Environmental Compliance & Monitoring Data Specialist",
    industryCluster: "civil-infrastructure-utilities",
    blurb: "Tracks permits, sampling results and reporting deadlines so a plant, utility or site stays in compliance, with AI doing the first pass.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Environmental Compliance Specialist", "Environmental Data Analyst", "Water Quality Specialist", "Permit Compliance Specialist", "Environmental Specialist"],
    sourceBackgrounds: ["Water / Wastewater Treatment Operator", "Environmental Technician", "Lab Technician", "Environmental Scientist", "Field Sampling Technician"],
    coreCapabilities: [
      "Interpreting permit conditions and regulatory limits",
      "Collecting, logging and QA-checking sampling data",
      "Preparing discharge monitoring and compliance reports",
      "Coordinating with regulators and inspectors",
    ],
    typicalGaps: [
      "Building a permit-limit checker that flags exceedances in a lab-results CSV",
      "Using an LLM to extract obligations and deadlines from a permit PDF into a calendar, verified line by line",
      "Drafting a monthly compliance summary with AI and documenting what a licensed reviewer must confirm",
    ],
    searchQueries: ["\"environmental compliance specialist\"", "\"water quality specialist\" permits", "\"environmental data analyst\""],
    blsSocCode: "19-2041",
    blsOccupationTitle: "Environmental Scientists and Specialists, Including Health",
    recommendedProofTool: tool("workflow-audit-checker", "Check sample monitoring results against permit limits with pass/flag/override and a traceable reason for every decision."),
    honestObstacleNote: "Many roles require a science degree or state operator licence; regulators hold the signer personally accountable, so employers want proof of care, not speed.",
    signals: ["environmental compliance", "environmental", "epa", "permit", "npdes", "water quality", "wastewater", "water treatment", "air permit", "emissions", "sampling", "lab results", "hazardous waste", "rcra", "environmental scientist", "treatment operator"],
  },

  // ── Healthcare Ops / Clinical Coordination / Revenue Cycle ──────────────────
  {
    slug: "patient-access-scheduling-lead",
    title: "Patient Access & Scheduling Optimization Lead",
    industryCluster: "healthcare-ops",
    blurb: "Runs patient scheduling, referrals and access for clinics or a hospital, using AI to cut no-shows, wait times and template waste.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Patient Access Supervisor", "Scheduling Supervisor", "Centralized Scheduling Lead", "Patient Access Specialist", "Capacity Management Analyst"],
    sourceBackgrounds: ["Hospital Scheduling Coordinator", "Medical Receptionist", "Patient Access Representative", "Referral Coordinator", "Clinic Front Desk Lead"],
    coreCapabilities: [
      "Managing provider templates, appointment types and waitlists",
      "Coordinating referrals, prior visits and registration",
      "Handling patient calls and escalations calmly",
      "Tracking no-show, fill-rate and lag-to-appointment metrics",
    ],
    typicalGaps: [
      "Building a no-show risk table from a de-identified appointment export and testing reminder rules",
      "Writing an AI-drafted reminder and rescheduling script with a human-approved escalation list",
      "Modelling template changes (slot length, overbooking) in a spreadsheet simulator",
      "Learning HIPAA-safe prompting: what never goes into a public model",
    ],
    searchQueries: ["\"patient access supervisor\"", "\"scheduling supervisor\" clinic Epic", "\"capacity management\" analyst hospital"],
    blsSocCode: "43-1011",
    blsOccupationTitle: "First-Line Supervisors of Office and Administrative Support Workers",
    recommendedProofTool: tool("scheduling-workflow-optimizer", "Model clinic demand surges and provider call-outs, and show the coverage gaps and escalation actions you'd take."),
    honestObstacleNote: "Health systems promote from within and often want Epic Cadence/Prelude certification, which you usually only get through an employer.",
    signals: ["patient scheduling", "scheduling coordinator", "patient access", "appointment", "epic", "cerner", "referral queue", "referral coordinator", "referrals", "provider templates", "no shows", "no show", "clinic", "outpatient", "front desk", "registration", "waitlist", "provider schedules", "hospital", "physician"],
  },
  {
    slug: "revenue-cycle-denials-analyst",
    title: "Revenue Cycle & Denials Automation Analyst",
    industryCluster: "healthcare-ops",
    blurb: "Finds why claims get denied, automates the fixable ones and routes the rest, so a provider gets paid faster.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Revenue Cycle Analyst", "Denials Management Specialist", "Medical Billing Analyst", "Revenue Integrity Analyst", "Prior Authorization Specialist"],
    sourceBackgrounds: ["Medical Biller", "Medical Coder", "Insurance Follow-Up Representative", "Prior Authorization Coordinator", "Billing Office Supervisor"],
    coreCapabilities: [
      "Reading EOBs, remits and denial reason codes",
      "Appealing and correcting claims against payer rules",
      "Working CPT/ICD-10 coding and charge capture issues",
      "Tracking A/R days and denial rates",
    ],
    typicalGaps: [
      "Building a denial Pareto by payer and reason code from a de-identified remit export",
      "Using an LLM to draft appeal letters from a template, with a reviewer checklist and payer-policy citation",
      "Writing pass/flag rules for prior-auth requirements and testing them on sample orders",
    ],
    searchQueries: ["\"denials management\" specialist", "\"revenue cycle analyst\"", "\"prior authorization specialist\" remote"],
    blsSocCode: "43-3021",
    blsOccupationTitle: "Billing and Posting Clerks",
    recommendedProofTool: tool("workflow-audit-checker", "Run sample claims against payer rules and show which pass, which get flagged for coding review and why."),
    honestObstacleNote: "Billing work is being offshored and automated at the same time; the durable roles sit with whoever owns the denial rules and audits the automation.",
    signals: ["medical billing", "medical biller", "denials", "denial", "prior authorization", "prior auth", "revenue cycle", "cpt", "icd 10", "eob", "payer", "medicare", "medicaid", "charge capture", "claims denials", "insurance follow up", "remits"],
  },
  {
    slug: "clinical-documentation-integrity-specialist",
    title: "Clinical Documentation Integrity Specialist",
    industryCluster: "healthcare-ops",
    blurb: "Reviews charts, often with AI pre-screening, so documentation supports accurate coding, quality scores and reimbursement.",
    careerMapLine: "evals",
    careerPathId: "quality-assurance",
    titleVariants: ["Clinical Documentation Specialist", "CDI Specialist", "Clinical Documentation Improvement Specialist", "Coding Auditor", "Risk Adjustment Coder"],
    sourceBackgrounds: ["Registered Nurse", "Medical Coder", "Health Information Technician", "Utilization Review Nurse", "Medical Records Clerk"],
    coreCapabilities: [
      "Reviewing medical records against coding and documentation rules",
      "Writing compliant physician queries",
      "Auditing coding accuracy (DRG, HCC, risk adjustment)",
      "Explaining documentation gaps to clinicians",
    ],
    typicalGaps: [
      "Evaluating an AI chart-summary tool: build a 20-case test set and score misses and hallucinations",
      "Writing a structured prompt that suggests queries but never suggests a diagnosis",
      "Tracking query response and agreement rates in a simple dashboard",
    ],
    searchQueries: ["\"CDI specialist\" remote", "\"clinical documentation specialist\"", "\"coding auditor\" risk adjustment"],
    blsSocCode: "29-2072",
    blsOccupationTitle: "Medical Records Specialists",
    recommendedProofTool: tool("risk-review-auditor", "Treat flagged charts as cases: tune when a chart goes to human CDI review and show precision/recall of the pre-screen."),
    honestObstacleNote: "Most CDI roles require an RN or a coding credential (CCS, CCDS, CDIP); without one, start in coding audit or HIM QA.",
    signals: ["clinical documentation", "cdi", "medical coding", "medical coder", "coding audit", "drg", "hcc", "risk adjustment", "chart review", "medical records", "health information", "rhia", "rhit", "ccs", "registered nurse", "utilization review"],
  },
  {
    slug: "care-coordination-program-specialist",
    title: "Care Coordination Program Specialist",
    industryCluster: "healthcare-ops",
    blurb: "Coordinates patients across visits, referrals and community services, using AI to keep outreach, notes and follow-ups from slipping.",
    careerMapLine: "operations",
    careerPathId: "customer-support",
    titleVariants: ["Care Coordinator", "Care Navigator", "Patient Navigator", "Population Health Coordinator", "Care Management Specialist"],
    sourceBackgrounds: ["Medical Assistant", "Community Health Worker", "Social Services Caseworker", "Home Health Coordinator", "Discharge Planner"],
    coreCapabilities: [
      "Coordinating appointments, referrals and community resources",
      "Building trust with patients who face barriers to care",
      "Keeping accurate case notes and care plans",
      "Escalating clinical and safety concerns appropriately",
    ],
    typicalGaps: [
      "Using AI to summarise long case histories into a handoff note, with a human check on every action item",
      "Building an outreach priority list from a de-identified patient panel (gaps in care, last contact)",
      "Writing plain-language patient messages at a 6th-grade reading level and checking them",
    ],
    searchQueries: ["\"care coordinator\" population health", "\"patient navigator\"", "\"care management\" specialist"],
    blsSocCode: "21-1094",
    blsOccupationTitle: "Community Health Workers",
    recommendedProofTool: sandbox("Outreach priority board: load a synthetic patient panel, set weights for overdue screenings and missed visits, and get a ranked call list with suggested plain-language scripts."),
    honestObstacleNote: "Pay in community roles can be lower than corporate ops; the AI-era upside is moving into population-health analytics or programme management.",
    signals: ["care coordinator", "care coordination", "care management", "patient navigator", "discharge planning", "transitions of care", "population health", "social determinants", "community health", "home health", "patient outreach", "care plan", "medical assistant"],
  },

  // ── Fraud / Risk / Security / Underwriting / Claims ─────────────────────────
  {
    slug: "fraud-strategy-detection-analyst",
    title: "Fraud Strategy & Detection Analyst",
    industryCluster: "fraud-risk-insurance",
    blurb: "Turns investigation experience into detection rules and model thresholds, and audits what the fraud models flag and miss.",
    careerMapLine: "evals",
    careerPathId: "quality-assurance",
    titleVariants: ["Fraud Strategy Analyst", "Fraud Analyst", "Fraud Detection Analyst", "Fraud Operations Specialist", "Financial Crimes Investigator"],
    sourceBackgrounds: ["Fraud Investigator", "Chargeback / Disputes Analyst", "Bank Investigator", "Special Investigations Unit (SIU) Investigator", "Police Detective"],
    coreCapabilities: [
      "Investigating suspicious accounts and transactions to a conclusion",
      "Spotting fraud patterns across cases",
      "Writing clear case narratives that hold up to review",
      "Balancing customer friction against loss",
    ],
    typicalGaps: [
      "Writing SQL to pull and slice a transactions table by device, velocity and geography",
      "Tuning a rule threshold on labelled sample data and reporting precision, recall and queue load",
      "Using an LLM to draft case narratives from structured evidence, with a factual-accuracy checklist",
    ],
    searchQueries: ["\"fraud strategy analyst\"", "\"fraud analyst\" SQL", "\"fraud detection\" analyst"],
    blsSocCode: "13-2054",
    blsOccupationTitle: "Financial Risk Specialists",
    recommendedProofTool: tool("risk-review-auditor", "Tune auto-escalate vs manual-review thresholds on synthetic flagged events and explain the false-positive vs missed-fraud trade-off."),
    honestObstacleNote: "Strategy roles increasingly expect SQL; investigators without it get stuck in queue work, so the SQL gap is the one to close first.",
    signals: ["fraud", "chargeback", "account takeover", "identity theft", "fraud investigator", "fraud investigation", "fraud analyst", "suspicious activity", "dispute", "scam", "synthetic identity", "fraud rules", "investigation", "investigated", "detective"],
  },
  {
    slug: "aml-kyc-compliance-analyst",
    title: "AML / KYC Compliance Analyst",
    industryCluster: "fraud-risk-insurance",
    blurb: "Reviews alerts, customers and transactions for money-laundering risk, increasingly by auditing what screening models surface.",
    careerMapLine: "evals",
    careerPathId: "quality-assurance",
    titleVariants: ["AML Analyst", "KYC Analyst", "BSA/AML Investigator", "Transaction Monitoring Analyst", "Financial Crimes Compliance Analyst"],
    sourceBackgrounds: ["Bank Teller / Branch Operations", "Fraud Investigator", "Compliance Assistant", "Loan Processor", "Law Enforcement Analyst"],
    coreCapabilities: [
      "Conducting customer due diligence and enhanced due diligence",
      "Investigating transaction-monitoring alerts",
      "Writing SAR narratives and documenting decisions",
      "Applying BSA, OFAC and internal policy consistently",
    ],
    typicalGaps: [
      "Evaluating an AI alert-summary tool against 20 historical alerts and logging every factual error",
      "Building a KYC risk-rating checklist as pass/flag rules and testing edge cases",
      "Writing an adverse-media search prompt that cites sources and refuses to guess identities",
    ],
    searchQueries: ["\"AML analyst\"", "\"KYC analyst\" remote", "\"transaction monitoring\" analyst"],
    blsSocCode: "13-1041",
    blsOccupationTitle: "Compliance Officers",
    recommendedProofTool: tool("workflow-audit-checker", "Run sample customer profiles through KYC guardrails and show pass/flag/override with a reason for each decision."),
    honestObstacleNote: "Entry AML work is high-volume and contract-heavy; CAMS certification and a clean writing sample matter more than AI enthusiasm to regulated banks.",
    signals: ["aml", "anti money laundering", "kyc", "know your customer", "bsa", "sar", "transaction monitoring", "ofac", "sanctions screening", "cdd", "edd", "due diligence", "financial crimes", "bank", "banking", "teller"],
  },
  {
    slug: "commercial-underwriting-analyst",
    title: "Underwriting Automation & Risk Analyst",
    industryCluster: "fraud-risk-insurance",
    blurb: "Prices and selects insurance risk with AI doing submission intake and data pulls, while the underwriter keeps the judgment calls.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Commercial Underwriter", "Underwriting Analyst", "Associate Underwriter", "Underwriting Operations Specialist", "Underwriting Assistant"],
    sourceBackgrounds: ["Commercial Insurance Underwriter", "Personal Lines Underwriter", "Insurance Account Manager", "Loan Underwriter", "Underwriting Assistant"],
    coreCapabilities: [
      "Evaluating risk from submissions, loss runs and inspections",
      "Applying underwriting guidelines and risk appetite",
      "Negotiating terms with brokers and agents",
      "Documenting referral and pricing decisions",
    ],
    typicalGaps: [
      "Using an LLM to extract key fields from broker submissions and loss runs, and measuring extraction accuracy",
      "Turning underwriting guidelines into explicit pass/refer/decline rules and testing them",
      "Writing an AI-drafted referral memo with every number traced back to the submission",
    ],
    searchQueries: ["\"commercial underwriter\"", "\"underwriting analyst\" property casualty", "\"underwriting operations\""],
    blsSocCode: "13-2053",
    blsOccupationTitle: "Insurance Underwriters",
    recommendedProofTool: tool("workflow-audit-checker", "Run sample submissions against configurable appetite and guideline thresholds with pass/refer/decline and an audit trail."),
    honestObstacleNote: "Underwriting authority is earned inside a carrier; switching carriers or lines (e.g. personal to commercial) can mean starting at a lower authority level.",
    signals: ["underwriter", "underwriting", "underwrote", "commercial insurance", "property and casualty", "loss runs", "risk appetite", "broker", "submission", "premium", "binding", "risk selection", "insurance", "workers compensation", "general liability", "carrier"],
  },
  {
    slug: "claims-automation-quality-specialist",
    title: "Claims Automation & Quality Specialist",
    industryCluster: "fraud-risk-insurance",
    blurb: "Audits AI-triaged insurance claims, handles the complex ones and keeps the automation honest on coverage and fairness.",
    careerMapLine: "evals",
    careerPathId: "quality-assurance",
    titleVariants: ["Claims Analyst", "Claims Quality Auditor", "Claims Examiner", "Claims Operations Specialist", "SIU Investigator"],
    sourceBackgrounds: ["Claims Adjuster", "Field Adjuster", "Claims Examiner", "Insurance Customer Service Representative", "Auto Damage Appraiser"],
    coreCapabilities: [
      "Investigating losses and determining coverage",
      "Setting reserves and negotiating settlements",
      "Documenting claim files to regulatory standards",
      "Spotting red flags for SIU referral",
    ],
    typicalGaps: [
      "Building a 20-claim test set and scoring an AI triage tool's routing decisions",
      "Writing coverage-check rules as pass/flag logic and testing tricky endorsements",
      "Using an LLM to summarise claim files with a mandatory 'facts not in file' check",
    ],
    searchQueries: ["\"claims quality auditor\"", "\"claims analyst\" insurance", "\"claims operations\" specialist"],
    blsSocCode: "13-1031",
    blsOccupationTitle: "Claims Adjusters, Examiners, and Investigators",
    recommendedProofTool: tool("workflow-audit-checker", "Run sample claims through coverage and fraud-indicator rules with pass/flag/override and the reason logged."),
    honestObstacleNote: "Adjusters usually need a state licence, and catastrophe work is seasonal; desk QA roles are steadier but fewer.",
    signals: ["claims adjuster", "claims examiner", "adjuster", "adjusting", "siu", "subrogation", "first notice of loss", "fnol", "reserves", "coverage determination", "auto claims", "property claims", "claim file", "claims", "appraiser", "policyholder", "insurance carrier", "loss runs", "workers compensation"],
  },
  {
    slug: "loss-prevention-security-analyst",
    title: "Loss Prevention & Security Analytics Analyst",
    industryCluster: "fraud-risk-insurance",
    blurb: "Uses incident, camera, access and inventory data to spot theft and security risk patterns across sites instead of reacting one at a time.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Loss Prevention Analyst", "Asset Protection Analyst", "Security Operations Analyst", "Organized Retail Crime Investigator", "Investigations Analyst"],
    sourceBackgrounds: ["Warehouse Security Supervisor", "Security Officer", "Loss Prevention Agent", "Asset Protection Specialist", "Military Police"],
    coreCapabilities: [
      "Investigating theft, shrink and security incidents",
      "Monitoring CCTV, alarms and access-control systems",
      "Writing incident reports that hold up with police and HR",
      "Running site audits and safety/security walk-throughs",
    ],
    typicalGaps: [
      "Building a shrink and incident heat-map by site, shift and category from a spreadsheet log",
      "Using an LLM to standardise free-text incident reports into categories and check the misclassifications",
      "Tuning an exception-report threshold (voids, refunds, badge anomalies) and reporting false positives",
    ],
    searchQueries: ["\"loss prevention analyst\"", "\"asset protection analyst\"", "\"security operations analyst\" physical security"],
    blsSocCode: "33-9021",
    blsOccupationTitle: "Private Detectives and Investigators",
    recommendedProofTool: tool("risk-review-auditor", "Treat exception events (refund spikes, badge anomalies) as flagged cases and show how threshold choices shift investigator workload."),
    honestObstacleNote: "Analyst roles want Excel/SQL and reporting skills, not just guard experience; corporate LP teams are small, so expect competition from former police.",
    signals: ["loss prevention", "asset protection", "security guard", "security officer", "security supervisor", "warehouse security", "shrink", "theft", "cctv", "surveillance", "access control", "patrol", "incident report", "organized retail crime", "physical security", "military police"],
  },

  // ── Public Sector / Disaster Recovery / Grants / Legal Ops ──────────────────
  {
    slug: "disaster-recovery-program-analyst",
    title: "Disaster Recovery & Resilience Program Analyst",
    industryCluster: "public-sector-compliance",
    blurb: "Runs the documentation, eligibility and reporting machinery of disaster recovery and mitigation programmes, with AI handling first drafts.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Disaster Recovery Specialist", "Emergency Management Specialist", "Recovery Program Analyst", "Hazard Mitigation Specialist", "Public Assistance Specialist"],
    sourceBackgrounds: ["Disaster Case Manager", "FEMA Reservist", "Emergency Management Coordinator", "Red Cross Caseworker", "National Guard Logistics NCO"],
    coreCapabilities: [
      "Working FEMA Public / Individual Assistance processes",
      "Documenting damage and eligible costs",
      "Coordinating agencies, contractors and survivors under pressure",
      "Tracking programme deadlines and compliance",
    ],
    typicalGaps: [
      "Using an LLM to extract eligible-cost line items from project worksheets and verifying every figure",
      "Building a recovery-case status tracker with ageing and blocker flags",
      "Drafting survivor-facing notices in plain language and checking them against programme rules",
    ],
    searchQueries: ["\"disaster recovery specialist\" FEMA", "\"hazard mitigation\" specialist", "\"emergency management specialist\""],
    blsSocCode: "11-9161",
    blsOccupationTitle: "Emergency Management Directors",
    recommendedProofTool: tool("workflow-audit-checker", "Check sample recovery applications against eligibility rules with pass/flag/override and a reason trail an auditor could follow."),
    honestObstacleNote: "Much disaster work is surge/contract and tied to declarations; steady roles sit with states, counties and the consulting firms that administer grants.",
    signals: ["fema", "disaster", "disaster recovery", "emergency management", "hazard mitigation", "public assistance", "individual assistance", "hurricane", "wildfire", "flood", "emergency operations", "eoc", "resilience", "red cross", "survivor", "disaster case manager"],
  },
  {
    slug: "grants-management-compliance-analyst",
    title: "Grants Management & Compliance Analyst",
    industryCluster: "public-sector-compliance",
    blurb: "Keeps public and nonprofit grant money compliant: budgets, drawdowns, sub-recipient monitoring and reporting, with AI as the drafting aid.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Grants Management Specialist", "Grants Compliance Analyst", "Grant Administrator", "Post-Award Grants Specialist", "Federal Grants Analyst"],
    sourceBackgrounds: ["Nonprofit Program Manager", "Grant Writer", "Government Program Analyst", "Fiscal Assistant", "Research Administrator"],
    coreCapabilities: [
      "Applying 2 CFR 200 / Uniform Guidance and funder terms",
      "Building and monitoring grant budgets and drawdowns",
      "Monitoring sub-recipients and preparing for audits",
      "Writing progress and financial reports",
    ],
    typicalGaps: [
      "Using an LLM to turn a notice of funding into a compliance checklist, verified against the source",
      "Building a budget-vs-actual and drawdown tracker with variance flags",
      "Drafting progress reports from programme data with AI and a citations-required rule",
    ],
    searchQueries: ["\"grants management specialist\"", "\"grants compliance\" analyst", "\"post-award\" grants"],
    blsSocCode: "13-1199",
    blsOccupationTitle: "Business Operations Specialists, All Other",
    recommendedProofTool: tool("workflow-audit-checker", "Check sample expense lines against allowable-cost rules with pass/flag/override and the cited rule for each."),
    honestObstacleNote: "Federal funding cycles shift with politics; nonprofit roles can be grant-funded themselves, so ask how the position is funded.",
    signals: ["grant", "grants", "grant writing", "federal grants", "cdbg", "2 cfr 200", "uniform guidance", "subaward", "subrecipient", "drawdown", "nonprofit", "funding", "budget justification", "single audit", "post award", "research administration"],
  },
  {
    slug: "benefits-eligibility-case-workflow-specialist",
    title: "Benefits Eligibility & Case Workflow Specialist",
    industryCluster: "public-sector-compliance",
    blurb: "Decides and documents eligibility for public benefits and assistance programmes, with AI pre-checking files and humans owning the call.",
    careerMapLine: "operations",
    careerPathId: "customer-support",
    titleVariants: ["Eligibility Specialist", "Case Manager", "Benefits Specialist", "Program Integrity Analyst", "Eligibility Worker"],
    sourceBackgrounds: ["Disaster Case Manager", "Social Services Caseworker", "Medicaid / SNAP Eligibility Worker", "Housing Assistance Specialist", "Unemployment Claims Examiner"],
    coreCapabilities: [
      "Interviewing applicants and verifying documentation",
      "Applying complex programme rules consistently",
      "Maintaining accurate case notes and caseloads",
      "Referring clients to other services",
    ],
    typicalGaps: [
      "Writing eligibility rules as explicit pass/flag logic and testing 15 edge cases",
      "Using AI to summarise case files into a structured checklist, with a 'missing document' flag",
      "Designing a plain-language applicant FAQ and testing it for accuracy against policy",
    ],
    searchQueries: ["\"eligibility specialist\"", "\"case manager\" benefits", "\"program integrity\" analyst"],
    blsSocCode: "43-4061",
    blsOccupationTitle: "Eligibility Interviewers, Government Programs",
    recommendedProofTool: tool("workflow-audit-checker", "Enter sample applicant parameters and show how policy thresholds produce pass/flag/override with an auditable trail."),
    honestObstacleNote: "Government eligibility roles hire through civil-service exams and lists; vendors that run programmes for states hire faster but can be contract-bound.",
    signals: ["case manager", "caseworker", "case worker", "caseload", "eligibility", "benefits", "snap", "tanf", "social services", "intake", "client services", "case notes", "housing assistance", "social worker", "human services", "unemployment"],
  },
  {
    slug: "legal-ops-ediscovery-specialist",
    title: "Legal Operations & eDiscovery Specialist",
    industryCluster: "public-sector-compliance",
    blurb: "Runs document review, contract intake and legal workflows with AI tools, keeping every output checkable by an attorney.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Legal Operations Specialist", "eDiscovery Analyst", "Litigation Support Specialist", "Contract Analyst", "Paralegal"],
    sourceBackgrounds: ["Paralegal", "Legal Assistant", "Court Clerk", "Contract Administrator", "Compliance Assistant"],
    coreCapabilities: [
      "Managing documents, deadlines and filings",
      "Reviewing contracts and pulling key terms",
      "Supporting discovery: collection, review and production",
      "Keeping privileged and confidential material protected",
    ],
    typicalGaps: [
      "Running an AI contract-clause extraction on 10 sample contracts and scoring accuracy",
      "Writing a review protocol prompt with privilege-flag rules and a human sign-off step",
      "Building a matter/deadline tracker with automated reminders",
    ],
    searchQueries: ["\"legal operations specialist\"", "\"eDiscovery analyst\" Relativity", "\"contract analyst\" legal"],
    blsSocCode: "23-2011",
    blsOccupationTitle: "Paralegals and Legal Assistants",
    recommendedProofTool: tool("workflow-audit-checker", "Run sample contracts through clause-policy rules (term length, indemnity cap) with pass/flag/override and reasons."),
    honestObstacleNote: "Law firms are cautious with AI and bill by the hour; corporate legal-ops teams adopt faster but want contract-tool experience (CLM, Relativity).",
    signals: ["paralegal", "legal assistant", "litigation", "ediscovery", "e discovery", "discovery", "contract review", "contract administrator", "legal", "law firm", "attorney", "court filing", "docketing", "relativity", "clm", "court clerk"],
  },

  // ── Supply Chain / Logistics / Fleet / Warehouse ────────────────────────────
  {
    slug: "demand-inventory-planning-analyst",
    title: "Demand & Inventory Planning Analyst",
    industryCluster: "supply-chain-logistics",
    blurb: "Forecasts demand and sets inventory and purchasing so shelves stay stocked without tying up cash, with AI forecasts checked by people.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Demand Planner", "Inventory Analyst", "Supply Planner", "Inventory Control Analyst", "S&OP Analyst"],
    sourceBackgrounds: ["Buyer / Purchasing Agent", "Inventory Control Clerk", "Store Manager", "Production Scheduler", "Warehouse Supervisor"],
    coreCapabilities: [
      "Forecasting demand from history, seasonality and promotions",
      "Setting reorder points and safety stock",
      "Working with suppliers on lead times and orders",
      "Reporting stockouts, excess and inventory turns",
    ],
    typicalGaps: [
      "Building a reorder-point and safety-stock calculator from SKU history in Sheets/Python",
      "Comparing a simple AI/statistical forecast with last year's actuals and explaining the error",
      "Writing an exception report that flags SKUs at stockout risk with the reason",
    ],
    searchQueries: ["\"demand planner\"", "\"inventory analyst\" forecasting", "\"supply planner\" S&OP"],
    blsSocCode: "13-1081",
    blsOccupationTitle: "Logisticians",
    recommendedProofTool: sandbox("Reorder-point calculator: load synthetic SKU sales history, set lead time and service level, and see safety stock, reorder points and which SKUs are at stockout risk."),
    honestObstacleNote: "Planning roles increasingly expect ERP/APS experience (SAP IBP, Oracle, Kinaxis); a store or warehouse background helps, but show Excel/SQL fluency.",
    signals: ["demand planning", "demand planner", "forecasting", "forecast", "inventory", "inventory control", "replenishment", "safety stock", "sales and operations planning", "stockout", "purchase order", "mrp", "erp", "sku", "supply planning", "purchasing", "procurement", "supplier"],
  },
  {
    slug: "fleet-dispatch-optimization-coordinator",
    title: "Fleet & Dispatch Optimization Coordinator",
    industryCluster: "supply-chain-logistics",
    blurb: "Plans routes, loads and driver schedules with optimisation and AI tools, and handles the exceptions that software cannot.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Dispatch Supervisor", "Fleet Coordinator", "Transportation Planner", "Route Planner", "Load Planner"],
    sourceBackgrounds: ["Truck Dispatcher", "Delivery Driver / CDL Driver", "Fleet Manager", "Field Service Scheduler", "911 or Utility Dispatcher"],
    coreCapabilities: [
      "Assigning drivers, routes and loads in real time",
      "Handling breakdowns, delays and customer escalations",
      "Keeping DOT hours-of-service and safety compliance",
      "Tracking on-time delivery and cost per mile",
    ],
    typicalGaps: [
      "Running a route-optimisation tool on sample stops and explaining where the human plan beat it",
      "Building an on-time and exception dashboard from TMS/ELD exports",
      "Writing AI-drafted customer delay notices with approved templates and tone rules",
    ],
    searchQueries: ["\"transportation planner\"", "\"dispatch supervisor\" fleet", "\"route planner\" logistics"],
    blsSocCode: "43-5032",
    blsOccupationTitle: "Dispatchers, Except Police, Fire, and Ambulance",
    recommendedProofTool: tool("scheduling-workflow-optimizer", "Model driver call-outs and demand surges and show the coverage gaps and escalation actions for a delivery day."),
    honestObstacleNote: "Dispatch is high-stress and shift-based; planner and analyst titles pay off only if you can show data work alongside operational judgment.",
    signals: ["dispatch", "dispatcher", "dispatching", "fleet", "drivers", "route", "routing", "route planning", "trucking", "freight", "load planning", "dot", "eld", "tms", "deliveries", "delivery", "cdl", "hours of service"],
  },
  {
    slug: "distribution-center-operations-lead",
    title: "Distribution Center Automation & Operations Lead",
    industryCluster: "supply-chain-logistics",
    blurb: "Runs warehouse or fulfilment operations as robots, WMS rules and AI labour planning come in, keeping throughput, accuracy and safety up.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Warehouse Operations Manager", "Distribution Center Operations Manager", "WMS Analyst", "Fulfillment Operations Manager", "Inventory Control Supervisor"],
    sourceBackgrounds: ["Warehouse Supervisor", "Shipping & Receiving Lead", "Forklift Operator / Lead", "Warehouse Security Supervisor", "3PL Site Manager"],
    coreCapabilities: [
      "Running receiving, putaway, picking and shipping",
      "Managing labour, shifts and productivity standards",
      "Keeping inventory accuracy with cycle counts",
      "Leading safety and continuous-improvement on the floor",
    ],
    typicalGaps: [
      "Building a units-per-hour and accuracy dashboard by shift from a WMS export",
      "Using AI to draft standard work instructions for a new automation cell, verified on the floor",
      "Modelling labour needs against forecast volume in a simple planner",
    ],
    searchQueries: ["\"warehouse operations manager\" automation", "\"WMS analyst\"", "\"fulfillment operations\" manager"],
    blsSocCode: "11-3071",
    blsOccupationTitle: "Transportation, Storage, and Distribution Managers",
    recommendedProofTool: tool("ops-triage-analyzer", "Load a warehouse exception log (mis-picks, damages, late trucks) and show the Pareto and ranked fix list."),
    honestObstacleNote: "Manager roles mean nights, weekends and peak season; WMS analyst roles are the path off the floor but need system configuration skills.",
    signals: ["warehouse", "distribution center", "fulfillment", "wms", "picking", "pick and pack", "receiving", "shipping", "putaway", "cycle count", "forklift", "material handling", "dock", "3pl", "throughput", "units per hour"],
  },
  {
    slug: "integrated-logistics-support-analyst",
    title: "Integrated Logistics Support (ILS) Analyst",
    industryCluster: "supply-chain-logistics",
    blurb: "Plans spares, technical data and sustainment for complex equipment fleets, often for defence or aerospace programmes, now with AI-assisted data work.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["ILS Analyst", "Logistics Management Specialist", "Product Support Analyst", "Logistics Engineer", "Provisioning Analyst"],
    sourceBackgrounds: ["Navy / Military Maintenance Supervisor", "Supply Officer", "Logistics Specialist (Military)", "Aircraft Maintenance Technician", "Defense Contractor Technician"],
    coreCapabilities: [
      "Planning spare parts provisioning and sustainment",
      "Managing technical manuals and maintenance documentation",
      "Analysing maintenance data for readiness and reliability",
      "Working within DoD acquisition and logistics rules",
    ],
    typicalGaps: [
      "Using an LLM to extract part numbers and procedures from technical manuals into a structured table, verified by hand",
      "Building a parts-demand and readiness dashboard from a maintenance data export",
      "Writing a sustainment risk summary that cites the source records for every claim",
    ],
    searchQueries: ["\"ILS analyst\"", "\"logistics management specialist\"", "\"product support analyst\" defense"],
    blsSocCode: "13-1081",
    blsOccupationTitle: "Logisticians",
    recommendedProofTool: tool("ops-triage-analyzer", "Load a de-identified parts/maintenance log and show the failure Pareto and ranked sustainment actions."),
    honestObstacleNote: "Many defence roles need an active security clearance and US citizenship; veterans with a current clearance have a real advantage here.",
    signals: ["integrated logistics support", "ils", "logistics management specialist", "product support", "provisioning", "supply officer", "military logistics", "department of defense", "dod", "defense contractor", "sustainment", "technical manuals", "obsolescence", "navy", "army", "air force", "marine corps", "veteran", "security clearance"],
  },

  // ── Retail / Multi-Unit Ops / Hospitality / Workforce Scheduling ────────────
  {
    slug: "retail-field-operations-performance-lead",
    title: "Retail Field Operations & Performance Lead",
    industryCluster: "retail-hospitality",
    blurb: "Runs a group of stores or locations with AI-built scorecards, labour plans and playbooks, coaching managers on the few things that move results.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["District Manager", "Area Manager", "Retail Operations Manager", "Field Operations Manager", "Store Operations Analyst"],
    sourceBackgrounds: ["Retail District Manager", "Store Manager", "Restaurant General Manager", "Franchise Area Coach", "Regional Manager"],
    coreCapabilities: [
      "Running P&L, labour and sales across multiple locations",
      "Coaching and hiring store managers",
      "Executing company programmes and standards consistently",
      "Diagnosing underperforming sites from KPIs and visits",
    ],
    typicalGaps: [
      "Building a multi-store scorecard (sales, labour %, shrink, turnover) from exports, with outlier flags",
      "Using AI to turn store-visit notes into consistent action plans with owners and due dates",
      "Writing a reusable prompt that drafts weekly district recaps from the scorecard, checked against the numbers",
    ],
    searchQueries: ["\"district manager\" retail operations", "\"field operations manager\" multi-unit", "\"retail operations\" analyst"],
    blsSocCode: "11-1021",
    blsOccupationTitle: "General and Operations Managers",
    recommendedProofTool: sandbox("Multi-store scorecard: load synthetic weekly KPIs for 12 stores, set targets, and get flagged outliers plus a drafted coaching note per store."),
    honestObstacleNote: "Corporate ops roles are fewer than field roles and often want analytics skills; staying field-based with AI skills is the more realistic first move.",
    signals: ["district manager", "area manager", "regional manager", "multi unit", "store manager", "stores", "retail", "sales floor", "comp sales", "same store sales", "store operations", "profit and loss", "store visits", "franchise", "locations", "kpis"],
  },
  {
    slug: "workforce-management-analyst",
    title: "Workforce Management (WFM) Analyst",
    industryCluster: "retail-hospitality",
    blurb: "Forecasts demand and builds staffing schedules for stores, contact centres or hospitals, using AI forecasting with human override.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Workforce Management Analyst", "Labor Scheduling Analyst", "Workforce Planner", "Real-Time Analyst", "Labor Standards Analyst"],
    sourceBackgrounds: ["Store Manager", "Shift Supervisor", "Nurse Staffing Coordinator", "Call Center Scheduler", "Restaurant Manager"],
    coreCapabilities: [
      "Forecasting volume and translating it into staffing needs",
      "Building schedules that respect labour rules and budgets",
      "Handling call-outs and real-time coverage gaps",
      "Reporting labour cost, overtime and service levels",
    ],
    typicalGaps: [
      "Building an hourly demand-to-staffing model (Erlang C or simple ratio) in Sheets",
      "Testing an AI forecast against actuals and explaining the miss",
      "Writing scheduling rules (max hours, rest, skills) explicitly and checking a schedule against them",
    ],
    searchQueries: ["\"workforce management analyst\"", "\"labor scheduling\" analyst", "\"workforce planner\" UKG"],
    blsSocCode: "13-1111",
    blsOccupationTitle: "Management Analysts",
    recommendedProofTool: tool("scheduling-workflow-optimizer", "Model surges, call-outs, float pool and overtime caps and show the coverage gaps and escalation steps."),
    honestObstacleNote: "WFM tools (UKG/Kronos, NICE, Verint) are the hiring filter; show you can use one or build the equivalent model yourself.",
    signals: ["labor scheduling", "workforce management", "wfm", "shift scheduling", "shifts", "staffing", "scheduling", "labor budget", "labor hours", "overtime", "call outs", "callouts", "headcount", "kronos", "ukg", "coverage", "erlang", "float pool"],
  },
  {
    slug: "hospitality-operations-revenue-analyst",
    title: "Hospitality Operations & Revenue Analyst",
    industryCluster: "retail-hospitality",
    blurb: "Prices rooms and covers, reads guest feedback at scale with AI, and tunes staffing and service to demand.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Revenue Manager", "Revenue Analyst", "Guest Experience Manager", "Hotel Operations Analyst", "Reservations Manager"],
    sourceBackgrounds: ["Hotel Front Office Manager", "Restaurant General Manager", "Events / Banquet Manager", "Reservations Agent", "Food & Beverage Manager"],
    coreCapabilities: [
      "Managing occupancy, rates and booking pace",
      "Resolving guest issues and recovering service failures",
      "Coordinating front office, housekeeping and F&B",
      "Reporting ADR, RevPAR and guest satisfaction",
    ],
    typicalGaps: [
      "Using an LLM to theme 200 guest reviews and validating the top themes by hand",
      "Building a pickup and pace report from a PMS export",
      "Drafting AI-assisted guest responses with a brand voice guide and escalation rules",
    ],
    searchQueries: ["\"revenue manager\" hotel", "\"guest experience manager\"", "\"revenue analyst\" hospitality"],
    blsSocCode: "11-9081",
    blsOccupationTitle: "Lodging Managers",
    recommendedProofTool: sandbox("Review-theme explorer: paste or load synthetic guest reviews, see AI-free keyword theming, sentiment counts and a drafted response per theme you can edit."),
    honestObstacleNote: "Revenue management is a small, analytical niche, often centralised at brand level; property-level ops roles are easier to get but pay less.",
    signals: ["hotel", "hospitality", "front office", "guest", "guest experience", "reservations", "occupancy", "revpar", "adr", "revenue management", "banquet", "events", "restaurant", "food and beverage", "pms", "housekeeping"],
  },
  {
    slug: "merchandise-planning-pricing-analyst",
    title: "Merchandise Planning & Pricing Analyst",
    industryCluster: "retail-hospitality",
    blurb: "Decides what to buy, where to send it and when to mark it down, using AI demand signals plus merchant judgment.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Merchandise Planner", "Allocation Analyst", "Pricing Analyst", "Assortment Planner", "Category Analyst"],
    sourceBackgrounds: ["Retail Buyer", "Visual Merchandiser", "Store Manager", "Category Manager", "Inventory Specialist"],
    coreCapabilities: [
      "Planning assortments and open-to-buy",
      "Allocating inventory across locations",
      "Setting prices and markdowns from sell-through",
      "Negotiating with vendors",
    ],
    typicalGaps: [
      "Building a sell-through and markdown-timing model from sample SKU data",
      "Using AI to summarise competitor price checks with sources and a verification column",
      "Writing allocation rules explicitly and testing them across store clusters",
    ],
    searchQueries: ["\"merchandise planner\"", "\"allocation analyst\" retail", "\"pricing analyst\" retail"],
    blsSocCode: "13-1022",
    blsOccupationTitle: "Wholesale and Retail Buyers, Except Farm Products",
    recommendedProofTool: sandbox("Markdown simulator: load synthetic SKU sell-through, set markdown steps and dates, and compare margin and leftover units across scenarios."),
    honestObstacleNote: "Planning roles cluster at retail headquarters (a few metro areas) and expect strong Excel; store-level merchandising alone rarely gets you in.",
    signals: ["merchandising", "merchandise planning", "allocation", "assortment", "pricing", "markdown", "planogram", "category management", "open to buy", "otb", "sell through", "vendor negotiations", "retail buyer", "visual merchandiser"],
  },

  // ── Finance / Accounting / FP&A / Audit ─────────────────────────────────────
  {
    slug: "accounting-close-automation-analyst",
    title: "Accounting Close Automation Analyst",
    industryCluster: "finance-accounting",
    blurb: "Speeds up month-end close with automated reconciliations and AI-drafted entries, and checks every automated output before it posts.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Senior Accountant", "Accounting Systems Analyst", "Financial Systems Analyst", "General Ledger Accountant", "Close Process Analyst"],
    sourceBackgrounds: ["Staff Accountant", "Bookkeeper", "Accounting Manager", "Controller (small business)", "Audit Associate"],
    coreCapabilities: [
      "Running month-end close and reconciliations",
      "Preparing journal entries and accruals under GAAP",
      "Producing financial statements",
      "Documenting controls and supporting audits",
    ],
    typicalGaps: [
      "Automating a bank-to-GL reconciliation in Sheets/Python with an exceptions tab",
      "Using an LLM to draft flux-analysis commentary from a trial balance, verified line by line",
      "Writing a close checklist with automated status and owner tracking",
    ],
    searchQueries: ["\"accounting systems analyst\"", "\"senior accountant\" automation", "\"financial systems analyst\" NetSuite"],
    blsSocCode: "13-2011",
    blsOccupationTitle: "Accountants and Auditors",
    recommendedProofTool: tool("ops-triage-analyzer", "Load a reconciliation exceptions log and rank breaks by dollar impact and age, with a Pareto of root causes."),
    honestObstacleNote: "A CPA or accounting degree is still the gate at many firms; systems roles value ERP depth (NetSuite, Sage Intacct, SAP) over AI familiarity.",
    signals: ["accountant", "accounting", "general ledger", "month end close", "month end", "reconciliation", "journal entries", "gaap", "quickbooks", "netsuite", "cpa", "financial statements", "accruals", "close process", "controller", "trial balance"],
  },
  {
    slug: "fpa-forecasting-analyst",
    title: "FP&A Forecasting & Modeling Analyst",
    industryCluster: "finance-accounting",
    blurb: "Builds the budget, forecast and variance story for leaders, using AI to speed up modelling and commentary while owning the assumptions.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["FP&A Analyst", "Financial Analyst", "Budget Analyst", "Business Finance Analyst", "Senior Financial Analyst"],
    sourceBackgrounds: ["Staff Accountant", "Budget Officer (public sector)", "Operations Manager with P&L", "Bank Analyst", "Cost Accountant"],
    coreCapabilities: [
      "Building budgets and rolling forecasts",
      "Analysing variances and explaining drivers",
      "Building financial models in Excel",
      "Presenting numbers to non-finance leaders",
    ],
    typicalGaps: [
      "Building a driver-based forecast model and stress-testing three scenarios",
      "Using AI to draft variance commentary, then marking every claim with its source cell",
      "Automating a monthly budget-vs-actual pull from an exported GL",
    ],
    searchQueries: ["\"FP&A analyst\"", "\"financial analyst\" forecasting", "\"budget analyst\""],
    blsSocCode: "13-2051",
    blsOccupationTitle: "Financial and Investment Analysts",
    recommendedProofTool: sandbox("Driver-based forecast: set volume, price and cost drivers with sliders and see the P&L forecast, variance to budget and auto-drafted commentary update live."),
    honestObstacleNote: "FP&A is competitive and favours finance degrees and Excel tests in interviews; operations people with P&L ownership can win business-partner roles.",
    signals: ["fp a", "fpa", "financial planning", "budgeting", "budget", "variance analysis", "financial model", "financial modeling", "board reporting", "cash flow", "budget analyst", "forecast"],
  },
  {
    slug: "internal-audit-controls-analytics-specialist",
    title: "Internal Audit & Controls Analytics Specialist",
    industryCluster: "finance-accounting",
    blurb: "Tests controls with full-population data analytics and audits the AI and automation a company now relies on.",
    careerMapLine: "evals",
    careerPathId: "quality-assurance",
    titleVariants: ["Internal Auditor", "IT Auditor", "SOX Compliance Analyst", "Audit Data Analyst", "Internal Controls Analyst"],
    sourceBackgrounds: ["External Auditor", "Staff Accountant", "Compliance Analyst", "Government Auditor", "Quality Auditor"],
    coreCapabilities: [
      "Planning and executing audits and controls tests",
      "Documenting walkthroughs and workpapers",
      "Evaluating risk and writing findings",
      "Following up on remediation",
    ],
    typicalGaps: [
      "Running full-population tests (duplicates, splits, weekend postings) on a sample ledger in Python/SQL",
      "Writing an audit programme for an AI tool: inputs, outputs, override logging, evidence",
      "Using an LLM to draft findings in condition/criteria/cause/effect form, with source references",
    ],
    searchQueries: ["\"internal auditor\" data analytics", "\"SOX compliance\" analyst", "\"IT auditor\" AI governance"],
    blsSocCode: "13-2011",
    blsOccupationTitle: "Accountants and Auditors",
    recommendedProofTool: tool("risk-review-auditor", "Treat flagged transactions as cases: tune exception thresholds and show precision/recall and reviewer workload."),
    honestObstacleNote: "CIA/CISA/CPA credentials carry real weight; AI-governance audit is growing but most postings still describe classic SOX work.",
    signals: ["internal audit", "auditor", "sox", "sarbanes oxley", "internal controls", "controls testing", "risk assessment", "walkthrough", "workpapers", "cia", "cisa", "external audit", "audit findings"],
  },
  {
    slug: "ap-ar-process-automation-specialist",
    title: "AP/AR Process Automation Specialist",
    industryCluster: "finance-accounting",
    blurb: "Runs invoice-to-payment and billing-to-cash with AI capture and matching, handling the exceptions and keeping vendors and customers straight.",
    careerMapLine: "operations",
    careerPathId: "operations",
    titleVariants: ["Accounts Payable Specialist", "Accounts Receivable Analyst", "Procure-to-Pay Analyst", "Collections Analyst", "Billing Specialist"],
    sourceBackgrounds: ["Bookkeeper", "AP / AR Clerk", "Office Manager", "Billing Clerk", "Payroll Clerk"],
    coreCapabilities: [
      "Processing invoices with three-way match",
      "Managing collections and customer accounts",
      "Reconciling vendor and customer statements",
      "Maintaining payment controls",
    ],
    typicalGaps: [
      "Testing an AI invoice-capture tool on 20 invoices and logging field-level errors",
      "Building an aging report with automated dunning-priority flags",
      "Writing exception-routing rules (price variance, missing PO) as pass/flag logic",
    ],
    searchQueries: ["\"accounts payable specialist\" automation", "\"procure to pay\" analyst", "\"accounts receivable analyst\""],
    blsSocCode: "43-3031",
    blsOccupationTitle: "Bookkeeping, Accounting, and Auditing Clerks",
    recommendedProofTool: tool("workflow-audit-checker", "Run sample invoices through matching and approval rules and show pass/flag/override with reasons."),
    honestObstacleNote: "This is one of the most automated back-office areas; the durable version owns the exception rules and the vendor relationships, not data entry.",
    signals: ["accounts payable", "accounts receivable", "invoice", "invoicing", "vendor payments", "collections", "bookkeeper", "bookkeeping", "billing specialist", "payment processing", "three way match", "expense reports", "payroll", "aging report"],
  },

  // ── HR / Recruiting / L&D / Education ──────────────────────────────────────
  {
    slug: "people-analytics-hr-operations-analyst",
    title: "People Analytics & HR Operations Analyst",
    industryCluster: "hr-learning-education",
    blurb: "Keeps HR data clean and uses it, with AI help, to answer questions about turnover, hiring, pay and engagement.",
    careerMapLine: "operations",
    careerPathId: "human-resources",
    titleVariants: ["HR Operations Analyst", "People Analytics Analyst", "HRIS Analyst", "HR Data Analyst", "People Operations Specialist"],
    sourceBackgrounds: ["HR Generalist", "HR Coordinator", "Payroll Specialist", "Benefits Administrator", "Office Manager"],
    coreCapabilities: [
      "Maintaining employee records and HR systems",
      "Administering benefits, leave and payroll inputs",
      "Answering employee policy questions",
      "Reporting headcount, turnover and hiring metrics",
    ],
    typicalGaps: [
      "Building a turnover and tenure dashboard from an anonymised HRIS export",
      "Using an LLM to theme open-text engagement comments and checking the themes by hand",
      "Writing an HR policy assistant prompt with 'escalate to a person' rules for sensitive topics",
    ],
    searchQueries: ["\"HRIS analyst\"", "\"people analytics\" analyst", "\"HR operations analyst\""],
    blsSocCode: "13-1071",
    blsOccupationTitle: "Human Resources Specialists",
    recommendedProofTool: sandbox("Attrition explorer: load a synthetic headcount file, filter by team/tenure/manager, and see turnover rates plus a drafted, privacy-safe summary."),
    honestObstacleNote: "HRIS roles want specific systems (Workday, UKG, ADP); employee-data privacy rules mean you must show you know what not to put into an AI tool.",
    signals: ["hr", "human resources", "hris", "workday", "adp", "employee relations", "benefits administration", "turnover", "attrition", "engagement survey", "hr generalist", "people operations", "employee data", "open enrollment", "fmla"],
  },
  {
    slug: "talent-acquisition-operations-specialist",
    title: "Talent Acquisition Operations Specialist",
    industryCluster: "hr-learning-education",
    blurb: "Runs recruiting with AI sourcing, screening and scheduling, while keeping the hiring decisions human and fair.",
    careerMapLine: "operations",
    careerPathId: "human-resources",
    titleVariants: ["Recruiting Coordinator", "Talent Sourcer", "Recruiting Operations Specialist", "Talent Acquisition Partner", "Recruiter"],
    sourceBackgrounds: ["Recruiter", "Staffing Agency Account Manager", "HR Coordinator", "Military Recruiter", "Office Manager"],
    coreCapabilities: [
      "Sourcing and screening candidates",
      "Coordinating interviews and hiring managers",
      "Managing the ATS and offer process",
      "Selling a role and company to candidates",
    ],
    typicalGaps: [
      "Writing structured interview scorecards and testing an AI screener against them for bias and misses",
      "Building Boolean and AI-assisted sourcing strings for a hard role and measuring response rates",
      "Automating interview scheduling and candidate updates with clear human checkpoints",
    ],
    searchQueries: ["\"recruiting operations\" specialist", "\"talent sourcer\"", "\"recruiting coordinator\" ATS"],
    blsSocCode: "13-1071",
    blsOccupationTitle: "Human Resources Specialists",
    recommendedProofTool: tool("risk-review-auditor", "Treat screened candidates as flagged cases: show how a screening threshold changes who gets reviewed by a human and who is wrongly rejected."),
    honestObstacleNote: "Recruiting hiring swings hard with the economy; AI screening also faces new state rules (e.g. NYC Local Law 144), so compliance awareness is a plus.",
    signals: ["recruiter", "recruiting", "talent acquisition", "sourcing candidates", "candidates", "interviews", "interviewing", "hiring", "ats", "greenhouse", "job postings", "requisition", "offer letters", "staffing agency", "placements"],
  },
  {
    slug: "ai-enabled-instructional-designer",
    title: "AI-Enabled Instructional Designer",
    industryCluster: "hr-learning-education",
    blurb: "Designs training and courses faster with AI drafting, while owning learning objectives, accuracy and whether people actually learn.",
    careerMapLine: "product",
    careerPathId: "human-resources",
    titleVariants: ["Instructional Designer", "Learning Experience Designer", "eLearning Developer", "Curriculum Developer", "Training and Development Specialist"],
    sourceBackgrounds: ["Corporate Trainer", "Teacher", "Military Instructor", "Safety Trainer", "Nurse Educator"],
    coreCapabilities: [
      "Writing learning objectives and assessments",
      "Designing courses, job aids and workshops",
      "Facilitating training for adults",
      "Measuring training effectiveness",
    ],
    typicalGaps: [
      "Using AI to draft a 20-minute module from an SOP, then fact-checking every step with an SME",
      "Building an interactive scenario or quiz with branching feedback",
      "Writing a reusable prompt that generates assessment items mapped to objectives",
    ],
    searchQueries: ["\"instructional designer\" AI", "\"learning experience designer\"", "\"eLearning developer\" Articulate"],
    blsSocCode: "25-9031",
    blsOccupationTitle: "Instructional Coordinators",
    recommendedProofTool: sandbox("Branching training scenario: a short interactive module built from a real SOP where learners pick actions, get feedback and see a score, with sources cited."),
    honestObstacleNote: "Former teachers flooded this market after 2021; a portfolio with one real interactive module beats any certificate.",
    signals: ["instructional design", "instructional designer", "curriculum", "elearning", "e learning", "articulate", "storyline", "lms", "training materials", "course design", "learning objectives", "addie", "training programs", "trainer", "facilitator", "workshops"],
  },
  {
    slug: "adult-learning-workforce-tutoring-specialist",
    title: "Adult Learning & Workforce Tutoring Specialist",
    industryCluster: "hr-learning-education",
    blurb: "Tutors and coaches adult learners through job skills, credentials and career changes, using AI tutors under teacher supervision.",
    careerMapLine: "operations",
    careerPathId: "human-resources",
    titleVariants: ["Adult Education Instructor", "Workforce Development Specialist", "Career Coach", "Academic Success Coach", "Online Tutor"],
    sourceBackgrounds: ["K-12 Teacher", "ESL Instructor", "GED Instructor", "Community College Adjunct", "Job Coach"],
    coreCapabilities: [
      "Teaching and explaining concepts to varied learners",
      "Assessing skill levels and adapting instruction",
      "Coaching motivation and persistence",
      "Tracking learner progress and outcomes",
    ],
    typicalGaps: [
      "Setting up an AI tutor with a lesson-specific system prompt and testing it on 10 common wrong answers",
      "Building a skills-gap diagnostic quiz with automatic feedback",
      "Writing guidelines for when the AI tutor must hand off to a human (distress, cheating, off-topic)",
    ],
    searchQueries: ["\"workforce development specialist\"", "\"adult education instructor\"", "\"career coach\" workforce"],
    blsSocCode: "25-3011",
    blsOccupationTitle: "Adult Basic Education, Adult Secondary Education, and English as a Second Language Instructors",
    recommendedProofTool: sandbox("Skills-gap diagnostic: a 10-question adaptive quiz for one job skill with instant feedback, a gap summary and a two-week practice plan."),
    honestObstacleNote: "Many adult-ed roles are part-time or grant-funded; the steadier path is workforce programmes at community colleges, unions or employers.",
    signals: ["teacher", "teaching", "taught", "tutor", "tutoring", "students", "classroom", "lesson plans", "esl", "ged", "adult education", "community college", "instructor", "coaching", "career coach", "academic advisor", "workforce development", "literacy"],
  },

  // ── Customer Support / Service Ops / Implementation ─────────────────────────
  {
    slug: "support-operations-qa-lead",
    title: "Support Operations & QA Lead",
    industryCluster: "customer-support-implementation",
    blurb: "Runs a support team where AI answers first: tunes the bot, audits its answers and coaches the people who handle the rest.",
    careerMapLine: "operations",
    careerPathId: "customer-support",
    titleVariants: ["Support Operations Analyst", "Customer Support QA Specialist", "Contact Center Supervisor", "Quality Assurance Analyst", "Support Operations Specialist"],
    sourceBackgrounds: ["Call Center Agent", "Customer Service Supervisor", "Help Desk Technician", "Bank Call Center Representative", "Retail Customer Service Lead"],
    coreCapabilities: [
      "Handling escalations and difficult customers",
      "Scoring call/chat quality and coaching agents",
      "Tracking CSAT, AHT and first-contact resolution",
      "Writing macros and process updates",
    ],
    typicalGaps: [
      "Building a 30-ticket test set and scoring an AI bot's answers for accuracy and tone",
      "Using an LLM to theme a month of tickets and finding the top three contact drivers",
      "Writing bot escalation rules and testing them on edge cases",
    ],
    searchQueries: ["\"support operations analyst\"", "\"customer support QA\" specialist", "\"contact center supervisor\" AI"],
    blsSocCode: "43-1011",
    blsOccupationTitle: "First-Line Supervisors of Office and Administrative Support Workers",
    recommendedProofTool: tool("ops-triage-analyzer", "Load a ticket export and show the contact-driver Pareto and ranked fixes by volume and customer impact."),
    honestObstacleNote: "Front-line support headcount is shrinking; the roles growing are the ones that own bot quality, so lead with QA and analysis, not ticket volume.",
    signals: ["customer service", "call center", "contact center", "support tickets", "tickets", "zendesk", "csat", "nps", "aht", "average handle time", "quality assurance", "call monitoring", "escalations", "help desk", "service desk", "customer support", "first contact resolution"],
  },
  {
    slug: "implementation-onboarding-specialist",
    title: "Implementation & Customer Onboarding Specialist",
    industryCluster: "customer-support-implementation",
    blurb: "Gets new customers live on software: configuration, data migration and training, increasingly with AI-assisted setup.",
    careerMapLine: "product",
    careerPathId: "customer-support",
    titleVariants: ["Implementation Specialist", "Onboarding Specialist", "Implementation Consultant", "Customer Onboarding Manager", "Solutions Consultant"],
    sourceBackgrounds: ["Operations / Systems Specialist", "Super-User or System Administrator", "Trainer", "Project Coordinator", "Office Manager"],
    coreCapabilities: [
      "Gathering requirements and configuring systems",
      "Migrating and validating customer data",
      "Training end users",
      "Managing go-live timelines and stakeholders",
    ],
    typicalGaps: [
      "Writing a data-migration validation script that flags bad rows before import",
      "Using AI to draft a configuration workbook and training guide from a discovery call transcript",
      "Building a go-live readiness checklist with automated status",
    ],
    searchQueries: ["\"implementation specialist\" SaaS", "\"implementation consultant\"", "\"customer onboarding\" manager"],
    blsSocCode: "15-1211",
    blsOccupationTitle: "Computer Systems Analysts",
    recommendedProofTool: tool("workflow-audit-checker", "Run sample customer records through import-validation rules and show pass/flag/override before go-live."),
    honestObstacleNote: "Vendors prefer people who know their industry; your old job's domain (healthcare, logistics, field service) is the selling point, so target vendors in it.",
    signals: ["implementation", "onboarding", "go live", "configuration", "configured", "rollout", "system migration", "data migration", "erp implementation", "end users", "requirements gathering", "uat", "user acceptance testing", "saas", "system administrator", "super user", "systems specialist", "rolled out", "trained end users"],
  },
  {
    slug: "support-knowledge-content-specialist",
    title: "Support Knowledge Base & Self-Service Content Specialist",
    industryCluster: "customer-support-implementation",
    blurb: "Writes and maintains the help content and SOPs that AI assistants answer from, and fixes gaps the bot exposes.",
    careerMapLine: "operations",
    careerPathId: "customer-support",
    titleVariants: ["Knowledge Management Specialist", "Knowledge Base Specialist", "Technical Writer", "Content Designer", "Documentation Specialist"],
    sourceBackgrounds: ["Senior Support Agent", "Technical Writer", "Trainer", "Document Control Specialist", "Maintenance Technical Publications Writer"],
    coreCapabilities: [
      "Writing clear procedures and help articles",
      "Interviewing experts and capturing tacit knowledge",
      "Organising content so it can be found",
      "Keeping documentation current",
    ],
    typicalGaps: [
      "Finding knowledge gaps from bot 'no answer' logs and writing the missing articles",
      "Structuring articles for retrieval (one question per article, clear titles, metadata)",
      "Running a 20-question retrieval test before and after a rewrite",
    ],
    searchQueries: ["\"knowledge management specialist\"", "\"knowledge base\" specialist", "\"technical writer\" support documentation"],
    blsSocCode: "27-3042",
    blsOccupationTitle: "Technical Writers",
    recommendedProofTool: sandbox("Knowledge-gap checker: a mini help centre with 10 articles and a search box that shows which test questions get no good match, so visitors see the gaps you'd fix."),
    honestObstacleNote: "Pure documentation roles are being cut; the safer framing is knowledge ops for AI, so show retrieval testing, not just writing.",
    signals: ["knowledge base", "knowledge management", "documentation", "sop", "standard operating procedures", "technical writing", "technical writer", "manuals", "help articles", "faq", "work instructions", "confluence", "sharepoint", "document control"],
  },
  {
    slug: "customer-success-retention-manager",
    title: "Customer Success Manager (AI-Assisted Retention)",
    industryCluster: "customer-support-implementation",
    blurb: "Keeps a book of B2B customers healthy and renewing, using AI to watch usage signals and prepare reviews.",
    careerMapLine: "growth",
    careerPathId: "customer-support",
    titleVariants: ["Customer Success Manager", "Client Success Manager", "Customer Success Specialist", "Renewals Manager", "Account Manager"],
    sourceBackgrounds: ["Account Manager", "Client Services Manager", "Branch Manager", "Insurance Account Manager", "Hospitality Sales Manager"],
    coreCapabilities: [
      "Building long-term client relationships",
      "Running business reviews and renewals",
      "Spotting churn risk and recovering accounts",
      "Coordinating support, product and sales for a customer",
    ],
    typicalGaps: [
      "Building a customer health score from usage and ticket data with transparent weights",
      "Using AI to draft QBR decks from account data, with a numbers-verified step",
      "Writing churn-risk playbooks triggered by specific signals",
    ],
    searchQueries: ["\"customer success manager\"", "\"client success manager\" B2B", "\"renewals manager\""],
    blsSocCode: "41-3091",
    blsOccupationTitle: "Sales Representatives of Services, Except Advertising, Insurance, Financial Services, and Travel",
    recommendedProofTool: sandbox("Account health board: load synthetic accounts with usage, tickets and renewal dates, tune health-score weights, and get a ranked at-risk list with a drafted outreach note."),
    honestObstacleNote: "CS teams were cut hard in 2023–24 and many roles now carry renewal quotas; ask whether the role is retention-only or quota-carrying.",
    signals: ["customer success", "renewals", "churn", "retention", "client relationship", "qbr", "business reviews", "upsell", "adoption", "client accounts", "book of business", "customer health", "account manager"],
  },

  // ── Sales / RevOps / Account Management / Solutions ─────────────────────────
  {
    slug: "revenue-operations-analyst",
    title: "Revenue Operations Analyst",
    industryCluster: "sales-revops",
    blurb: "Keeps the CRM, pipeline data and sales processes clean and automated so forecasts and handoffs can be trusted.",
    careerMapLine: "growth",
    careerPathId: "sales-revops",
    titleVariants: ["Revenue Operations Analyst", "Sales Operations Analyst", "CRM Administrator", "Salesforce Administrator", "GTM Operations Analyst"],
    sourceBackgrounds: ["Sales Coordinator", "Inside Sales Representative", "Office / Operations Manager", "Marketing Coordinator", "Business Analyst"],
    coreCapabilities: [
      "Maintaining CRM data and workflows",
      "Building pipeline and forecast reports",
      "Designing lead routing and territory rules",
      "Supporting commission and quota processes",
    ],
    typicalGaps: [
      "Writing CRM data-hygiene rules and a duplicate/missing-field report",
      "Using AI to summarise call notes into CRM fields, measuring accuracy on 20 calls",
      "Building a pipeline-coverage and stage-conversion dashboard",
    ],
    searchQueries: ["\"revenue operations analyst\"", "\"sales operations analyst\" Salesforce", "\"CRM administrator\" HubSpot"],
    blsSocCode: "13-1111",
    blsOccupationTitle: "Management Analysts",
    recommendedProofTool: tool("workflow-audit-checker", "Run sample CRM records through lead-routing and data-quality rules and show pass/flag/override with reasons."),
    honestObstacleNote: "RevOps roles usually want Salesforce or HubSpot admin certification and SQL; ops backgrounds transfer well once the tooling gap is closed.",
    signals: ["salesforce", "hubspot", "crm", "sales operations", "revenue operations", "revops", "pipeline", "territory planning", "quota", "lead routing", "sales reporting", "commission", "cpq"],
  },
  {
    slug: "solutions-sales-engineer",
    title: "Solutions Engineer / Sales Engineer",
    industryCluster: "sales-revops",
    blurb: "Uses deep technical or domain knowledge to show buyers how a product solves their problem, and builds the demo or proof of concept.",
    careerMapLine: "growth",
    careerPathId: "sales-revops",
    titleVariants: ["Sales Engineer", "Solutions Engineer", "Pre-Sales Consultant", "Technical Sales Engineer", "Applications Engineer"],
    sourceBackgrounds: ["Field Service Engineer", "Maintenance / Plant Engineer", "Civil or Mechanical Engineer", "Implementation Consultant", "Clinical Specialist"],
    coreCapabilities: [
      "Translating technical capability into business value",
      "Running product demos and technical discovery",
      "Answering RFPs and technical questionnaires",
      "Building proofs of concept",
    ],
    typicalGaps: [
      "Building a tailored demo of an AI workflow for a buyer in your old industry",
      "Using AI to draft RFP answers from a product knowledge base, with a fact-check pass",
      "Writing a discovery question bank and an ROI model for one use case",
    ],
    searchQueries: ["\"sales engineer\" industrial", "\"solutions engineer\" AI", "\"pre-sales consultant\""],
    blsSocCode: "41-9031",
    blsOccupationTitle: "Sales Engineers",
    recommendedProofTool: sandbox("ROI demo: an interactive calculator for one buyer use case from your old industry (e.g. downtime avoided) with sliders, assumptions shown and a one-page summary export."),
    honestObstacleNote: "Sales engineering pay is partly variable and tied to quota; engineers moving over need to be comfortable presenting and being measured on deals.",
    signals: ["sales engineer", "pre sales", "presales", "solutions engineer", "technical sales", "product demos", "demos", "proof of concept", "rfp", "technical proposals", "applications engineer", "field application engineer", "customer site visits"],
  },
  {
    slug: "technical-key-account-manager",
    title: "Technical Key Account Manager",
    industryCluster: "sales-revops",
    blurb: "Grows a territory or set of key industrial and B2B accounts, using AI for prospect research, account plans and follow-up.",
    careerMapLine: "growth",
    careerPathId: "sales-revops",
    titleVariants: ["Key Account Manager", "Territory Manager", "Technical Sales Representative", "Account Executive", "Outside Sales Representative"],
    sourceBackgrounds: ["Distributor Sales Rep", "Parts Counter Manager", "Field Technician", "Insurance Agent", "Pharmaceutical / Medical Device Rep"],
    coreCapabilities: [
      "Prospecting and qualifying accounts",
      "Negotiating pricing and contracts",
      "Managing a territory and pipeline",
      "Building trust with technical buyers",
    ],
    typicalGaps: [
      "Using AI to build account research briefs from public sources, with every claim linked",
      "Writing personalised outreach sequences and A/B testing two versions",
      "Building a simple territory prioritisation model from account data",
    ],
    searchQueries: ["\"key account manager\" industrial", "\"territory manager\" technical sales", "\"technical sales representative\""],
    blsSocCode: "41-4011",
    blsOccupationTitle: "Sales Representatives, Wholesale and Manufacturing, Technical and Scientific Products",
    recommendedProofTool: sandbox("Territory planner: load synthetic accounts with size, fit and last contact, tune weights, and get a ranked weekly call plan with drafted openers."),
    honestObstacleNote: "Commission-heavy pay means income swings; technical people often thrive here, but expect a ramp of 6–12 months before full earnings.",
    signals: ["account manager", "key accounts", "territory", "territory manager", "sales representative", "sales rep", "distributor", "b2b sales", "quota attainment", "cold calling", "prospecting", "outside sales", "inside sales", "industrial sales", "account executive"],
  },
  {
    slug: "sales-enablement-proposal-specialist",
    title: "Sales Enablement & Proposal Specialist",
    industryCluster: "sales-revops",
    blurb: "Builds the proposals, RFP answers and sales playbooks a team wins with, using AI drafting with strict accuracy review.",
    careerMapLine: "growth",
    careerPathId: "sales-revops",
    titleVariants: ["Proposal Manager", "Proposal Writer", "RFP Specialist", "Sales Enablement Specialist", "Bid Manager"],
    sourceBackgrounds: ["Grant Writer", "Technical Writer", "Government Contracts Administrator", "Marketing Coordinator", "Trainer"],
    coreCapabilities: [
      "Writing persuasive, compliant proposals",
      "Managing proposal schedules and contributors",
      "Maintaining reusable content libraries",
      "Training sellers on messaging and process",
    ],
    typicalGaps: [
      "Building an RFP compliance matrix automatically from a solicitation PDF, verified by hand",
      "Using AI to draft first-pass answers from a content library, with a source for every claim",
      "Writing a sales playbook section and a short quiz to check sellers learned it",
    ],
    searchQueries: ["\"proposal manager\"", "\"RFP specialist\"", "\"sales enablement\" specialist"],
    blsSocCode: "13-1199",
    blsOccupationTitle: "Business Operations Specialists, All Other",
    recommendedProofTool: tool("workflow-audit-checker", "Check sample proposal sections against solicitation requirements with pass/flag/override and the cited requirement."),
    honestObstacleNote: "Government proposal work often needs Shipley familiarity and sometimes a clearance; commercial enablement roles want measurable win-rate impact.",
    signals: ["proposal", "rfp responses", "bid", "government contracting", "govcon", "capture management", "sales enablement", "pitch decks", "battlecards", "playbooks", "proposal writer", "shipley"],
  },

  // ── Marketing / Content / Media / Communications ────────────────────────────
  {
    slug: "marketing-operations-automation-specialist",
    title: "Marketing Operations & Automation Specialist",
    industryCluster: "marketing-content-media",
    blurb: "Runs the email, CRM and campaign systems, using AI to draft, segment and test while keeping data and tracking clean.",
    careerMapLine: "growth",
    careerPathId: "marketing-seo",
    titleVariants: ["Marketing Operations Specialist", "Marketing Automation Specialist", "Email Marketing Specialist", "Lifecycle Marketing Manager", "HubSpot Administrator"],
    sourceBackgrounds: ["Marketing Coordinator", "Small Business Owner", "Event Coordinator", "Office Manager running newsletters", "Retail Marketing Lead"],
    coreCapabilities: [
      "Building and sending campaigns",
      "Segmenting audiences and managing lists",
      "Setting up tracking and reporting",
      "Coordinating launches across teams",
    ],
    typicalGaps: [
      "Building a three-email nurture flow with AI-drafted variants and an A/B test plan",
      "Setting up UTM conventions and a campaign attribution sheet",
      "Writing a brand-voice prompt and checking 10 outputs against it",
    ],
    searchQueries: ["\"marketing operations\" specialist", "\"marketing automation\" specialist HubSpot", "\"email marketing\" specialist"],
    blsSocCode: "13-1161",
    blsOccupationTitle: "Market Research Analysts and Marketing Specialists",
    recommendedProofTool: sandbox("Campaign planner: pick an audience segment and goal, see a drafted three-step email flow with subject-line variants and a test plan you can edit."),
    honestObstacleNote: "Marketing roles are crowded with AI-savvy applicants; specific tool certifications (HubSpot, Marketo, Klaviyo) and a real campaign result differentiate you.",
    signals: ["marketing automation", "email marketing", "email campaigns", "marketo", "mailchimp", "pardot", "klaviyo", "campaigns", "lead nurturing", "segmentation", "marketing operations", "utm", "google analytics", "landing pages", "lifecycle marketing", "google ads"],
  },
  {
    slug: "seo-ai-search-content-strategist",
    title: "SEO & AI Search Content Strategist",
    industryCluster: "marketing-content-media",
    blurb: "Plans and edits content that ranks in search and gets cited by AI answer engines, with AI drafts and human editorial standards.",
    careerMapLine: "growth",
    careerPathId: "marketing-seo",
    titleVariants: ["SEO Specialist", "Content Strategist", "SEO Content Writer", "Content Marketing Manager", "Editor"],
    sourceBackgrounds: ["Journalist / Reporter", "Copywriter", "Editor", "Blogger", "Communications Coordinator"],
    coreCapabilities: [
      "Researching topics and audiences",
      "Writing and editing clear, accurate content",
      "Managing an editorial calendar",
      "Measuring content performance",
    ],
    typicalGaps: [
      "Running keyword and question research and turning it into a content brief template",
      "Editing AI drafts to a style guide and logging every factual fix",
      "Structuring a page for AI answer engines (clear Q&A, sources, schema) and tracking citations",
    ],
    searchQueries: ["\"SEO specialist\"", "\"content strategist\" SEO", "\"content marketing manager\""],
    blsSocCode: "27-3043",
    blsOccupationTitle: "Writers and Authors",
    recommendedProofTool: sandbox("Content brief builder: enter a topic and audience, get a structured brief (questions to answer, outline, sources to cite) you can edit and export."),
    honestObstacleNote: "Generic content writing is the most AI-disrupted job on this list; editorial judgment, subject expertise and measurable traffic are what still get hired.",
    signals: ["seo", "content marketing", "content strategy", "blog", "copywriting", "copywriter", "keyword research", "editorial calendar", "writer", "editor", "editing", "journalism", "journalist", "articles", "newsletter", "wordpress"],
  },
  {
    slug: "communications-public-affairs-specialist",
    title: "Communications & Public Affairs Specialist",
    industryCluster: "marketing-content-media",
    blurb: "Writes and manages public and internal communications, using AI for drafts and monitoring while owning accuracy and tone.",
    careerMapLine: "growth",
    careerPathId: "marketing-seo",
    titleVariants: ["Communications Specialist", "Public Relations Specialist", "Public Information Officer", "Internal Communications Manager", "Public Affairs Specialist"],
    sourceBackgrounds: ["Public Information Officer", "Journalist", "Military Public Affairs", "Nonprofit Communications Coordinator", "Executive Assistant"],
    coreCapabilities: [
      "Writing press releases, statements and announcements",
      "Managing media and stakeholder relationships",
      "Handling crisis communications",
      "Running social media and internal channels",
    ],
    typicalGaps: [
      "Using AI to draft a press release and a crisis holding statement, then fact-checking each claim",
      "Setting up AI-assisted media monitoring with a daily summary and a false-positive log",
      "Writing a plain-language rewrite workflow for technical announcements",
    ],
    searchQueries: ["\"communications specialist\"", "\"public information officer\"", "\"internal communications\" manager"],
    blsSocCode: "27-3031",
    blsOccupationTitle: "Public Relations Specialists",
    recommendedProofTool: sandbox("Message-house builder: enter an announcement, get a structured message house (headline, three proof points, Q&A) and a plain-language rewrite to edit."),
    honestObstacleNote: "Comms roles are relationship-driven and often filled through networks; a public portfolio of real releases or posts matters more than AI skills.",
    signals: ["public relations", "communications", "press release", "media relations", "public information officer", "pio", "spokesperson", "internal communications", "crisis communications", "speechwriting", "community relations", "public affairs", "social media"],
  },
  {
    slug: "ai-assisted-video-creative-producer",
    title: "AI-Assisted Video & Creative Producer",
    industryCluster: "marketing-content-media",
    blurb: "Produces video and visual content with generative tools: scripts, shots, edits, and the review that keeps it accurate and on-brand.",
    careerMapLine: "creative",
    careerPathId: "branding-design",
    titleVariants: ["Video Producer", "Content Producer", "Multimedia Specialist", "Creative Producer", "Video Editor"],
    sourceBackgrounds: ["Videographer", "Photographer", "Broadcast Technician", "Event AV Technician", "Social Media Coordinator"],
    coreCapabilities: [
      "Planning shoots and storyboards",
      "Shooting and editing video",
      "Managing assets and deadlines",
      "Telling a clear story for a specific audience",
    ],
    typicalGaps: [
      "Producing a 60-second explainer mixing filmed and generated shots, with a disclosure note",
      "Building a prompt and style-reference library for consistent generated visuals",
      "Setting up an AI-assisted rough-cut and captioning workflow and timing the savings",
    ],
    searchQueries: ["\"video producer\" AI", "\"content producer\" video", "\"multimedia specialist\""],
    blsSocCode: "27-2012",
    blsOccupationTitle: "Producers and Directors",
    recommendedProofTool: sandbox("Storyboard player: an interactive 6-frame storyboard for a short explainer with shot notes, script lines and a toggle between filmed and generated versions."),
    honestObstacleNote: "Creative work is freelance-heavy and rates are under pressure from generative tools; a niche (industrial, healthcare, training video) helps.",
    signals: ["video", "video production", "video editing", "premiere pro", "final cut", "after effects", "filming", "videographer", "youtube", "podcast", "photography", "photographer", "broadcast", "storyboard", "motion graphics", "davinci resolve"],
  },
];

// ---------------------------------------------------------------------------
// Lookups & conversions
// ---------------------------------------------------------------------------

const ROLE_BY_SLUG = new Map(BROAD_CAREER_TAXONOMY.map((role) => [role.slug, role] as const));

export function getBroadCareerRole(slug: string): BroadCareerRole | null {
  return ROLE_BY_SLUG.get(slug) ?? null;
}

export function getBroadCareerRolesByCluster(clusterId: BroadCareerClusterId): BroadCareerRole[] {
  return BROAD_CAREER_TAXONOMY.filter((role) => role.industryCluster === clusterId);
}

/** Convert a broad role into the CareerMapTitle shape used by the Career Map engine. */
export function toCareerMapTitle(role: BroadCareerRole): CareerMapTitle {
  return { id: role.slug, title: role.title, line: role.careerMapLine, blurb: role.blurb, careerPathId: role.careerPathId };
}

export const BROAD_CAREER_MAP_TITLES: readonly CareerMapTitle[] = BROAD_CAREER_TAXONOMY.map(toCareerMapTitle);

/** Official BLS OEWS occupation page for a SOC code (look up pay there; we never inline it). */
export function buildBlsOewsUrl(socCode: string): string {
  return `https://www.bls.gov/oes/current/oes${socCode.replace("-", "")}.htm`;
}

export type BroadTaxonomyValidation = { ok: boolean; errors: string[] };

/** Validate every role against the schema plus cross-role invariants (unique slugs/titles). */
export function validateBroadCareerTaxonomy(roles: readonly BroadCareerRole[] = BROAD_CAREER_TAXONOMY): BroadTaxonomyValidation {
  const errors: string[] = [];
  const slugs = new Set<string>();
  const titles = new Set<string>();
  for (const role of roles) {
    const parsed = broadCareerRoleSchema.safeParse(role);
    if (!parsed.success) {
      errors.push(`${role.slug}: ${parsed.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`).join("; ")}`);
    }
    if (slugs.has(role.slug)) errors.push(`duplicate slug ${role.slug}`);
    if (titles.has(role.title.toLowerCase())) errors.push(`duplicate title ${role.title}`);
    slugs.add(role.slug);
    titles.add(role.title.toLowerCase());
  }
  return { ok: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// Deterministic pre-scorer + diversity selector
//
// RETIRED 2026-12-10: the Career Map engine now scores the role-family catalog
// (career-catalog scoreFamilies) and builds its own prompt block
// (apps/web/lib/career-map/matching.ts). These stay exported, unused by the
// engine, for older tests and debugging; do not wire them back in.
// ---------------------------------------------------------------------------

export type CandidateReason = "match" | "industry" | "diversity";

export type CandidateCareerRole = {
  role: BroadCareerRole;
  /** Selection score: own signal score + industry affinity (rounded to 0.1). */
  score: number;
  /** Raw score from signals found in the input. */
  signalScore: number;
  /** Signals found in the input (lowercase). Empty for industry/diversity picks. */
  matchedSignals: string[];
  /**
   * "match" = the input mentions this role's signals; "industry" = sibling role in the
   * person's strongest industry; "diversity" = added from an adjacent cluster for breadth.
   */
  reason: CandidateReason;
};

export const CANDIDATE_ROLES_DEFAULT_LIMIT = 10;
export const CANDIDATE_ROLES_MIN = 4;
export const CANDIDATE_ROLES_MAX = 16;
const MAX_PER_CLUSTER = 3;
const SAME_CLUSTER_DECAY = 0.55;
const MIN_DISTINCT_CLUSTERS = 4;
/** Share of a cluster's best signal score given to every role in that cluster (industry evidence). */
const INDUSTRY_AFFINITY = 0.2;


function normalizeInput(text: string): string {
  return ` ${text.toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim()} `;
}

const PHRASE_PATTERN_CACHE = new Map<string, RegExp>();
function phrasePattern(phrase: string): RegExp {
  let pattern = PHRASE_PATTERN_CACHE.get(phrase);
  if (!pattern) {
    const normalized = normalizeInput(phrase).trim();
    // Whole-word match with an optional plural / -ed / -ing tail on the last word.
    pattern = new RegExp(` ${normalized}(?:s|es|ed|ing)? `);
    PHRASE_PATTERN_CACHE.set(phrase, pattern);
  }
  return pattern;
}

function scoreRole(role: BroadCareerRole, normalized: string): { score: number; matched: string[] } {
  const matched: string[] = [];
  let score = 0;
  for (const signal of role.signals) {
    if (phrasePattern(signal).test(normalized)) {
      matched.push(signal);
      score += signal.includes(" ") ? 3 : 2;
    }
  }
  // Exact multi-word title / background phrases are strong evidence.
  for (const phrase of [...role.sourceBackgrounds, ...role.titleVariants]) {
    const cleaned = phrase.replace(/\(.*?\)/g, "").split("/")[0]!.trim();
    if (cleaned.split(/\s+/).length < 2) continue;
    if (phrasePattern(cleaned).test(normalized)) {
      score += 4;
      matched.push(cleaned.toLowerCase());
    }
  }
  return { score, matched: Array.from(new Set(matched)) };
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Score every role against the input: signal score + industry affinity (exported for debugging and tests). */
export function scoreBroadCareerRoles(inputText: string): CandidateCareerRole[] {
  const normalized = normalizeInput(typeof inputText === "string" ? inputText : "");
  const raw = BROAD_CAREER_TAXONOMY.map((role) => ({ role, ...scoreRole(role, normalized) }));
  const clusterTop = new Map<BroadCareerClusterId, number>();
  for (const entry of raw) {
    clusterTop.set(entry.role.industryCluster, Math.max(clusterTop.get(entry.role.industryCluster) ?? 0, entry.score));
  }
  return raw.map((entry) => {
    const score = round1(entry.score + INDUSTRY_AFFINITY * (clusterTop.get(entry.role.industryCluster) ?? 0));
    const reason: CandidateReason = entry.score > 0 ? "match" : score > 0 ? "industry" : "diversity";
    return { role: entry.role, score, signalScore: entry.score, matchedSignals: entry.matched, reason };
  });
}

/**
 * Fast deterministic pre-scorer + diversity selector.
 *
 * Returns `limit` (default 10, clamped 4–16) candidate roles: the best matches
 * first (own signals plus same-industry siblings), at most 3 per industry
 * cluster with diminishing weight for each extra pick from the same cluster,
 * and at least 4 distinct clusters (filled from the adjacency map) so very
 * different backgrounds never collapse into one generic operations title.
 */
export function selectCandidateRolesForBackground(inputText: string, limit: number = CANDIDATE_ROLES_DEFAULT_LIMIT): CandidateCareerRole[] {
  const cap = Math.max(CANDIDATE_ROLES_MIN, Math.min(CANDIDATE_ROLES_MAX, Math.floor(Number.isFinite(limit) ? limit : CANDIDATE_ROLES_DEFAULT_LIMIT)));
  const scored = scoreBroadCareerRoles(inputText);
  const order = new Map(BROAD_CAREER_TAXONOMY.map((role, index) => [role.slug, index] as const));
  const byScore = (a: CandidateCareerRole, b: CandidateCareerRole) => b.score - a.score || order.get(a.role.slug)! - order.get(b.role.slug)!;

  const picked: CandidateCareerRole[] = [];
  const pickedSlugs = new Set<string>();
  const clusterCount = new Map<BroadCareerClusterId, number>();
  const countOf = (cluster: BroadCareerClusterId) => clusterCount.get(cluster) ?? 0;
  const take = (candidate: CandidateCareerRole) => {
    picked.push(candidate);
    pickedSlugs.add(candidate.role.slug);
    clusterCount.set(candidate.role.industryCluster, countOf(candidate.role.industryCluster) + 1);
  };
  const drop = (index: number) => {
    const [dropped] = picked.splice(index, 1);
    pickedSlugs.delete(dropped!.role.slug);
    clusterCount.set(dropped!.role.industryCluster, countOf(dropped!.role.industryCluster) - 1);
  };

  // 1. Greedy pick on score with same-cluster decay and a hard per-cluster cap.
  const positive = scored.filter((entry) => entry.score > 0).sort(byScore);
  while (picked.length < cap) {
    let best: CandidateCareerRole | null = null;
    let bestValue = 0;
    for (const entry of positive) {
      if (pickedSlugs.has(entry.role.slug)) continue;
      const used = countOf(entry.role.industryCluster);
      if (used >= MAX_PER_CLUSTER) continue;
      const value = entry.score * SAME_CLUSTER_DECAY ** used;
      if (value > bestValue) {
        best = entry;
        bestValue = value;
      }
    }
    if (!best) break;
    take(best);
  }

  // 2. Diversity: walk adjacency from the person's clusters (strongest first), then the global order.
  const clusterQueue: BroadCareerClusterId[] = [];
  for (const cluster of new Set(picked.map((entry) => entry.role.industryCluster))) {
    clusterQueue.push(...BROAD_CAREER_CLUSTER_ADJACENCY[cluster]);
  }
  clusterQueue.push(...BROAD_CAREER_CLUSTER_IDS);

  const bestUnpickedInCluster = (cluster: BroadCareerClusterId): CandidateCareerRole | null => {
    const top = scored.filter((entry) => entry.role.industryCluster === cluster && !pickedSlugs.has(entry.role.slug)).sort(byScore)[0];
    return top ?? null;
  };
  const distinctClusters = () => new Set(picked.map((entry) => entry.role.industryCluster)).size;
  const minClusters = Math.min(MIN_DISTINCT_CLUSTERS, cap);

  // 2a. Guarantee MIN_DISTINCT_CLUSTERS, replacing the weakest pick of an over-represented cluster if full.
  for (const cluster of clusterQueue) {
    if (distinctClusters() >= minClusters) break;
    if (countOf(cluster) > 0) continue;
    const candidate = bestUnpickedInCluster(cluster);
    if (!candidate) continue;
    if (picked.length >= cap) {
      let dropIndex = -1;
      for (let index = picked.length - 1; index >= 0; index -= 1) {
        const entry = picked[index]!;
        if (countOf(entry.role.industryCluster) > 1 && (dropIndex === -1 || entry.score < picked[dropIndex]!.score)) dropIndex = index;
      }
      if (dropIndex === -1) break;
      drop(dropIndex);
    }
    take(candidate);
  }

  // 2b. Fill remaining slots with new clusters first (adjacent before global), then anything under the cap.
  for (const cluster of clusterQueue) {
    if (picked.length >= cap) break;
    if (countOf(cluster) > 0) continue;
    const candidate = bestUnpickedInCluster(cluster);
    if (candidate) take(candidate);
  }
  for (const entry of [...scored].sort(byScore)) {
    if (picked.length >= cap) break;
    if (pickedSlugs.has(entry.role.slug) || countOf(entry.role.industryCluster) >= MAX_PER_CLUSTER) continue;
    take(entry);
  }

  // Scored picks first (best first); pure diversity additions keep their adjacency pick order.
  const ranked = picked.filter((entry) => entry.reason !== "diversity").sort(byScore);
  const breadth = picked.filter((entry) => entry.reason === "diversity");
  return [...ranked, ...breadth];
}

// ---------------------------------------------------------------------------
// Prompt blocks
// ---------------------------------------------------------------------------

/** Concise prompt block enforcing four distinct roles across distinct families. */
export function buildRoleDiversityRules(): string {
  return [
    "ROLE DIVERSITY RULES (mandatory):",
    "- Return exactly 4 distinct roles: 1 primary + 3 alternates. No two may share a title, a near-synonym title, or the same core job.",
    "- The 4 roles must span at least 3 different role families / industry clusters (e.g. reliability + supply chain + field sales), not 4 flavours of the same job.",
    "- Do NOT default to a generic operations title for every background. Use one only if the person's own words describe running cross-team workflow programmes, and never more than one per map.",
    "- Prefer the candidate roles provided below; they were pre-selected from this person's actual background. Keep the person's industry: a maintenance engineer, hospital scheduler, fraud investigator or civil engineer should see roles in or next to their own industry.",
    "- Every role must be justified by a quote from the person's input. If you cannot quote evidence for a role, pick a different candidate.",
    "- Job-search queries are suggested LinkedIn/Indeed search strings, not claims about live openings. Never state salaries or pay ranges.",
  ].join("\n");
}

/** Render pre-selected candidates as a compact prompt block for the Career Map prompt. */
export function buildCandidateRolesPromptBlock(candidates: readonly CandidateCareerRole[]): string {
  const lines = candidates.map((candidate, index) => {
    const role = candidate.role;
    const evidence = candidate.matchedSignals.length
      ? `signals: ${candidate.matchedSignals.slice(0, 5).join(", ")}`
      : candidate.reason === "industry"
        ? "same industry as the strongest match"
        : "added for cross-industry breadth";
    return [
      `${index + 1}. [${role.slug}] ${role.title} — cluster: ${role.industryCluster}; ${evidence}`,
      `   also posted as: ${role.titleVariants.join("; ")}`,
      `   typical gaps: ${role.typicalGaps.slice(0, 3).join(" | ")}`,
      `   search queries: ${role.searchQueries.join(" | ")}`,
      `   honest obstacle: ${role.honestObstacleNote}`,
    ].join("\n");
  });
  return ["CANDIDATE ROLES (pre-selected for this background, best matches first):", ...lines].join("\n");
}
