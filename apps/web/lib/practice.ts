// Fictional, hand-authored cases. The answer key never depends on a model.
function task(
  title: string,
  source: string,
  draft: string,
  options: [string, string, string],
  answer: number,
  lesson: string,
  next: string,
) {
  return { title, source, draft, options, answer, lesson, next };
}
export const tracks = [
  {
    label: "Store operations",
    match: /retail|cashier|store-|merchand|sales-associate/,
    tasks: [
      task(
        "Check the stock report",
        "Stock variance 3.3% · Receiving log 71 units · Invoice 97 units",
        "The store lost 3.3% to theft. Escalate to security.",
        [
          "Theft is confirmed.",
          "The cause is unknown. The delivery records differ by 26 units.",
          "The supplier lost 26 units.",
        ],
        1,
        "A discrepancy is evidence to investigate. It cannot tell you who caused it.",
        "Reconcile the 71 units logged against the 97 invoiced before assigning a cause.",
      ),
      task(
        "Fix a customer promise",
        "Shelf count 0 · Delivery expected Friday · No tracking update",
        "We guarantee your order will be ready on Friday.",
        [
          "Friday is an estimate. Pickup is unconfirmed.",
          "Pickup is guaranteed Friday.",
          "The delivery has been cancelled.",
        ],
        0,
        "An estimate becomes a promise only when you can verify it.",
        "Check the delivery on Friday and contact the customer when the item is ready.",
      ),
      task(
        "Write the shift handoff",
        "Register A balanced · Register B short $12 · Recount pending",
        "Both registers balanced at close.",
        ["Record a $12 loss on A.", "Both tills were short.", "A balanced. B has an unresolved $12 difference."],
        2,
        "Keep an open discrepancy visible until someone resolves it.",
        "Ask the opening lead to recount B and record the result.",
      ),
    ],
  },
  {
    label: "People operations",
    match: /recruit|hr-|hris|talent|human-resources|people-/,
    tasks: [
      task(
        "Audit the shortlist",
        "12 applicants · 8 reviewed · 3 invited · 4 awaiting review",
        "Nine candidates were rejected.",
        [
          "Four were rejected.",
          "Three were invited. Four applications are still unread.",
          "All applicants were reviewed.",
        ],
        1,
        "Silence in the tracker is not a hiring decision.",
        "Finish the four reviews and confirm dispositions before sending updates.",
      ),
      task(
        "Correct the interview invite",
        "Panel available 2 pm Central · Candidate requested 2 pm Eastern",
        "The panel and candidate agree on a time.",
        ["The times differ by an hour.", "Both confirmed 2 pm Central.", "The candidate withdrew."],
        0,
        "A matching number on two clocks is not a matching appointment.",
        "Send both time zones and ask both parties to confirm.",
      ),
      task(
        "Review a hiring update",
        "5 offers sent · 2 signed · 1 declined · 2 pending",
        "Four new hires are confirmed.",
        ["Five accepted.", "All positions are filled.", "Two accepted and two offers remain open."],
        2,
        "Outstanding offers belong in the forecast, not the confirmed count.",
        "Request a decision date for both outstanding offers.",
      ),
    ],
  },
  {
    label: "Data analysis",
    match: /data|analytics|reporting|business-intelligence|ai-train|ai-eval|statistic|finance|accountant|revenue/,
    tasks: [
      task(
        "Check a conversion claim",
        "Monday 10 orders / 100 visits · Tuesday 12 orders / 200 visits",
        "Conversion improved because orders rose.",
        ["Conversion rose by 20%.", "Conversion stayed flat.", "Conversion fell from 10% to 6%."],
        2,
        "Compare rates with the right denominator. Order volume alone hides the drop.",
        "Break out the traffic sources before explaining the change.",
      ),
      task(
        "Check the experiment recap",
        "New banner and sale both started Tuesday · Orders rose 8%",
        "The banner caused an 8% lift.",
        [
          "Orders rose 8%. The banner’s effect is unknown.",
          "The sale caused the entire increase.",
          "The banner had no effect.",
        ],
        0,
        "Two simultaneous changes prevent an isolated attribution.",
        "Compare visitors with and without the banner during the same offer.",
      ),
      task(
        "Reconcile two exports",
        "220 rows · 198 unique order IDs · One row per line item",
        "We shipped 220 orders.",
        [
          "198 orders shipped.",
          "The file contains 198 distinct orders. Shipping status is unknown.",
          "22 orders were cancelled.",
        ],
        1,
        "A row is a line item here. Shipment needs separate evidence.",
        "Join the order IDs to the shipping log.",
      ),
    ],
  },
  {
    label: "Health administration",
    match: /pharma|nurs|care-|health|clinic|medical|patient|therap|dental/,
    tasks: [
      task(
        "Review the booking note",
        "15 appointment requests · 9 confirmed · 6 awaiting replies",
        "All 15 appointments are confirmed.",
        ["Nine confirmed. Six replies are pending.", "Six people cancelled.", "Fifteen people confirmed."],
        0,
        "A request and a confirmed booking are different states.",
        "Check the six outstanding replies before closing the list.",
      ),
      task(
        "Check a training handoff",
        "24 staff assigned · 21 attended · 17 completion forms",
        "Everyone finished the workshop.",
        ["21 completions are documented.", "17 completions are documented.", "Seven people failed."],
        1,
        "Attendance alone cannot establish completion.",
        "Ask the training lead to reconcile attendance with the forms.",
      ),
      task(
        "Fix the rota summary",
        "4 desks planned · 3 shifts accepted · 1 invitation open",
        "All desks have confirmed cover.",
        ["The last shift was declined.", "Only one desk is covered.", "Three shifts are confirmed and one is pending."],
        2,
        "An invitation is not acceptance.",
        "Ask the rota lead to confirm cover for the remaining desk.",
      ),
    ],
  },
  {
    label: "Logistics",
    match: /warehouse|logistics|manufactur|supply|shipping|production|inventory|transport|material/,
    tasks: [
      task(
        "Check a dispatch note",
        "40 cartons ordered · 36 scanned out · 4 still staged",
        "All 40 cartons have shipped.",
        ["Four were lost.", "36 scanned out and four remain staged.", "All 40 were delivered."],
        1,
        "Count by the last verified scan, not by the order total.",
        "Check the four staged cartons before closing dispatch.",
      ),
      task(
        "Reconcile a delivery",
        "8 pallets expected · 7 unloaded · 1 seal check pending",
        "One pallet is missing.",
        ["One pallet is awaiting a check.", "The carrier lost a pallet.", "All eight were unloaded."],
        0,
        "Pending checks should stay open in the handoff.",
        "Confirm the final pallet count after the check.",
      ),
      task(
        "Check a capacity estimate",
        "Two lines rated at 60 units per hour each · One offline all morning",
        "Morning capacity was 120 units per hour.",
        ["120 units shipped.", "No units could be made.", "Available capacity was 60 units per hour."],
        2,
        "Installed capacity and available capacity differ. Neither proves output.",
        "Use the line log to report actual output separately.",
      ),
    ],
  },
  {
    label: "Project delivery",
    match: /project|program-|product-|requirements|business-analyst|scrum|engineer|developer|designer/,
    tasks: [
      task(
        "Correct a launch update",
        "Scope approved · Testing in progress · Launch date proposed for May 8",
        "May 8 is confirmed. All checks passed.",
        ["Testing failed.", "The launch was cancelled.", "May 8 is proposed. Testing is still open."],
        2,
        "Separate a proposal from a decision and report dependencies.",
        "Ask the test lead for results before confirming the date.",
      ),
      task(
        "Review the backlog",
        "12 requests · 8 estimated · 5 selected for this sprint",
        "The team committed to eight changes.",
        ["Five changes are in scope.", "Twelve changes are committed.", "Eight changes are complete."],
        0,
        "Estimation informs planning. Selection defines scope.",
        "List the five selected items in the sprint brief.",
      ),
      task(
        "Resolve a change request",
        "Client requested export · Engineering estimates two days · No approval recorded",
        "The export will ship in two days.",
        [
          "The feature was rejected.",
          "The estimate is two days. Approval is still needed.",
          "The team promised delivery this week.",
        ],
        1,
        "An effort estimate does not authorize work or set a delivery date.",
        "Ask the project owner for a decision and a target date.",
      ),
    ],
  },
  {
    label: "Service operations",
    match: /.*/,
    tasks: [
      task(
        "Check the handoff",
        "18 requests received · 12 closed · 6 assigned for review",
        "The team resolved every request.",
        ["Six requests were refused.", "12 closed and six await review.", "All 18 are complete."],
        1,
        "An assignment records ownership. It does not prove resolution.",
        "Ask each owner for an update on the six open requests.",
      ),
      task(
        "Repair the calendar note",
        "Room booked for Thursday · 7 invitations sent · 4 accepted",
        "All seven guests will attend.",
        ["Four accepted. Three replies are outstanding.", "Three guests declined.", "The booking is pending."],
        0,
        "A booked room and seven invitations tell you little about attendance.",
        "Confirm the headcount after checking outstanding replies.",
      ),
      task(
        "Verify the daily summary",
        "14 reports filed · 2 marked as duplicates · 3 awaiting review",
        "There were 14 distinct incidents, all reviewed.",
        [
          "There were 17 incidents.",
          "All 14 reports are unique.",
          "Two duplicate flags and three reviews remain to be checked.",
        ],
        2,
        "Records and distinct events are different units. Flags still need review.",
        "Resolve duplicate flags before reporting a final count.",
      ),
    ],
  },
];
export function trackFor(role: string) {
  return tracks.find((t) => t.match.test(role))!;
}
export type Work = { role: string; task: number; text: string };
export function validWork(raw: unknown): Work | null {
  if (!raw || typeof raw !== "object") return null;
  const { role, task, text } = raw as Work;
  if (
    typeof role !== "string" ||
    !/^[a-z0-9][a-z0-9-]{0,89}$/.test(role) ||
    !Number.isInteger(task) ||
    task < 1 ||
    task > 3 ||
    typeof text !== "string" ||
    !text.trim() ||
    text.length > 900
  )
    return null;
  return { role, task, text: text.trim() };
}
export const practicePath = (role: string, task = 1) => "/practice?role=" + encodeURIComponent(role) + "&task=" + task;

// Engagement threshold only. Factual accuracy is checked at the choice step.
export function isRevision(t: ReturnType<typeof task>, draft: string) {
  const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const answer = new Set(words(t.options[t.answer]));
  const edited = words(draft);
  return (
    edited.length >= 5 &&
    new Set(edited.filter((word) => !answer.has(word))).size >= 2 &&
    edited.join(" ") !== words(t.draft).join(" ")
  );
}
