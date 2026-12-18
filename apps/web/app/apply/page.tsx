import { metadataFor } from "../application-examples/common";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { JobStudio } from "@/components/job-studio";
import { HomePageTracking } from "@/components/home-page-tracking";

export const metadata = metadataFor("/apply","Free cover letter and résumé bullet generator | My AI Skill Tutor","Paste a job or search US openings. Turn your experience into an editable AI cover letter and résumé bullets for one job free. No account or card needed.")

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
