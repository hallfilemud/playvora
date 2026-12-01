// Playvora — Sonic Orbit design system (from the brief)

export const base = {
  obsidian: '#0B0C12', // app background
  carbon: '#16151F', // panels
  raised: '#1E1C2A', // rows, inputs inside panels
  moonlight: '#F7F5FF', // primary text
  mist: 'rgba(247,245,255,0.64)', // secondary text
  faint: 'rgba(247,245,255,0.38)', // tertiary text, idle marks
  line: 'rgba(247,245,255,0.08)',
  danger: '#FF8A9B',
} as const;

export type MoodKey = 'midnight' | 'aurora' | 'lagoon' | 'ember';

export type Mood = {
  key: MoodKey;
  name: string;
  description: string;
  accent: string; // Electric Lavender in the default mood
  deep: string; // Deep Violet in the default mood
  soft: string; // accent at low opacity, for active rows
  disc: string; // the studio orbit disc
  art: string; // artwork fallback tint
};

export const moods: Record<MoodKey, Mood> = {
  midnight: {
    key: 'midnight',
    name: 'Midnight',
    description: 'Electric lavender on obsidian',
    accent: '#B69AF9',
    deep: '#7254FF',
    soft: 'rgba(182,154,249,0.14)',
    disc: '#1F1A33',
    art: '#4E3472',
  },
  aurora: {
    key: 'aurora',
    name: 'Aurora',
    description: 'Aurora pink, warm and late',
    accent: '#F08DBB',
    deep: '#C2448A',
    soft: 'rgba(240,141,187,0.14)',
    disc: '#2A1824',
    art: '#6A3150',
  },
  lagoon: {
    key: 'lagoon',
    name: 'Lagoon',
    description: 'Cool cyan for deep focus',
    accent: '#7FD8E0',
    deep: '#2A93A6',
    soft: 'rgba(127,216,224,0.13)',
    disc: '#132429',
    art: '#21535C',
  },
  ember: {
    key: 'ember',
    name: 'Ember',
    description: 'Low amber for winding down',
    accent: '#F6B26B',
    deep: '#D9772B',
    soft: 'rgba(246,178,107,0.13)',
    disc: '#281D14',
    art: '#5E4129',
  },
};

export const font = {
  heading: 'SpaceGrotesk_700Bold',
  headingMedium: 'SpaceGrotesk_500Medium',
  ui: 'Inter_400Regular',
  uiMedium: 'Inter_500Medium',
  uiSemi: 'Inter_600SemiBold',
  mono: 'JetBrainsMono_400Regular',
  monoMedium: 'JetBrainsMono_500Medium',
} as const;

export const radius = { sm: 12, md: 14, lg: 16, pill: 999 } as const;
export const gutter = 20;

/** Session tile colours, taken from the concept's queue swatches */
export const swatches = ['#4E3472', '#235663', '#6A3F58', '#33445F', '#5E4630'];

export function formatTime(total: number) {
  if (!isFinite(total) || total < 0) return '0:00';
  const s = Math.floor(total % 60);
  const m = Math.floor((total / 60) % 60);
  const h = Math.floor(total / 3600);
  const ss = s.toString().padStart(2, '0');
  return h ? `${h}:${m.toString().padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export function formatDurationLong(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (h) return m ? `${h} h ${m} min` : `${h} h`;
  return `${m} min`;
}
