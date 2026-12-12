import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "vitest";
import { DEFAULT_OG_IMAGE_PATH } from "@/lib/site";

const read = (path: string) => readFileSync(resolve(__dirname, "../../apps/web/public", path.replace(/^\//, "")));

describe("social and device identity", () => {
  test.each([
    [DEFAULT_OG_IMAGE_PATH, 1200, 630],
    ["/assets/branding/apple-touch-icon.png", 180, 180],
    ["/assets/branding/icon-192.png", 192, 192],
    ["/assets/branding/icon-512.png", 512, 512],
    ["/assets/branding/maskable.png", 512, 512],
    ["/assets/branding/twitter_header_light.png", 1500, 500],
    ["/assets/branding/linkedin_banner_light.png", 2256, 382],
    ["/assets/branding/facebook_cover_light.png", 1640, 720],
  ] as const)("%s is a valid PNG with the intended canvas", (path, w, h) => {
    const image = read(path);
    expect(image.readUInt32BE(0)).toBe(0x89504e47);
    expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([w, h]);
    expect(image.byteLength).toBeLessThan(1_400_000);
  });
  test("the tab icon includes tiny, standard, and high-density sizes", () => {
    const ico = read("/favicon.ico");
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.readUInt16LE(4)).toBe(3);
    expect([ico[6], ico[22], ico[38]]).toEqual([16, 32, 48]);
  });
  test("the route renderer uses local faces in both the workspace and web app", async () => {
    const { loadCareerMapOgFonts } = await import("@/components/career-map/og-image");
    const fonts = await loadCareerMapOgFonts();
    expect(fonts.map(({ name }) => name)).toEqual(expect.arrayContaining(["Bricolage Grotesque", "DM Sans"]));
    for (const { data } of fonts) expect(data.byteLength).toBeGreaterThan(8000);
  });
});
