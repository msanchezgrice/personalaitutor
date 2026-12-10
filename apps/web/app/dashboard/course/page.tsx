import { CAREER_PATHS, getCareerMapTitle, getCareerPath } from "@aitutor/shared";
import { DashboardShell } from "@/components/dashboard-runtime-shell";
import { getDashboardBillingGateState, getDashboardServerState } from "@/app/dashboard/_lib";
import { courseShellProps } from "@/app/dashboard/course/shell-props";
import { loadLearnerCareerMap } from "@/components/dashboard/route-data";
import { CourseOverview } from "@/components/dashboard/route-course";
import { VignettesCourseCard } from "@/components/vignettes/vignettes-course-card";

export default async function DashboardCoursePage() {
  const billingGate = await getDashboardBillingGateState();
  const gateProfileId = billingGate.accessAllowed ? billingGate.profile?.id ?? null : null;
  const [state, map] = await Promise.all([
    getDashboardServerState({ summaryScope: "lean" }),
    gateProfileId ? loadLearnerCareerMap(gateProfileId) : Promise.resolve({ status: "none" as const }),
  ]);
  const course = state.course;

  let suggestion: { trackId: string; trackName: string; titleName: string } | null = null;
  if (course && map.status === "ok") {
    const title = getCareerMapTitle(map.value.map.primary.titleId);
    const path = title ? getCareerPath(title.careerPathId) : null;
    if (title && path && path.id !== course.careerPathId) {
      suggestion = { trackId: path.id, trackName: path.name, titleName: title.title };
    }
  }

  return (
    <DashboardShell
      activeTab="course"
      headerTitle={(
        <span className="flex items-center gap-3">
          <i className="fa-solid fa-graduation-cap text-emerald-400"></i> Course
        </span>
      )}
      headerSubtitle="Four levels, from the foundations to a model you train yourself."
      billingPortalEnabled={Boolean(state.billing.subscription)}
      {...courseShellProps(state)}
    >
      <div className="rm" style={{ minHeight: 0, background: "transparent" }}>
        {course ? (
          <CourseOverview
            course={course}
            trackOptions={CAREER_PATHS.map((path) => ({ id: path.id, name: path.name }))}
            suggestion={suggestion}
          />
        ) : (
          <section className="rm-card" style={{ margin: 24 }}>
            <h1 className="rm-h4">Your course is loading</h1>
            <p className="rm-p">We couldn't load your course just now. Refresh the page in a moment.</p>
          </section>
        )}
        <VignettesCourseCard afterCourseOverview={Boolean(course)} />
      </div>
    </DashboardShell>
  );
}
