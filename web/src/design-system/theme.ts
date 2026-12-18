/**
 * Northmark theme for Astryx components. Extends the neutral package theme and points every colour,
 * font and radius at the Northmark brand, so Astryx components and the app's own Tailwind classes
 * paint the same palette. Values mirror tokens.css: [light, dark].
 */
import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';

export const northmarkTheme = defineTheme({
  name: 'northmark',
  extends: neutralTheme,
  typography: {
    scale: { base: 14, ratio: 1.2 },
    body: { family: 'Inter Variable', fallbacks: '"IBM Plex Sans Arabic", ui-sans-serif, system-ui, sans-serif' },
    heading: { family: 'Manrope Variable', fallbacks: '"IBM Plex Sans Arabic", ui-sans-serif, system-ui, sans-serif', weight: 'semibold' },
  },
  radius: { base: 4, multiplier: 1.25 },
  tokens: {
    '--color-accent': ['#0f766e', '#0f766e'],
    '--color-on-accent': ['#ffffff', '#ffffff'],
    '--color-text-accent': ['#0f766e', '#2dd4bf'],
    '--color-icon-accent': ['#0d9488', '#2dd4bf'],
    '--color-accent-muted': ['#e6f6f4', '#0f2e36'],

    '--color-background-body': ['#f7f9fa', '#0b192c'],
    '--color-background-surface': ['#ffffff', '#112238'],
    '--color-background-card': ['#ffffff', '#112238'],
    '--color-background-muted': ['#f1f5f9', '#182c45'],
    '--color-text-primary': ['#1e293b', '#e2e8f0'],
    '--color-text-secondary': ['#64748b', '#94a3b8'],
    '--color-icon-primary': ['#1e293b', '#e2e8f0'],
    '--color-icon-secondary': ['#64748b', '#94a3b8'],
    '--color-border': ['#e2e8f0', '#233650'],
    '--color-border-emphasized': ['#cbd5e1', '#2f4766'],
    '--color-border-control': ['#8391a6', '#5a7090'],

    '--color-error': ['#dc2626', '#dc2626'],
    '--color-on-error': ['#ffffff', '#ffffff'],
    '--color-text-error': ['#b91c1c', '#fca5a5'],
    '--color-icon-error': ['#dc2626', '#f87171'],
    '--color-border-error': ['#dc2626', '#f87171'],
    '--color-error-muted': ['#fef2f2', '#3b1418'],
    '--color-on-error-muted': ['#b91c1c', '#fca5a5'],

    '--color-warning': ['#ea580c', '#fb923c'],
    '--color-text-warning': ['#c2410c', '#fdba74'],
    '--color-icon-warning': ['#ea580c', '#fb923c'],
    '--color-border-warning': ['#ea580c', '#fb923c'],
    '--color-warning-muted': ['#fff7ed', '#3a2210'],
    '--color-on-warning-muted': ['#c2410c', '#fdba74'],

    '--color-success': ['#16a34a', '#4ade80'],
    '--color-text-success': ['#15803d', '#86efac'],
    '--color-icon-success': ['#16a34a', '#4ade80'],
    '--color-border-success': ['#16a34a', '#4ade80'],
    '--color-success-muted': ['#f0fdf4', '#0f2e1d'],
    '--color-on-success-muted': ['#15803d', '#86efac'],

    '--color-info': ['#0ea5e9', '#38bdf8'],
    '--color-text-info': ['#0369a1', '#7dd3fc'],
    '--color-icon-info': ['#0ea5e9', '#38bdf8'],
    '--color-info-muted': ['#f0f9ff', '#0c2a3e'],
    '--color-on-info-muted': ['#0369a1', '#7dd3fc'],
  },
});
