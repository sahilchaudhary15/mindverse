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
        sans: ['Nunito', 'system-ui', 'sans-serif'],
        display: ['"Bricolage Grotesque"', 'Nunito', 'sans-serif'],
      },
      boxShadow: {
        // A flat, slightly raised "sticker" edge instead of a glow.
        glow: '0 3px 0 0 rgb(var(--brand-2) / 0.45)',
        'glow-blue': '0 3px 0 0 rgb(var(--brand-3) / 0.45)',
      },
      backgroundImage: {
        // One solid accent colour (no gradient). The name stays so every screen picks it up.
        'brand-gradient': 'linear-gradient(rgb(var(--brand-1)), rgb(var(--brand-1)))',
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
