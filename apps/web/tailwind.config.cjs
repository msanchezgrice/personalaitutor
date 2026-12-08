/**
 * Build-time Tailwind (v3, same major as the Play CDN it replaces).
 * Content covers the React app, the legacy HTML templates rendered by
 * GeminiStaticPage, and gemini-runtime.js, which writes class names into
 * the dashboard at runtime.
 */
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{ts,tsx,js,jsx,mdx}",
    "./components/**/*.{ts,tsx,js,jsx}",
    "./lib/**/*.{ts,tsx,js}",
    "./public/gemini-runtime.js",
    "../../mockups/high_fidelity/**/*.html",
    "../../packages/*/src/**/*.{ts,tsx}",
  ],
  theme: { extend: {} },
  plugins: [],
};
