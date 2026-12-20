import type { ChildProfile, ChildThemeId } from '../types';

export interface ThemeFlavor {
  worldLine: string;
  tokenName: string;
  tokenPlural: string;
  dotColor: string;
  dotBorder: string;
  groupRing: string;
  missionLead: string;
  celebrationLine: string;
}

const FLAVOR_MAP: Record<ChildThemeId, ThemeFlavor> = {
  sparky_gold: {
    worldLine: 'Robot Lab Adventure',
    tokenName: 'power tile',
    tokenPlural: 'power tiles',
    dotColor: '#f59e0b',
    dotBorder: '#92400e',
    groupRing: 'border-amber-300 bg-amber-50/70',
    missionLead: 'Fresh picks from the Robot Lab',
    celebrationLine: 'All gears spinning nicely!',
  },
  space: {
    worldLine: 'Space Explorer Mission',
    tokenName: 'star pod',
    tokenPlural: 'star pods',
    dotColor: '#3b82f6',
    dotBorder: '#1e3a8a',
    groupRing: 'border-indigo-300 bg-indigo-50/70',
    missionLead: 'Flight plan ready for launch',
    celebrationLine: 'Mission orbit looking stellar!',
  },
  dinosaurs: {
    worldLine: 'Dino Expedition Trail',
    tokenName: 'fossil egg',
    tokenPlural: 'fossil eggs',
    dotColor: '#10b981',
    dotBorder: '#065f46',
    groupRing: 'border-emerald-300 bg-emerald-50/70',
    missionLead: 'Fresh stops on the Dino Trail',
    celebrationLine: 'Roaring good thinking today!',
  },
  sports: {
    worldLine: 'Sports Captain Practice',
    tokenName: 'match ball',
    tokenPlural: 'match balls',
    dotColor: '#f97316',
    dotBorder: '#9a3412',
    groupRing: 'border-orange-300 bg-orange-50/70',
    missionLead: 'Today’s warm-up drills',
    celebrationLine: 'Winning teamwork on the board!',
  },
  nature: {
    worldLine: 'Nature Ranger Fieldbook',
    tokenName: 'acorn seed',
    tokenPlural: 'acorn seeds',
    dotColor: '#14b8a6',
    dotBorder: '#115e59',
    groupRing: 'border-teal-300 bg-teal-50/70',
    missionLead: 'Stops along the forest trail',
    celebrationLine: 'Growing strong every day!',
  },
  art: {
    worldLine: 'Art & Music Studio',
    tokenName: 'paint dot',
    tokenPlural: 'paint dots',
    dotColor: '#8b5cf6',
    dotBorder: '#4c1d95',
    groupRing: 'border-violet-300 bg-violet-50/70',
    missionLead: 'Creative studio picks for today',
    celebrationLine: 'A bright masterpiece in progress!',
  },
};

export function getThemeFlavor(profile?: ChildProfile): ThemeFlavor {
  const id = profile?.themeId ?? 'sparky_gold';
  return FLAVOR_MAP[id] ?? FLAVOR_MAP.sparky_gold;
}

/**
 * Extracts a short, friendly interest note from the parent's likes string
 * without modifying any math/science/reading answers or curriculum goals.
 */
export function getFirstInterestLabel(profile?: ChildProfile): string {
  const raw = (profile?.likes ?? '').trim();
  if (!raw) return '';
  const first = raw.split(/[,;/\n]+/)[0]?.trim() ?? '';
  if (first.length < 2 || first.length > 26) return '';
  return first;
}

export function renderThemeTokenSymbol(themeId: ChildThemeId = 'sparky_gold'): string {
  switch (themeId) {
    case 'space':
      return '★';
    case 'dinosaurs':
      return '◆';
    case 'sports':
      return '●';
    case 'nature':
      return '●';
    case 'art':
      return '✦';
    default:
      return '■';
  }
}
