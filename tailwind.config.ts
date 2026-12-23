import type { Config } from "tailwindcss";

// Every colour comes from the variables in src/app/tokens.css
const token = (name: string) => `hsl(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: "class",
  content: [
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        border: token("border"),
        input: token("input"),
        ring: token("ring"),
        background: token("background"),
        foreground: token("foreground"),
        sidebar: token("sidebar"),
        primary: { DEFAULT: token("primary"), hover: token("primary-hover"), foreground: token("primary-foreground") },
        secondary: { DEFAULT: token("secondary"), foreground: token("secondary-foreground") },
        destructive: { DEFAULT: token("destructive"), foreground: token("destructive-foreground") },
        muted: { DEFAULT: token("muted"), foreground: token("muted-foreground") },
        accent: { DEFAULT: token("accent"), foreground: token("accent-foreground") },
        popover: { DEFAULT: token("popover"), foreground: token("popover-foreground") },
        card: { DEFAULT: token("card"), foreground: token("card-foreground") },
        // Readable text versions of the brand tones
        brand: token("brand-text"),
        info: token("info"),
        success: token("success"),
        bubble: { DEFAULT: token("bubble"), foreground: token("bubble-foreground") },
        overlay: token("overlay"),
        // Fixed palette (same in light and dark), used by the landing and auth pages
        indigo: {
          DEFAULT: token("indigo"),
          deep: token("indigo-deep"),
          raised: token("indigo-raised"),
          card: token("indigo-card"),
          line: token("indigo-line"),
        },
        apricot: { DEFAULT: token("apricot"), light: token("apricot-light") },
        salvia: token("salvia"),
        olive: { DEFAULT: token("olive"), light: token("olive-light") },
        paper: token("paper"),
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "system-ui", "sans-serif"],
      },
      fontSize: {
        xs: ["0.8125rem", { lineHeight: "1.125rem" }],
        sm: ["0.875rem", { lineHeight: "1.375rem" }],
        base: ["1rem", { lineHeight: "1.5rem" }],
        lg: ["1.125rem", { lineHeight: "1.625rem" }],
        xl: ["1.375rem", { lineHeight: "1.75rem", letterSpacing: "-0.01em" }],
        "2xl": ["1.75rem", { lineHeight: "2.125rem", letterSpacing: "-0.02em" }],
      },
      borderRadius: {
        xl: "var(--radius)",
        lg: "calc(var(--radius) - 4px)",
        md: "calc(var(--radius) - 6px)",
        sm: "calc(var(--radius) - 10px)",
      },
      boxShadow: {
        float: "var(--shadow-float)",
      },
      spacing: {
        safe: "env(safe-area-inset-bottom, 0px)",
        tabbar: "calc(3.75rem + env(safe-area-inset-bottom, 0px))",
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.2, 0.7, 0.2, 1)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
export default config;
