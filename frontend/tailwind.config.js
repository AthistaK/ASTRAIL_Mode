/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        "royal-violet": "#7053D6",
        "deep-violet": "#5740B5",
        "midnight-indigo": "#25234A",
        "soft-lavender": "#F4F1FC",
        "light-indigo": "#EAE8FA",
        "fog-border": "#E8E4F3",
        "ink-dark": "#29283A",
        "ink-muted": "#77758A",
        warning: "#C97D12",
        danger: "#D94452",
        success: "#169A6F",
      },
      fontFamily: {
        sans: [
          "Plus Jakarta Sans",
          "Inter",
          "Noto Sans Tamil",
          "Noto Sans Devanagari",
          "Noto Sans Telugu",
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
      },
      boxShadow: {
        glass: "0 8px 28px -10px rgba(37, 35, 74, 0.10), 0 1px 3px rgba(37, 35, 74, 0.04)",
        "glass-hover": "0 14px 36px -12px rgba(87, 64, 181, 0.16), 0 2px 6px rgba(37, 35, 74, 0.05)",
        violet: "0 6px 18px -6px rgba(112, 83, 214, 0.42)",
      },
    },
  },
  plugins: [],
};
