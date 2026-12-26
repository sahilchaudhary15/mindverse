/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        space: {
          950: '#050608',
          900: '#0a0b0e',
          800: '#101216',
          700: '#181b20',
        },
        // Theme colours live in CSS variables (see index.css) so light and dark can differ.
        brand: {
          purple: 'rgb(var(--brand-1) / <alpha-value>)',
          violet: 'rgb(var(--brand-2) / <alpha-value>)',
          blue: 'rgb(var(--brand-3) / <alpha-value>)',
          electric: 'rgb(var(--brand-4) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 24px rgb(var(--brand-1) / 0.35)',
        'glow-blue': '0 0 24px rgb(var(--brand-3) / 0.3)',
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(135deg, rgb(var(--grad-1)) 0%, rgb(var(--grad-2)) 55%, rgb(var(--grad-3)) 100%)',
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
