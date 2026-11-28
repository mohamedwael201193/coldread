/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#F6F5F3',
        ink: '#18181B',
        accent: '#0B6B4B',
      },
      fontFamily: {
        display: ['"Funnel Display"', '"Funnel Sans"', 'system-ui', 'sans-serif'],
        sans: ['"Funnel Sans"', 'system-ui', 'sans-serif'],
        serif: ['"Instrument Serif"', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};
