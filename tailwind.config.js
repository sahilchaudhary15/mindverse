/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        space: {
          950: '#05050f',
          900: '#0a0a1a',
          800: '#10102a',
          700: '#181838',
        },
        brand: {
          purple: '#8b5cf6',
          violet: '#7c3aed',
          blue: '#38bdf8',
          electric: '#3b82f6',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 24px rgba(139, 92, 246, 0.35)',
        'glow-blue': '0 0 24px rgba(56, 189, 248, 0.3)',
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(135deg, #8b5cf6 0%, #3b82f6 55%, #38bdf8 100%)',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: 0, transform: 'translateY(8px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
      },
      animation: { 'fade-up': 'fadeUp 0.35s ease-out both' },
    },
  },
  plugins: [],
};
