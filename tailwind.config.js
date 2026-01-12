/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'instagram-pink': '#E4405F',
        'instagram-purple': '#833AB4',
      },
    },
  },
  plugins: [],
}

