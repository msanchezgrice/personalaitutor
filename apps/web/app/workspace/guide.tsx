import { useEffect, useRef } from "react";
import { StudioPrint } from "@/components/studio-print";
export const sections = {
  dashboard: "Home",
  course: "Course",
  route: "Career map",
  projects: "Projects",
  tutor: "Chat tutor",
  proof: "Proof Studio",
  model: "Model training",
  activity: "Activity",
  news: "Reading room",
};
export const proofTabs = {
  proof: "Overview",
  site: "Website",
  log: "Build log",
  credentials: "Credentials",
  social: "Social drafts",
};
export const projectTabs = { draft: "Write", tutor: "Ask tutor", notes: "Revision notes" };
export const help: Record<string, string[][]> = {
  dashboard: [
    [
      "Where do I start?",
      "Start project opens a five-minute lesson. Edit the example in Write, ask the tutor for feedback, then decide what to keep. You can return from Projects.",
    ],
    [
      "How do I get around?",
      "Workspace navigation moves between all your tools. Inside a project, Write, Ask tutor and Revision notes apply to that project only. In a lesson, Read and Try it are part of that lesson.",
    ],
    [
      "What’s the difference between a course and a project?",
      "The course teaches you a skill. A project is where you use it. For example, learn how to check AI output, then check a claim in your own project.",
    ],
    [
      "Do I need to train a model?",
      "No. Model training is an optional way to teach AI how you write. You can learn, use the tutor and publish a portfolio without it.",
    ],
    [
      "What stays private?",
      "Drafts, tutor conversations, notes and writing samples stay private. Only projects you select and explicitly publish appear on your site.",
    ],
  ],
  course: [
    [
      "How does a module work?",
      "Your first lesson includes an editable example. Make a change to practice that skill. Each longer module covers one skill. Read the example, use Try it to work through the steps, then apply the skill in a project. Check off your work as you go.",
    ],
    [
      "What does completing a lesson do?",
      "It updates your course progress. You can return to the lesson or revise your project at any time.",
    ],
  ],
  draft: [
    [
      "What should I write?",
      "Start with the person who needs your work, what they need to decide and one fact you can verify. Try the outline if you’re stuck.",
    ],
    [
      "What can the tutor see?",
      "When you ask, the tutor receives this project’s assignment, draft, question and recent conversation. Leave out private information. You decide which suggestions to add.",
    ],
    [
      "Does adding a draft to my portfolio make it public?",
      "No. You’ll see a private preview first. Only the Publish button and confirmation make it public.",
    ],
  ],
  tutor: [
    [
      "How should I use feedback?",
      "Ask one specific question about the current draft. Read the suggestion, check it against your source and edit any wording you keep.",
    ],
    [
      "Will this train a model?",
      "No. Asking for feedback does not start a training job. Training uses separate samples that you choose in Model training.",
    ],
  ],
  proof: [
    [
      "What is Proof Studio?",
      "A place to turn work into something you can show. Choose projects for a website, record what changed in your build log, or prepare a short post.",
    ],
    [
      "Which version is public?",
      "Publication creates a snapshot of the selected projects. Later edits stay private until you publish again. Unpublish to remove the public page.",
    ],
  ],
  model: [
    [
      "What does model training do?",
      "It adapts a model to patterns in your own examples, such as sentence length, tone and structure. It can help with repeated work like drafting customer replies in a consistent style.",
    ],
    [
      "Is that different from taking a course?",
      "Yes. In a course, you learn a skill. Here the model learns from writing you select. You don’t need a trained model to finish any lesson or use the tutor.",
    ],
    [
      "Which samples should I use?",
      "Pick at least five pieces of the same kind that you wrote and have permission to use. Remove names, confidential details and customer information.",
    ],
    [
      "What’s the difference between voice and training?",
      "A voice profile includes examples in the prompt. Fine-tuning runs a training job to adjust a model using those examples. Compare outputs on a new prompt before relying on either.",
    ],
  ],
  route: [
    [
      "Why these roles?",
      "Matches draw on the tasks you described. Compare the quoted evidence with what you actually did. A match is a direction to explore, not a hiring prediction.",
    ],
    [
      "Can I change direction?",
      "Yes. Open a different role to start another project. Your earlier drafts stay in Projects.",
    ],
  ],
  activity: [
    [
      "What is saved here?",
      "This is your recent history. Open Projects to pick up a draft, or Course to see which lessons you’ve finished. Activity is private.",
    ],
  ],
  news: [
    [
      "How do I use the reading room?",
      "Choose one guide related to a question in your project. Try its advice and record what changed in Revision notes.",
    ],
  ],
  profile: [
    [
      "How do I get back here?",
      "Bookmark your workspace. Guest work stays in this browser. For access on other devices, save to a free account and sign in there.",
    ],
  ],
  projects: [
    [
      "Where is my work saved?",
      "Guest work is saved in this browser. Sign in to save it to your account and open it on another device. Each project has its own tutor conversation and revision notes.",
    ],
  ],
};
export function Questions({ topic, onRead }: { topic: string; onRead: (index: number) => void }) {
  return (
    <div className="questions">
      {(help[topic] || help.dashboard).map(([q, a], i) => (
        <details
          key={q}
          onToggle={(e) => {
            if (e.currentTarget.open) onRead(i);
          }}
        >
          <summary data-control="faq">{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  );
}
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className="wsDialog"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="stack">
        <button className="close" aria-label="Close" onClick={close}>
          ×
        </button>
        <h2 style={{ paddingRight: 30 }}>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
export function Orientation({ dismiss, open }: { dismiss: () => void; open: (name: string) => void }) {
  return (
    <section className="welcomeGuide" aria-label="Getting started">
      <div className="spread">
        <h3>How the workspace fits together</h3>
        <button className="link" onClick={dismiss}>
          Got it
        </button>
      </div>
      <p className="routeHint">
        Use the workspace menu to switch tools. Tabs inside a project or lesson only change that project or lesson.
      </p>
      <div className="third">
        {(
          [
            ["course", "Course", "You learn a skill", "Read a short lesson and try it step by step."],
            ["log", "Projects", "You make something", "Write a draft, ask the tutor and keep revisions together."],
            [
              "model",
              "Model training",
              "AI learns your style",
              "Optional. Show it examples to help future drafts sound like you.",
            ],
          ] as const
        ).map(([kind, name, title, desc], i) => (
          <button data-control={"intro_" + kind} className="introLink" key={name} onClick={() => open(["course", "projects", "model"][i])}>
            <StudioPrint kind={kind} />
            <div>
              <b>{name} ↗</b>
              <strong>{title}</strong>
              <p>{desc}</p>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
