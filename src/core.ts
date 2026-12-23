// Sector generator core. No UI, no I/O, no hidden state: the same seed always gives the same sector.
import * as T from './tables.ts'
import type { Starport } from './tables.ts'

// ---------- dice ----------

/** A seeded dice roller. Each world and each purpose gets its own, so nothing depends on generation order. */
export class Dice {
  private a: number
  constructor(key: string) {
    let h = 1779033703 ^ key.length
    for (let i = 0; i < key.length; i++) {
      h = Math.imul(h ^ key.charCodeAt(i), 3432918353)
      h = (h << 13) | (h >>> 19)
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    this.a = (h ^ (h >>> 16)) >>> 0
  }
  /** 0 <= x < 1 (mulberry32) */
  next(): number {
    this.a = (this.a + 0x6d2b79f5) >>> 0
    let t = this.a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  d6(n = 1): number {
    let sum = 0
    for (let i = 0; i < n; i++) sum += 1 + Math.floor(this.next() * 6)
    return sum
  }
  pick<V>(list: readonly V[]): V { return list[Math.floor(this.next() * list.length)] }
}

export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

// ---------- hexes ----------

/** A subsector is 8 hexes wide and 10 high. The map is a block of them, from one subsector to a full sector of 4 x 4. */
export const SUB_W = 8, SUB_H = 10
export const SIZES = ['1x1', '2x1', '2x2', '3x2', '3x3', '4x4'] as const
export type Size = typeof SIZES[number]
/** Columns and rows of subsectors, and the map's width and height in hexes. */
export interface Shape { cols: number; rows: number; w: number; h: number }
export function shapeOf(size: Size): Shape {
  const [cols, rows] = size.split('x').map(Number)
  return { cols, rows, w: cols * SUB_W, h: rows * SUB_H }
}
/** What the SRD calls a map of this size. */
export const areaName = (size: Size) => ({ '1x1': 'subsector', '2x2': 'quadrant', '4x4': 'sector' } as Record<string, string>)[size] ?? 'reach'
/** How many powers can start on a map: two more than it has subsectors, and never more than six. */
export const maxPowers = (size: Size) => Math.min(6, shapeOf(size).cols * shapeOf(size).rows + 2)

/** q is the column and r the row, counted from 0, rows downwards. Odd q (even-numbered map columns) sit half a hex lower. */
export interface Hex { q: number; r: number }
export type WorldId = string // "q,r"

export const hexId = (h: Hex): WorldId => `${h.q},${h.r}`
export const onMap = (h: Hex, m: Shape) => h.q >= 0 && h.q < m.w && h.r >= 0 && h.r < m.h
/** The four-digit map label: column then row, counted from 01. */
export const hexLabel = (h: Hex): string => [h.q, h.r].map(n => String(n + 1).padStart(2, '0')).join('')

export function distance(a: Hex, b: Hex): number {
  const za = a.r - (a.q - (a.q & 1)) / 2, zb = b.r - (b.q - (b.q & 1)) / 2
  const dx = a.q - b.q, dz = za - zb
  return Math.max(Math.abs(dx), Math.abs(dz), Math.abs(dx + dz))
}

/** Hexes on the map within `range` parsecs, the centre included. */
export function hexesWithin(c: Hex, range: number, m: Shape): Hex[] {
  const out: Hex[] = []
  for (let q = c.q - range; q <= c.q + range; q++)
    for (let r = c.r - range - 1; r <= c.r + range + 1; r++)
      if (onMap({ q, r }, m) && distance(c, { q, r }) <= range) out.push({ q, r })
  return out
}

// ---------- worlds ----------

export interface Uwp {
  starport: Starport
  size: number; atmosphere: number; hydro: number
  population: number; government: number; law: number; tech: number
}
export type Zone = '' | 'A' | 'R'
export interface World extends Uwp {
  id: WorldId; q: number; r: number; hex: string
  name: string
  uwp: string
  popModifier: number; belts: number; gasGiants: number
  naval: boolean; scout: boolean; pirate: boolean
  base: string
  trade: string[]
  zone: Zone
  /** Why the SRD says to consider this world for Amber. Filled in whether or not a zone was set. */
  hazards: string[]
  allegiance: string
  /** The people who were here first, if this is their home. Only a history has them. */
  natives?: string
  /** Closed to traffic: no trade or mail goes to or through it. On a book map every Red Zone is; in a history only quarantine, borderlands and pirate worlds. */
  closed?: boolean
}

/** Pseudo-hexadecimal: 0-9, then letters without I and O. */
const DIGITS = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export const digit = (n: number) => DIGITS[n]
export const formatUwp = (u: Uwp) =>
  u.starport + [u.size, u.atmosphere, u.hydro, u.population, u.government, u.law].map(digit).join('') + '-' + digit(u.tech)

/** Starport class for a 2D6-7+Population total. */
export const starportClass = (n: number) => 'XEEDDCCBBA'[clamp(n, 2, 11) - 2] as Starport

export function rollUwp(d: Dice): Uwp {
  const size = d.d6(2) - 2
  const atmosphere = size === 0 ? 0 : clamp(d.d6(2) - 7 + size, 0, 15)

  let hydro = 0
  if (size > 1) {
    const dm = atmosphere <= 1 || (atmosphere >= 10 && atmosphere <= 12) ? -4 : atmosphere === 14 ? -2 : 0
    hydro = clamp(d.d6(2) - 7 + size + dm, 0, 10)
  }

  let popDm = 0
  if (size <= 2) popDm -= 1
  if (atmosphere >= 10) popDm -= 2
  if (atmosphere === 6) popDm += 3
  if (atmosphere === 5 || atmosphere === 8) popDm += 1
  if (hydro === 0 && atmosphere < 3) popDm -= 2
  const population = clamp(d.d6(2) - 2 + popDm, 0, 10)

  const starport = starportClass(d.d6(2) - 7 + population)

  const government = population === 0 ? 0 : clamp(d.d6(2) - 7 + population, 0, 15)
  const law = government === 0 ? 0 : Math.max(0, d.d6(2) - 7 + government)

  const tech = population === 0 ? 0 : techLevel({ starport, size, atmosphere, hydro, population, government }, d.d6())
  return { starport, size, atmosphere, hydro, population, government, law, tech }
}

/** Tech level of an inhabited world for a given 1D6 roll. */
export function techLevel(u: Omit<Uwp, 'law' | 'tech'>, roll: number): number {
  const tech = roll + T.TL_STARPORT[u.starport] + T.TL_SIZE[u.size] + T.TL_ATMOSPHERE[u.atmosphere]
    + T.TL_HYDRO[u.hydro] + T.TL_POPULATION[u.population] + T.TL_GOVERNMENT[u.government]
  return Math.max(0, tech, minimumTech(u.atmosphere, u.hydro, u.population))
}

export function minimumTech(atmosphere: number, hydro: number, population: number): number {
  let min = 0
  if ((hydro === 0 || hydro === 10) && population >= 6) min = 4
  if ([4, 7, 9].includes(atmosphere)) min = 5
  if (atmosphere <= 3 || (atmosphere >= 10 && atmosphere <= 12)) min = 7
  if ((atmosphere === 13 || atmosphere === 14) && hydro === 10) min = 7
  return min
}

export function amberReasons(u: Uwp): string[] {
  const out: string[] = []
  if (u.atmosphere >= 10) out.push(`${T.ATMOSPHERES[u.atmosphere].toLowerCase()} atmosphere`)
  if (u.population === 0) return out // nobody there to govern or make laws
  if ([0, 7, 10].includes(u.government)) out.push(u.government === 0 ? 'no government' : T.GOVERNMENTS[u.government].toLowerCase())
  if (u.law === 0) out.push('no law')
  if (u.law >= 9) out.push('harsh law')
  return out
}

export const baseCode = (naval: boolean, scout: boolean, pirate: boolean) =>
  naval ? (scout ? 'A' : 'N') : pirate ? (scout ? 'G' : 'P') : scout ? 'S' : ''
export const tradeCodes = (u: Uwp) => T.TRADE_CODES.filter(t => t.test(u)).map(t => t.code)

function makeWorld(seed: string, h: Hex, name: string, rules: Rules): World {
  const id = hexId(h), d = new Dice(`${seed}|world|${id}`)
  const u = rollUwp(d)

  const popModifier = u.population === 0 ? 0 : Math.max(1, d.d6(2) - 2)
  let belts = d.d6(2) >= 4 ? Math.max(1, d.d6() - 3) : 0
  if (u.size === 0) belts = Math.max(1, belts)
  const gasGiants = d.d6(2) >= 5 ? Math.max(1, d.d6() - 2) : 0

  const naval = (u.starport === 'A' || u.starport === 'B') && d.d6(2) >= 8
  const scoutDm = { A: -3, B: -2, C: -1, D: 0, E: -99, X: -99 }[u.starport]
  const scout = d.d6(2) + scoutDm >= 7
  const pirate = u.starport !== 'A' && !naval && d.d6(2) >= 12

  // The SRD leaves zones to the Referee. House rule: 2D6, +1 per reason after the first; 9+ Amber, 13+ Red.
  const hazards = amberReasons(u)
  let zone: Zone = ''
  if (hazards.length && rules.zones === 'all') zone = 'A'
  if (hazards.length && rules.zones === 'rolled') {
    const roll = new Dice(`${seed}|zone|${id}`).d6(2) + hazards.length - 1
    zone = roll >= 13 ? 'R' : roll >= 9 ? 'A' : ''
  }

  return {
    id, q: h.q, r: h.r, hex: hexLabel(h), name, uwp: formatUwp(u), ...u,
    popModifier, belts, gasGiants, naval, scout, pirate, base: baseCode(naval, scout, pirate),
    trade: tradeCodes(u),
    zone, hazards, allegiance: 'Na', ...(zone === 'R' ? { closed: true } : {}),
  }
}

// ---------- names ----------

const ONSET = ['b', 'br', 'c', 'ch', 'd', 'dr', 'f', 'g', 'gr', 'h', 'j', 'k', 'kh', 'l', 'm', 'n', 'p', 'r', 's', 'sh', 'st', 't', 'th', 'tr', 'v', 'w', 'y', 'z', '', '']
const VOWEL = ['a', 'a', 'a', 'e', 'e', 'i', 'i', 'o', 'o', 'u', 'ae', 'ai', 'ei', 'ia', 'ou']
const CODA = ['', '', '', '', 'l', 'n', 'n', 'r', 'r', 's', 'm', 'd', 'k', 'th', 'sk', 'nd', 'rn', 'x']
const ENDING = ['a', 'is', 'on', 'us', 'ar', 'en', 'os', 'ia', 'or', 'eth', 'um', 'ane', 'ell', 'ik']

export function rollName(d: Dice): string {
  let s = ''
  const syllables = d.d6() <= 4 ? 1 : 2
  for (let i = 0; i < syllables; i++) s += (i ? d.pick(ONSET) || 'l' : d.pick(ONSET)) + d.pick(VOWEL) + (i < syllables - 1 ? '' : d.pick(CODA))
  if (d.d6() <= 4 || s.length < 4) s += (/[aeiou]$/.test(s) ? d.pick(['l', 'n', 'r', 's', 'v', 'd']) : '') + d.pick(ENDING)
  return s[0].toUpperCase() + s.slice(1)
}

// ---------- the sector ----------

export type Density = 'rift' | 'sparse' | 'standard' | 'dense'
export const DENSITY_DM: Record<Density, number> = { rift: -2, sparse: -1, standard: 0, dense: 1 }

export interface Rules {
  /** 'rolled' is a house rule; 'all' marks every Amber candidate; 'none' leaves zones to you. */
  zones: 'rolled' | 'all' | 'none'
}

export interface Route {
  a: WorldId; b: WorldId
  parsecs: number
  /** Trade: how many world pairs trade along this leg. Communications: 1. */
  traffic: number
}

/** Everything needed to rebuild a sector. */
/** Where the stars fall: 'even' rolls each hex alone, as the book does; 'clustered' lets fractal noise gather them into clusters, chains and empty voids. */
export type Layout = 'even' | 'clustered'
export const LAYOUTS: Layout[] = ['even', 'clustered']
export interface SectorConfig { seed: string; size: Size; density: Density; rules: Rules; layout?: Layout }

export const newConfig = (seed: string, density: Density = 'standard', size: Size = '2x2', layout: Layout = 'even'): SectorConfig => ({ seed, size, density, rules: { zones: 'rolled' }, ...(layout === 'even' ? {} : { layout }) })

/** Smooth value noise summed over octaves (fractal Brownian motion), about -1 to 1. Seeded, and fixed to the hex, so every map size has the same noise in the same place. */
export function fbm(seed: string, octaves = 4): (x: number, y: number) => number {
  const lattice = new Map<string, number>()
  const at = (o: number, ix: number, iy: number) => {
    const key = `${o}|${ix},${iy}`
    let v = lattice.get(key)
    if (v === undefined) lattice.set(key, v = new Dice(`${seed}|noise|${key}`).next() * 2 - 1)
    return v
  }
  const smooth = (t: number) => t * t * (3 - 2 * t)
  const value = (o: number, x: number, y: number) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy)
    const top = at(o, ix, iy) + (at(o, ix + 1, iy) - at(o, ix, iy)) * fx, bottom = at(o, ix, iy + 1) + (at(o, ix + 1, iy + 1) - at(o, ix, iy + 1)) * fx
    return top + (bottom - top) * fy
  }
  return (x, y) => {
    let sum = 0, amp = 1, norm = 0, f = 1
    for (let o = 0; o < octaves; o++) { sum += amp * value(o, x * f + o * 17.3, y * f - o * 9.1); norm += amp; amp *= 0.5; f *= 2 }
    return sum / norm
  }
}
/** Clustered stars: the noise is about this many hexes from one cluster to the next. */
export const CLUSTER_SIZE = 7
/** How hard the noise pulls: 0 is even, higher empties the voids and fills the clusters. */
const CLUSTER_PULL = 2, NOISE_SPREAD = 0.42, CLUSTER_TOP = 0.95
const spread = (base: number, k: number, r: number) => Math.min(CLUSTER_TOP, base * k * r ** CLUSTER_PULL)
/** For each density, the factor that keeps the average chance at the book's once the busiest hexes are capped. */
const CLUSTER_K = Object.fromEntries((Object.keys(DENSITY_DM) as Density[]).map(d => {
  const base = (3 + DENSITY_DM[d]) / 6, mean = (k: number) => { let t = 0; for (let i = 0; i < 200; i++) t += spread(base, k, (i + 0.5) / 200); return t / 200 }
  let lo = 0, hi = 50
  for (let i = 0; i < 40; i++) { const k = (lo + hi) / 2; mean(k) < base ? lo = k : hi = k }
  return [d, lo]
})) as Record<Density, number>
/** Chance of a world in a hex: the book's 4+ on 1D6 with the density DM, spread by the noise when the stars are clustered. The average stays at the book's. */
export function starChance(density: Density, noise?: number): number {
  const base = (3 + DENSITY_DM[density]) / 6
  if (noise === undefined) return base
  return spread(base, CLUSTER_K[density], clamp(0.5 + noise / (2 * NOISE_SPREAD), 0, 1))
}

const COMMS_RANGE = 4, TRADE_RANGE = 4, TRADE_JUMP = 2

/** The playing field and its worlds. Nothing is mapped beyond the edge. */
export class Sector {
  readonly config: SectorConfig
  /** Size of the map. */
  readonly shape: Shape
  readonly name: string
  /** A to D, left to right, top to bottom. */
  readonly subsectors: string[]
  readonly worlds: World[]
  private byId: Map<WorldId, World>
  private open: (a: World, b: World) => boolean
  private link: (a: World, b: World) => boolean
  private tradeLegs?: Route[]
  private commsLegs?: Route[]

  private constructor(config: SectorConfig, name: string, subsectors: string[], worlds: World[], open: (a: World, b: World) => boolean, link: (a: World, b: World) => boolean) {
    this.config = config
    this.shape = shapeOf(config.size)
    this.name = name
    this.subsectors = subsectors
    this.worlds = worlds
    this.byId = new Map(worlds.map(w => [w.id, w]))
    this.open = open
    this.link = link
  }

  static generate(config: SectorConfig): Sector {
    const { seed, density, rules } = config, names = new Dice(`${seed}|sector|0,0`), used = new Set<string>()
    const unique = (d: Dice) => {
      let n = rollName(d)
      while (used.has(n)) n = rollName(d)
      used.add(n)
      return n
    }
    // Names go to the subsectors of a full sector, the top-left four first, so a smaller map keeps the names a bigger one has there.
    const name = unique(names), m = shapeOf(config.size), worlds: World[] = []
    const order = [0, 1, 4, 5, ...Array.from({ length: 16 }, (_, i) => i).filter(i => ![0, 1, 4, 5].includes(i))], all: string[] = []
    for (const i of order) all[i] = unique(names)
    const subsectors = Array.from({ length: m.cols * m.rows }, (_, i) => all[(i % m.cols) + 4 * Math.floor(i / m.cols)])
    const noise = config.layout === 'clustered' ? fbm(seed) : undefined
    for (let q = 0; q < m.w; q++)
      for (let r = 0; r < m.h; r++) {
        // One die per hex, 4+ for a world. The die ignores density, so a thinner sector keeps a subset of the same worlds.
        // Clustered, the same die is read as a fraction and the noise sets the odds.
        const h = { q, r }, worldName = unique(new Dice(`${seed}|name|${hexId(h)}`)), die = new Dice(`${seed}|star|${hexId(h)}`)
        const there = noise ? die.next() < starChance(density, noise(q * 1.5 / CLUSTER_SIZE, Math.sqrt(3) * (r + (q & 1) / 2) / CLUSTER_SIZE)) : die.d6() + DENSITY_DM[density] >= 4
        if (there) worlds.push(makeWorld(seed, h, worldName, rules))
      }
    return new Sector(config, name, subsectors, worlds, () => true, () => true)
  }

  /**
   * The same sector with its worlds as `change` gives them, such as one year of a history.
   * `open` can close the lane between two worlds, as a war does. No trade or communications leg ever joins such a pair,
   * so trade between two friendly worlds also cannot pass through an enemy one.
   * `link` does the same for communications alone, and defaults to `open`.
   */
  withWorlds(change: (w: World) => World, open: (a: World, b: World) => boolean = () => true, link = open): Sector {
    return new Sector(this.config, this.name, this.subsectors, this.worlds.map(change), open, link)
  }

  at(h: Hex): World | undefined { return this.byId.get(hexId(h)) }
  world(id: WorldId): World | undefined { return this.byId.get(id) }

  /** Every other world within `range` parsecs, nearest first. */
  near(c: Hex, range: number): World[] {
    return hexesWithin(c, range, this.shape).flatMap(h => this.at(h) ?? []).filter(w => w.q !== c.q || w.r !== c.r)
      .sort((a, b) => distance(c, a) - distance(c, b) || a.q - b.q || a.r - b.r)
  }

  /**
   * Fewest jumps from a to b, then fewest parsecs. Each jump covers up to `jump` parsecs and ends at a world.
   * `allow` limits the stops on the way (fuel, zones, whatever the game needs).
   */
  path(from: WorldId, to: WorldId, jump: number, allow: (w: World) => boolean = () => true): World[] | null {
    const start = this.world(from), goal = this.world(to)
    if (!start || !goal) return null
    type Leg = { w: World; parsecs: number; prev: Leg | null }
    const done = new Set<WorldId>([from])
    let front: Leg[] = [{ w: start, parsecs: 0, prev: null }]
    while (front.length && !done.has(to)) {
      // One jump further out: keep the shortest way to every world first reached on this jump.
      const next = new Map<WorldId, Leg>()
      for (const leg of front)
        for (const w of this.near(leg.w, jump)) {
          if (done.has(w.id) || (w.id !== to && !allow(w))) continue
          const parsecs = leg.parsecs + distance(leg.w, w)
          if (parsecs < (next.get(w.id)?.parsecs ?? Infinity)) next.set(w.id, { w, parsecs, prev: leg })
        }
      front = [...next.values()]
      for (const leg of front) done.add(leg.w.id)
    }
    const end = from === to ? front[0] : front.find(leg => leg.w.id === to)
    if (!end) return null
    const out: World[] = []
    for (let leg: Leg | null = end; leg; leg = leg.prev) out.unshift(leg.w)
    return out
  }

  // ---------- trade and communications ----------

  /** Trade legs, busiest last. */
  get trade(): Route[] {
    if (this.tradeLegs) return this.tradeLegs
    const legs = new Map<string, Route>(), known = new Map<WorldId, World[]>()
    const steps = (w: World) => {
      let list = known.get(w.id)
      if (!list) known.set(w.id, list = this.near(w, TRADE_JUMP).filter(o => this.open(w, o)))
      return list
    }
    for (const a of this.worlds)
      for (const b of this.near(a, TRADE_RANGE)) {
        if (a.id >= b.id || !trades(a, b) || !this.open(a, b)) continue
        const p = tradePath(a, b, steps)
        for (let i = 1; p && i < p.length; i++) {
          const [m, n] = p[i - 1].id < p[i].id ? [p[i - 1], p[i]] : [p[i], p[i - 1]]
          const key = m.id + '|' + n.id, leg = legs.get(key)
          if (leg) leg.traffic++
          else legs.set(key, { a: m.id, b: n.id, parsecs: distance(m, n), traffic: 1 })
        }
      }
    return this.tradeLegs = [...legs.values()].sort((m, n) => m.traffic - n.traffic)
  }

  /**
   * Communications routes. The SRD has the Referee draw these and leave backwaters; this does the same
   * job by rule. Hubs (Class A or B starport, not Red) are linked when they are within 4 parsecs and no third hub lies
   * between them, meaning closer to both than they are to each other.
   */
  get comms(): Route[] {
    if (this.commsLegs) return this.commsLegs
    const routes: Route[] = []
    for (const a of this.worlds) {
      if (!isHub(a)) continue
      const hubs = this.near(a, COMMS_RANGE).filter(c => isHub(c) && this.link(a, c))
      for (const b of hubs)
        if (a.id < b.id && !hubs.some(c => c !== b && this.link(b, c) && nearer(a, c, a, b) && nearer(b, c, a, b)))
          routes.push({ a: a.id, b: b.id, parsecs: distance(a, b), traffic: 1 })
    }
    return this.commsLegs = routes
  }
}

/** Shortest way between two worlds in jumps of 1 or 2 parsecs and 4 parsecs in all, then fewest jumps. */
function tradePath(a: World, b: World, steps: (w: World) => World[]): World[] | null {
  let best: World[] | null = null, bestCost = Infinity
  const walk = (at: World[], parsecs: number) => {
    const here = at[at.length - 1]
    for (const w of steps(here)) {
      const len = parsecs + distance(here, w)
      if (len + distance(w, b) > TRADE_RANGE || at.includes(w)) continue
      if (w.id === b.id) {
        const cost = len * 10 + at.length
        if (cost < bestCost) { bestCost = cost; best = [...at, w] }
      } else if (!w.closed) walk([...at, w], len)
    }
  }
  walk([a], 0)
  return best
}

/** SRD trade partners. House rule: an empty or closed world trades with nobody. */
export function trades(a: World, b: World): boolean {
  if (!a.population || !b.population || a.closed || b.closed) return false
  const has = (w: World, codes: string[]) => codes.some(c => w.trade.includes(c))
  return T.TRADE_PAIRS.some(([m, n]) => (has(a, m) && has(b, n)) || (has(b, m) && has(a, n)))
}

export const isHub = (w: World) => (w.starport === 'A' || w.starport === 'B') && !w.closed

/** Is pair a-c shorter than pair m-n? Equal distances are settled by id, so there are never true ties. */
function nearer(a: World, c: World, m: World, n: World): boolean {
  const d = distance(a, c) - distance(m, n)
  if (d) return d < 0
  const key = (x: World, y: World) => x.id < y.id ? `${x.id}|${y.id}` : `${y.id}|${x.id}`
  return key(a, c) < key(m, n)
}

/** Best fuel in the system: bought at a starport, or taken free from a gas giant or open water. */
export function fuel(w: World): 'refined' | 'unrefined' | 'wilderness' | 'none' {
  if (w.starport === 'A' || w.starport === 'B') return 'refined'
  if (w.starport === 'C' || w.starport === 'D') return 'unrefined'
  return w.gasGiants || w.hydro ? 'wilderness' : 'none'
}

// ---------- export ----------

export const subsectorIndex = (h: Hex, m: Shape): number => Math.floor(h.q / SUB_W) + m.cols * Math.floor(h.r / SUB_H)

/** One SRD-style line: name, hex, UWP, base, trade codes, zone, population/belts/gas giants, allegiance. */
export const worldLine = (w: World): string =>
  [w.name.padEnd(16), w.hex, w.uwp, w.base.padEnd(1), w.trade.join(' ').padEnd(17), w.zone.padEnd(1),
    digit(w.popModifier) + w.belts + w.gasGiants, w.allegiance].join(' ')

export function sectorText(s: Sector): string {
  const out = [`${s.name} ${areaName(s.config.size)}, ${s.worlds.length} worlds`]
  s.subsectors.forEach((name, i) => {
    out.push('', `Subsector ${'ABCDEFGHIJKLMNOP'[i]}: ${name}`)
    for (const w of s.worlds) if (subsectorIndex(w, s.shape) === i) out.push(worldLine(w))
  })
  return out.join('\n') + '\n'
}

/** The whole sector as plain data, with both route networks. */
export const exportSector = (s: Sector) =>
  ({ format: 'sector-forge/2', config: s.config, name: s.name, subsectors: s.subsectors, worlds: s.worlds, trade: s.trade, comms: s.comms })
