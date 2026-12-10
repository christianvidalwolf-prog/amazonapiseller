import type { Config } from "tailwindcss";
import colors from "tailwindcss/colors";

/**
 * Light, neutral theme. Pages were written for a dark UI with hardcoded `slate-*`
 * classes, so the slate scale is inverted here (950 = page background, 50 = ink)
 * and the 200–400 accent shades are darkened to stay legible on white.
 */
const slate = {
  50: "#0a0a0a",
  100: "#171717",
  200: "#262626",
  300: "#404040",
  400: "#5f5f5f",
  500: "#737373",
  600: "#a3a3a3",
  700: "#d4d4d4",
  800: "#e7e7e7",
  900: "#ffffff",
  950: "#f6f6f6",
};

type Scale = Record<string, string>;
const darkenAccents = (scale: Scale): Scale => ({
  ...scale,
  200: scale[700],
  300: scale[600],
  400: scale[600],
  900: scale[100],
  950: scale[50],
});

const accents = [
  "emerald", "green", "amber", "yellow", "orange", "rose", "red", "sky", "blue",
  "cyan", "teal", "indigo", "violet", "purple", "fuchsia", "pink", "lime",
] as const;

const accentColors = Object.fromEntries(
  accents.map((name) => [name, darkenAccents(colors[name] as Scale)]),
);

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { slate, gray: slate, zinc: slate, neutral: slate, ...accentColors },
      fontFamily: {
        mono: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
