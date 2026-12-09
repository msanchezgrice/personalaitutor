import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  describeSensitiveFinding,
  maskSensitiveText,
  scanSamplesForSensitive,
  scanSensitiveText,
} from "../../apps/web/lib/model-lab/sensitive";

const kinds = (text: string) => scanSensitiveText(text).map((item) => item.kind);

describe("sensitive-text scanner", () => {
  test("finds email addresses and masks them", () => {
    const items = scanSensitiveText("Send the deck to jordan.lee@kiteborne.example and cc ops@kiteborne.example.");
    expect(items).toEqual([{ kind: "email", label: "Email address", example: "j•••@kiteborne.example", count: 2 }]);
  });

  test("finds phone numbers in common formats", () => {
    expect(kinds("Call me on (512) 555-0147 tomorrow.")).toEqual(["phone"]);
    expect(kinds("Office: +44 20 7946 0958")).toEqual(["phone"]);
    expect(kinds("Mobile 512.555.0147")).toEqual(["phone"]);
    expect(scanSensitiveText("Call 512-555-0147")[0]!.example).toBe("•••• 0147");
  });

  test("finds account, card and ID numbers", () => {
    expect(kinds("Wire it to account 004512398871 by Friday.")).toEqual(["long_number"]);
    expect(kinds("Card 4111 1111 1111 1111 expires soon.")).toEqual(["long_number"]);
    expect(kinds("Amex 3782 822463 10005")).toEqual(["long_number"]);
    expect(kinds("SSN 123-45-6789 on file")).toEqual(["long_number"]);
    expect(scanSensitiveText("Account 004512398871")[0]!.example).toBe("•••• 8871");
  });

  test("finds confidentiality markers", () => {
    const labels = scanSensitiveText(
      "CONFIDENTIAL. Internal use only. Covered by our NDA; please do not share. Trade secrets inside. Attorney-client privileged.",
    ).map((item) => item.label);
    expect(labels).toEqual([
      "Marked “confidential”",
      "Marked “internal only”",
      "Mentions an NDA",
      "Says not to share it",
      "Mentions a trade secret",
      "Marked as legally privileged",
    ]);
    expect(kinds("This is internal-only.")).toEqual(["marker"]);
    expect(kinds("We signed a non-disclosure agreement.")).toEqual(["marker"]);
  });

  test("leaves ordinary writing alone", () => {
    const plain = [
      "We grew signups 42% in Q3 2025 and shipped 3 launches between 2018 and 2025.",
      "Revenue hit $1,250,000 on 12/09/2026; the agenda is on page 14.",
      "Our launch on 2026-12-09 reached 120000 players.",
      "Budget: 1234567890.50 across 4 teams.",
      "I was privileged to lead the team; our approach is proprietary to the studio's culture.",
      "The calendar and the agenda were shared with the team.",
    ];
    for (const text of plain) expect(scanSensitiveText(text), text).toEqual([]);
  });

  test("numbers samples from 1 and only lists samples with findings", () => {
    const findings = scanSamplesForSensitive([
      { content: "A clean product brief about the spring launch and its audience." },
      { content: "Reach me at maya@kiteborne.example about the confidential roadmap.", title: null },
      { content: "Another clean brief." },
      { content: "Account 004512398871 for the vendor.", title: "Vendor note" },
    ]);
    expect(findings.map((f) => f.sampleNumber)).toEqual([2, 4]);
    expect(findings[0]!.items.map((item) => item.kind)).toEqual(["email", "marker"]);
    expect(findings[1]!.samplePreview).toBe("Vendor note");
  });

  test("the finding never repeats the full address or number", () => {
    const findings = scanSamplesForSensitive([{ content: "maya@kiteborne.example, account 004512398871, call 512-555-0147" }]);
    const json = JSON.stringify(findings);
    expect(json).not.toContain("maya@kiteborne.example");
    expect(json).not.toContain("004512398871");
    expect(json).not.toContain("512-555-0147");
    expect(describeSensitiveFinding(findings[0]!)).toBe(
      "Sample 1: Email address (m•••@kiteborne.example), Long number (an account, card, ID or phone number?) (•••• 8871), Phone number (•••• 0147)",
    );
    expect(maskSensitiveText("Call 512-555-0147")).toBe("Call •••• 0147");
  });
});

describe("sensitive check wiring", () => {
  const read = (relativePath: string) => readFileSync(path.resolve(process.cwd(), relativePath), "utf8");

  test("the start route refuses with 409 and the findings unless the learner acknowledged them", () => {
    const route = read("apps/web/app/api/model-lab/runs/route.ts");
    expect(route).toContain("acknowledgedSensitive: z.boolean().optional()");
    expect(route).toContain('"MODEL_LAB_SENSITIVE_FOUND"');
    expect(route).toContain("parsed.data.acknowledgedSensitive !== true");
    expect(route).toContain("{ findings: sensitive }");
  });

  test("the lab shows the warning with Edit samples and an explicit Train anyway", () => {
    const lab = read("apps/web/components/proof/model-lab.tsx");
    expect(lab).toContain('data-testid="model-lab-sensitive-warning"');
    expect(lab).toContain("Edit samples");
    expect(lab).toContain("Train anyway");
    expect(lab).toContain("disabled={!sensitiveConfirmed");
    expect(lab).toContain("acknowledgedSensitive: true");
  });
});
