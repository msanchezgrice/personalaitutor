import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, test, expect } from "vitest";
import { LAUNCH_FILM_SRC, LAUNCH_FILM_POSTER } from "@/lib/career-map/constants";

const read = (file: string) => readFileSync(resolve(__dirname, "../../apps/web/public/video", file.split("/").pop()!));
const time = (s: string) => s.split(":").map(Number).reduce((sum, value) => sum * 60 + value, 0);
const files = [
  LAUNCH_FILM_SRC, "feature-tour-9x16.mp4", "the-missing-map-720p.mp4", "the-missing-map-v2-720p.mp4", "job-titles-chatgpt-walkthrough.mp4",
  ...["interview-question", "same-prompt-two-models", "three-steps"].flatMap(concept => ["4x5", "9x16"].map(format => `model-lab-${concept}-${format}.mp4`)),
];
describe("film delivery", () => {
  test.each(files)("%s is a streamable H.264 cut with the new campaign credit", (file) => {
    const video = read(file);
    expect(video.indexOf("moov")).toBeGreaterThan(0);
    expect(video.indexOf("moov")).toBeLessThan(video.indexOf("mdat"));
    expect(video.indexOf("avc1")).toBeGreaterThan(0);
    expect(video.indexOf("My AI Skill Tutor")).toBeGreaterThan(0);
    expect(video.length).toBeLessThan(14*1024*1024);
  });
  test("the opt-in tour has a lightweight poster and synchronized caption coverage", () => {
    expect(read(LAUNCH_FILM_POSTER).length).toBeLessThan(220*1024);
    const track = read("feature-tour-en.vtt").toString();
    expect(track.startsWith("WEBVTT")).toBe(true);
    expect(track).toContain("What do employers call your job now?");
    expect(track).toContain("myaiskilltutor.com/map");
    const cues = [...track.matchAll(/^([\d:.]+) --> ([\d:.]+)$/gm)];
    expect(cues.length).toBeGreaterThanOrEqual(12);
    let last = 0;
    for (const [,from,to] of cues) {
      expect(time(from)).toBeGreaterThanOrEqual(last);
      expect(time(to)).toBeGreaterThan(time(from));
      last = time(to);
    }
    const video = read(LAUNCH_FILM_SRC);
    const mvhd = video.indexOf("mvhd");
    expect(mvhd).toBeGreaterThan(0);
    const duration = video.readUInt32BE(mvhd+20) / video.readUInt32BE(mvhd+16);
    expect(duration-last).toBeGreaterThanOrEqual(0);
    expect(duration-last).toBeLessThan(2);
  });
});
