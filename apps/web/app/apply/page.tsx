import { readFileSync } from "node:fs";
import { join } from "node:path";
import { JobStudio } from "@/components/job-studio";
import { HomePageTracking } from "@/components/home-page-tracking";

export const metadata = {
  title: "Free cover letter and résumé bullets | My AI Skill Tutor",
  description: "Choose a local opening and turn what you’ve done into a cover letter and résumé bullets. Your first draft is free.",
  alternates: { canonical: "/apply" },
};

export default async function FirstDraftPage({searchParams}:{searchParams:Promise<{utm_content?:string}>}) {
  const paste = (await searchParams).utm_content === "paste_job";
  const intro = paste
    ? readFileSync(join(process.cwd(),"public","career-studio","apply-paste.html"),"utf8")
    : readFileSync(join(process.cwd(),"public","career-studio","apply.html"),"utf8");
  return <>
    <JobStudio intro={intro} />
    <HomePageTracking location="apply" variant={paste?"paste_job":"first_draft"} />
  </>;
}
