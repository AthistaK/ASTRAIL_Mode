/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: "#102B50",
        brand: "#3478F6",
        "ice-blue": "#EAF2FF",
        warning: "#F4A623",
        danger: "#E84C5B",
        success: "#22B879",
      },
      fontFamily: {
        sans: [
          "Plus Jakarta Sans",
          "Inter",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
      },
      boxShadow: {
        glass: "0 10px 35px -10px rgba(16, 43, 80, 0.10), 0 2px 8px -2px rgba(16, 43, 80, 0.04)",
        "glass-hover": "0 16px 42px -12px rgba(16, 43, 80, 0.15), 0 4px 12px -2px rgba(16, 43, 80, 0.06)",
      },
    },
  },
  plugins: [],
};
