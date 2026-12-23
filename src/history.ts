// Plays the rules in rules.ts over a star map, five years a turn.
//
// step(board, state) returns the next state and never changes the old one. A state is plain JSON and complete in itself:
// it holds every world, power, war and event so far, so any one of them can be saved, resumed or played as a campaign.
import * as C from './core.ts'
import * as R from './rules.ts'
import type { Dice, Sector, Uwp, World, WorldId, Zone } from './core.ts'
import type { Action, Ending, TableKey, Trait, Tweaks } from './rules.ts'
import { TRADE_CODES } from './tables.ts'

export const YEARS = 5 // per turn
const { Dice: D, clamp, distance } = C
export const INDEPENDENT = -1

// ---------- state ----------

export interface HWorld {
  /** Power id, or INDEPENDENT. Only meaningful when settled. */
  owner: number
  /** Powers that have charted this world. */
  known: number[]
  settled: number | null
  /** Population code. 0 is empty, 1-3 an outpost, 4-6 a colony, 7 or more a core world. */
  pop: number
  /** The most it can grow to, where that is not the book's population. */
  cap?: number
  /** Government, when history set it and not the dice. */
  gov?: number
  /** Year a power last took it by force, and from whom. */
  taken?: number
  takenFrom?: number
  /** Year it last broke free. */
  freed?: number
  /** Unrest tokens. */
  unrest: number
  /** Year until which its starport is wrecked. */
  wrecked?: number
  naval: boolean; scout: boolean; pirate: boolean
  quarantine?: number
  battles: number
  lastBattle?: number
  /** Name of the people native to this world. */
  native?: string
  /** Their own tech level, until they fly starships. */
  tl?: number
  /** For a capital won by breaking away or moved in wartime: the port it had then, and the year. It grows from there. */
  seat?: { port: number; year: number }
  /** Year it became borderland: nobody's, and not safe. */
  border?: number
  /** The pirate band that runs it. */
  band?: number
  /** How far its limit has moved from where it started: up where people move to, down after war damage or emigration. */
  shift?: number
  /** Settled as a stepping stone, with a port built for through traffic: Class C at least, Class B once it is a colony. */
  depot?: boolean
  /** Why it was settled, as a phrase: "for its water", "as a fuel stop". */
  why?: string
  /** Growth marks toward the next population code, 0 to 9. Each is a tenth of a code, so they also set the population multiplier. */
  marks?: number
  /** End game: the year its star went out. Nothing lives there again. */
  dark?: number
  /** End game: the year astronomers warned that its star is failing. It goes out 10 years later. */
  failing?: number
  /** End game: what the Long Night took from a world without trade: ports run down (each step is −2 on the starport) and skills lost (each step is −1 tech level). They mend slowly after the dawn. */
  decay?: number; lapse?: number
  /** End game: what a power left behind when it ascended. Its cities are a find for whoever holds them, like ruins. */
  relic?: true
  /** End game: the monument an ascended power left on its homeworld. */
  monument?: { name: string; year: number }
  /** End game: the year it was razed by the interloper, emptied by an Ascension, or burnt by the great filter. */
  razed?: number; emptied?: number; burnt?: number
}

/** A pirate band. It lives in the borderlands and is no power: no income, no diplomacy, only strength. */
export interface Band {
  id: number
  name: string
  base: WorldId
  /** 1 to 6. Counts as squadrons when somebody comes for it. */
  strength: number
  founded: number
  ended: number | null
  /** Power it last raided, and the turn. */
  raided?: { power: number; turn: number }
}

/** The map's edges by their traditional names, and where each is on the page. */
export const EDGES = { coreward: 'top', rimward: 'bottom', spinward: 'left', trailing: 'right' } as const
export type Edge = keyof typeof EDGES

export interface Power {
  id: number
  name: string
  /** The name without its form of government, for use inside sentences. */
  short: string
  code: string
  /** Colour slot. The founding powers have 0 to 2. */
  colour: number
  /** Its seat on this map. For a power from outside, the world it landed on. */
  capital: WorldId
  /** The edge it came in over. Powers born on the map have none. */
  from?: Edge
  /** End game powers: the interloper from beyond the map, or the precursors woken in their ruins. */
  role?: 'interloper' | 'precursor'
  /** Gone for good: it destroyed itself, ascended or withdrew, and will not come back over its edge. */
  final?: true
  gov: number
  /** Law level at home, rolled once: 2D6-7 + government code, 1 to 10. Its worlds follow it. */
  law: number
  traits: Record<Trait, number>
  tech: number
  /** Research marks toward the next tech level. */
  marks: number
  treasury: number
  fleet: number
  founded: number
  ended: number | null
  /** Filled in each turn, for tables and graphs. */
  worlds: number
  income: number
}

export interface Relation {
  contact: number | null
  /** 0 to 6. */
  tension: number
  allied: number | null
  truce: number
  /** The world they last quarrelled over. */
  quarrel: WorldId | null
  /** Year of their first treaty, a peace or a pact. From then on comm lines join them, except in a war. */
  treaty?: number
}

export interface War {
  id: number
  name: string
  a: number // started it
  b: number
  cause: string
  started: number
  ended: number | null
  /** Above zero, side a is ahead. */
  score: number
  battles: number
  outcome?: string
}

export type EventKind = 'founding' | 'contact' | 'colony' | 'discovery' | 'tech' | 'war' | 'battle' | 'treaty'
  | 'alliance' | 'revolt' | 'secession' | 'fall' | 'disaster' | 'diplomacy' | 'growth'
export interface HEvent {
  id: number
  turn: number
  year: number
  kind: EventKind
  /** 1 local news, 2 known across a power, 3 known across the map, 4 turning point. */
  weight: 1 | 2 | 3 | 4
  title: string
  text: string
  worlds: WorldId[]
  powers: number[]
  /** The roll that decided it, such as "Battle 8+2 = 10". */
  roll?: string
  /** The start of the end game. */
  end?: true
  battle?: { attacker: number; defender: number; attackers: number; defenders: number; attackerLoss: number; defenderLoss: number; result: 'captured' | 'repulsed' | 'indecisive'; /** Population the world lost. */ ruin: number }
}

/** One ending of the end game, once it has begun. */
export interface EndState {
  year: number; power?: number; over?: number
  /** The stars: the year of the next check, and the stars already warned of, with the year each dies and whether it blows up. */
  next?: number; doomed?: { id: WorldId; at: number; nova: boolean }[]
  /** The Reaping: how many people lived on the map when it began, and the worlds it has struck (its reach grows from them). */
  people?: number; front?: WorldId[]
  /** The Long Night: the years the drives flicker out, and the year the night itself falls. It lifts in `over`. */
  flicker?: number[]; start?: number
}

export interface HState {
  turn: number
  year: number
  worlds: Record<WorldId, HWorld>
  powers: Power[]
  relations: Record<string, Relation>
  wars: War[]
  bands: Band[]
  events: HEvent[]
  /** The endings under way: since when, the power each is about, when it is over, and (for the stars) the year of the next check. */
  ends?: Partial<Record<Ending, EndState>>
}

export interface HistoryConfig {
  /** Powers at the start, 1 to 6, and no more than the map's size allows (see maxPowers). */
  powers: number
  /** Another run over the same stars gives another history. */
  run: number
  /** Rule changes under test. */
  tweaks?: Tweaks
  /** End games that may happen once half the worlds are settled. One of them, at random. */
  endgame?: Ending[]
}

// ---------- the board: everything about the map that history cannot change ----------

type Site = '' | 'ruins' | 'lode' | 'derelict' | 'hazard' | 'natives'
interface Luck { port: number; gov: number; law: number; tech: number; zone: number; site: Site }
interface Near { id: WorldId; d: number }
const REACH = 6

export const fitForNatives = (w: World) => w.size >= 3 && w.atmosphere >= 4 && w.atmosphere <= 9 && w.hydro >= 2

export class Board {
  readonly stars: Sector
  readonly config: HistoryConfig
  readonly base = new Map<WorldId, World>()
  readonly luck = new Map<WorldId, Luck>()
  /** Neighbours by world, then by range. */
  private nears = new Map<WorldId, Near[][]>()
  readonly seed: string
  /** Most powers alive at once: two more than started, and at least five. Breakaways and starfarers wait for room. */
  readonly most: number
  /** Most pirate bands at once: three for every four subsectors, rounded up, and never more than six. */
  readonly bands: number

  constructor(stars: Sector, config: HistoryConfig) {
    const top = C.maxPowers(stars.config.size)
    if (!(config.powers >= 1 && config.powers <= top)) throw new Error(`A map of ${stars.shape.cols * stars.shape.rows} subsector${stars.shape.cols * stars.shape.rows > 1 ? 's' : ''} has room for 1 to ${top} powers.`)
    this.stars = stars
    this.config = config
    this.most = Math.max(5, config.powers + 2)
    this.bands = Math.min(6, Math.ceil(stars.shape.cols * stars.shape.rows * 3 / 4))
    this.seed = `${stars.config.seed}|history ${config.run}`
    for (const w of stars.worlds) {
      this.base.set(w.id, w)
      const d = new D(`${this.seed}|luck|${w.id}`)
      // What a first survey finds: 2D6, and on a 2 another 1D6. Rolled here so that natives exist before anyone meets them.
      const find = d.d6(2), odd = d.d6()
      const site: Site = find === 12 ? 'lode' : find > 2 ? '' : odd <= 2 ? 'ruins' : odd <= 4 ? 'hazard' : odd === 6 && fitForNatives(w) ? 'natives' : 'derelict'
      this.luck.set(w.id, { port: d.d6(2) - 7, gov: d.d6(2) - 7, law: d.d6(2) - 7, tech: d.d6(), zone: d.d6(2), site })
    }
    // With the precursors in play, the map holds at least one of their ruins for each subsector.
    if (config.endgame?.includes('precursors')) {
      const want = stars.shape.cols * stars.shape.rows, d = new D(`${this.seed}|precursors`)
      const pool = stars.worlds.filter(w => !this.luck.get(w.id)!.site).map(w => ({ w, at: d.next() })).sort((x, y) => x.at - y.at)
      for (let n = stars.worlds.filter(w => this.luck.get(w.id)!.site === 'ruins').length, i = 0; n < want && i < pool.length; n++, i++) this.luck.get(pool[i].w.id)!.site = 'ruins'
    }
  }

  num(key: R.NumberKey): number { return this.config.tweaks?.[key] ?? R.NUMBERS[key].value }

  /** Worlds within `range` parsecs (at most 6), nearest first. */
  near(id: WorldId, range: number): Near[] {
    let rings = this.nears.get(id)
    if (!rings) {
      const w = this.base.get(id)!
      const all = C.hexesWithin(w, REACH, this.stars.shape).map(h => ({ id: C.hexId(h), d: distance(w, h) }))
        .filter(n => n.d && this.base.has(n.id)).sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1))
      rings = Array.from({ length: REACH + 1 }, (_, r) => all.filter(n => n.d <= r))
      this.nears.set(id, rings)
    }
    return rings[Math.min(range, REACH)]
  }

  /** Where a world's limit starts: the population the book's dice gave it, 6 for a rich strike, or what history set for a capital or natives. */
  start(id: WorldId, h?: HWorld): number {
    if (h?.dark !== undefined) return 0
    return Math.min(TOP_POP, h?.cap ?? Math.max(this.base.get(id)!.population, this.luck.get(id)!.site === 'lode' ? 6 : 0))
  }

  /** Highest population code it can have now: its start, moved by war, migration and rebuilding, from 1 to 9. */
  cap(id: WorldId, h?: HWorld): number {
    const n = this.start(id, h)
    return h?.shift && n ? clamp(n + h.shift, 1, TOP_POP) : n
  }
}

/** No world holds more than a few billion people: population 9. A book world of A is read as 9. */
export const TOP_POP = 9
/** A capital is always a core world. */
export const CAPITAL_POP = 7

/** A world becomes a capital: its population and limit rise to a core world's if they are lower, and old scars are rebuilt. */
export function makeCapital(b: Board, id: WorldId, h: HWorld) {
  h.cap = Math.max(CAPITAL_POP, b.cap(id, h))
  delete h.shift
  h.pop = Math.max(h.pop, CAPITAL_POP)
}

/** Industrial worlds: core worlds with atmosphere 0-2, 4, 7 or 9, as for the In trade code. */
const INDUSTRIAL = [0, 1, 2, 4, 7, 9]
/**
 * What pulls people in, for a colony or core world: 2 for a rich strike, 1 for an industrial core world, 1 for a belt colony (size 0).
 * 0 means it has no draw.
 */
export function draw(b: Board, id: WorldId, h: HWorld): number {
  if (h.pop < 4) return 0
  const w = b.base.get(id)!
  return (b.luck.get(id)!.site === 'lode' ? 2 : 0) + (h.pop >= 7 && INDUSTRIAL.includes(w.atmosphere) ? 1 : 0) + (w.size === 0 ? 1 : 0)
}
/** A draw can rise 2 above where its limit started, and no higher than 9. War and emigration can take 3 off. */
export const DRAW_ROOM = 2, SCAR_FLOOR = -3

// ---------- reading a state ----------

export const relationKey = (a: number, b: number) => a < b ? `${a}|${b}` : `${b}|${a}`
export const relation = (s: HState, a: number, b: number): Relation | undefined => s.relations[relationKey(a, b)]
export const warBetween = (s: HState, a: number, b: number) =>
  s.wars.find(w => w.ended === null && ((w.a === a && w.b === b) || (w.a === b && w.b === a)))
export const living = (s: HState) => s.powers.filter(p => p.ended === null)
export const bandsOf = (s: HState) => s.bands.filter(x => x.ended === null)
export const jumpOf = (p: Power) => R.jumpAt(p.tech)

/** Starport class: the book's 2D6-7+Population with the world's own roll, and what history adds to it. */
/** Years for a new seat's port to gain 1 (half a class), up to what a capital has. */
export const SEAT_GROWTH = 25

/** The starport as a number, 2 for X to 11 for A. */
function portValue(b: Board, s: HState, id: WorldId): number {
  const h = s.worlds[id], p = h.owner >= 0 ? s.powers[h.owner] : undefined, capital = p?.capital === id
  let port = b.luck.get(id)!.port + h.pop
  // A capital has the roll +3 and Class A at least. A seat won by breaking away or moved in wartime starts from the port it had, and grows half a class every 25 years.
  if (capital) port = h.seat ? Math.min(Math.max(port + 3, 9), h.seat.port + Math.floor((s.year - h.seat.year) / SEAT_GROWTH)) : Math.max(port + 3, 9)
  if (h.depot) port = Math.max(port, h.pop >= 4 ? 9 : 7)
  if (h.naval) port = Math.max(port, 9)
  else if ((h.wrecked ?? 0) > s.year) port -= 2
  // A power keeps a working port on its worlds, even after a battle: Class E on a colony at least, Class C on a core world. A new seat keeps at least what it had.
  if (p) port = Math.max(port, capital && h.seat ? h.seat.port : h.pop >= CAPITAL_POP ? 7 : h.pop >= 4 ? 3 : -99)
  if (h.tl !== undefined && !p) port = h.known.length ? Math.min(port, 6) : 0 // what port there is, strangers built
  return port - 2 * (h.decay ?? 0) // the Long Night runs ports down, floors or not
}
const portOf = (b: Board, s: HState, id: WorldId) => C.starportClass(portValue(b, s, id))
/** Make a world the seat of a power that didn't land on it: it keeps the starport it had when the turn began (or now, if nobody lived there then), leaving out what comes and goes: a depot, a naval base, battle damage. */
function seatNow(b: Board, s: HState, old: HState, id: WorldId) {
  const h = old.worlds[id]?.pop ? old.worlds[id] : s.worlds[id]
  let port = b.luck.get(id)!.port + h.pop
  if (h.owner >= 0) port = Math.max(port, h.pop >= CAPITAL_POP ? 7 : h.pop >= 4 ? 3 : -99)
  if (h.tl !== undefined && h.owner < 0) port = h.known.length ? Math.min(port, 6) : 0
  return { port, year: s.year }
}

/** A world as it stands in a given state, as an ordinary Cepheus world. Uncharted and unsettled worlds have no people. */
export function worldAt(b: Board, s: HState, id: WorldId): World {
  const base = b.base.get(id)!, h = s.worlds[id], luck = b.luck.get(id)!
  const p = h && h.owner >= 0 ? s.powers[h.owner] : undefined
  const capital = p?.capital === id, population = h?.pop ?? 0
  const { size, atmosphere, hydro } = base
  let u: Uwp = { starport: 'X', size, atmosphere, hydro, population, government: 0, law: 0, tech: 0 }
  if (h && population) {
    const starport = portOf(b, s, id)
    // A power's worlds share its government and follow its law, laxer on small worlds and on the frontier.
    // A world taken in the last 25 years is a captive government under martial law instead.
    const captive = !!p && !capital && h.gov === 6 && h.taken !== undefined && s.year - h.taken < 25
    const government = p ? (captive ? 6 : p.gov) : h.border !== undefined ? 0 : h.gov ?? clamp(luck.gov + population, 0, 15)
    const law = p ? lawOf(p, population, capital, frontier(b, s, id), captive) : government === 0 ? 0 : clamp(luck.law + government, 0, 20)
    // Tech level: what the world can build and keep running itself.
    const survive = C.minimumTech(atmosphere, hydro, population), roll = C.techLevel({ starport, size, atmosphere, hydro, population, government }, luck.tech)
    let tech: number
    if (p) tech = Math.max(survive, Math.max(techFloor(p, population, capital, frontier(b, s, id), captive), Math.min(p.tech, roll)) - hardship(s, h))
    else if (h.border !== undefined) tech = Math.max(survive, 3, ABANDONED_TECH - Math.floor((s.year - h.border) / 10) - (h.band !== undefined ? 1 : 0))
    else if (h.tl !== undefined) tech = h.tl
    else tech = Math.max(survive, 4, Math.min(Math.max(8, ...living(s).map(x => x.tech - 1)), roll))
    if (!p && h.lapse) tech = Math.max(survive, tech - h.lapse)
    u = { starport, size, atmosphere, hydro, population, government, law, tech }
  }
  const zone = h ? zoneOf(b, s, id, h, u) : { zone: '' as Zone, why: [] }
  const { closed: _, ...book } = base // the book's Red Zones are closed; history decides for itself
  return {
    ...book, ...u, uwp: C.formatUwp(u), popModifier: population ? multiplier(h?.marks ?? 0) : 0,
    naval: !!h?.naval, scout: !!h?.scout, pirate: !!h?.pirate, base: h ? C.baseCode(h.naval, h.scout, h.pirate) : '',
    trade: C.tradeCodes(u), zone: zone.zone, hazards: zone.why, ...(h && ((h.quarantine ?? 0) > s.year || h.border !== undefined || h.dark !== undefined) ? { closed: true } : {}), allegiance: p?.code ?? (h?.native ? 'Al' : 'Na'), ...(h?.native ? { natives: h.native } : {}),
  }
}

/** Under peaceful, ordinary conditions no world of a power falls below this tech level. */
export const PEACE_TECH = 8
/** A borderland starts here and loses 1 every 10 years nobody holds it; pirates cost 1 more. */
export const ABANDONED_TECH = 7
/** Tech level a power's world keeps in peacetime: the power's own at the capital, -1 on a core world, -2 on a colony, -3 on an outpost, -1 more on the frontier or under occupation, and never below 8. */
export function techFloor(p: Power, pop: number, capital: boolean, border: boolean, captive: boolean): number {
  if (capital) return p.tech
  return Math.min(p.tech, Math.max(PEACE_TECH, p.tech - (pop >= 7 ? 1 : pop >= 4 ? 2 : 3) - (border ? 1 : 0) - (captive ? 1 : 0)))
}
/** What hard times take off: -1 for fighting in the last 10 years, -1 more for a limit cut by war damage or emigration. */
export const hardship = (s: HState, h: HWorld) => (h.lastBattle !== undefined && s.year - h.lastBattle < 2 * YEARS ? 1 : 0) + ((h.shift ?? 0) < 0 ? 1 : 0) + (h.lapse ?? 0)

/** A power's world within 2 parsecs of a settled world it doesn't hold: another power's, a free world or a borderland. */
export function frontier(b: Board, s: HState, id: WorldId): boolean {
  const h = s.worlds[id]
  if (!h?.pop || h.owner < 0) return false
  return b.near(id, 2).some(o => { const x = s.worlds[o.id]; return !!x?.pop && x.owner !== h.owner })
}

/** Law level on one of a power's worlds: its home law, -2 on an outpost, -1 on a colony, -1 on the frontier, +1 under occupation. */
export function lawOf(p: Power, pop: number, capital: boolean, border: boolean, captive: boolean): number {
  if (capital) return p.law
  return clamp(p.law - (pop <= 3 ? 2 : pop <= 6 ? 1 : 0) - (border ? 1 : 0) + (captive ? 1 : 0), 0, 10)
}

/**
 * Travel zones in a history. Red: quarantine, pirate worlds, borderlands and every non-aligned world.
 * Amber: a power's frontier worlds. Its other worlds have no zone. The reasons list any lasting dangers either way.
 */
function zoneOf(b: Board, s: HState, id: WorldId, h: HWorld, u: Uwp): { zone: Zone; why: string[] } {
  if (h.dark !== undefined) return { zone: 'R', why: [`its star went out in ${h.dark}`] }
  if (h.failing !== undefined) return { zone: h.pop && h.owner >= 0 ? 'A' : 'R', why: [`its star is failing: it goes out in ${h.failing + 2 * YEARS}`] }
  if (h.burnt !== undefined && (h.quarantine ?? 0) > s.year) return { zone: 'R', why: [`burnt by the great filter in ${h.burnt}`] }
  if (h.quarantine && h.quarantine > s.year) return { zone: 'R', why: [`quarantined until ${h.quarantine}`] }
  if (!u.population) return { zone: '', why: [] }
  if (h.band !== undefined) return { zone: 'R', why: [`held by the ${s.bands[h.band].name}`] }
  const lasting = C.amberReasons(u).filter(r => r.endsWith('atmosphere'))
  if (h.border !== undefined) return { zone: 'R', why: ['lawless borderland', ...lasting] }
  if (h.owner < 0) return { zone: 'R', why: [h.native ? `home of the ${h.native}` : 'non-aligned', ...lasting] }
  const why: string[] = []
  if (h.lastBattle !== undefined && s.year - h.lastBattle < 2 * YEARS) why.push('recent fighting')
  if (h.unrest) why.push('unrest')
  if (h.pirate) why.push('pirates')
  return frontier(b, s, id) ? { zone: 'A', why: ['frontier world', ...why, ...lasting] } : { zone: '', why: [...why, ...lasting] }
}

/** Natives that nobody has found yet. */
export const unmet = (s: HState, id: WorldId) => { const h = s.worlds[id]; return h?.tl !== undefined && !h.known.length }

/** Can ships carry goods and mail between these two worlds? Not across a front, not through borderlands, and not to people who have never met. */
export function lanesOpen(s: HState, x: WorldId, y: WorldId): boolean {
  if (unmet(s, x) || unmet(s, y)) return false
  const a = s.worlds[x], b = s.worlds[y]
  if (a?.border !== undefined || b?.border !== undefined) return false
  const p = a?.pop ? a.owner : INDEPENDENT, q = b?.pop ? b.owner : INDEPENDENT
  return p < 0 || q < 0 || p === q || (relation(s, p, q)?.contact != null && !warBetween(s, p, q))
}

/** Can a comm line join these two worlds? As for trade, and two powers must also have signed a treaty. */
export function commsOpen(s: HState, x: WorldId, y: WorldId): boolean {
  if (!lanesOpen(s, x, y)) return false
  const a = s.worlds[x], b = s.worlds[y], p = a?.pop ? a.owner : INDEPENDENT, q = b?.pop ? b.owner : INDEPENDENT
  return p < 0 || q < 0 || p === q || relation(s, p, q)?.treaty !== undefined
}

/** The whole map as it stands, for drawing, listing and route finding. */
/** Everyone on the map, as the World tab counts them. */
export const peopleOf = (s: HState) => Object.values(s.worlds).reduce((n, h) => n + (h.pop ? multiplier(h.marks ?? 0) * 10 ** h.pop : 0), 0)

/** The Long Night is on: every comm line is dark. */
export const longNight = (s: HState) => { const e = s.ends?.night; return !!e && (!!e.flicker?.includes(s.year) || (s.year >= (e.start ?? Infinity) && s.year < (e.over ?? Infinity))) }
/** The Long Night itself, after the flickering: the worlds feel it, and the far ones drift away. */
export const deepNight = (s: HState) => { const e = s.ends?.night; return !!e && s.year >= (e.start ?? Infinity) && s.year < (e.over ?? Infinity) }
export const sectorAt = (b: Board, s: HState): Sector => {
  const night = longNight(s)
  return b.stars.withWorlds(w => worldAt(b, s, w.id), (x, y) => lanesOpen(s, x.id, y.id), (x, y) => !night && commsOpen(s, x.id, y.id))
}

/** Worlds joined to `from` by comm lines, through any world the lines reach. */
export function network(comms: C.Route[], from: WorldId): Set<WorldId> {
  const next = new Map<WorldId, WorldId[]>()
  for (const l of comms) { (next.get(l.a) ?? next.set(l.a, []).get(l.a)!).push(l.b); (next.get(l.b) ?? next.set(l.b, []).get(l.b)!).push(l.a) }
  const seen = new Set([from]), todo = [from]
  while (todo.length) for (const y of next.get(todo.pop()!) ?? []) if (!seen.has(y)) { seen.add(y); todo.push(y) }
  return seen
}

/** How far news reaches without a comm line: a world within this many parsecs of one on the network is in touch. */
export const TOUCH = 2
/** A power's worlds in touch with its capital: within 2 parsecs of a world that comm lines join to the capital. */
export function inTouch(b: Board, s: HState, comms: C.Route[], p: Power): Set<WorldId> {
  const net = network(comms, p.capital), out = new Set<WorldId>()
  for (const id of net) {
    if (s.worlds[id]?.owner === p.id && s.worlds[id].pop) out.add(id)
    for (const o of b.near(id, TOUCH)) if (s.worlds[o.id]?.pop && s.worlds[o.id].owner === p.id) out.add(o.id)
  }
  return out
}

// ---------- the beginning ----------

const ordinal = (n: number) => n === 1 ? '' : ['Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'][n - 2] ?? `${n}th`
const list = (names: string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

function makePower(d: Dice, s: HState, capital: World, year: number, short: string, founding = false): Power {
  const inUse = new Set(living(s).map(p => p.gov)), gov = d.pick(Object.keys(R.FORMS).map(Number).filter(g => !inUse.has(g)))
  const { noun, explore, trade, war, unity } = R.FORMS[gov]
  const used = new Set(s.powers.map(p => p.code))
  const code = [...short.slice(1)].map(c => short[0] + c.toLowerCase()).find(c => !used.has(c) && c !== 'Na' && c !== 'Al')
    ?? [...'abcdefghijklmnopqrstuvwxyz'].map(c => short[0] + c).find(c => !used.has(c))!
  // Six colours. Powers born on the map are also hatched, so one of them may share a colour with a founder.
  const taken = new Set(living(s).map(p => p.colour)), hatched = new Set(living(s).filter(p => !p.from).map(p => p.colour))
  const slots = founding ? [0, 1, 2, 3, 4, 5] : [3, 4, 5, 0, 1, 2]
  return {
    id: s.powers.length, name: `${short} ${noun}`, short, code, colour: slots.find(c => !taken.has(c)) ?? slots.find(c => !hatched.has(c)) ?? 5,
    capital: capital.id, gov, law: clamp(d.d6(2) - 7 + gov, 1, 10), traits: { explore, trade, war, unity },
    tech: 9, marks: 0, treasury: 0, fleet: 2, founded: year, ended: null, worlds: 1, income: 0,
  }
}

const unsettled = (): HWorld => ({ owner: INDEPENDENT, known: [], settled: null, pop: 0, unrest: 0, naval: false, scout: false, pirate: false, battles: 0 })

const depth = (w: World, e: Edge, m: C.Shape) => e === 'coreward' ? w.r : e === 'rimward' ? m.h - 1 - w.r : e === 'spinward' ? w.q : m.w - 1 - w.q

/** The best world to land on when coming in over an edge, well away from `others`. */
function gateway(b: Board, s: HState, e: Edge, others: World[], d: Dice): World | undefined {
  const score = (w: World) => Math.min(8, b.cap(w.id)) + ([5, 6, 8].includes(w.atmosphere) ? 2 : w.atmosphere >= 4 && w.atmosphere <= 9 ? 1 : 0) + (w.hydro ? 1 : 0)
    + Math.min(6, b.near(w.id, 2).length / 2) + Math.min(10, ...others.map(o => distance(o, w))) - depth(w, e, b.stars.shape) * 2 + d.next() * 2
  for (const deep of [1, 3]) {
    const pool = [...b.base.values()].filter(w => depth(w, e, b.stars.shape) <= deep && b.cap(w.id) >= 3 && !s.worlds[w.id]?.pop && !['natives', 'hazard'].includes(b.luck.get(w.id)!.site))
    if (pool.length) return pool.map(w => ({ w, n: score(w) })).sort((x, y) => y.n - x.n)[0].w
  }
}

/**
 * The edges the founding powers come in over: as many different edges as there are powers, in random order.
 * A fifth and sixth power share the longest edges with another.
 */
function entries(b: Board, d: Dice): Edge[] {
  const all = (Object.keys(EDGES) as Edge[]).map(e => ({ e, at: d.next() })).sort((x, y) => x.at - y.at).map(x => x.e)
  const m = b.stars.shape, long = (e: Edge) => e === 'coreward' || e === 'rimward' ? m.w : m.h
  const extra = [...all].sort((x, y) => long(y) - long(x))
  return [...all, ...extra].slice(0, b.config.powers)
}

/** Year 0: an expedition lands on each of the powers' edges. Inside, perhaps, somebody is already at home. */
export function begin(b: Board): HState {
  const d = new D(`${b.seed}|begin`)
  const s: HState = { turn: 0, year: 0, worlds: {}, powers: [], relations: {}, wars: [], bands: [], events: [] }
  const edges = entries(b, d)
  const landed: World[] = [], taken = new Set([...b.base.values()].map(w => w.name))
  const fresh = () => { let n = C.rollName(d); while (taken.has(n)) n = C.rollName(d); taken.add(n); return n }
  for (const from of edges) {
    const w = gateway(b, s, from, landed, d)
    if (!w) throw new Error('This map has too few worlds for a history. Try a higher density.')
    landed.push(w)
    const p = makePower(d, s, w, 0, fresh(), true)
    Object.assign(p, { from, tech: b.num('startTech'), treasury: b.num('startRU'), fleet: 3 })
    s.powers.push(p)
    s.worlds[w.id] = { ...unsettled(), owner: p.id, known: [p.id], settled: 0 }
    makeCapital(b, w.id, s.worlds[w.id])
    s.events.push({
      id: s.events.length, turn: 0, year: 0, kind: 'founding', weight: 4, worlds: [w.id], powers: [p.id],
      title: `${p.name} crosses the ${from} edge`, text: `An expedition from beyond the ${EDGES[from]} of the map lands on ${w.name}. Its charts of what lies ahead are blank.`,
    })
  }
  for (const w of b.base.values()) if (b.luck.get(w.id)!.site === 'natives') {
    const x = new D(`${b.seed}|natives|${w.id}`), tl = clamp(x.d6(2) - 2, 0, 10), pop = 5 + Math.floor(tl / 3)
    s.worlds[w.id] = { ...unsettled(), pop, cap: Math.max(pop, w.population), native: fresh(), tl }
  }
  for (const w of landed) for (const o of b.near(w.id, 1)) {
    const h = s.worlds[o.id] ??= unsettled(), id = s.worlds[w.id].owner
    if (!h.pop && !b.luck.get(o.id)!.site && !h.known.includes(id)) h.known.push(id)
  }
  for (const p of s.powers) p.income = incomeOf(b, s, p)
  return s
}

// ---------- income ----------

/** What a world pays each turn: colony 1, core world 2, +1 for a good trade code, +2 for a rich strike. */
export function worldIncome(b: Board, s: HState, id: WorldId): number {
  const h = s.worlds[id], w = b.base.get(id)!
  if (h.unrest || h.pirate || (h.quarantine ?? 0) > s.year) return 0
  const u = { size: w.size, atmosphere: w.atmosphere, hydro: w.hydro, population: h.pop, government: 1, law: 1, tech: 8 }
  const code = h.pop >= 4 && TRADE_CODES.some(t => ['Ag', 'Hi', 'In', 'Ri'].includes(t.code) && t.test(u))
  return (h.pop >= 7 ? 2 : h.pop >= 4 ? 1 : 0) + (code ? 1 : 0) + (b.luck.get(id)!.site === 'lode' ? 2 : 0)
}
/** Powers it trades with: known, at peace, and with a world within 4 parsecs of one of its own. */
export function tradePartners(b: Board, s: HState, p: Power): Power[] {
  const open = living(s).filter(q => q !== p && relation(s, p.id, q.id)?.contact != null && !warBetween(s, p.id, q.id)), met = new Set<number>()
  for (const id in s.worlds) {
    if (met.size === open.length) break
    const h = s.worlds[id]
    if (h.pop && h.owner === p.id) for (const o of b.near(id, 4)) { const x = s.worlds[o.id]; if (x?.pop && x.owner !== p.id && x.owner >= 0) met.add(x.owner) }
  }
  return open.filter(q => met.has(q.id))
}

export function incomeOf(b: Board, s: HState, p: Power): number {
  let n = 2 + (p.from ? b.num('homeIncome') : 0) // 2 for the capital
  for (const [id, h] of Object.entries(s.worlds)) if (h.pop && h.owner === p.id) n += worldIncome(b, s, id)
  return n + tradePartners(b, s, p).length * (p.traits.trade >= 1 ? 2 : 1)
}
export const fleetLimit = (income: number) => 2 + Math.floor(income / 3)

// ---------- one turn ----------

/** Five more years. Returns a new state and leaves the old one as it was. */
export function step(b: Board, old: HState): HState {
  const s: HState = {
    turn: old.turn + 1, year: old.year + YEARS,
    worlds: Object.fromEntries(Object.entries(old.worlds).map(([id, w]) => [id, { ...w, known: [...w.known] }])),
    powers: old.powers.map(p => ({ ...p })),
    relations: Object.fromEntries(Object.entries(old.relations).map(([k, r]) => [k, { ...r }])),
    wars: old.wars.map(w => ({ ...w })),
    bands: old.bands.map(x => ({ ...x })),
    events: [...old.events],
    ...(old.ends ? { ends: Object.fromEntries(Object.entries(old.ends).map(([k, v]) => [k, { ...v, ...(v.doomed ? { doomed: v.doomed.map(x => ({ ...x })) } : {}) }])) } : {}),
  }
  new Turn(b, s, old.year, old).run()
  return s
}

type Roll = { total: number; n: number; note: string }
type Text = string | ((year: number) => string)

class Turn {
  private b: Board
  private s: HState
  private from: number
  /** The state the turn started from. */
  private old: HState
  private d: Dice
  private owned: WorldId[][] = []
  private news: { e: HEvent; text: Text; fix?: (year: number) => void }[] = []
  /** Powers whose capital fell this turn. The new one gets a respite. */
  private moved = new Set<number>()
  /** Comm lines once all powers have acted, for news and unrest. */
  private comms: C.Route[] = []

  constructor(b: Board, s: HState, from: number, old: HState) {
    this.b = b; this.s = s; this.from = from; this.old = old
    this.d = new D(`${b.seed}|turn ${s.turn}`)
    this.sort()
  }

  private sort() {
    this.owned = this.s.powers.map(() => [])
    for (const [id, h] of Object.entries(this.s.worlds)) if (h.pop && h.owner >= 0) this.owned[h.owner].push(id)
  }
  private w(id: WorldId) { return this.s.worlds[id] ??= unsettled() }
  private name(id: WorldId) { return this.b.base.get(id)!.name }
  private rel(a: number, b: number): Relation {
    return this.s.relations[relationKey(a, b)] ??= { contact: null, tension: 0, allied: null, truce: 0, quarrel: null }
  }
  private enemies(p: Power) { return this.s.wars.filter(w => w.ended === null && (w.a === p.id || w.b === p.id)).map(w => this.s.powers[w.a === p.id ? w.b : w.a]) }

  /** Events are dated at the end of the turn, in the order they happened. `fix` gets the year for anything that must agree. */
  private say(kind: EventKind, weight: HEvent['weight'], title: string, text: Text, worlds: WorldId[], powers: number[], extra: Partial<HEvent> & { fix?: (year: number) => void } = {}) {
    const { fix, ...rest } = extra
    if (rest.roll === undefined) delete rest.roll
    this.news.push({ e: { id: 0, turn: this.s.turn, year: 0, kind, weight, title, text: '', worlds, powers, ...rest }, text, fix })
  }

  /** Roll 2D6 on a table. DMs of 0 are left out of the note. */
  private roll(key: TableKey, ...dms: number[]): Roll {
    const dice = this.d.d6(2), all = [...dms, this.b.config.tweaks?.[key] ?? 0].filter(n => n), total = all.reduce((t, n) => t + n, dice)
    const dm = total - dice
    return { total, n: R.lookup(key, total).n, note: `${R.TABLES[key].name} 2D6: ${dice}${dm ? ` ${R.signed(dm)} = ${total < 0 ? `−${-total}` : total}` : ''}` }
  }

  run() {
    const { s, d } = this
    const order = living(s).map(p => ({ p, at: d.d6() + d.next() })).sort((x, y) => y.at - x.at).map(x => x.p)
    for (const p of order) if (p.ended === null && s.ends?.ascension?.power !== p.id && p.role !== 'interloper') this.turnOf(p) // the Reaping plays by its own rules // a power that is ascending does nothing else
    this.comms = sectorAt(this.b, s).comms // in the Long Night every comm line is dark
    this.relations()
    for (const war of s.wars) if (war.ended === null) { this.peace(war); if (war.ended === null) this.attrition(war) }
    if (!this.night()) for (const x of bandsOf(s)) this.band(x) // pirates need jump drives too
    for (const p of living(s)) this.unrest(p)
    for (const p of living(s)) this.migrate(p)
    this.endgame()
    if (s.turn >= 6) this.event()
    this.upkeep()
    const first = s.events.length
    this.news.forEach(({ e, text, fix }, i) => {
      e.id = first + i
      e.year = this.from + 1 + Math.floor(i * YEARS / this.news.length)
      e.text = typeof text === 'string' ? text : text(e.year)
      fix?.(e.year)
      s.events.push(e)
    })
  }

  private turnOf(p: Power) {
    p.income = incomeOf(this.b, this.s, p)
    p.treasury += this.night() ? Math.ceil(p.income / 2) : p.income
    this.grow(p)
    let attacks = this.b.num('attacks') + (p.role ? 1 : 0)
    // If a band has just raided it, the first action is to go after them.
    const pest = bandsOf(this.s).find(x => x.raided?.power === p.id && x.raided.turn >= this.s.turn - 1)
    const hunted = pest !== undefined && this.hunt(p, pest)
    // Free actions first. Then it buys more, each dearer than the last, as long as 5 RU are left to carry them out.
    const free = this.b.num('actions'), extra = this.b.num('extraCost')
    for (let n = hunted ? 2 : 1; p.ended === null; n++) {
      const price = Math.max(0, n - free) * extra
      if (price && p.treasury < price + 5) break
      p.treasury -= price
      const rows = R.POSTURES[this.posture(p)].rows
      // Roll for an action. If it can't be done, take the next one down the list.
      for (let i = 0, at = this.d.d6() - 1; i < 6; i++, at++) {
        const pick = rows[at % 6], act: Action = pick === 'trait' ? R.TRAIT_ACTION[leading(p)] : pick
        if (act === 'attack' && !attacks) continue
        if (this[act](p)) { if (act === 'attack') attacks--; break }
      }
    }
  }

  private posture(p: Power): R.Posture {
    if (this.enemies(p).length) return 'war'
    if (living(this.s).some(q => q !== p && (relation(this.s, p.id, q.id)?.tension ?? 0) >= 4)) return 'tense'
    return this.sites(p).length ? 'expand' : 'full'
  }

  /** Every world that can still grow rolls on the Growth table for marks. Pleasant worlds fill up faster; big and hostile ones slowly. */
  private grow(p: Power) {
    const { s } = this
    for (const id of this.owned[p.id]) {
      const h = s.worlds[id]
      if (!canGrow(this.b, id, h) || h.unrest || (h.quarantine ?? 0) > s.year) continue
      const was = h.pop
      this.addMarks(id, this.roll('growth', environment(this.b.base.get(id)!), h.pop >= CAPITAL_POP ? -2 : 0).n)
      if (h.pop >= 7 && was < h.pop) this.say('growth', h.pop >= 9 && was < 9 ? 2 : 1, h.pop >= 9 && was < 9 ? `${this.name(id)} passes a billion people` : `${this.name(id)} comes of age`,
        h.pop >= 9 && was < 9 ? 'What began as a colony now speaks for itself.' : 'It no longer needs supply ships, and has started to send its own.', [id], [p.id])
    }
  }

  /** Growth marks: every ten make one step, as far as the limit allows. At the limit they stop at the book's multiplier. */
  private addMarks(id: WorldId, n: number) {
    const { b, s } = this, h = s.worlds[id]
    let marks = (h.marks ?? 0) + n
    while (marks >= 10 && nextSize(h.pop, b.cap(id, h)) > h.pop) { h.pop = nextSize(h.pop, b.cap(id, h)); marks -= 10 }
    h.marks = h.pop >= b.cap(id, h) ? Math.min(marks, fill(b, id, h)) : Math.min(marks, 9)
    if (!h.marks) delete h.marks
  }

  // ---------- actions ----------
  // Each returns false if the power cannot do it now. The choice of target is the only part a player would make differently.

  private survey(p: Power): boolean {
    const { s, b, d } = this, found = new Map<WorldId, number>()
    for (const id of this.owned[p.id]) for (const o of b.near(id, Math.min(REACH, jumpOf(p) + 2)))
      if (!s.worlds[o.id]?.known.includes(p.id) && s.worlds[o.id]?.owner !== p.id) found.set(o.id, Math.min(found.get(o.id) ?? 99, o.d))
    if (!found.size) return false
    const r = this.roll('survey', p.traits.explore, this.owned[p.id].some(id => s.worlds[id].scout) ? 1 : 0)
    for (const { id } of [...found].map(([id, far]) => ({ id, rank: far + d.next() })).sort((x, y) => x.rank - y.rank).slice(0, r.n)) this.chart(p, id)
    return true
  }

  private chart(p: Power, id: WorldId) {
    const h = this.w(id), first = !h.known.length, site = this.b.luck.get(id)!.site, name = this.name(id)
    if (h.known.includes(p.id)) return
    h.known.push(p.id)
    if (h.pop && h.owner >= 0) this.meet(p.id, h.owner, id)
    if (!first) return
    if (h.native) {
      const tl = h.tl ?? 9
      const means = tl <= 1 ? 'They work stone and bronze, and take the lander for an omen.' : tl <= 3 ? 'They have gunpowder, sails and a great many questions.'
        : tl <= 5 ? 'They have railways and radio, and heard the ship coming.' : tl <= 8 ? 'They have satellites of their own, and missiles.' : 'They have starships of their own.'
      this.say('contact', 4, `Natives on ${name}`, `A ${p.short} survey finds the world inhabited. Its people call themselves the ${h.native}. ${means}`, [id], [p.id])
    } else if (site === 'ruins') this.say('discovery', 3, `Ruins found on ${name}`, `${p.short} scouts find the remains of a civilisation that nobody can date. Specialists follow, and so do treasure hunters.`, [id], [p.id])
    else if (site === 'lode') this.say('discovery', 2, `Rich strike at ${name}`, `A ${p.short} survey reports ore bodies worth fighting over.`, [id], [p.id])
    else if (site === 'derelict') {
      p.fleet++
      this.say('discovery', 2, `Derelict found near ${name}`, `The ship is old, large and of no known make. The ${p.name} tows it home and says little about it.`, [id], [p.id])
    } else if (site === 'hazard') {
      h.quarantine = this.s.year + 10 * this.d.d6() + 10
      this.say('disaster', 2, `Expedition lost on ${name}`, `The landing party stops answering, then the rescue party. The ${p.name} declares ${name} off limits.`, [id], [p.id])
    }
  }

  private meet(a: number, o: number, at: WorldId) {
    const r = this.rel(a, o), p = this.s.powers[a], q = this.s.powers[o]
    if (a === o || r.contact !== null || q.ended !== null) return
    r.contact = this.s.year
    r.tension = p.traits.war + q.traits.war > 0 ? 3 : 2
    this.say('contact', 4, `First contact: ${p.name} and ${q.name}`,
      `${/^[AEIOU]/.test(p.short) ? "An" : "A"} ${p.short} ship picks up traffic at ${this.name(at)}, and it isn't their own. The ${p.name} and the ${q.name} learn that they share these stars.`, [at], [a, o], { fix: y => { r.contact = y } })
  }

  /** Worlds a power could settle now, best first: highest population limit, rich strikes +3, ruins +2, minus the distance. */
  private sites(p: Power): { id: WorldId; from: WorldId; n: number }[] {
    const { s, b } = this, jump = jumpOf(p), best = new Map<WorldId, { from: WorldId; n: number }>()
    const reached = new Set(this.owned[p.id].flatMap(id => b.near(id, jump).map(o => o.id)))
    for (const from of this.owned[p.id]) {
      if (s.worlds[from].pop < 4 && from !== p.capital) continue
      for (const o of b.near(from, jump)) {
        const h = s.worlds[o.id]
        if (!h || h.pop || !h.known.includes(p.id) || (h.quarantine ?? 0) > s.year || h.failing !== undefined || b.cap(o.id, h) < 1) continue
        const n = siteValue(b, s, p, o.id, reached) - o.d
        if (n > (best.get(o.id)?.n ?? -99)) best.set(o.id, { from, n })
      }
    }
    return [...best].map(([id, x]) => ({ id, ...x })).sort((x, y) => y.n - x.n || (x.id < y.id ? -1 : 1))
  }

  private settle(p: Power): boolean {
    const { s, b, d } = this, cost = b.num('settleCost'), target = this.night() || p.role === 'interloper' ? undefined : this.sites(p)[0]
    if (!target || p.treasury < cost) return false
    p.treasury -= cost
    const { id, from } = target, w = b.base.get(id)!, h = this.w(id), cap = b.cap(id, h)
    const rival = b.near(id, 2).map(o => s.worlds[o.id]).find(o => o?.pop && o.owner >= 0 && o.owner !== p.id && relation(s, p.id, o.owner)?.contact != null)
    const r = this.roll('settle', p.traits.explore, [5, 6, 8].includes(w.atmosphere) ? 1 : 0, w.atmosphere <= 3 || w.atmosphere >= 10 ? -1 : 0, rival ? -1 : 0)
    if (!r.n) {
      this.say('colony', 1, `${w.name} expedition fails`, `The ${p.name} sends settlers ${reasonFor(b, s, p, id, new Set(this.owned[p.id].flatMap(o => b.near(o, jumpOf(p)).map(n => n.id))))}. ` + d.pick(['The survivors ask to go home.', 'The second supply ship finds nobody to supply.', 'The money runs out before the air does.']), [id], [p.id], { roll: r.note })
      return true
    }
    // A stepping stone gets a port fit for through traffic.
    const reached = new Set(this.owned[p.id].flatMap(o => b.near(o, jumpOf(p)).map(n => n.id)))
    const stone = strategic(b, s, p, id, reached) === 'stepping stone', why = reasonFor(b, s, p, id, reached)
    Object.assign(h, { owner: p.id, settled: s.year, unrest: 0, pop: Math.min(cap, r.n > 1 ? 4 : 3), why })
    if (stone) h.depot = true
    this.owned[p.id].push(id)
    const fix = (y: number) => { h.settled = y }
    if (rival && !warBetween(s, p.id, rival.owner)) {
      const q = s.powers[rival.owner]
      this.strain(p, q, 1, id)
      this.say('diplomacy', 2, `Quarrel over ${w.name}`, `The ${p.name} lands settlers on ${w.name}, ${why}. The ${q.name} says the world was promised to its own people.`, [id], [p.id, q.id], { roll: r.note, fix })
    } else this.say('colony', stone ? 2 : 1, `${w.name} settled`, `The ${p.name} founds ${h.pop > 3 ? 'a colony' : 'an outpost'} ${why}, supplied from ${this.name(from)}.${stone ? ' Its port is built for the traffic that will pass through it to the stars beyond.' : ''}`, [id], [p.id], { roll: r.note, fix })
    return true
  }

  private research(p: Power): boolean {
    const { s } = this
    if (p.treasury < 3 || p.tech >= 15 || this.night()) return false
    p.treasury -= 3
    // Neighbours, war and resources drive invention.
    const known = living(s).filter(q => q !== p && relation(s, p.id, q.id)?.contact != null), mine = this.owned[p.id], b = this.b
    const rich = mine.some(id => b.luck.get(id)!.site === 'lode' || (s.worlds[id].pop >= 7 && INDUSTRIAL.includes(b.base.get(id)!.atmosphere)))
    const r = this.roll('research', known.length ? 1 : 0, known.some(q => q.tech > p.tech) ? 1 : 0, this.enemies(p).length ? 1 : 0, rich ? 1 : 0,
      mine.some(id => b.luck.get(id)!.site === 'ruins' || s.worlds[id].relic) ? 1 : 0, mine.filter(id => s.worlds[id].pop >= 7).length >= 4 ? 1 : 0, s.ends?.filter ? 1 : 0)
    this.learn(p, r.n, r.note)
    return true
  }
  private learn(p: Power, marks: number, note?: string) {
    if (p.tech >= 15) return
    p.marks += marks
    if (p.marks < this.b.num('marks')) return
    p.marks -= this.b.num('marks')
    p.tech++
    const first = this.s.powers.every(q => q === p || q.tech < p.tech), jump = p.tech % 2 === 1
    this.say('tech', jump ? 3 : 1, jump ? `${p.name} builds Jump-${jumpOf(p)} drives` : `${p.name} reaches tech level ${p.tech}`,
      jump ? `Tech level ${p.tech} reaches the yards at ${this.name(p.capital)}${first ? ', the first to get there' : ''}. Stars that were out of range are now one jump away.` : `New methods spread out from ${this.name(p.capital)}.`, [p.capital], [p.id], { roll: note })
  }

  /** Up to 1 squadron, +1 for every Class A starport, 3 at most. */
  private build(p: Power): boolean {
    const cost = this.b.num('squadronCost'), yards = this.owned[p.id].filter(id => portOf(this.b, this.s, id) === 'A').length
    const n = Math.min(3, 1 + yards, Math.floor(p.treasury / cost), fleetLimit(p.income) - p.fleet)
    if (n < 1) return false
    p.treasury -= n * cost
    p.fleet += n
    return true
  }

  /** Free worlds within a jump come first, then the power it gets on with worst. */
  private talk(p: Power): boolean {
    if (this.night()) return false // nobody can get there
    const { s, b } = this, reach = new Set(this.owned[p.id].flatMap(id => b.near(id, jumpOf(p)).map(o => o.id)))
    const free = [...reach].filter(id => { const h = s.worlds[id]; return h?.pop && h.owner < 0 && h.border === undefined && h.known.includes(p.id) && (h.freed === undefined || s.year - h.freed >= 25) })
      .sort((x, y) => s.worlds[y].pop - s.worlds[x].pop || (x < y ? -1 : 1))[0]
    if (free) { this.annex(p, free); return true }
    const q = living(s).filter(x => x !== p && relation(s, p.id, x.id)?.contact != null && !warBetween(s, p.id, x.id) && this.rel(p.id, x.id).tension > 0)
      .sort((x, y) => this.rel(p.id, y.id).tension - this.rel(p.id, x.id).tension)[0]
    if (!q) return false
    const r = this.rel(p.id, q.id), grudge = this.owned[p.id].some(id => s.worlds[id].takenFrom === q.id && s.year - s.worlds[id].taken! <= 25)
    const roll = this.roll('talk', p.traits.trade, grudge ? -1 : 0)
    r.tension = clamp(r.tension + roll.n, 0, this.b.num('warAt') - 1)
    if (Math.abs(roll.n) === 2 || roll.n === 1) this.say('diplomacy', 2, roll.n > 0 ? `${p.short}–${q.short} talks collapse` : `${p.short}–${q.short} accord`,
      roll.n > 0 ? 'Both delegations leave early, and both say the other did.' : 'Tariffs fall, patrols pull back, and nobody is quite sure who gave way.', [], [p.id, q.id], { roll: roll.note })
    return true
  }

  private annex(p: Power, id: WorldId) {
    const { s } = this, h = s.worlds[id], name = this.name(id), force = p.traits.war > p.traits.trade && p.fleet >= 2
    const r = this.roll('annex', force ? p.traits.war : p.traits.trade, h.native ? -1 : 0, force && (h.tl ?? 0) >= 6 ? -1 : 0)
    if (!r.n) {
      if (h.native) this.say('diplomacy', 1, `The ${h.native} say no`, `The ${p.short} envoys are sent back to their ship${force ? ', some of them carried' : ', politely'}.`, [id], [p.id], { roll: r.note })
      return
    }
    Object.assign(h, { owner: p.id, unrest: force ? 1 : 0 })
    delete h.takenFrom
    if (force) Object.assign(h, { gov: 6, taken: s.year })
    this.owned[p.id].push(id)
    const said = h.native ? (force ? [`${p.name} conquers the ${h.native}`, (h.tl ?? 0) >= 6 ? `They fight for ${name} with everything they have, and it is not enough.` : `The fighting on ${name} lasts a week. The occupation will last longer.`]
      : [`The ${h.native} accept ${p.short} protection`, this.d.pick(['The treaty has two versions, and only one was read aloud.', 'Medicine and machine tools go one way, ore and recruits the other.'])])
      : force ? [`${p.name} occupies ${name}`, `A squadron arrives with an ultimatum. ${name} has no fleet to refuse with.`] : [`${name} joins the ${p.name}`, this.d.pick(['The vote is close.', 'Trade terms settle it.', 'Protection from pirates is the stated reason.'])]
    this.say(h.native && force ? 'war' : 'diplomacy', h.native ? 3 : 2, said[0], said[1], [id], [p.id], { roll: r.note })
    if (h.native) for (const q of living(s)) if (q !== p && h.known.includes(q.id) && relation(s, p.id, q.id)?.contact != null) this.strain(p, q, 1, id)
  }

  private pacify(p: Power): boolean {
    const sore = this.owned[p.id].filter(id => this.s.worlds[id].unrest)
    if (!sore.length) return false
    for (let n = this.roll('pacify', p.traits.unity).n; n > 0 && sore.length; n--) this.s.worlds[sore.shift()!].unrest = 0
    return true
  }

  /** Raise tension, and start the war if that is one step too many. */
  private strain(p: Power, q: Power, n: number, over: WorldId | null) {
    const r = this.rel(p.id, q.id), limit = this.b.num('warAt'), going = this.s.ends?.ascension?.power
    if (warBetween(this.s, p.id, q.id) || going === p.id || going === q.id) return // nobody quarrels with a power that is ascending
    if (over) r.quarrel = over
    r.tension = Math.min(this.s.year < r.truce ? limit - 1 : limit, r.tension + n)
    if (r.tension < limit) return
    const [x, y] = p.fleet * 10 + p.traits.war >= q.fleet * 10 + q.traits.war ? [p, q] : [q, p]
    this.startWar(x, y, r.quarrel)
  }

  // ---------- war ----------

  private startWar(p: Power, q: Power, over: WorldId | null, cause?: string) {
    const { s, d } = this, r = this.rel(p.id, q.id)
    if (warBetween(s, p.id, q.id)) return
    const label = over && !cause ? this.name(over) : `${p.short}–${q.short}`
    const before = s.wars.filter(w => w.name.endsWith(`${label} War`)).length
    const why = cause ?? (over ? d.pick([`the claim to ${this.name(over)}`, `attacks on shipping near ${this.name(over)}`, `the garrison at ${this.name(over)}`]) : 'a border nobody agreed on')
    const war: War = { id: s.wars.length, name: `${ordinal(before + 1)} ${label} War`.trim(), a: p.id, b: q.id, cause: why, started: s.year, ended: null, score: 0, battles: 0 }
    s.wars.push(war)
    Object.assign(r, { allied: null, tension: this.b.num('warAt'), contact: r.contact ?? s.year })
    this.say('war', 4, `${war.name} begins`, `The ${p.name} goes to war with the ${q.name} over ${why}. Trade and mail between them stop.`, over ? [over] : [], [p.id, q.id], { fix: y => { war.started = y } })
    // Allies of the defender are asked to keep their word: 2D6 + Unity DM, 8+.
    for (const x of living(s)) {
      if (x === p || x === q || relation(s, q.id, x.id)?.allied == null || relation(s, p.id, x.id)?.contact == null || relation(s, p.id, x.id)?.allied != null) continue
      if (d.d6(2) + x.traits.unity >= 8) this.startWar(x, p, null, `its alliance with the ${q.name}`)
      else {
        Object.assign(this.rel(q.id, x.id), { allied: null, tension: 3 })
        this.say('diplomacy', 3, `${x.name} stays out`, `The pact with the ${q.name} is not worth a war, it turns out.`, [], [x.id, q.id])
      }
    }
  }

  /** What the defender commits: everything to a capital, half to a naval base or the disputed world, otherwise a third. */
  private guard(p: Power, q: Power, id: WorldId): number {
    if (q.capital === id) return q.fleet
    return this.s.worlds[id].naval || this.rel(p.id, q.id).quarrel === id ? Math.ceil(q.fleet / 2) : Math.floor(q.fleet / 3)
  }

  /**
   * The world they quarrelled over comes first, then the biggest, +2 for one it lost. Never against more squadrons than it
   * can send, and a capital only with twice as many. It sends half its fleet, or as many as it takes to match the defenders.
   */
  private attack(p: Power): boolean {
    const { s, b } = this
    if (p.fleet < 2 || this.night()) return false
    const options = new Map<WorldId, number>()
    for (const q of this.enemies(p)) for (const id of this.owned[p.id]) for (const o of b.near(id, jumpOf(p))) {
      const h = s.worlds[o.id]
      if (!h?.pop || h.owner !== q.id || q.role === 'interloper' || (q.capital === o.id && (this.moved.has(q.id) || p.fleet < 2 * q.fleet)) || this.guard(p, q, o.id) > p.fleet) continue // the Reaping's landing is out of reach: only its fleet can be fought
      options.set(o.id, h.pop + (this.rel(p.id, q.id).quarrel === o.id ? 10 : 0) + (h.takenFrom === p.id ? 2 : 0) + (q.capital === o.id ? 5 : 0) - (h.naval ? 2 : 0))
    }
    const target = [...options].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))[0]?.[0]
    if (!target) return false
    const q = s.powers[s.worlds[target].owner]
    this.battle(p, q, target, q.capital === target ? p.fleet : Math.max(Math.ceil(p.fleet / 2), this.guard(p, q, target)))
    return true
  }

  private battle(p: Power, q: Power, id: WorldId, attackers: number) {
    const { s, b } = this, h = s.worlds[id], war = warBetween(s, p.id, q.id)!, name = this.name(id), capital = q.capital === id
    const defenders = this.guard(p, q, id), recent = h.lastBattle !== undefined && s.year - h.lastBattle <= 2 * YEARS, naval = h.naval
    const odds = R.ODDS.find(o => !defenders || attackers / defenders >= o.atLeast)!
    const r = this.roll('battle', odds.dm, clamp(p.tech - q.tech, -2, 2), p.traits.war - q.traits.war, h.pop >= 7 ? -1 : 0, h.naval ? -2 : 0, capital ? -2 : 0, p.role === 'interloper' ? R.REAPING_AT.battle : 0,
      p.role === 'precursor' ? R.PRECURSORS.battle : 0, q.role === 'precursor' ? -R.PRECURSORS.battle : 0)
    const won = r.n >= 3
    const lost = Math.min(attackers, r.n === 0 ? Math.ceil(attackers / 2) : r.n === 1 ? Math.ceil(attackers / 3) : r.n <= 3 ? 1 : 0)
    const killed = Math.min(defenders, r.n === 5 ? defenders : r.n === 4 ? Math.ceil(defenders / 2) : r.n >= 2 ? 1 : 0)
    p.fleet -= lost
    q.fleet -= killed
    h.battles++
    h.lastBattle = s.year
    war.battles++
    const side = p.id === war.a ? 1 : -1
    const ships = (n: number) => n === 1 ? 'squadron' : 'squadrons'
    let text = `${attackers} ${p.short} ${ships(attackers)} ${attackers === 1 ? 'meets' : 'meet'} ${defenders || 'none'} from ${q.short}. `
    let swept: WorldId[] = []
    if (won) {
      war.score += side * (1 + (h.pop >= 7 ? 1 : 0) + (capital ? 3 : 0))
      if (r.n === 5) swept = b.near(id, 2).filter(o => { const x = s.worlds[o.id]; return x?.pop && x.owner === q.id && x.pop < 4 && o.id !== q.capital }).slice(0, 2).map(o => o.id)
      for (const o of [id, ...swept]) this.take(o, p, q)
      h.wrecked = s.year + 10
      text += `The ${p.name} takes ${name}${capital ? `, the ${q.short} capital` : ''}${swept.length ? `, and ${list(swept.map(o => this.name(o)))} with it` : ''}.`
      // The Reaping keeps nothing.
      if (p.role === 'interloper') {
        const gone = [id, ...swept].filter(o => s.worlds[o].pop)
        for (const o of gone) this.raze(o, 'razed')
        swept = swept.filter(o => !gone.includes(o))
        if (gone.length) text += ` ${list(gone.map(o => this.name(o)))} ${gone.length === 1 ? 'is' : 'are'} reaped: nobody is left.`
      }
    } else {
      if (r.n < 2) war.score -= side
      text += r.n === 2 ? `Both sides claim ${name}. The ${q.name} still holds it.` : `The attack ${r.n ? 'fails' : 'ends in a rout'}, and the ${q.name} holds ${name}.`
    }
    text += ` Losses: ${lost} and ${killed}.`
    // What the fighting does to the people on the ground.
    const razed = !h.pop
    const ruin = razed ? { n: 0, note: '' } : this.roll('ruin', won ? 2 : 0, recent ? 1 : 0, naval ? -1 : 0), dead = this.hurt(id, ruin.n === 3 ? 2 : ruin.n ? 1 : 0, ruin.n >= 2 ? 1 : 0)
    for (const o of swept) this.hurt(o, 1, 0)
    if (razed) { /* nothing left to count */ } else if (ruin.n >= 2) text += ` Whole districts of ${name} are gone.`
    else if (dead) text += ` ${name} counts its dead.`
    this.say('battle', capital ? 4 : attackers + defenders >= 12 || (won && h.pop >= 7) ? 3 : 2, `${ordinal(h.battles)} ${capital ? 'Siege' : 'Battle'} of ${name}`.trim(), text, [id, ...swept], [p.id, q.id], {
      roll: ruin.note ? `${r.note} · ${ruin.note}` : r.note, battle: { attacker: p.id, defender: q.id, attackers, defenders, attackerLoss: lost, defenderLoss: killed, result: won ? 'captured' : r.n === 2 ? 'indecisive' : 'repulsed', ruin: dead },
    })
    this.sort()
    if (won) this.checkFall(q, p)
  }

  /** A world loses people, and perhaps part of what it can hold. Never below 1. Returns the population codes lost. */
  private hurt(id: WorldId, people: number, limit: number): number {
    const { b, s } = this, h = s.worlds[id], before = h.pop
    if (limit) h.shift = Math.max(SCAR_FLOOR, (h.shift ?? 0) - limit)
    h.pop = Math.max(1, Math.min(h.pop - people, b.cap(id, h)))
    return before - h.pop
  }

  private take(id: WorldId, by: Power, from: Power) {
    const h = this.s.worlds[id], home = h.takenFrom === by.id
    Object.assign(h, { owner: by.id, naval: false, scout: false, pirate: false, unrest: home ? 0 : 1, taken: this.s.year, takenFrom: from.id })
    if (home) delete h.gov
    else h.gov = 6
    if (!h.known.includes(by.id)) h.known.push(by.id)
  }

  /** A power that loses its capital moves to its biggest world, or is finished if it has fewer than 3 left. */
  private checkFall(p: Power, by: Power) {
    const { s } = this
    if (p.ended !== null || s.worlds[p.capital].owner === p.id) return
    const left = this.owned[p.id], lost = this.name(p.capital)
    const seat = [...left].sort((x, y) => s.worlds[y].pop - s.worlds[x].pop)[0]
    if (left.length < 3) {
      Object.assign(p, { ended: s.year, worlds: 0, fleet: 0 })
      for (const id of left) this.take(id, by, p)
      for (const w of s.wars) if (w.ended === null && (w.a === p.id || w.b === p.id)) { w.ended = s.year; w.outcome = `The ${p.name} falls` }
      this.say('fall', 4, `${p.name} ${p.from ? 'is driven out' : 'falls'}`, `${p.from ? `With ${lost} gone, its last ships run for the ${p.from} edge.` : `With ${lost} gone there is nothing left to govern.`}${left.length ? ` What remains passes to the ${by.name}.` : ''}`, [p.capital], [p.id, by.id])
      this.sort()
      return
    }
    const kept = seatNow(this.b, s, this.old, seat)
    p.capital = seat
    makeCapital(this.b, seat, s.worlds[seat])
    s.worlds[seat].seat = kept
    this.moved.add(p.id)
    this.say('war', 3, `${p.short} government moves to ${this.name(seat)}`, `${lost} is lost, but the ${p.name} fights on.`, [seat], [p.id])
  }

  private peace(war: War) {
    const { s, b, d } = this, p = s.powers[war.a], q = s.powers[war.b], turns = Math.floor((s.year - war.started) / YEARS)
    if (p.role === 'interloper' || q.role === 'interloper') return // it never makes peace
    // Two powers that both face a greater enemy settle their own war more easily.
    const threat = (x: Power) => this.enemies(x).some(e => e.role)
    const r = this.roll('peace', turns, Math.abs(war.score) >= 4 ? 1 : 0, !p.fleet || !q.fleet ? 2 : 0, -Math.max(0, p.traits.war + q.traits.war),
      p.role || q.role ? -2 : 0, threat(p) && threat(q) && !p.role && !q.role ? 2 : 0)
    if (!r.n) return
    const [win, lose] = war.score >= 0 ? [p, q] : [q, p], margin = Math.abs(war.score)
    const ceded = margin < 3 ? [] : this.owned[lose.id].filter(id => id !== lose.capital && b.near(id, 2).some(o => s.worlds[o.id]?.pop && s.worlds[o.id].owner === win.id))
      .sort((x, y) => s.worlds[y].pop - s.worlds[x].pop).slice(0, Math.ceil(d.d6() / 2))
    for (const id of ceded) this.take(id, win, lose)
    const scar = margin >= 2 ? undefined : this.fought(war)[0]
    if (scar) this.lose(scar)
    war.ended = s.year
    war.outcome = margin < 2 ? 'No clear winner' : `${win.name} wins`
    const rel = this.rel(p.id, q.id), place = rel.quarrel ?? win.capital
    Object.assign(rel, { tension: 2, truce: s.year + (d.d6() + 2) * YEARS, quarrel: null })
    rel.treaty ??= s.year
    const title = `Treaty of ${this.name(place)}`, older = [...s.events, ...this.news.map(n => n.e)].filter(e => e.kind === 'treaty' && e.title.endsWith(title)).length
    this.say('treaty', 4, `${ordinal(older + 1)} ${title}`.trim(), y => `The ${war.name} ends after ${Math.max(1, y - war.started)} ${y - war.started > 1 ? 'years' : 'year'} and ${war.battles} ${war.battles === 1 ? 'battle' : 'battles'}. ${margin < 2 ? `The borders stay where the fleets stopped.${scar ? ` Nobody gets ${this.name(scar)}: it is to be left alone by both, and is.` : ''}`
      : `The ${win.name} dictates terms${ceded.length ? `: ${list(ceded.map(id => this.name(id)))} ${ceded.length === 1 ? 'changes' : 'change'} hands` : ' and keeps what it took'}.`}`, [place, ...ceded, ...(scar ? [scar] : [])], [p.id, q.id], { roll: r.note, fix: y => { war.ended = y } })
    this.sort()
  }

  // ---------- borderlands ----------

  /** Worlds of either side that saw battle in this war, the most fought over first. Capitals never count. */
  private fought(war: War): WorldId[] {
    const { s } = this
    return [...this.owned[war.a], ...this.owned[war.b]].filter(id => { const h = s.worlds[id]; return h.lastBattle !== undefined && h.lastBattle >= war.started && id !== s.powers[h.owner].capital })
      .sort((x, y) => s.worlds[y].battles - s.worlds[x].battles || (x < y ? -1 : 1))
  }

  /** A world slips out of everybody's hands. It loses a size: a core world becomes a colony, a colony an outpost. */
  private lose(id: WorldId) {
    const h = this.s.worlds[id]
    Object.assign(h, { owner: INDEPENDENT, border: this.s.year, unrest: 0, naval: false, scout: false, pirate: false, pop: h.pop >= 7 ? 6 : Math.min(h.pop, 3) })
    for (const key of ['gov', 'taken', 'takenFrom', 'freed', 'band', 'depot'] as const) delete h[key]
  }

  /** Worlds on the front: within 2 parsecs of an enemy world. Those fought over go first, then the smallest. */
  private attrition(war: War) {
    const { s, b } = this, turns = Math.floor((s.year - war.started) / YEARS) + 1, from = this.b.num('attritionFrom')
    if (turns < from) return
    const busy = this.news.filter(n => n.e.battle && [war.a, war.b].includes(n.e.battle.attacker) && [war.a, war.b].includes(n.e.battle.defender)).length >= 3
    const r = this.roll('attrition', turns - from, busy ? 1 : 0)
    const heat = (id: WorldId) => (s.worlds[id].lastBattle ?? -1) >= war.started ? s.worlds[id].battles : 0
    const lost = [war.a, war.b].flatMap(p => this.owned[p].filter(id => id !== s.powers[p].capital && b.near(id, 2).some(o => s.worlds[o.id]?.pop && s.worlds[o.id].owner === (p === war.a ? war.b : war.a))))
      .sort((x, y) => heat(y) - heat(x) || s.worlds[x].pop - s.worlds[y].pop || (x < y ? -1 : 1)).slice(0, r.n)
    if (!lost.length) return
    for (const id of lost) this.lose(id)
    const names = lost.map(id => this.name(id)), one = lost.length === 1
    this.say('disaster', 3, one ? `${names[0]} falls to nobody` : `The ${names[0]} borderlands`, `${list(names)} ${one ? 'has' : 'have'} changed hands, or nearly, once too often. ${this.d.pick(['Both garrisons pull out on the same night.', 'The last tax collector leaves with the last doctor.', 'Neither side can hold the ground, and neither will admit it.'])} Nobody governs there now.`, lost, [war.a, war.b], { roll: r.note })
    this.sort()
  }

  /** A band forms on a borderland world with no other band within 3 parsecs. */
  private gather(id: WorldId, roll?: string) {
    const { s, b, d } = this
    if (bandsOf(s).length >= b.bands || b.near(id, 3).some(o => s.worlds[o.id]?.band !== undefined)) return false
    const x: Band = { id: s.bands.length, name: `${this.name(id)} ${d.pick(['Reavers', 'Corsairs', 'Wreckers', 'Jackals', 'Brotherhood', 'Free Company', 'Black Flags'])}`, base: id, strength: 2, founded: s.year, ended: null }
    s.bands.push(x)
    Object.assign(s.worlds[id], { band: x.id, pirate: true })
    this.say('disaster', 3, `The ${x.name} gather`, d.pick(['Deserters from both fleets find that they have more in common with each other.', 'Stranded crews, unpaid for a year, stop waiting.', 'Somebody reopens the old naval yard. The ships it services have no names.']), [id], [], { roll, fix: y => { x.founded = y } })
    return true
  }

  private holds(x: Band) { return Object.keys(this.s.worlds).filter(id => this.s.worlds[id].band === x.id) }

  private band(x: Band) {
    const { s, b, d } = this, held = this.holds(x)
    const r = this.roll('band', x.strength >= 5 ? 2 : x.strength >= 3 ? 1 : 0, [x.base, ...b.near(x.base, 2).map(o => o.id)].some(id => s.worlds[id]?.naval) ? -1 : 0)
    if (r.n === 0) {
      x.strength--
      if (!x.strength) this.scatter(x, `The ${x.name} scatter`, 'They divide the money badly. Within a month there is no band, only a few people who used to be in one.', r.note)
      return
    }
    if (r.n >= 3) x.strength = Math.min(6, x.strength + 1)
    if (r.n === 4) {
      const near = [...new Set(held.flatMap(id => b.near(id, 2).map(o => o.id)))].filter(id => { const h = s.worlds[id]; return h?.pop && h.band === undefined && !h.naval && !h.native && h.pop < 7 && !s.powers.some(p => p.ended === null && p.capital === id) })
        .sort((m, n) => Number(s.worlds[n].border !== undefined) - Number(s.worlds[m].border !== undefined) || s.worlds[m].pop - s.worlds[n].pop || (m < n ? -1 : 1))
      const id = near[0]
      if (id) {
        const h = s.worlds[id], owner = h.owner
        if (h.border === undefined) this.lose(id)
        Object.assign(h, { band: x.id, pirate: true })
        if (owner >= 0) x.raided = { power: owner, turn: s.turn }
        this.say('disaster', owner >= 0 ? 3 : 2, `The ${x.name} take ${this.name(id)}`, owner >= 0 ? `The ${s.powers[owner].name} garrison is gone by morning. The port stays open, for those who pay.` : 'It had no government to lose. Now it has something like one.', [id], owner >= 0 ? [owner] : [], { roll: r.note })
        this.sort()
        if (this.crown(x)) return
      }
    } else if (r.n >= 2) {
      const prey = [...new Set(held.flatMap(id => b.near(id, 3).map(o => o.id)))].filter(id => (s.worlds[id]?.owner ?? -1) >= 0 && s.worlds[id].pop)
        .sort((m, n) => worldIncome(b, s, n) - worldIncome(b, s, m) || (m < n ? -1 : 1))[0]
      if (!prey) return
      const p = s.powers[s.worlds[prey].owner], loot = Math.min(p.treasury, Math.ceil(d.d6() / 2))
      p.treasury -= loot
      x.raided = { power: p.id, turn: s.turn }
      this.say('disaster', 2, `The ${x.name} raid ${this.name(prey)}`, loot ? `They take ${loot} RU in cargo and leave the crews in the boats. The ${p.name} promises a squadron.` : 'There is nothing left worth taking, so they burn the port office.', [prey], [p.id], { roll: r.note })
    }
  }

  /** At strength 5 with 3 worlds, the biggest pirate around starts to call himself something else. */
  private crown(x: Band): boolean {
    const { s, d } = this, held = this.holds(x)
    if (x.strength < 5 || held.length < 3 || living(s).length >= this.b.most) return false
    const p = makePower(d, s, this.b.base.get(x.base)!, s.year, this.name(x.base))
    Object.assign(p, { tech: Math.max(9, ...living(s).map(q => q.tech - 1)), treasury: 6, fleet: x.strength, worlds: held.length })
    const older = s.powers.filter(q => q.short === p.short).length
    if (older) p.name = `${ordinal(older + 1)} ${p.name}`
    const kept = seatNow(this.b, s, this.old, x.base)
    s.powers.push(p)
    x.ended = s.year
    for (const id of held) {
      const h = s.worlds[id]
      Object.assign(h, { owner: p.id, pirate: false })
      delete h.band; delete h.border
      if (!h.known.includes(p.id)) h.known.push(p.id)
    }
    makeCapital(this.b, x.base, s.worlds[x.base])
    s.worlds[x.base].seat = kept
    this.sort()
    this.say('secession', 4, `The ${x.name} raise a flag`, `They have ships, ports and a customs service of sorts. From today they are the ${p.name}, and would like to be addressed as such.`, held, [p.id], { fix: y => { p.founded = y } })
    return true
  }

  private scatter(x: Band, title: string, text: string, roll?: string, by?: Power) {
    const { s } = this
    for (const id of this.holds(x)) { delete s.worlds[id].band; s.worlds[id].pirate = false }
    Object.assign(x, { strength: 0, ended: s.year })
    this.say('disaster', 2, title, text, [x.base], by ? [by.id] : [], { roll })
  }

  /** Go after a band's base within Jump range, with more squadrons than it has strength. Rolled as a battle. No war is needed. */
  private hunt(p: Power, x: Band): boolean {
    if (this.night()) return false
    const { s, b } = this, id = x.base, name = this.name(id), send = Math.max(Math.ceil(p.fleet / 2), x.strength + 1)
    if (p.fleet < send || !this.owned[p.id].some(o => b.near(o, jumpOf(p)).some(n => n.id === id))) return false
    const odds = R.ODDS.find(o => send / x.strength >= o.atLeast)!, r = this.roll('battle', odds.dm, p.traits.war, -1)
    const lost = Math.min(send, r.n === 0 ? Math.ceil(send / 2) : r.n === 1 ? Math.ceil(send / 3) : r.n <= 3 ? 1 : 0)
    p.fleet -= lost
    x.strength -= Math.min(x.strength, r.n === 5 ? x.strength : r.n === 4 ? Math.ceil(x.strength / 2) : r.n >= 2 ? 1 : 0)
    const squadrons = `${send} ${p.short} ${send === 1 ? 'squadron' : 'squadrons'}`
    if (r.n < 3) {
      if (!x.strength) this.scatter(x, `The ${x.name} scatter`, `${squadrons} find the base on ${name} half empty. The rest don't wait to be found.`, r.note, p)
      else this.say('disaster', 2, `The ${x.name} get away`, `${squadrons} come for the base on ${name} and ${lost ? `lose ${lost}` : 'find it empty'}.`, [id], [p.id], { roll: r.note })
      return true
    }
    const h = s.worlds[id]
    Object.assign(h, { owner: p.id, pirate: false, unrest: 1, taken: s.year, gov: 6 })
    delete h.band; delete h.border
    if (!h.known.includes(p.id)) h.known.push(p.id)
    this.sort()
    const left = this.holds(x).sort((m, n) => s.worlds[n].pop - s.worlds[m].pop)
    if (!x.strength || !left.length) this.scatter(x, `The ${x.name} are broken`, `${squadrons} take the base on ${name}. The ${p.name} keeps the world, and hangs a few people to make the point.`, r.note, p)
    else {
      x.base = left[0]
      this.say('disaster', 2, `The ${x.name} lose ${name}`, `${squadrons} take the world, but the band slips away to ${this.name(x.base)}.`, [id], [p.id], { roll: r.note })
    }
    return true
  }

  // ---------- relations ----------

  private relations() {
    const { s, b, d } = this, powers = living(s)
    // Word gets round: two powers that have both known a third for 20 years hear of each other, or for 10 if comm lines join their capitals.
    for (const p of powers) for (const q of powers) {
      if (p.id >= q.id || relation(s, p.id, q.id)?.contact != null || p.role === 'interloper' || q.role === 'interloper') continue
      const wait = network(this.comms, p.capital).has(q.capital) ? 10 : 20
      const old = (x: Power, y: Power) => s.year - (relation(s, x.id, y.id)?.contact ?? Infinity) >= wait
      const via = powers.find(x => x !== p && x !== q && old(p, x) && old(q, x))
      if (!via) continue
      const r = this.rel(p.id, q.id)
      Object.assign(r, { contact: s.year, tension: 2 })
      this.say('contact', 3, `${p.name} and ${q.name} exchange envoys`, `Each has heard about the other for years from ${via.short} traders.`, [p.capital, q.capital], [p.id, q.id], { fix: y => { r.contact = y } })
    }
    for (const p of powers) for (const q of powers) {
      if (p.id >= q.id) continue
      const r = relation(s, p.id, q.id)
      if (r?.contact == null || warBetween(s, p.id, q.id) || p.role === 'interloper' || q.role === 'interloper') continue // the interloper never talks
      if (s.ends?.ascension?.power === p.id || s.ends?.ascension?.power === q.id) continue // an ascending power has left the conversation
      const border = new Set<WorldId>()
      for (const id of this.owned[p.id]) for (const o of b.near(id, 2)) if (s.worlds[o.id]?.pop && s.worlds[o.id].owner === q.id) { border.add(id); border.add(o.id) }
      const common = this.enemies(p).some(e => this.enemies(q).includes(e)), hostile = (x: Power) => this.enemies(x).some(e => e.role === 'interloper')
      // A greater enemy draws powers together. A neighbour it spares sees its chance.
      const roll = this.roll('relations', p.traits.war + q.traits.war, !border.size ? -3 : border.size >= 10 ? 2 : border.size >= 5 ? 1 : 0,
        Math.max(p.traits.trade, q.traits.trade) >= 1 ? -1 : 0, r.allied !== null ? -2 : 0, common ? -3 : 0,
        hostile(p) && hostile(q) ? -2 : 0, border.size && hostile(p) !== hostile(q) ? 2 : 0)
      if (roll.n < 0) {
        if (r.tension) r.tension--
        else if (r.allied === null) {
          r.allied = s.year
          r.treaty ??= s.year
          this.say('alliance', 3, `${p.short}–${q.short} alliance`, `The ${p.name} and the ${q.name} sign a pact of trade and mutual defence.`, [p.capital, q.capital], [p.id, q.id], { roll: roll.note, fix: y => { r.allied = y } })
        }
      } else if (roll.n > 0) {
        const over = roll.n > 1 && border.size ? d.pick([...border].sort((x, y) => s.worlds[y].pop - s.worlds[x].pop).slice(0, 3)) : null
        if (r.allied !== null && r.tension + roll.n >= 3) {
          r.allied = null
          this.say('diplomacy', 3, `${p.short}–${q.short} alliance ends`, 'Old promises give way to new borders.', [], [p.id, q.id], { roll: roll.note })
        }
        if (over) this.say('diplomacy', 2, `Dispute over ${this.name(over)}`, d.pick(['Both powers print maps that show it as theirs.', 'A customs cutter is fired on. Each side blames the other.', 'Both send a garrison. Only one finds room to land.']), [over], [p.id, q.id], { roll: roll.note })
        this.strain(p, q, roll.n, over)
      }
    }
  }

  // ---------- unrest ----------

  private unrest(p: Power) {
    const { s, b } = this, mine = this.owned[p.id], tokens = mine.filter(id => s.worlds[id].unrest)
    const long = s.wars.some(w => w.ended === null && (w.a === p.id || w.b === p.id) && s.year - w.started >= 3 * YEARS)
    // Worlds out of touch with the capital hear late, and are heard late. They give trouble first.
    const touch = inTouch(b, s, this.comms, p), big = mine.filter(id => id !== p.capital && s.worlds[id].pop >= 4)
    const lost = big.filter(id => !touch.has(id)).length * 2 > big.length
    const r = this.roll('unrest', -p.traits.unity, Math.floor(tokens.length / 3), mine.length > 45 ? 2 : mine.length > 25 ? 1 : 0, long ? 1 : 0, this.moved.has(p.id) ? 3 : 0, lost ? 1 : 0)
    const seat = b.base.get(p.capital)!, far = (id: WorldId) => distance(seat, b.base.get(id)!) + (touch.has(id) ? 0 : 100)
    if (r.n === 0 && tokens.length) s.worlds[tokens[0]].unrest = 0
    if (r.n === 4 && this.secede(p, tokens.sort((x, y) => far(y) - far(x))[0], r.note)) return
    const rebels = tokens.filter(id => id !== p.capital).sort((x, y) => s.worlds[y].unrest - s.worlds[x].unrest || far(y) - far(x))
    if (r.n >= 3 && rebels.length) {
      const id = rebels[0], h = s.worlds[id]
      Object.assign(h, { owner: INDEPENDENT, freed: s.year, unrest: 0, naval: false, scout: false })
      delete h.gov
      this.say('revolt', 2, `${this.name(id)} breaks away`, `The governor leaves on the last ship. The ${p.name} has no squadron to spare.`, [id], [p.id], { roll: r.note })
      this.sort()
    } else if (r.n >= 2) {
      const id = mine.filter(x => x !== p.capital && !s.worlds[x].unrest).sort((x, y) => far(y) - far(x))[0]
      if (!id) return
      s.worlds[id].unrest = 1
      this.say('revolt', 1, `Unrest on ${this.name(id)}`, this.d.pick(['The capital is a long way off, and the taxes are not.', 'A dock strike becomes a general strike.', 'Somebody has painted an old flag on the customs house.']), [id], [p.id], { roll: r.note })
    }
  }

  /**
   * People move to the best draws that still have room: the strongest pull first, then the biggest.
   * They come from the biggest world without a draw, other than the capital, that has 5 or more and has not already lost 2 limit.
   */
  private migrate(p: Power) {
    const { s, b } = this, mine = this.owned[p.id]
    if (mine.length < 4) return
    const room = (id: WorldId) => b.cap(id, s.worlds[id]) < Math.min(TOP_POP, b.start(id, s.worlds[id]) + DRAW_ROOM)
    const draws = mine.filter(id => { const h = s.worlds[id]; return draw(b, id, h) && room(id) && !h.unrest && (h.quarantine ?? 0) <= s.year })
      .sort((x, y) => draw(b, y, s.worlds[y]) - draw(b, x, s.worlds[x]) || s.worlds[y].pop - s.worlds[x].pop || (x < y ? -1 : 1))
    if (!draws.length) return
    const r = this.roll('migration', p.traits.trade, this.enemies(p).length ? -1 : 0)
    for (const id of draws.slice(0, r.n)) {
      const h = s.worlds[id], w = b.base.get(id)!, was = h.pop
      const from = mine.filter(x => { const o = s.worlds[x]; return x !== id && x !== p.capital && o.pop >= 5 && !draw(b, x, o) && (o.shift ?? 0) > -2 })
        .sort((x, y) => s.worlds[y].pop - s.worlds[x].pop || (x < y ? -1 : 1))[0]
      h.shift = (h.shift ?? 0) + 1
      if (h.pop < CAPITAL_POP) h.pop = nextSize(h.pop, b.cap(id, h)) // a colony fills at once; a core world still grows at its own pace
      if (from) { const o = s.worlds[from]; o.shift = (o.shift ?? 0) - 1; o.pop = Math.min(o.pop - 1, b.cap(from, o)) }
      const why = b.luck.get(id)!.site === 'lode' ? `the strike at ${w.name}` : w.size === 0 ? `the belt mines of ${w.name}` : `the yards and foundries of ${w.name}`
      this.say('growth', h.pop >= 9 && was < 9 || h.pop >= 7 && was < 7 ? 2 : 1, `Workers flock to ${w.name}`,
        from ? `Whole families leave ${this.name(from)} for ${why}.` : `Settlers from all over the ${p.name} head for ${why}.`, from ? [id, from] : [id], [p.id], { roll: r.note })
    }
  }

  /** The region around an unhappy world, as long as it is nearer to that world than to the capital. */
  private secede(p: Power, heart: WorldId | undefined, note: string): boolean {
    const { s, b, d } = this
    if (!heart || living(s).length >= this.b.most) return false
    const seat = b.base.get(p.capital)!, at = b.base.get(heart)!
    const region = [heart, ...b.near(heart, 3).map(o => o.id)].filter(id => s.worlds[id]?.pop && s.worlds[id].owner === p.id && id !== p.capital && distance(b.base.get(id)!, at) < distance(b.base.get(id)!, seat))
    if (region.length < 4) return false
    const capital = [...region].sort((x, y) => s.worlds[y].pop - s.worlds[x].pop)[0], base = b.base.get(capital)!
    const n = makePower(d, s, base, s.year, base.name), gone = Math.min(p.fleet, Math.max(1, Math.floor(p.fleet * region.length / this.owned[p.id].length)))
    const older = s.powers.filter(x => x.short === n.short).length
    if (older) n.name = `${ordinal(older + 1)} ${n.name}`
    Object.assign(n, { tech: Math.max(9, p.tech - 1), treasury: 4, fleet: gone + 1, worlds: region.length })
    p.fleet -= gone
    const kept = seatNow(b, s, this.old, capital)
    s.powers.push(n)
    for (const id of region) {
      const h = s.worlds[id]
      Object.assign(h, { owner: n.id, unrest: 0, freed: s.year })
      delete h.gov; delete h.taken; delete h.takenFrom
    }
    makeCapital(b, capital, s.worlds[capital])
    s.worlds[capital].seat = kept
    for (const h of Object.values(s.worlds)) if (h.known.includes(p.id) && !h.known.includes(n.id)) h.known.push(n.id)
    for (const id of this.owned[p.id]) if (s.worlds[id].owner === p.id) s.worlds[id].unrest = 0 // the angriest have left
    this.sort()
    for (const x of living(s)) if (x !== n && (x === p || relation(s, p.id, x.id)?.contact != null)) Object.assign(this.rel(n.id, x.id), { contact: s.year, tension: 2 })
    this.say('secession', 4, `${n.name} declares independence`, `${region.length} worlds led by ${base.name} leave the ${p.name}. Part of the fleet goes with them.`, region, [n.id, p.id], { roll: note, fix: y => { n.founded = y } })
    this.startWar(p, n, null, `the secession of ${base.name}`)
    return true
  }

  // ---------- events ----------

  private event() {
    const { s, b, d } = this, r = this.roll('event'), p = d.pick(living(s)), mine = this.owned[p.id], note = { roll: r.note }
    const lived = Object.keys(s.worlds).filter(id => s.worlds[id].pop && !unmet(s, id))
    if (r.n === 2) {
      const at = lived.filter(id => s.worlds[id].pop >= 4)
      if (!at.length) return
      const id = d.pick(at), hit = [id, ...b.near(id, 2).filter(o => lived.includes(o.id)).slice(0, Math.ceil(d.d6() / 2)).map(o => o.id)]
      for (const x of hit) s.worlds[x].quarantine = s.year + 2 * YEARS
      for (const x of hit) if (s.worlds[x].pop >= 4) s.worlds[x].pop--
      this.say('disaster', hit.length > 2 ? 3 : 2, `The ${this.name(id)} plague`, hit.length > 1 ? `It starts at ${this.name(id)} and travels with the freighters to ${list(hit.slice(1).map(x => this.name(x)))}.` : `The port at ${this.name(id)} closes before it can spread.`,
        hit, [...new Set(hit.map(x => s.worlds[x].owner).filter(o => o >= 0))], note)
    } else if (r.n === 3 || r.n === 4) {
      const calm = mine.filter(id => id !== p.capital && !s.worlds[id].unrest)
      for (let n = r.n - 2; n > 0 && calm.length; n--) s.worlds[calm.splice(Math.floor(d.next() * calm.length), 1)[0]].unrest = 1
      if (r.n === 3) {
        p.treasury = 0
        this.say('disaster', 3, `${p.short} crash`, d.pick(['The banks fail first, then the shipyards.', 'A generation of colonial bonds turns out to be worthless.', 'Half the merchant fleet is laid up within a year.']), [p.capital], [p.id], note)
      } else this.say('revolt', 3, `Succession crisis in ${p.short}`, 'Two claimants, one great seal, and garrisons that wait to see who wins.', [p.capital], [p.id], note)
    } else if (r.n === 5) {
      const wild = lived.filter(id => s.worlds[id].border !== undefined && s.worlds[id].band === undefined)
      if (wild.length && this.gather(d.pick(wild), r.note)) return
      const open = lived.filter(id => { const h = s.worlds[id]; return !h.pirate && !h.naval && h.border === undefined && h.tl === undefined && 'CDE'.includes(portOf(b, s, id)) })
      if (!open.length) return
      const id = d.pick(open)
      s.worlds[id].pirate = true
      this.say('disaster', 2, `Pirates at ${this.name(id)}`, 'Freighters start going missing. Somebody local is selling schedules.', [id], s.worlds[id].owner >= 0 ? [s.worlds[id].owner] : [], note)
    } else if (r.n === 9) {
      const open = Object.keys(s.worlds).filter(id => { const h = s.worlds[id]; return !h.pop && h.known.length && (h.quarantine ?? 0) <= s.year && b.cap(id, h) >= 3 && b.near(id, 3).some(o => s.worlds[o.id]?.pop) })
      if (!open.length) return
      const id = d.pick(open), h = s.worlds[id]
      Object.assign(h, { owner: INDEPENDENT, pop: 3, settled: s.year })
      this.say('colony', 2, `Free settlers on ${this.name(id)}`, d.pick(['They answer to no capital and mean to keep it that way.', 'Most of them left somewhere else in a hurry.', 'A mining co-operative puts up the money and asks for no flag.']), [id], [], { ...note, fix: y => { h.settled = y } })
    } else if (r.n === 10) {
      p.treasury += d.d6()
      this.say('growth', 2, `Boom years in ${p.short}`, 'Every yard is full and every bank is lending.', [p.capital], [p.id], note)
    } else if (r.n === 11) {
      this.say('tech', 2, `Breakthrough in ${p.short}`, `A laboratory on ${this.name(p.capital)} publishes first and asks permission later.`, [p.capital], [p.id], note)
      this.learn(p, 2)
    } else if (r.n === 12) {
      const q = living(s).filter(x => x !== p && relation(s, p.id, x.id)?.contact != null && !warBetween(s, p.id, x.id))
      if (!q.length) return
      const other = d.pick(q)
      this.say('diplomacy', 2, `${p.short}–${other.short} border incident`, 'A patrol ship is lost with all hands. Two reports are written, and they do not agree.', [], [p.id, other.id], note)
      this.strain(p, other, 2, null)
    }
  }

  // ---------- upkeep ----------

  private upkeep() {
    const { s, b, d } = this
    // Neighbours notice each other.
    for (const p of living(s)) for (const id of this.owned[p.id]) for (const o of b.near(id, jumpOf(p))) {
      const h = s.worlds[o.id]
      if (h?.pop && h.owner >= 0 && h.owner !== p.id && !(h.known.includes(p.id) && relation(s, p.id, h.owner)?.contact != null)) { this.chart(p, o.id); this.meet(p.id, h.owner, o.id) }
    }
    for (const [id, h] of Object.entries(s.worlds)) {
      // A scarred world, out of the fighting for 10 years, rebuilds: 1 limit back on a good roll.
      if ((h.shift ?? 0) < 0 && h.pop && (h.lastBattle ?? -99) < s.year - 2 * YEARS && h.border === undefined && d.d6() >= b.num('rebuildOn')) h.shift!++
      if (h.shift === 0) delete h.shift
      // Natives who have visitors gain a tech level on 10+.
      if (h.tl !== undefined && h.known.length && h.tl < 12 && d.d6(2) >= 10) h.tl++
      if (h.native && h.tl !== undefined && h.tl >= 9 && h.owner < 0 && h.border === undefined && living(s).length < this.b.most && !this.night()) this.starfarers(id, h)
      // Borderlands: a band forms on 10+. Without one, and with no fighting nearby, order returns after a few turns.
      if (h.border !== undefined && h.band === undefined && h.border < s.year) {
        if (d.d6(2) >= 10 && this.gather(id)) continue
        if (s.year - h.border >= b.num('calmAfter') * YEARS) {
          delete h.border
          h.freed = s.year - 25 // free to choose a side again
          this.say('diplomacy', 1, `Order returns to ${this.name(id)}`, 'A market, then a court, then a council. Nobody asks whose flag it used to fly.', [id], [])
        }
      }
      // Pirates leave on a 5+ if somebody with a fleet owns the world.
      if (h.pirate && h.owner >= 0 && s.powers[h.owner].fleet && !this.night() && d.d6() >= 5) {
        h.pirate = false
        this.say('disaster', 1, `Pirates driven from ${this.name(id)}`, `A ${s.powers[h.owner].short} squadron burns the base.`, [id], [h.owner])
      }
      // Free worlds grow too, slower, with nobody investing in them.
      if (h.pop && h.owner < 0 && !h.native && h.border === undefined && canGrow(b, id, h)) this.addMarks(id, R.lookup('growth', d.d6(2) + environment(b.base.get(id)!) - 2).n)
    }
    if (!this.night()) for (const p of s.powers) if (p.ended !== null && p.from && !p.role && !p.final && s.year - p.ended >= 40 && living(s).length < b.most && d.d6() === 6) this.comeBack(p)
    this.sort()
    for (const p of living(s)) {
      const mine = this.owned[p.id]
      if (mine.length < 3 && !p.from && !this.enemies(p).length && s.year - p.founded > 20) {
        Object.assign(p, { ended: s.year, worlds: 0 })
        for (const id of mine) Object.assign(s.worlds[id], { owner: INDEPENDENT, freed: s.year, gov: p.gov })
        this.say('fall', 3, `${p.name} fades away`, `Nobody abolishes it. ${this.name(p.capital)} simply stops sending ambassadors.`, [p.capital], [p.id], { fix: y => { p.ended = y } })
        continue
      }
      this.bases(p)
      p.worlds = mine.length
      p.income = incomeOf(b, s, p)
    }
  }

  /** One naval base for every 12 worlds, on Class A or B starports nearest to a rival. One scout base for every 8, where the map is emptiest. */
  private bases(p: Power) {
    const { s, b } = this, mine = this.owned[p.id]
    const edge = (id: WorldId) => b.near(id, 4).filter(o => { const h = s.worlds[o.id]; return h?.pop && h.owner >= 0 && h.owner !== p.id }).length
    const empty = (id: WorldId) => b.near(id, 3).filter(o => !s.worlds[o.id]?.pop).length
    const put = (kind: 'naval' | 'scout', per: number, ports: string, rank: (id: WorldId) => number) => {
      if (mine.filter(id => s.worlds[id][kind]).length >= Math.ceil(mine.length / per)) return
      const spot = mine.filter(id => !s.worlds[id][kind] && !s.worlds[id].pirate && ports.includes(portOf(b, s, id))).sort((x, y) => rank(y) - rank(x))[0]
      if (spot) s.worlds[spot][kind] = true
    }
    put('naval', 12, 'AB', edge)
    put('scout', 8, 'ABCD', empty)
  }

  private starfarers(id: WorldId, h: HWorld) {
    const { s, b, d } = this, p = makePower(d, s, b.base.get(id)!, s.year, h.native!), met = h.known.filter(k => s.powers[k].ended === null)
    Object.assign(p, { tech: h.tl, treasury: 4 })
    const kept = seatNow(b, s, this.old, id)
    s.powers.push(p)
    this.owned.push([id])
    Object.assign(h, { owner: p.id, unrest: 0, settled: h.settled ?? 0 })
    makeCapital(b, id, h)
    h.seat = kept
    delete h.tl
    for (const k of met) Object.assign(this.rel(p.id, k), { contact: s.year, tension: 2 })
    h.known.push(p.id)
    this.say('secession', 4, `The ${h.native} reach the stars`, `The first jump ships built on ${this.name(id)} leave orbit under the flag of the ${p.name}. ${met.length ? 'Their neighbours had not planned for that.' : h.known.length > 1 ? 'The strangers who first found them are long gone.' : 'Nobody outside has met them yet.'}`, [id], [p.id], { fix: y => { p.founded = y } })
  }

  // ---------- the end game ----------

  /** The Long Night is falling, or has fallen and not yet lifted. */
  private night() { return longNight(this.s) }

  /** Each ending chosen at setup begins when its own trigger is met, and then runs its course. Several can be under way at once. */
  private endgame() {
    const { s } = this, list = (Object.keys(R.ENDINGS) as Ending[]).filter(k => this.b.config.endgame?.includes(k))
    if (!list.length) return
    for (const kind of list) { const e = s.ends?.[kind]; if (e) this.carryOn(kind, e) }
    for (const kind of list) {
      if (s.ends?.[kind] || !this.triggered(kind)) continue
      const e: EndState = { year: s.year }
      ;(s.ends ??= {})[kind] = e
      ;({ interloper: () => this.interloper(e), darkness: () => this.stars(e, true), filter: () => this.warn(), night: () => this.fall(e), ascension: () => this.ascend(e), precursors: () => this.wake(e) })[kind]()
    }
  }

  /** Has this ending's trigger been met? */
  private triggered(kind: Ending): boolean {
    const { s, b, d } = this
    const settled = Object.values(s.worlds).filter(h => h.pop).length
    if (kind === 'darkness') return settled >= R.DARK_AT.share * b.base.size && d.d6() >= R.DARK_AT.roll
    if (kind === 'precursors') { const sites = this.ruins(); return sites.length > 0 && sites.every(id => s.worlds[id]?.known.length) } // the last artifact is found
    if (kind === 'interloper') return !this.night() && peopleOf(s) >= R.REAPING_AT.people && d.d6(2) >= R.END_AT.roll // it cannot come while the drives are down
    if (kind === 'ascension') return living(s).some(p => !p.role && p.tech >= 15 && this.owned[p.id].length)
    return settled >= R.END_AT.share * b.base.size && d.d6(2) >= R.END_AT.roll
  }

  private carryOn(kind: Ending, e: EndState) {
    const { s, d } = this
    if (kind === 'darkness') {
      // Warned stars die on time; then, if a check is due, another star may start to fail.
      for (const x of (e.doomed ?? []).filter(x => x.at <= s.year)) this.darken(x.id, x.nova)
      e.doomed = (e.doomed ?? []).filter(x => x.at > s.year)
      if ((e.next ?? 0) <= s.year) this.stars(e, false)
    }
    if (kind === 'filter') for (const p of living(s)) if (p.tech >= 15 && d.d6(2) >= 10) this.burn(p)
    if (kind === 'night') {
      if (e.flicker?.includes(s.year) && !e.flicker.includes(s.year - YEARS)) {
        const first = e.flicker[0] === s.year
        this.say('disaster', 3, 'The jump drives fail', `Every drive on the map goes dead at once, ${first ? 'and nobody knows for how long' : 'for longer this time'}. Ships in jump space do not come out.`, [], living(s).map(p => p.id))
      } else if (e.flicker?.includes(s.year - YEARS) && !e.flicker.includes(s.year) && s.year < (e.start ?? Infinity)) {
        this.say('diplomacy', 2, 'The drives come back', 'Ships move again, and the comm lines catch up on years of mail. Nobody trusts it to last.', [], living(s).map(p => p.id))
      }
      if (s.year === e.start) this.say('disaster', 4, 'The Long Night falls', 'This time the drives do not come back. Every world is on its own, for as long as it takes.', [], living(s).map(p => p.id))
      if (deepNight(s)) this.darkYears()
      else if ((e.over ?? Infinity) <= s.year) {
        if (e.power === undefined) {
        e.power = -1 // the dawn is told once
          this.say('diplomacy', 4, 'Dawn after the Long Night', `After ${s.year - (e.start ?? e.year)} years the first ships come through on schedule again, and the comm lines wake one by one. Many of the worlds they reach no longer answer to anyone.`, [], living(s).map(p => p.id), { end: true })
        }
        // Slowly, ports are rebuilt and skills relearnt.
        for (const h of Object.values(s.worlds)) if ((h.decay || h.lapse) && h.pop && d.d6() >= 5) { if (h.decay) h.decay--; else h.lapse!-- }
      }
    }
    if (kind === 'ascension' && e.power !== undefined && s.powers[e.power].ended === null) this.ascend(e)
    const x = (kind === 'interloper' || kind === 'precursors') && e.power !== undefined ? s.powers[e.power] : undefined
    if (x?.ended === null) this.press(x, e)
  }

  /** A greater enemy goes to war with every power within reach of its worlds, and grows stronger for a while. */
  private press(x: Power, e: EndState) {
    const { s, b } = this, mine = this.owned[x.id]
    const turns = (s.year - e.year) / YEARS
    if (x.role === 'interloper') { this.reap(x, e); return }
    // The precursors: until their worlds are one empire, they grow stronger and fight everyone in reach. Then they are a power like any other, if a hard one.
    if (e.over !== undefined) return
    if (this.unified(x)) {
      e.over = s.year
      this.say('founding', 4, `The ${x.name} is whole`, `For the first time since they slept, every ${x.short} world can see another from its own sky. The ${x.name} stops calling for war and starts sending envoys.`, [x.capital], [x.id], { end: true })
      return
    }
    if (x.fleet < 50) x.fleet += R.PRECURSORS.reinforce
    void turns
    const reach = new Set(mine.flatMap(id => b.near(id, jumpOf(x) + 1).map(o => o.id)))
    for (const q of living(s)) {
      if (q === x || warBetween(s, x.id, q.id) || ![...reach].some(id => s.worlds[id]?.pop && s.worlds[id].owner === q.id)) continue
      Object.assign(this.rel(x.id, q.id), { contact: this.rel(x.id, q.id).contact ?? s.year, allied: null, truce: 0 })
      this.startWar(x, q, null, 'the worlds the precursors call their own')
    }
  }

  /**
   * The Reaping: each turn it strikes up to three times at the most populous worlds within 4 parsecs of its landing or of anything it has struck,
   * and razes what it takes. People near its strikes flee away from it. It leaves once the map holds a tenth of the people it held when it came.
   */
  private reap(x: Power, e: EndState) {
    const { s, b, d } = this
    const leave = (why: string) => {
      const mine = this.owned[x.id]
      Object.assign(x, { ended: s.year, worlds: 0, fleet: 0, final: true })
      for (const id of mine) this.lose(id)
      for (const w of s.wars) if (w.ended === null && (w.a === x.id || w.b === x.id)) { w.ended = s.year; w.outcome = `The ${x.name} leaves` }
      e.over = s.year
      this.say('fall', 4, `The ${x.name} leaves`, why, mine, [x.id], { end: true })
      this.sort()
    }
    if (peopleOf(s) <= R.REAPING_AT.leaveAt * (e.people ?? 0)) return leave(`Its ships turn for the ${x.from} edge, holds full. Nine in ten of the people who lived here when it came are gone.`)
    if (x.fleet < 2) return leave(`What is left of its fleet turns for the ${x.from} edge. It has never been beaten before, and does not stay to see what comes next.`)
    x.fleet = Math.min(60, x.fleet + 3)
    // Everyone it can reach is at war with it, whether they like it or not.
    const reach = () => new Set([x.capital, ...(e.front ?? [])].flatMap(id => [id, ...b.near(id, 4).map(o => o.id)]))
    for (const q of living(s)) if (q !== x && !warBetween(s, x.id, q.id) && [...reach()].some(id => s.worlds[id]?.pop && s.worlds[id].owner === q.id)) {
      Object.assign(this.rel(x.id, q.id), { contact: this.rel(x.id, q.id).contact ?? s.year, allied: null, truce: 0 })
      this.startWar(x, q, null, 'nothing anyone could name')
    }
    const struck: WorldId[] = []
    for (let k = 0, strikes = 3 + Math.floor(x.fleet / 15); k < strikes && x.fleet >= 2; k++) {
      const target = [...reach()].filter(id => s.worlds[id]?.pop && s.worlds[id].owner !== x.id && s.worlds[id].dark === undefined)
        .sort((u, v) => s.worlds[v].pop - s.worlds[u].pop || (s.worlds[v].marks ?? 0) - (s.worlds[u].marks ?? 0) || (u < v ? -1 : 1))[0]
      if (!target) break
      const h = s.worlds[target], q = h.owner >= 0 ? s.powers[h.owner] : undefined
      if (q && q.ended === null) {
        if (!warBetween(s, x.id, q.id)) this.startWar(x, q, null, 'nothing anyone could name')
        this.battle(x, q, target, x.fleet) // it has nothing to guard: everything goes in
        if (s.worlds[target].pop) continue // it held
      } else {
        const people = h.pop
        this.raze(target, 'razed')
        this.say('war', people >= 7 ? 4 : 3, `${this.name(target)} is reaped`, `Nobody there had a fleet to lose. ${people >= 7 ? 'Billions' : people >= 4 ? 'Millions' : 'Thousands'} are taken; the cities are left standing, empty.`, [target], [x.id])
      }
      struck.push(target)
      ;(e.front ??= []).push(target)
    }
    // Whatever else fell to it, it reaps too.
    for (const id of this.owned[x.id]) if (id !== x.capital && s.worlds[id].pop) this.raze(id, 'razed')
    this.sort()
    // Migrants: within 3 parsecs of a strike, 4+ on 1D6 and one population step flees to a world farther away, its own power's first.
    const fled: [WorldId, WorldId][] = []
    for (const at of struck) for (const o of b.near(at, 3)) {
      const h = s.worlds[o.id]
      if (!h?.pop || h.pop < 2 || h.owner === x.id || fled.some(([f]) => f === o.id) || d.d6() < 4) continue
      const to = b.near(o.id, 6).map(n => n.id).filter(n => s.worlds[n]?.pop && s.worlds[n].owner !== x.id && s.worlds[n].dark === undefined && distance(b.base.get(n)!, b.base.get(at)!) > distance(b.base.get(o.id)!, b.base.get(at)!) + 1)
        .sort((u, v) => Number(s.worlds[u].owner !== h.owner) - Number(s.worlds[v].owner !== h.owner) || distance(b.base.get(v)!, b.base.get(at)!) - distance(b.base.get(u)!, b.base.get(at)!) || (u < v ? -1 : 1))[0]
      if (!to) continue
      h.pop--; h.marks = 0
      const t = s.worlds[to]
      t.pop = Math.min(TOP_POP, t.pop + 1)
      if (t.pop > b.cap(to, t)) t.shift = (t.shift ?? 0) + 1
      fled.push([o.id, to])
    }
    if (fled.length) {
      const few = (ids: WorldId[]) => { const u = [...new Set(ids)]; return u.length > 5 ? list([...u.slice(0, 4).map(id => this.name(id)), `${u.length - 4} other worlds`]) : list(u.map(id => this.name(id))) }
      this.say('colony', 2, `Refugees flee the ${x.short}`, `People pour out of ${few(fled.map(([a]) => a))} and crowd into ${few(fled.map(([, z]) => z))}.`, [...new Set(fled.flat())], [...new Set(fled.flat().map(id => s.worlds[id].owner).filter(o => o >= 0))])
    }
  }

  /** A world is left empty: everyone dead or gone. It keeps its charts, its scars and its limit. */
  private raze(id: WorldId, mark: 'razed' | 'emptied' | 'burnt') {
    const { s } = this, h = s.worlds[id], keep = mark === 'emptied' ? { relic: true as const, ...(h.monument ? { monument: h.monument } : {}) } : {}
    if (h.band !== undefined && s.bands[h.band].base === id) s.bands[h.band].ended = s.year // a band without its base breaks up
    s.worlds[id] = { ...unsettled(), known: h.known, battles: h.battles, ...(h.lastBattle !== undefined ? { lastBattle: h.lastBattle } : {}),
      ...(h.cap !== undefined && !h.native ? { cap: h.cap } : {}), ...(h.shift ? { shift: h.shift } : {}), ...(h.dark !== undefined ? { dark: h.dark } : {}), ...keep, [mark]: s.year }
  }

  /** A power whose capital is gone without a conqueror moves to its biggest world, or fades away with fewer than 3 left. */
  private relocate(p: Power) {
    const { s } = this
    this.sort()
    if (p.ended !== null || (s.worlds[p.capital]?.pop && s.worlds[p.capital].owner === p.id)) return
    const left = this.owned[p.id]
    if (left.length < 3) {
      Object.assign(p, { ended: s.year, worlds: 0, fleet: 0 })
      for (const id of left) Object.assign(s.worlds[id], { owner: INDEPENDENT, freed: s.year, gov: p.gov })
      for (const w of s.wars) if (w.ended === null && (w.a === p.id || w.b === p.id)) { w.ended = s.year; w.outcome = `The ${p.name} is gone` }
      this.say('fall', 4, `${p.name} is no more`, `With ${this.name(p.capital)} gone there is nothing left to govern.`, left, [p.id])
      this.sort()
      return
    }
    const seat = [...left].sort((x, y) => s.worlds[y].pop - s.worlds[x].pop || (x < y ? -1 : 1))[0], kept = seatNow(this.b, s, this.old, seat)
    p.capital = seat
    makeCapital(this.b, seat, s.worlds[seat])
    s.worlds[seat].seat = kept
    this.moved.add(p.id)
    this.say('war', 3, `${p.short} government moves to ${this.name(seat)}`, `What is left of the ${p.name} is governed from there now.`, [seat], [p.id])
  }

  /**
   * The stars go out. The first star starts to fail at once; after that 1D6 at each check: 3+ dooms a star, and the roll is the number of turns to the next check.
   * A failing star gives 2 turns' warning, then goes out. It is a supernova on a 6: every settled world within 1 parsec dies too, though those stars stay lit.
   */
  private stars(e: EndState, first: boolean) {
    const { d, s, b } = this, roll = first ? 6 : d.d6()
    e.next = s.year + (first ? d.d6() : roll) * YEARS
    if (roll < 3) return
    const lit = [...b.base.keys()].filter(id => s.worlds[id]?.dark === undefined && s.worlds[id]?.failing === undefined)
    if (!lit.length) return
    const id = lit[Math.floor(d.next() * lit.length)], h = this.w(id)
    h.failing = s.year
    ;(e.doomed ??= []).push({ id, at: s.year + 2 * YEARS, nova: !first && d.d6() === 6 })
    const owner = h.pop && h.owner >= 0 ? s.powers[h.owner] : undefined
    this.say('disaster', first ? 4 : h.pop >= 4 ? 3 : 2, first ? `The star of ${this.name(id)} is failing` : `${this.name(id)}'s star is failing`,
      `${first ? 'Astronomers have never seen anything like it, and cannot say why. ' : ''}They give it ten years. ${h.pop ? `${owner ? `The ${owner.name} starts` : 'Its people start'} ${h.pop >= 7 ? 'the largest evacuation anyone has seen' : h.pop >= 4 ? 'to evacuate the cities' : 'to load the ships'}.` : 'Nobody lives there.'}`,
      [id], owner ? [owner.id] : [], first ? { end: true } : {})
  }

  /** Before a failing star goes out, whoever can leave does: 1 to 3 population steps settle on the nearest worlds within 4 parsecs, its own power's first. */
  private refuge(id: WorldId): WorldId[] {
    const { s, b } = this, h = s.worlds[id], steps = h.pop >= 7 ? 3 : h.pop >= 4 ? 2 : h.pop ? 1 : 0
    if (!steps) return []
    const to = b.near(id, 4).map(o => o.id).filter(o => s.worlds[o]?.pop && s.worlds[o].dark === undefined && s.worlds[o].failing === undefined && s.worlds[o].band === undefined)
      .sort((x, y) => Number(s.worlds[x].owner !== h.owner || h.owner < 0) - Number(s.worlds[y].owner !== h.owner || h.owner < 0)
        || C.distance(b.base.get(id)!, b.base.get(x)!) - C.distance(b.base.get(id)!, b.base.get(y)!) || s.worlds[y].pop - s.worlds[x].pop || (x < y ? -1 : 1)).slice(0, steps)
    for (const o of to) {
      const t = s.worlds[o]
      t.pop = Math.min(TOP_POP, t.pop + 1)
      if (t.pop > b.cap(o, t)) t.shift = (t.shift ?? 0) + 1 // the newcomers crowd in, and stay
    }
    return to
  }

  /** A warned star goes out, or blows up. */
  private darken(id: WorldId, nova: boolean) {
    const { s, b } = this, h = this.w(id)
    if (h.dark !== undefined) return
    const first = !Object.values(s.worlds).some(x => x.dark !== undefined)
    const fled = this.refuge(id), people = h.pop
    const owner = people && h.owner >= 0 ? s.powers[h.owner] : undefined
    const hosts = [...new Set(fled.map(o => s.worlds[o].owner).filter(o => o >= 0 && o !== h.owner))].map(o => s.powers[o])
    this.raze(id, 'razed')
    const x = s.worlds[id]
    delete x.razed
    x.dark = s.year
    x.known = []
    const toll = (n: number) => n >= 7 ? 'Billions' : n >= 4 ? 'Millions' : 'Thousands'
    const escape = fled.length ? `Refugees reach ${list(fled.map(o => this.name(o)))}${hosts.length ? `, and the ${list(hosts.map(p => p.name))} ${hosts.length === 1 ? 'takes' : 'take'} them in` : ''}. ` : ''
    const left = people ? `${fled.length ? `${toll(Math.max(1, people - 2))} more` : toll(people)} could not get out${nova ? '' : ' and die in the cold'}${owner ? `, and the ${owner.name} loses a world` : ''}.` : 'Nobody lived there.'
    if (!nova) {
      this.say('disaster', first ? 4 : people >= 4 ? 3 : 2, first ? `The star of ${this.name(id)} goes out` : `${this.name(id)} goes dark`, `${escape}${left}`, [id, ...fled], owner ? [owner.id] : [])
      if (owner?.capital === id) this.relocate(owner)
      this.sort()
      return
    }
    // A supernova: the neighbours' stars survive, their people do not. Nobody warned them.
    const near = b.near(id, 1).map(o => o.id).filter(o => s.worlds[o]?.pop && s.worlds[o].dark === undefined)
    const hit = [...(owner ? [owner.id] : []), ...near.map(o => s.worlds[o].owner)].filter(o => o >= 0)
    const losers = [...new Set(hit)].map(o => s.powers[o])
    for (const o of near) { this.raze(o, 'burnt'); s.worlds[o].quarantine = s.year + 20 * YEARS }
    this.say('disaster', 4, `${this.name(id)} goes supernova`,
      `${escape}${people ? `${left} ` : ''}${near.length ? `The blast sweeps ${list(near.map(o => this.name(o)))} clean of life, with no warning at all; nobody will land there for a century.` : 'Nobody lived near enough to die of it.'}${losers.length ? ` The ${list(losers.map(p => p.name))} ${losers.length === 1 ? 'loses' : 'lose'} ${losers.length === 1 && hit.length === 1 ? 'a world' : 'worlds'}.` : ''}`,
      [id, ...near, ...fled.filter(o => !near.includes(o))], losers.map(p => p.id))
    this.sort()
    for (const p of losers) this.relocate(p)
  }

  /** The great filter, armed: a warning, and better research for everyone. */
  private warn() {
    this.say('tech', 4, 'The great filter', 'Physicists on a dozen worlds publish the same result in the same year: the next tech level opens a door that cannot be closed again. Research speeds up everywhere. Nobody stops.', [], living(this.s).map(p => p.id), { end: true })
  }

  /** A power at tech level 15 destroys itself, and everything within reach of the blast. */
  private burn(p: Power) {
    const { s, b, d } = this, radius = 2 + Math.floor(d.d6() / 3), centre = p.capital
    const hit = [centre, ...b.near(centre, radius).map(o => o.id)].filter(id => s.worlds[id]?.pop)
    const others = [...new Set(hit.map(id => s.worlds[id].owner).filter(o => o >= 0 && o !== p.id))]
    for (const id of hit) { this.raze(id, 'burnt'); s.worlds[id].quarantine = s.year + 20 * YEARS }
    this.sort()
    Object.assign(p, { ended: s.year, worlds: 0, fleet: 0, final: true })
    for (const id of this.owned[p.id]) this.lose(id)
    for (const w of s.wars) if (w.ended === null && (w.a === p.id || w.b === p.id)) { w.ended = s.year; w.outcome = `The ${p.name} destroys itself` }
    this.say('disaster', 4, `${p.name} passes the filter`, `In one night ${this.name(centre)} and ${hit.length - 1} ${hit.length === 2 ? 'world' : 'worlds'} within ${radius} parsecs of it go silent.${others.length ? ` The ${list(others.map(o => s.powers[o].name))} ${others.length === 1 ? 'loses' : 'lose'} worlds in the blast.` : ''} The rest of the ${p.short} worlds are on their own.`, hit, [p.id, ...others])
    this.sort()
    for (const o of others) this.relocate(s.powers[o])
  }

  /** The Long Night begins: the drives flicker out 1 to 3 times, each time for longer, then fail for 200 to 300 years. */
  private fall(e: EndState) {
    const { s, d } = this, flickers = 1 + Math.floor((d.d6() - 1) / 2)
    let at = s.year + YEARS
    e.flicker = []
    for (let k = 1; k <= flickers; k++) { for (let i = 0; i < k; i++) e.flicker.push(at + i * YEARS); at += (k + 1) * YEARS } // k turns dark, then a turn of light
    e.start = at
    e.over = at + (40 + 4 * (d.d6() - 1)) * YEARS
    this.say('disaster', 4, 'The jump drives flicker', 'All over the map, drives misfire for a few hours and then work again. Engineers find nothing wrong. It happens again the next week.', [], living(s).map(p => p.id), { end: true })
  }

  /** A turn of the Long Night: power tech slips, worlds without trade suffer, and far worlds go their own way. */
  private darkYears() {
    const { s, b, d } = this
    for (const p of living(s)) if (p.tech > 9 && d.d6() === 1) {
      p.tech--; p.marks = 0
      this.say('tech', 2, `${p.short} slips to tech level ${p.tech}`, d.pick(['The last yard that could build a jump drive closes.', 'Spare parts are cannibalised from ships that will never fly again.', 'The engineers who understood the old drives are dying, and nobody replaces them.']), [p.capital], [p.id])
    }
    // Hard years: 2D6 + the world's environment, 3 or less, and it loses people, its port runs down, or its skills fade.
    const hit: Record<'people' | 'port' | 'skill', WorldId[]> = { people: [], port: [], skill: [] }
    for (const [id, h] of Object.entries(s.worlds)) {
      if (!h.pop || d.d6(2) + environment(b.stars.world(id)!) > 3) continue
      const r = d.d6()
      if (r <= 2 && h.pop > 1) { h.pop--; h.marks = 0; hit.people.push(id) }
      else if (r <= 4 && (h.decay ?? 0) < 3) { h.decay = (h.decay ?? 0) + 1; hit.port.push(id) }
      else if ((h.lapse ?? 0) < 4) { h.lapse = (h.lapse ?? 0) + 1; hit.skill.push(id) }
    }
    const few = (ids: WorldId[]) => ids.length > 5 ? list([...ids.slice(0, 4).map(id => this.name(id)), `${ids.length - 4} other worlds`]) : list(ids.map(id => this.name(id)))
    const parts = [hit.people.length && `people go hungry on ${few(hit.people)}`, hit.port.length && `ports run down on ${few(hit.port)}`, hit.skill.length && `skills are lost on ${few(hit.skill)}`].filter(Boolean) as string[]
    const all = [...hit.people, ...hit.port, ...hit.skill], hurt = [...new Set(all.map(id => s.worlds[id].owner).filter(o => o >= 0))]
    if (parts.length) this.say('disaster', 2, 'Hard years without trade', `${parts.join('; ').replace(/^./, c => c.toUpperCase())}.`, all, hurt)
    // Far worlds drift away: 2D6 + half the parsecs to the capital, 13+.
    for (const p of living(s)) {
      const seat = b.base.get(p.capital)!, gone = this.owned[p.id].filter(id => id !== p.capital && d.d6(2) + Math.floor(distance(seat, b.base.get(id)!) / 2) >= 13)
      if (!gone.length) continue
      for (const id of gone) { const h = s.worlds[id]; Object.assign(h, { owner: INDEPENDENT, freed: s.year, unrest: 0, naval: false, scout: false }); delete h.gov }
      this.say('revolt', gone.length >= 3 ? 3 : 2, `${gone.length} ${p.short} ${gone.length === 1 ? 'world goes its' : 'worlds go their'} own way`, `${few(gone)} ${gone.length === 1 ? 'has' : 'have'} heard nothing from ${this.name(p.capital)} in years, and ${gone.length === 1 ? 'stops' : 'stop'} waiting.`, gone, [p.id])
      this.sort()
    }
  }

  /** The most advanced power leaves, half its worlds at a time, the capital last. */
  private ascend(e: EndState) {
    const { s, b } = this
    if (e.power === undefined) {
      const p = living(s).filter(x => !x.role && x.tech >= 15 && this.owned[x.id].length).sort((x, y) => this.owned[y.id].length - this.owned[x.id].length || x.id - y.id)[0]
      if (!p) { e.over = s.year; return }
      e.power = p.id
      for (const w of s.wars) if (w.ended === null && (w.a === p.id || w.b === p.id)) { w.ended = s.year; w.outcome = `The ${p.name} has other things to think about` }
      p.fleet = 0
      this.say('tech', 4, `The ${p.short} begin to ascend`, `At tech level 15 the ${p.name} stops answering its envoys and calls its ships home. Its people start to draw in toward ${this.name(p.capital)}, world by world, and from there they go somewhere none of the charts show.`, [p.capital], [p.id], { end: true })
    }
    // Each turn the outermost worlds, within a parsec of the farthest, empty: their people move one step in toward the capital.
    const p = s.powers[e.power], home = b.base.get(p.capital)!, far = (id: WorldId) => distance(home, b.base.get(id)!)
    const mine = this.owned[p.id].filter(id => id !== p.capital)
    if (mine.length) {
      const reach = Math.max(...mine.map(far)), go = mine.filter(id => far(id) >= reach - 1).sort((x, y) => far(y) - far(x) || (x < y ? -1 : 1))
      const inner = [...mine.filter(id => !go.includes(id)), p.capital], took = new Set<WorldId>()
      for (const id of go) {
        // The people move to the nearest of the power's worlds that is closer to the capital, and crowd in.
        const to = inner.filter(o => far(o) < far(id)).sort((x, y) => distance(b.base.get(id)!, b.base.get(x)!) - distance(b.base.get(id)!, b.base.get(y)!) || far(x) - far(y) || (x < y ? -1 : 1))[0]
        if (to && s.worlds[id].pop) {
          const t = s.worlds[to]
          t.pop = Math.min(TOP_POP, t.pop + 1)
          if (t.pop > b.cap(to, t)) t.shift = (t.shift ?? 0) + 1
          took.add(to)
        }
        this.raze(id, 'emptied')
      }
      const few = (ids: WorldId[]) => ids.length > 6 ? list([...ids.slice(0, 5).map(id => this.name(id)), `${ids.length - 5} other worlds`]) : list(ids.map(id => this.name(id)))
      this.say('colony', 3, `${go.length} ${p.short} ${go.length === 1 ? 'world empties' : 'worlds empty'}`, `The people of ${few(go)} move in${took.size ? ` to ${few([...took])}` : ''}. The cities, ports and factories are left as they were, lights still on.`, [...go, ...took], [p.id])
    } else {
      // The homeworld goes last, and keeps a monument.
      const h = s.worlds[p.capital]
      h.monument = { name: p.name, year: s.year }
      this.raze(p.capital, 'emptied')
      Object.assign(p, { ended: s.year, worlds: 0, final: true })
      e.over = s.year
      this.say('fall', 4, `The ${p.name} has ascended`, `${this.name(p.capital)} is empty. In the square before the old government house the ${p.short} left a monument, and nothing else: no message, no map, no way to follow.`, [p.capital], [p.id], { end: true })
    }
    this.sort()
  }

  /** Ruins that can still wake. */
  private ruins() { return [...this.b.base.keys()].filter(id => this.b.luck.get(id)!.site === 'ruins' && this.s.worlds[id]?.dark === undefined && !this.s.worlds[id]?.burnt) }

  /** The precursors wake in all their ruins at once, and take back the worlds around them. */
  private wake(e: EndState) {
    const { s, b, d } = this, sites = this.ruins()
    const seat = [...sites].sort((x, y) => sites.filter(o => distance(b.base.get(o)!, b.base.get(y)!) <= 4).length - sites.filter(o => distance(b.base.get(o)!, b.base.get(x)!) <= 4).length || (x < y ? -1 : 1))[0]
    const short = d.pick(['Sleeper', 'Builder', 'Elder', 'Watcher', 'Firstborn', 'Keeper'])
    // Whoever lived at the ruins is gone, and so are the squadrons based there: each power loses the share of its fleet that its lost worlds were.
    const held = new Map<number, number>(), had = new Map<number, number>()
    for (const id of sites) { const h = s.worlds[id]; if (h?.pop && h.owner >= 0 && s.powers[h.owner].ended === null) held.set(h.owner, (held.get(h.owner) ?? 0) + 1) }
    for (const o of held.keys()) had.set(o, this.owned[o].length)
    const p = makePower(d, s, b.base.get(seat)!, s.year, short)
    Object.assign(p, { role: 'precursor', tech: 15, treasury: 20, fleet: 20 + 3 * sites.length, marks: 0 })
    s.powers.push(p)
    this.owned.push([])
    let gone = 0
    for (const id of sites) {
      const before = this.w(id)
      gone += before.pop ? multiplier(before.marks ?? 0) * 10 ** before.pop : 0
      if (before.pop) this.raze(id, 'razed')
      const h = this.w(id)
      delete h.razed
      Object.assign(h, { owner: p.id, unrest: 0, settled: s.year, pop: Math.max(5, Math.min(CAPITAL_POP, b.cap(id, h) || 5)), known: [...new Set([...h.known, p.id])] })
    }
    makeCapital(b, seat, s.worlds[seat])
    this.sort()
    e.power = p.id
    for (const [o, n] of held) { const q = s.powers[o]; q.fleet -= Math.min(q.fleet, Math.ceil(q.fleet * n / Math.max(1, had.get(o)!))) }
    const toll = gone >= 1e9 ? `${Math.round(gone / 1e9)} billion` : gone >= 1e6 ? `${Math.round(gone / 1e6)} million` : 'Thousands of'
    this.say('founding', 4, `The ${short}s wake`, `The last precursor artifact is found, and every ruin on the map lights up in the same hour. ${gone ? `${toll} people who lived among them are simply gone, with the ships in orbit. ` : ''}By morning the ${p.name} speaks from ${this.name(seat)} and holds all ${sites.length} ruin worlds.`, sites, [p.id, ...held.keys()], { end: true })
    for (const o of held.keys()) {
      const q = s.powers[o]
      Object.assign(this.rel(p.id, o), { contact: s.year })
      if (q.ended === null) { this.startWar(p, q, null, 'the worlds the precursors call their own'); this.relocate(q) }
    }
  }

  /** Are the precursors' worlds one empire: each within 2 parsecs of another, all joined to the capital? */
  private unified(x: Power): boolean {
    const { b } = this, mine = this.owned[x.id], seen = new Set([x.capital]), todo = [x.capital]
    while (todo.length) { const at = todo.pop()!; for (const o of mine) if (!seen.has(o) && distance(b.base.get(at)!, b.base.get(o)!) <= 2) { seen.add(o); todo.push(o) } }
    return mine.length >= 5 && mine.every(o => seen.has(o))
  }

  /** The interloper lands on its edge with an overwhelming fleet. */
  private interloper(e: EndState) {
    const { s, b, d } = this, from = d.pick(Object.keys(EDGES) as Edge[])
    const shore = [...b.base.values()].filter(w => depth(w, from, b.stars.shape) <= 1 && b.cap(w.id, s.worlds[w.id]) >= 3 && !s.worlds[w.id]?.native && !living(s).some(q => q.capital === w.id))
    const w = shore.map(x => ({ x, n: (s.worlds[x.id]?.pop ?? 0) + d.next() * 3 })).sort((x, y) => x.n - y.n)[0]?.x
    if (!w) { e.over = s.year; return }
    const taken = new Set(s.powers.map(x => x.short)), short = (() => { let n = C.rollName(d); while (taken.has(n)) n = C.rollName(d); return n })()
    const best = living(s)
    const p = makePower(d, s, w, s.year, short)
    e.people = peopleOf(s)
    p.name = `${short} ${d.pick(['Host', 'Harvest', 'Swarm', 'Reach'])}`
    Object.assign(p, { from, role: 'interloper', tech: 12 + d.d6(), treasury: 20, fleet: Math.max(12, 2 * Math.max(0, ...best.map(x => x.fleet))), marks: 0 })
    s.powers.push(p)
    this.owned.push([])
    const h = this.w(w.id), holder = h.pop && h.owner >= 0 ? h.owner : INDEPENDENT
    Object.assign(h, { owner: p.id, settled: h.settled ?? s.year, unrest: 0, naval: false, scout: false, pirate: false })
    for (const key of ['gov', 'taken', 'takenFrom', 'freed', 'band', 'border', 'depot', 'seat'] as const) delete h[key]
    makeCapital(b, w.id, h)
    if (!h.known.includes(p.id)) h.known.push(p.id)
    this.sort()
    e.power = p.id
    this.say('founding', 4, `${p.name} arrives`, `A war fleet bigger than any on the map comes in over the ${from} edge${holder >= 0 ? ` and takes ${w.name} from the ${s.powers[holder].name}` : ` and lands on ${w.name}`}. It answers no hails.`, [w.id], holder >= 0 ? [p.id, holder] : [p.id], { end: true })
    if (holder >= 0) this.relocate(s.powers[holder])
    this.press(p, e)
  }

  /** A power thrown off the map still has a homeland. It lands on the least populated world along its old edge. */
  private comeBack(p: Power) {
    const { s, b, d } = this
    const shore = [...b.base.values()].filter(x => { const y = s.worlds[x.id]; return depth(x, p.from!, b.stars.shape) <= 1 && b.cap(x.id, y) >= 3 && !y?.native && !y?.naval && y?.border === undefined && (y?.quarantine ?? 0) <= s.year && !s.powers.some(q => q.ended === null && q.capital === x.id) })
    const w = shore.map(x => ({ x, n: (s.worlds[x.id]?.pop ?? 0) + d.next() })).sort((x, y) => x.n - y.n)[0]?.x
    if (!w) return
    const used = new Set(living(s).map(x => x.colour)), h = this.w(w.id), holder = h.pop ? h.owner : INDEPENDENT
    Object.assign(p, {
      ended: null, capital: w.id, tech: Math.max(p.tech, ...living(s).map(x => x.tech - 1)), marks: 0, treasury: 8, fleet: 6, worlds: 1,
      colour: used.has(p.colour) ? [0, 1, 2, 3, 4, 5].find(x => !used.has(x)) ?? 5 : p.colour,
    })
    Object.assign(h, { owner: p.id, settled: h.settled ?? s.year, unrest: 0, scout: false, pirate: false })
    makeCapital(b, w.id, h)
    delete h.seat // a fleet from beyond the map builds its own port
    if (!h.known.includes(p.id)) h.known.push(p.id)
    this.sort()
    this.say('founding', 4, `${p.name} returns`, `A new fleet comes in over the ${p.from} edge and ${holder >= 0 ? `takes ${w.name} from the ${s.powers[holder].name}` : `lands on ${w.name}`}. It brought a map this time.`, [w.id], holder >= 0 ? [p.id, holder] : [p.id])
    if (holder >= 0) {
      Object.assign(this.rel(p.id, holder), { contact: this.rel(p.id, holder).contact ?? s.year, truce: 0, allied: null })
      this.strain(p, s.powers[holder], 3, w.id)
    }
  }
}

/** The Cepheus population multiplier for so many growth marks: people = multiplier x 10^population. 0-1 marks x1, up to 9 marks x8. */
export const multiplier = (marks: number) => Math.max(1, Math.round(10 ** (marks / 10)))
/** Marks a world at its limit fills up to: the book's own multiplier when its limit is still the book's population, otherwise none. */
export function fill(b: Board, id: WorldId, h?: HWorld): number {
  const w = b.base.get(id)!
  return h && b.cap(id, h) === w.population ? Math.min(9, Math.round(Math.log10(Math.max(1, w.popModifier)) * 10)) : 0
}
/** Can this world still grow: a step below its limit, or marks short of the book's multiplier at it? */
export const canGrow = (b: Board, id: WorldId, h: HWorld) => nextSize(h.pop, b.cap(id, h)) > h.pop || (h.pop === b.cap(id, h) && (h.marks ?? 0) < fill(b, id, h))

/** Growth DM for a world's environment: -2 for vacuum, trace or hostile air, -1 if poor (Po), +1 for standard air (5, 6 or 8) with water. */
export function environment(w: World): number {
  if (w.atmosphere <= 1 || w.atmosphere >= 10) return -2
  if (w.atmosphere >= 2 && w.atmosphere <= 5 && w.hydro <= 3) return -1
  return [5, 6, 8].includes(w.atmosphere) && w.hydro >= 1 ? 1 : 0
}

/** A world worth reaching: liquid water, a garden or a rich strike. */
const worthy = (b: Board, id: WorldId) => { const w = b.base.get(id)!; return (w.hydro >= 1 && w.atmosphere >= 2 && w.atmosphere <= 9) || b.luck.get(id)!.site === 'lode' }

/**
 * Why a world is a strategic outpost for a power. A stepping stone is not worth having for itself, but brings into Jump range a charted,
 * empty world that is (liquid water or a rich strike) and that none of its worlds reaches yet. A fuel stop has a gas giant, and none of its worlds within 2 parsecs has one.
 */
export function strategic(b: Board, s: HState, p: Power, id: WorldId, reached: Set<WorldId>): 'stepping stone' | 'fuel stop' | null {
  const jump = jumpOf(p), w = b.base.get(id)!
  const open = (o: WorldId) => { const h = s.worlds[o]; return !!h && !h.pop && h.known.includes(p.id) && b.cap(o, h) >= 1 && worthy(b, o) }
  if (!worthy(b, id) && b.near(id, jump).some(o => !reached.has(o.id) && open(o.id))) return 'stepping stone'
  if (w.gasGiants && !b.near(id, 2).some(o => s.worlds[o.id]?.pop && s.worlds[o.id].owner === p.id && b.base.get(o.id)!.gasGiants)) return 'fuel stop'
  return null
}

/** Why a power settles a world, as a phrase for the history: the biggest thing in its favour on the SITE_SCORE table. */
export function reasonFor(b: Board, s: HState, p: Power, id: WorldId, reached: Set<WorldId>): string {
  const w = b.base.get(id)!, site = b.luck.get(id)!.site, why = strategic(b, s, p, id, reached)
  if (C.tradeCodes(w).includes('Ga')) return 'for its open land and seas'
  if (site === 'lode') return 'for the rich strike'
  if (why === 'stepping stone') {
    const jump = jumpOf(p), next = b.near(id, jump).find(o => { const h = s.worlds[o.id]; return !reached.has(o.id) && !!h && !h.pop && h.known.includes(p.id) && worthy(b, o.id) })
    return next ? `as a stepping stone to ${b.base.get(next.id)!.name}` : 'as a stepping stone'
  }
  if (w.hydro >= 1 && w.atmosphere >= 2 && w.atmosphere <= 9)
    return w.hydro >= 9 ? 'for its oceans' : [5, 6, 8].includes(w.atmosphere) ? 'for its air and water' : w.atmosphere === 7 || w.atmosphere === 9 ? 'for its water, tainted air or not' : 'for its water'
  if (site === 'ruins') return 'to study the ruins'
  if (why === 'fuel stop') return 'as a fuel stop at its gas giant'
  if (w.belts) return 'to mine its planetoid belts'
  if (w.gasGiants) return 'for fuel from its gas giant'
  return 'because nothing better was in reach'
}

/** How much a power that nobody plays wants a world, before distance (see SITE_SCORE). `reached`: worlds already within Jump range of its own. */
export function siteValue(b: Board, s: HState, p: Power, id: WorldId, reached: Set<WorldId>): number {
  const w = b.base.get(id)!, site = b.luck.get(id)!.site, key = R.siteScore
  const barren = w.atmosphere <= 1 || w.atmosphere >= 10, why = strategic(b, s, p, id, reached)
  return (C.tradeCodes(w).includes('Ga') ? key('garden') : 0) + (site === 'lode' ? key('lode') : 0) + (site === 'ruins' ? key('ruins') : 0)
    + (w.hydro >= 1 && w.atmosphere >= 2 && w.atmosphere <= 9 ? key('water') : 0) + (w.belts || w.gasGiants ? key('fuel') : 0)
    + (w.atmosphere === 8 || w.atmosphere === 9 ? key('dense') : 0) + (w.hydro >= 5 && w.hydro <= 9 ? key('seas') : 0) + (w.size >= 6 && w.size <= 9 ? key('gravity') : 0)
    + (why ? key('strategic') : barren ? key('barren') : 0) + Math.floor(b.cap(id, s.worlds[id]) / 3) * key('limit')
}

/** One step of growth: one population code, ten times as many people. */
export const nextSize = (pop: number, cap: number) => Math.min(pop + 1, cap)
export const leading = (p: Power): Trait => (Object.keys(p.traits) as Trait[]).reduce((a, t) => p.traits[t] > p.traits[a] ? t : a)
