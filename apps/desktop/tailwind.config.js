/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        background: '#0d1117',
        surface: '#161b22',
        surfaceBorder: '#30363d',
        accent: '#58a6ff',
        accentGlow: 'rgba(88, 166, 255, 0.15)',
        recovery: '#f0883e',
        recoveryBg: 'rgba(240, 136, 62, 0.12)',
        success: '#3fb950',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};
