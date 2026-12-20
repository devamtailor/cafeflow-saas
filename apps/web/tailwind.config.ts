import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#F8F7F4",
        surface: "#FFFFFF",
        subtle: "#F1EFEA",
        border: "#E4E0D8",
        ink: {
          DEFAULT: "#1C1917",
          muted: "#57534E",
        },
        espresso: {
          DEFAULT: "#3B2314",
          hover: "#4E2F1B",
        },
        crema: {
          DEFAULT: "#B45309",
          soft: "#FEF3C7",
        },
        kds: {
          canvas: "#0E0F12",
          surface: "#181A20",
          border: "#2B2E38",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
