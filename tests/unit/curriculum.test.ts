import { describe, expect, test } from "vitest";
import {
  CAREER_PATHS,
  COURSE_LEVELS,
  CURRICULUM_TOOL_KEYS,
  FOUNDATION_MODULES,
  SHARED_BUILD_MODULES,
  canonicalModuleTitle,
  findCurriculumModuleByTitle,
  getCurriculumModuleById,
  getCurriculumTrack,
  listCurriculumModules,
  trackModuleTitles,
} from "@aitutor/shared";
import {
  buildCourseView,
  courseModuleIdFromProjectSlug,
  courseProjectSlug,
  courseSidebarLevel,
  resolveCourseTrackId,
  type CourseProgressInput,
} from "@/lib/course-model";

/**
 * Course rebuild (2026-12-08): four levels, nine tracks, every tutor-run
 * module with a lesson and a playbook. These tests hold the content bar the
 * modules were written to and the course view built from learner progress.
 */

const EMPTY: CourseProgressInput = {
  completedTutorTitles: [],
  startedModuleIds: [],
  proof: { site: false, model: false, log: false },
  lab: null,
};

describe("curriculum content", () => {
  const modules = listCurriculumModules();

  test("every career path has a track with 3-4 workflow modules and a capstone", () => {
    for (const path of CAREER_PATHS) {
      const track = getCurriculumTrack(path.id);
      expect(track, path.id).toBeTruthy();
      expect(track!.workflow.length).toBeGreaterThanOrEqual(3);
      expect(track!.workflow.length).toBeLessThanOrEqual(4);
      expect(track!.capstone.title.length).toBeGreaterThan(3);
      expect(path.modules).toEqual(trackModuleTitles(path.id));
    }
  });

  test("ids and titles are unique across the whole course", () => {
    const ids = modules.map((ref) => ref.module.id);
    const titles = modules.map((ref) => ref.module.title.toLowerCase());
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(titles).size).toBe(titles.length);
    expect(modules.length).toBe(FOUNDATION_MODULES.length + SHARED_BUILD_MODULES.length + CAREER_PATHS.reduce((sum, path) => sum + trackModuleTitles(path.id).length, 0));
  });

  for (const ref of listCurriculumModules()) {
    const { module } = ref;
    test(`${module.id} meets the lesson and playbook bar`, () => {
      expect(module.lesson.idea.length).toBeGreaterThanOrEqual(2);
      expect(module.lesson.terms.length).toBeGreaterThanOrEqual(2);
      expect(module.lesson.example.startsWith("Example:")).toBe(true);
      expect(module.lesson.mistakes.length).toBeGreaterThanOrEqual(2);
      expect(module.playbook.proofChecklist).toHaveLength(3);
      expect(module.playbook.steps.length).toBeGreaterThanOrEqual(4);
      expect(module.playbook.steps.length).toBeLessThanOrEqual(6);
      expect(module.playbook.steps[module.playbook.steps.length - 1]).toMatch(/tutor/i);
      for (const tool of module.playbook.tools) expect(CURRICULUM_TOOL_KEYS).toContain(tool);
      const text = JSON.stringify(module);
      expect(text).not.toContain("—");
    });
  }
});

describe("legacy titles", () => {
  test("old plan and session titles resolve to the module that replaced them", () => {
    expect(canonicalModuleTitle("PRD Generation", "product-management")).toBe("Spec an AI Feature");
    expect(canonicalModuleTitle("AI Wireframing")).toBe("AI Prototyping");
    expect(canonicalModuleTitle("Synthetic User Research")).toBe("Synthetic User Research");
    expect(canonicalModuleTitle("Not A Module At All")).toBe("Not A Module At All");
    expect(findCurriculumModuleByTitle("prd generation")?.module.id).toBe("pm-spec-an-ai-feature");
  });
});

describe("course view", () => {
  test("four levels in order, Model Lab inside Level 4", () => {
    const course = buildCourseView("operations", EMPTY);
    expect(course.levels.map((level) => level.id)).toEqual(COURSE_LEVELS.map((level) => level.id));
    expect(course.levels[0].modules).toHaveLength(FOUNDATION_MODULES.length);
    const proof = course.levels[3].modules;
    expect(proof.filter((module) => module.kind === "proof")).toHaveLength(3);
    expect(proof.filter((module) => module.kind === "lab")).toHaveLength(5);
    expect(course.currentLevel).toBe(1);
    expect(course.nextModule?.id).toBe(FOUNDATION_MODULES[0].id);
    expect(course.nextModule?.href).toBe(`/dashboard/course/${FOUNDATION_MODULES[0].id}`);
  });

  test("progress comes from completed sessions (legacy titles count), started projects and proof", () => {
    const course = buildCourseView("product-management", {
      ...EMPTY,
      completedTutorTitles: [...FOUNDATION_MODULES.map((module) => module.title), "PRD Generation"],
      startedModuleIds: ["pm-ai-prototyping"],
      proof: { site: true, model: false, log: false },
    });
    const field = course.levels[1];
    expect(field.modules.find((module) => module.id === "pm-spec-an-ai-feature")?.status).toBe("done");
    expect(field.modules.find((module) => module.id === "pm-ai-prototyping")?.status).toBe("started");
    expect(course.levels[0].doneCount).toBe(FOUNDATION_MODULES.length);
    expect(course.currentLevel).toBe(2);
    expect(course.levels[3].modules.find((module) => module.id === "proof-site")?.status).toBe("done");

    const sidebar = courseSidebarLevel(course);
    expect(sidebar.label).toBe("Level 2");
    expect(sidebar.subtitle).toBe(COURSE_LEVELS[1].title);
  });

  test("an unknown track falls back to a real one", () => {
    expect(getCurriculumTrack(resolveCourseTrackId(null, "nope"))).toBeTruthy();
    expect(resolveCourseTrackId(null, "human-resources")).toBe("human-resources");
  });

  test("course project slugs round-trip, including a uniqueness suffix", () => {
    expect(courseModuleIdFromProjectSlug(courseProjectSlug("qa-capstone"))).toBe("qa-capstone");
    expect(courseModuleIdFromProjectSlug("course-qa-capstone-2")).toBe("qa-capstone");
    expect(courseModuleIdFromProjectSlug("my-own-project")).toBeNull();
    expect(getCurriculumModuleById("qa-capstone")?.kind).toBeTruthy();
  });
});
