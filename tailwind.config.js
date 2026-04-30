/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,jsx,ts,tsx}"
  ],
  theme: {
    extend: {
      fontFamily: {
        arcade: ['"Russo One"', '"Bebas Neue"', 'Impact', 'sans-serif'],
        display: ['"Russo One"', 'system-ui', 'sans-serif']
      },
      colors: {
        mk: {
          gold: '#FFD93D',
          silver: '#D9D9D9',
          bronze: '#CD7F32',
          sand: '#E0A85B',
          desert: '#A0522D',
          sunset: '#FF6B35',
          dark: '#3B1F1A'
        }
      },
      keyframes: {
        slideInRight: {
          '0%': { transform: 'translateX(60px)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' }
        },
        pulseGold: {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(255,217,61,0.7)' },
          '50%': { boxShadow: '0 0 0 8px rgba(255,217,61,0)' }
        }
      },
      animation: {
        'slide-in-right': 'slideInRight 0.5s cubic-bezier(0.22, 1, 0.36, 1) both',
        'pulse-gold': 'pulseGold 2s ease-in-out infinite'
      }
    }
  },
  plugins: []
}
