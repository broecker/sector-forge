// The kinds of news: one icon each, used both on the map and in the log, so the log explains the map.
import type { EventKind } from './history.ts'

export type Group = 'war' | 'upheaval' | 'trouble' | 'finds' | 'diplomacy' | 'settling' | 'progress'
export const GROUPS: Record<Group, { label: string; kinds: EventKind[]; /** Stroked path in a 24 x 24 box. */ icon: string }> = {
  war: { label: 'War', kinds: ['war', 'battle'], icon: 'M5 5l14 14M19 5L5 19M3.5 14.5l6 6M20.5 14.5l-6 6' },
  upheaval: { label: 'Upheaval', kinds: ['revolt', 'secession', 'fall'], icon: 'M6 21V3M6 4h13l-4 5 4 5H6' },
  trouble: { label: 'Trouble', kinds: ['disaster'], icon: 'M14 2L6 13h6l-2 9 8-12h-6z' },
  finds: { label: 'Finds', kinds: ['discovery'], icon: 'M7 4h10l4 6-9 11L3 10zM3 10h18' },
  diplomacy: { label: 'Diplomacy', kinds: ['contact', 'alliance', 'treaty', 'diplomacy'], icon: 'M15 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0M21 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0' },
  settling: { label: 'Settling', kinds: ['founding', 'colony', 'growth'], icon: 'M3 12l9-8 9 8M6 10v10h12V10' },
  progress: { label: 'Technology', kinds: ['tech'], icon: 'M5 12l7-7 7 7M5 20l7-7 7 7' },
}
export const ALL = Object.keys(GROUPS) as Group[]
export const groupOf = (kind: EventKind): Group => ALL.find(g => GROUPS[g].kinds.includes(kind))!
export const svg = (g: Group) => `<svg class="ic ${g}" viewBox="0 0 24 24" aria-hidden="true"><path d="${GROUPS[g].icon}"/></svg>`
