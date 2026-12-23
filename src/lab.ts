// Plays many histories and adds up what matters for balance. Used by the page's Rules tab and by `node src/lab-cli.ts`.
import { Sector, newConfig, type Density, type Layout, type Size } from './core.ts'
import { Board, begin, bandsOf, living, step, type HState } from './history.ts'
import { FORMS, type Ending, type Tweaks } from './rules.ts'

export const LAB_YEARS = 200
const MARKS = [50, 100, 150, 200]

export interface Result {
  n: number
  contact: number | null
  firstWar: number | null
  settled: number[] // share of worlds, at each of MARKS
  largest: number[] // share of settled worlds held by the biggest power
  powers: number[]
  wars: number; warYears: number; battles: number; captured: number
  borderlands: number[]; bands: number[]; raids: number
  /** Migrations, and population codes lost to war damage, per history. Worlds above and below their starting limit in year 150. */
  migrations: number; warLosses: number; drawn: number; scarred: number
  fallen: number; secessions: number; breakaways: number
  tech: number // best at year 100
  /** By form of government: worlds held in year 150 against an equal share among the founding powers. 1 is fair. */
  forms: Record<number, { seats: number; fortune: number }>
  first: number // how often the founder that was ahead in year 50 is still ahead in year 150
}

/** What the lab plays on: the same for every history in it. */
export interface Setup { density: Density; size: Size; powers: number; layout?: Layout; endgame?: Ending[] }

/** One history, reduced to numbers. Map and history both follow from i, so two rule sets can be compared on the same maps. */
function play(i: number, { density, size, powers, layout, endgame }: Setup, tweaks: Tweaks) {
  const b = new Board(Sector.generate(newConfig(`lab ${i}`, density, size, layout)), { powers, run: 1, tweaks, ...(endgame?.length ? { endgame } : {}) })
  let s = begin(b)
  const at: HState[] = []
  while (s.year < LAB_YEARS) { s = step(b, s); if (MARKS.includes(s.year)) at.push(s) }
  return { b, s, at }
}
const median = (a: number[]) => a.length ? a.sort((x, y) => x - y)[Math.floor(a.length / 2)] : null

export class Lab {
  private runs: ReturnType<typeof play>[] = []
  private setup: Setup
  private tweaks: Tweaks
  constructor(setup: Setup, tweaks: Tweaks) { this.setup = setup; this.tweaks = tweaks }
  get done() { return this.runs.length }
  next() { this.runs.push(play(this.runs.length, this.setup, this.tweaks)) }

  result(): Result {
    const { runs } = this, n = runs.length, mean = (f: (r: typeof runs[0]) => number) => runs.reduce((t, r) => t + f(r), 0) / n
    const settled = (s: HState) => Object.values(s.worlds).filter(h => h.pop).length
    const biggest = (s: HState) => Math.max(0, ...living(s).map(p => p.worlds))
    const count = (kind: string, words = '') => mean(r => r.s.events.filter(e => e.kind === kind && e.title.includes(words)).length)
    const forms = Object.fromEntries(Object.keys(FORMS).map(g => [g, { seats: 0, fortune: 0 }])) as Result['forms']
    let ahead = 0, kept = 0
    for (const { at } of runs) {
      const founders = at[2].powers.filter(p => p.founded === 0), size = (s: HState, id: number) => s.powers[id].ended === null ? s.powers[id].worlds : 0
      const all = founders.reduce((t, p) => t + size(at[2], p.id), 0), best = founders.reduce((a, p) => size(at[2], p.id) > size(at[2], a.id) ? p : a)
      for (const p of founders) { const f = forms[p.gov]; f.seats++; f.fortune += all ? size(at[2], p.id) * founders.length / all : 1 }
      ahead++
      if (founders.reduce((a, p) => size(at[0], p.id) > size(at[0], a.id) ? p : a).id === best.id) kept++
    }
    for (const f of Object.values(forms)) if (f.seats) f.fortune /= f.seats
    return {
      n, contact: median(runs.flatMap(r => r.s.events.find(e => e.kind === 'contact' && e.powers.length > 1)?.year ?? [])), firstWar: median(runs.flatMap(r => r.s.wars[0]?.started ?? [])),
      settled: MARKS.map((_, i) => mean(r => settled(r.at[i]) / r.b.base.size)), largest: MARKS.map((_, i) => mean(r => biggest(r.at[i]) / settled(r.at[i]))), powers: MARKS.map((_, i) => mean(r => living(r.at[i]).length)),
      wars: mean(r => r.s.wars.length), warYears: mean(r => r.s.wars.reduce((t, w) => t + ((w.ended ?? LAB_YEARS) - w.started), 0)) / Math.max(0.01, mean(r => r.s.wars.length)),
      battles: count('battle'), captured: runs.reduce((t, r) => t + r.s.events.filter(e => e.battle?.result === 'captured').length, 0) / Math.max(1, runs.reduce((t, r) => t + r.s.events.filter(e => e.battle).length, 0)),
      borderlands: MARKS.map((_, i) => mean(r => Object.values(r.at[i].worlds).filter(h => h.border !== undefined).length)), bands: MARKS.map((_, i) => mean(r => bandsOf(r.at[i]).length)),
      migrations: mean(r => r.s.events.filter(e => e.title.startsWith('Workers flock')).length), warLosses: mean(r => r.s.events.reduce((t, e) => t + (e.battle?.ruin ?? 0), 0)),
      drawn: mean(r => Object.values(r.at[2].worlds).filter(h => h.pop && (h.shift ?? 0) > 0).length), scarred: mean(r => Object.values(r.at[2].worlds).filter(h => h.pop && (h.shift ?? 0) < 0).length),
      raids: count('disaster', ' raid '), fallen: count('fall'), secessions: count('secession', 'declares'), breakaways: count('revolt', 'breaks away'), tech: mean(r => Math.max(...living(r.at[1]).map(p => p.tech))), forms, first: kept / ahead,
    }
  }
}
