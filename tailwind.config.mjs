/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  theme: {
    extend: {
      colors: {
        midnight: {
          DEFAULT: '#000000',
          50: '#1a1a1a',
          100: '#141414',
          200: '#111111',
          300: '#0f0f0f',
          800: '#0a0a0a',
          900: '#050505',
        },
        surface: {
          0: '#000000',
          1: '#050505',
          2: '#0a0a0a',
          3: '#0f0f0f',
          4: '#111111',
          5: '#141414',
          6: '#1a1a1a',
          7: '#242424',
          8: '#2e2e2e',
          9: '#3d3d3d',
        },
        cream: {
          DEFAULT: '#F4EADE',
          100: '#EADFCF',
          200: '#DBCDB6',
          300: '#C4BBB0',
          600: '#9A8D76',
          700: '#776B57',
        },
        navy: {
          DEFAULT: '#001F3F',
          // hour: '#7E9CB8' — RETIRED 2026-07-28. The blue followed gold out.
          // Hierarchy is brightness in the cream family now; active = lit
          // ivory, hover = cream ring. Do not reintroduce a hue accent.
          deep: '#00121F',
        },
        charcoal: {
          DEFAULT: '#1A1A1A',
          600: '#242424',
          700: '#3D3D3D',
          900: '#0a0a0a',
        },
        /* Muted text, WCAG AA: above 4.5:1 on every surface. Use for prose and functional text. Never opacity below 60 on prose. */
        mute: '#8F877D',
        /* Secondary accent — warm stone. Use for secondary actions,
           hover states, and subtle highlights. */
        stone: {
          DEFAULT: '#C4BBB0',
          light: '#C4BBB0',
          dark: '#7A7366',
        },
      },
      fontFamily: {
        serif: ['EB Garamond', 'Georgia', 'serif'],
        sans: ['IBM Plex Sans', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      fontSize: {
        'sm': ['0.9375rem', { lineHeight: '1.5' }],
        /* 8pt-grid aligned type scale on 18px base */
        'display': ['4rem', { lineHeight: '1.05', letterSpacing: '-0.03em' }],     /* 72px */
        'headline': ['3.111rem', { lineHeight: '1.1', letterSpacing: '-0.025em' }], /* 56px */
        'title': ['2.667rem', { lineHeight: '1.15', letterSpacing: '-0.02em' }],    /* 48px */
        'subhead': ['0.778rem', { lineHeight: '1.5', letterSpacing: '0.1em' }],     /* 14px */
        /* Captions that were arbitrary 10px. 0.6875rem is 11px at a 16px root. */
        'micro': ['0.6875rem', { lineHeight: '1.4' }],
      },
      spacing: {
        /* 8pt grid — multiples of 8px expressed in rem at 18px base */
        '1': '0.444rem',   /* 8px */
        '2': '0.889rem',   /* 16px */
        '3': '1.333rem',   /* 24px */
        '4': '1.778rem',   /* 32px */
        '5': '2.222rem',   /* 40px */
        '6': '2.667rem',   /* 48px */
        '8': '3.556rem',   /* 64px */
        '10': '4.444rem',  /* 80px */
        '12': '5.333rem',  /* 96px */
        '16': '7.111rem',  /* 128px */
        '20': '8.889rem',  /* 160px */
        '24': '10.667rem', /* 192px */
      },
      animation: {
        'fade-in': 'fadeIn 0.8s cubic-bezier(0.4, 0, 0.2, 1) forwards',
        'slide-up': 'slideUp 0.8s cubic-bezier(0.4, 0, 0.2, 1) forwards',
        'scale-in': 'scaleIn 0.6s cubic-bezier(0.4, 0, 0.2, 1) forwards',
        'glass-shimmer': 'glassShimmer 3s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(24px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        glassShimmer: {
          '0%, 100%': { opacity: '0.4' },
          '50%': { opacity: '0.8' },
        },
      },
      transitionTimingFunction: {
        'smooth': 'cubic-bezier(0.4, 0, 0.2, 1)',
      },
      borderRadius: {
        'card': '0.75rem', /* 12px — modern card radius */
      },
    },
  },
  plugins: [],
}
