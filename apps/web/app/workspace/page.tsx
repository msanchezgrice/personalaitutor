import WorkspaceApp from "./workspace";
import "./workspace.css";
export const metadata = {
  title: "Your AI workspace | My AI Skill Tutor",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <WorkspaceApp />;
}
