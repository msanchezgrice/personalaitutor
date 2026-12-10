import { notFound } from "next/navigation";
import { COURSE_LEVELS, getCareerPath, getCurriculumModuleById } from "@aitutor/shared";
import { DashboardShell } from "@/components/dashboard-runtime-shell";
import { getDashboardServerState } from "@/app/dashboard/_lib";
import { courseShellProps } from "@/app/dashboard/course/shell-props";
import { CourseModuleLesson } from "@/components/dashboard/route-course";

export default async function DashboardCourseModulePage({ params }: { params: Promise<{ moduleId: string }> }) {
  const { moduleId } = await params;
  const ref = getCurriculumModuleById(moduleId);
  if (!ref) notFound();

  const state = await getDashboardServerState({ summaryScope: "lean" });
  const course = state.course;
  const level = COURSE_LEVELS.find((entry) => entry.id === ref.level);
  const levelLabel = level ? `Level ${level.number}: ${level.title}` : "Course";

  const ordered = course?.levels.flatMap((entry) => entry.modules) ?? [];
  const index = ordered.findIndex((entry) => entry.id === ref.module.id);
  const status = index >= 0 ? ordered[index].status : "not_started";
  const nextHref = index >= 0 ? ordered.slice(index + 1).find((entry) => entry.status !== "done")?.href ?? null : null;

  const trackNote =
    ref.careerPathId && course && ref.careerPathId !== course.careerPathId
      ? `This module is from the ${getCareerPath(ref.careerPathId)?.name ?? ref.careerPathId} track. You can still take it; it won't count toward your ${course.careerPathName} levels.`
      : null;

  return (
    <DashboardShell
      activeTab="course"
      headerTitle={(
        <span className="flex items-center gap-3">
          <i className="fa-solid fa-graduation-cap text-emerald-400"></i> Course
        </span>
      )}
      headerSubtitle={levelLabel}
      billingPortalEnabled={Boolean(state.billing.subscription)}
      {...courseShellProps(state)}
    >
      <div className="rm" style={{ minHeight: 0, background: "transparent" }}>
        <CourseModuleLesson module={ref.module} levelLabel={levelLabel} status={status} trackNote={trackNote} nextHref={nextHref} />
      </div>
    </DashboardShell>
  );
}
