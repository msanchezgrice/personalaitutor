import { metadataFor } from "../application-examples/common";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { JobStudio } from "@/components/job-studio";
import { HomePageTracking } from "@/components/home-page-tracking";

type Props = {searchParams:Promise<{utm_content?:string}>}

export async function generateMetadata({searchParams}:Props) {
  if ((await searchParams).utm_content === "career_quiz") {
    return metadataFor("/apply?utm_content=career_quiz","Free career quiz | My AI Skill Tutor","Pick your work background and top priority. Explore three titles and search local job openings.")
  }
  if ((await searchParams).utm_content === "next_title") {
    return metadataFor("/apply?utm_content=next_title","Find your next job title | My AI Skill Tutor","Describe your work in a sentence. Get job title ideas and search nearby openings for free.")
  }
  return metadataFor("/apply","Free cover letter and résumé bullet generator | My AI Skill Tutor","Paste a job or search US openings. Turn your experience into an editable AI cover letter and résumé bullets for one job free. No account or card needed.")
}

export default async function FirstDraftPage({searchParams}:Props) {
  const content = (await searchParams).utm_content;
  const variant = content === "career_quiz" || content === "next_title" || content === "paste_job" ? content : "first_draft";
  const intro = variant === "career_quiz"
    ? readFileSync(join(process.cwd(),"public","career-studio","apply-quiz.html"),"utf8")
    : variant === "next_title"
    ? readFileSync(join(process.cwd(),"public","career-studio","apply-title.html"),"utf8")
    : variant === "paste_job"
    ? readFileSync(join(process.cwd(),"public","career-studio","apply-paste.html"),"utf8")
    : readFileSync(join(process.cwd(),"public","career-studio","apply.html"),"utf8");
  return <>
    <JobStudio intro={intro} />
    <HomePageTracking location="apply" variant={variant} />
  </>;
}
