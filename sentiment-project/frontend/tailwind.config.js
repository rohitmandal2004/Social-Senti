/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Helvetica Neue"', "sans-serif"],
        serif: ['"Instrument Serif"', "Georgia", "serif"],
        mono: ['"JetBrains Mono"', "Consolas", "monospace"],
      },
      colors: {
        palette: {
          red: "#E00000",
          peach: "#FFA97B",
          cream: "#FFECCB",
          lime: "#9FED72",
          ink: "#26150E",
          umber: "#6E4B3A",
        },
      },
    },
  },
  plugins: [],
};
