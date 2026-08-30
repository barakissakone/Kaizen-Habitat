import type { Config } from "tailwindcss";

/**
 * Design system Kaizen Habitat — dérivé de la maquette validée avec le client.
 * Palette : encre navy (surfaces sombres/structurelles), marron #9e5613
 * (accents/CTA), or #f6bf01 (survol/focus), gris clair #f7f7f7 (fonds) —
 * couleurs officielles de l'app K-Hopes Immobilier (css/styles.css).
 * Voir docs/design-system.md.
 */
const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          900: "#131F2B",
          800: "#1F3347",
          700: "#2A4258",
        },
        brass: {
          300: "#C4722A",
          500: "#9E5613",
          600: "#7D4510",
        },
        gold: {
          500: "#F6BF01",
        },
        stone: {
          50: "#F7F7F7",
          100: "#EDEDED",
          200: "#DDDDDD",
          300: "#BBBBBB",
        },
        sage: {
          200: "#CBD3BE",
          500: "#748266",
          600: "#556248",
        },
        brick: {
          200: "#E4C4B9",
          500: "#A9503F",
          600: "#7E3A2F",
        },
        paper: "#FFFFFF",
      },
      fontFamily: {
        serif: ["var(--font-fraunces)", "serif"],
        sans: ["var(--font-inter)", "sans-serif"],
        mono: ["var(--font-plex-mono)", "monospace"],
      },
      borderRadius: {
        xl: "14px",
        "2xl": "18px",
      },
    },
  },
  plugins: [],
};

export default config;
