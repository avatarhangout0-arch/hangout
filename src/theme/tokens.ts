/**
 * Design tokens for Hangout.
 *
 * The look is deliberately "late-night lounge": deep indigo, soft neon accents,
 * glassy cards. Nothing here implies a photo-first product.
 */

export const colors = {
  bg: '#0B0714',
  bgElevated: '#140E22',
  surface: '#1A1330',
  surfaceAlt: '#221A3C',
  border: '#2F2450',
  borderSoft: '#251C42',
  text: '#F4F1FF',
  textMuted: '#A79FC4',
  textFaint: '#6E6492',
  primary: '#7C5CFF',
  primarySoft: '#2A2060',
  accent: '#FF5C9D',
  mint: '#43E0B5',
  gold: '#FFC24B',
  danger: '#FF6B6B',
  overlay: 'rgba(11, 7, 20, 0.72)',
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 30,
  pill: 999,
} as const;

export const typography = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '800' },
  h1: { fontSize: 26, lineHeight: 32, fontWeight: '800' },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  h3: { fontSize: 16, lineHeight: 22, fontWeight: '700' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  tiny: { fontSize: 11, lineHeight: 15, fontWeight: '700' },
} as const;
