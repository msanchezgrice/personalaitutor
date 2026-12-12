/**
 * Build-time Tailwind (v3, same major as the Play CDN it replaces).
 * Content covers the React app, the legacy HTML templates rendered by
 * GeminiStaticPage, and gemini-runtime.js, which writes class names into
 * the dashboard at runtime.
 */
/** @type {import('tailwindcss').Config} */
// Existing module and runtime utilities use several historical names.
// They now share one scale, with a legible midtone on white.
const brand = {
  50: "#eff3ff", 100: "#dce5ff", 200: "#b9c8ff", 300: "#8ea4ff",
  400: "#4768ff", 500: "#2245e8", 600: "#203bc5", 700: "#1932aa",
  800: "#172980", 900: "#13205d", 950: "#13172b",
};

module.exports = {
  content: [
    "./app/**/*.{ts,tsx,js,jsx,mdx}",
    "./components/**/*.{ts,tsx,js,jsx}",
    "./lib/**/*.{ts,tsx,js}",
    "./public/gemini-runtime.js",
    "../../mockups/high_fidelity/**/*.html",
    "../../packages/*/src/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: { emerald: brand, green: brand, teal: brand, cyan: brand, cobalt: brand },
      fontFamily: { display: ["var(--heading)"], sans: ["var(--reading)"] },
    },
  },
  plugins: [],
};
