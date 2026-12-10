import { describe, expect, test } from "vitest";
import { CAREER_ROLE_FAMILIES, createFamilyScorer, getFamily, isOfferable, scoreFamilies } from "../../packages/shared/src/career-catalog";

const topIds = (text: string, n = 3) => scoreFamilies(text).slice(0, n).map((entry) => entry.family.id);

describe("scoreFamilies", () => {
  test("accounts payable work ranks accounts-payable-specialist in the top 3", () => {
    const text =
      "For six years I processed vendor invoices, matched them to purchase orders and set up vendor payments every week. " +
      "I chased missing approvals, answered supplier questions about late payments and ran the month-end reconciliations for the payables ledger.";
    expect(topIds(text)).toContain("accounts-payable-specialist");
  });

  test("rating and labelling model responses ranks ai-trainer in the top 3", () => {
    const text =
      "Contract work on an AI project: I rated and labelled model responses for accuracy and helpfulness, compared pairs of answers, " +
      "wrote short justifications for each rating, flagged unsafe outputs and followed detailed annotation guidelines.";
    expect(topIds(text)).toContain("ai-trainer");
  });

  test("returns matched terms and a positive score, sorted best first", () => {
    const results = scoreFamilies("Accounts payable specialist handling invoices and vendor payments.");
    expect(results.length).toBeGreaterThan(0);
    const top = results[0]!;
    expect(top.family.id).toBe("accounts-payable-specialist");
    expect(top.score).toBeGreaterThan(0);
    expect(top.matched).toContain("accounts payable specialist");
    for (let index = 1; index < results.length; index += 1) expect(results[index - 1]!.score).toBeGreaterThanOrEqual(results[index]!.score);
    for (const entry of results) expect(entry.score).toBeGreaterThan(0);
  });

  test("a posted title in the text is enough to rank its family first", () => {
    expect(topIds("I have been a Product Owner for four years, running sprint reviews with engineering.", 1)).toEqual(["product-manager"]);
  });

  test("a matching title outranks a generic keyword", () => {
    expect(topIds("Paralegal at a litigation firm, drafting discovery requests and managing exhibits.", 1)).toEqual(["paralegal"]);
  });

  test("limit, empty input and non-string input", () => {
    const text = "I processed invoices and reconciled vendor statements.";
    expect(scoreFamilies(text, { limit: 2 }).length).toBeLessThanOrEqual(2);
    expect(scoreFamilies("")).toEqual([]);
    expect(scoreFamilies("   ")).toEqual([]);
    expect(scoreFamilies(undefined as unknown as string)).toEqual([]);
    expect(scoreFamilies(text).length).toBeLessThanOrEqual(10);
  });

  test("only offerable families are scored, and the scorer is deterministic", () => {
    const text = "Customer service representative answering calls, emails and chats, processing returns and refunds.";
    const first = scoreFamilies(text, { limit: 50 });
    expect(scoreFamilies(text, { limit: 50 })).toEqual(first);
    for (const entry of first) expect(isOfferable(entry.family)).toBe(true);
    expect(first[0]!.family.id).toBe("customer-support-specialist");
  });

  test("words inside other words do not match (whole-word phrases)", () => {
    // "rpa" must not match inside "rpaul"; "api" not inside "capital".
    const results = scoreFamilies("Capital planning with rpaul and apiary notes.");
    expect(results.find((entry) => entry.family.id === "automation-specialist")).toBeUndefined();
  });

  test("every family can be reached by its own headline", () => {
    for (const family of CAREER_ROLE_FAMILIES) {
      const results = scoreFamilies(`My current job title is ${family.headline}.`, { limit: CAREER_ROLE_FAMILIES.length });
      expect(results.some((entry) => entry.family.id === family.id), family.id).toBe(true);
    }
  });

  test("a family's own posted title keeps full weight when many families list it as a background", () => {
    // Ten other families list "Customer Service Representative" as where people come from.
    const others = CAREER_ROLE_FAMILIES.filter((family) => family.id !== "customer-support-specialist" && isOfferable(family)).slice(0, 10);
    expect(others.length).toBe(10);
    const crowded = CAREER_ROLE_FAMILIES.map((family) =>
      others.includes(family) && !family.sourceBackgrounds.includes("Customer Service Representative")
        ? { ...family, sourceBackgrounds: [...family.sourceBackgrounds, "Customer Service Representative"] }
        : family,
    );
    const score = createFamilyScorer(crowded);
    const text = "Customer Service Representative at a regional bank for three years.";
    expect(score(text)[0]!.family.id).toBe("customer-support-specialist");
    // Adding the background to other families must not lower the owner's score.
    const owner = (results: ReturnType<typeof score>) => results.find((entry) => entry.family.id === "customer-support-specialist")!.score;
    expect(owner(score(text))).toBe(owner(createFamilyScorer(CAREER_ROLE_FAMILIES)(text)));
    // The live catalog agrees.
    expect(topIds(text, 1)).toEqual(["customer-support-specialist"]);
  });

  test("a former teacher ranks teacher first", () => {
    expect(topIds("former teacher, taught 8th grade science", 1)).toEqual(["teacher"]);
  });

  describe("mainstream professions rank their own family first", () => {
    const paragraphs: [string, string][] = [
      [
        "software-engineer",
        "Five years building backend services in Java and Spring Boot and React front ends for an online retailer. " +
          "I designed REST APIs, wrote unit and integration tests, reviewed pull requests on GitHub and shipped through a CI/CD pipeline to AWS.",
      ],
      [
        "devops-engineer",
        "I manage our AWS infrastructure with Terraform and run our services on Kubernetes with Helm charts. " +
          "I built the GitHub Actions pipelines, set up Prometheus and Grafana dashboards and take part in the on-call rotation for production incidents.",
      ],
      [
        "mechanical-engineer",
        "I design sheet metal enclosures and injection molded parts in SolidWorks and produce engineering drawings with GD&T. " +
          "I run finite element analysis in Ansys, lead DFMEA reviews and plan prototype testing before release.",
      ],
      [
        "electrical-engineer",
        "I design mixed-signal circuit boards: schematic capture and PCB layout in Altium Designer, simulation in LTspice and bring-up in the lab with an oscilloscope. " +
          "I also write microcontroller firmware and support EMC testing for certification.",
      ],
      [
        "manufacturing-engineer",
        "On an automotive assembly line I write PFMEAs, control plans and work instructions, and run time studies for line balancing. " +
          "I led kaizen events and value stream mapping that cut scrap, and track OEE and statistical process control charts in Minitab.",
      ],
      [
        "data-engineer",
        "I build and maintain ELT pipelines that load data from our product database and Salesforce into Snowflake with Fivetran, transform it with dbt and schedule it in Airflow. " +
          "I also designed the star schema for the data warehouse and write PySpark jobs on Databricks.",
      ],
      [
        "data-scientist",
        "I build predictive models in Python with scikit-learn and XGBoost to forecast customer churn, using feature engineering and cross validation. " +
          "I also design A/B tests, run hypothesis testing on the results and present findings to product leaders.",
      ],
      [
        "systems-administrator",
        "I administer Windows Server and Linux servers on VMware vSphere, manage Active Directory and Group Policy, and handle DNS and DHCP. " +
          "I run Veeam backup and recovery and server patching, and configure Cisco switches, VLANs and Fortinet firewalls.",
      ],
      [
        "registered-nurse",
        "Registered Nurse on a med-surg unit caring for five to six patients per shift: patient assessment, medication administration with barcode scanning, IV therapy and wound care. " +
          "I chart in Epic, do discharge teaching and work as charge nurse on weekends.",
      ],
      [
        "licensed-practical-nurse",
        "LPN at a skilled nursing facility doing the morning med pass for thirty residents with eMAR in PointClickCare. " +
          "I give insulin, check blood glucose, do wound care, dressing changes and tube feedings, and report changes in condition to the RN.",
      ],
    ];
    test.each(paragraphs)("%s", (id, text) => {
      expect(topIds(text, 1)).toEqual([id]);
    });

    test("short title lines land on the family that posts the title", () => {
      expect(topIds("Registered Nurse on a med-surg unit", 1)).toEqual(["registered-nurse"]);
      expect(topIds("Software Developer building REST APIs in Java", 1)).toEqual(["software-engineer"]);
      expect(topIds("Machine Learning Engineer training and deploying models with PyTorch", 1)).toEqual(["ai-engineer"]);
      expect(topIds("Security Engineer hardening cloud security for our AWS accounts", 1)).toEqual(["cybersecurity-analyst"]);
      expect(topIds("Case Manager at a hospital coordinating discharge planning and transitions of care", 1)).toEqual(["care-coordinator"]);
    });
  });

  test("createFamilyScorer over the live catalog equals scoreFamilies", () => {
    const text = "Paralegal at a litigation firm, drafting discovery requests and managing exhibits.";
    expect(createFamilyScorer(CAREER_ROLE_FAMILIES)(text, { limit: 20 })).toEqual(scoreFamilies(text, { limit: 20 }));
  });
});
