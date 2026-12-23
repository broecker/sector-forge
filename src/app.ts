// The map explorer. Everything about worlds and routes comes from core.ts; this file only draws and listens.
import * as C from './core.ts'
import * as Hist from './history.ts'
import * as T from './tables.ts'
import { Lab, type Result } from './lab.ts'
import { rulebook } from './rulebook.ts'
import { ENDINGS, FORMS, NUMBERS, TABLES, signed, type Ending, type NumberKey, type TableKey, type Tweaks } from './rules.ts'
import { brief, campaignText, moments, type Brief, type Moment, type Note } from './campaign.ts'
import { ALL, GROUPS, groupOf, svg, type Group } from './news.ts'
import { realms, type Realm, type Wilds } from './territory.ts'
import { PRINT_CSS, printHtml } from './print.ts'

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E
const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : many}`
const sizeName = (size: C.Size) => { const m = C.shapeOf(size), n = m.cols * m.rows; return `${plural(n, 'subsector')}${n > 1 ? ` (${m.cols} × ${m.rows})` : ''}` }

// ---------- state ----------

type Tab = 'log' | 'campaign' | 'world' | 'find' | 'rules' | 'sector'
const TABS: Tab[] = ['log', 'campaign', 'world', 'find', 'rules', 'sector']
interface State {
  config: C.SectorConfig
  mode: 'history' | 'book'
  history: Hist.HistoryConfig & { turn: number }
  marks: 'now' | 'all' | 'off'
  /** Least important news the log lists, and the kinds of news left out of both log and map. */
  level: 1 | 2 | 3 | 4
  mute: Group[]
  tab: Tab
  selected: C.WorldId | null
  origin: C.WorldId | null
  jump: number
  avoidRed: boolean
  needFuel: boolean
  trade: 'off' | 'main' | 'all'
  comms: boolean
  /** What the map shades: the powers (unset), people per hex as a heatmap, each power's heartland and frontier, or each world's tech level. */
  layer?: 'people' | 'frontier' | 'tech'
  full: boolean
  /** Map point at the centre of the view, in hex radii, and the hex radius in pixels. */
  view: { x: number; y: number; zoom: number } | null
}
const fresh = (seed: string): State => ({
  config: C.newConfig(seed), mode: 'history', history: { powers: 3, run: 1, turn: 0 }, marks: 'now', level: 2, mute: [], tab: 'log', selected: null, origin: null, jump: 2, avoidRed: true, needFuel: true,
  trade: 'main', comms: false, full: false, view: null,
})
const KEY = 'sector-forge-1'
const MAIN_TRAFFIC = 2

let state: State = fresh('first light')
/** The map as the book's dice made it. */
let stars = C.Sector.generate(state.config)
/** What is on screen: the stars themselves, or one year of their history. */
let sector = stars
let board: Hist.Board | null = null
/** Every step worked out so far. frames[n] is the state after n steps. */
let frames: Hist.HState[] = []
let land: Realm[] = []
let wilds: Wilds | null = null
let playing = false, working = false, scrubbing = false
const LAST = 200 // steps, a thousand years
const past = () => state.mode === 'history' ? frames[Math.min(state.history.turn, frames.length - 1)] : undefined
let undo: State | null = null

const hot = (globalThis as any).claude?.hot
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* private mode */ } }

// ---------- map geometry: hex radius = 1 ----------

const S3 = Math.sqrt(3)
const px = (h: C.Hex) => h.q * 1.5
const py = (h: C.Hex) => S3 * (h.r + (h.q & 1) / 2)
function hexAt(x: number, y: number): C.Hex {
  const q0 = Math.round(x / 1.5)
  let best = { q: q0, r: 0 }, bd = Infinity
  for (let q = q0 - 1; q <= q0 + 1; q++) {
    const r = Math.round(y / S3 - (q & 1) / 2), d = (px({ q, r }) - x) ** 2 + (py({ q, r }) - y) ** 2
    if (d < bd) { bd = d; best = { q, r } }
  }
  return best
}
const rect = (q: number, r: number, w: number, h: number) =>
  ({ x: (q - 0.5) * 1.5, y: (r - 0.25) * S3, w: w * 1.5, h: h * S3 })
const edge = () => rect(0, 0, stars.shape.w, stars.shape.h)
const subRect = (i: number) => rect((i % stars.shape.cols) * C.SUB_W, Math.floor(i / stars.shape.cols) * C.SUB_H, C.SUB_W, C.SUB_H)

// ---------- drawing ----------

const canvas = $<HTMLCanvasElement>('chart'), ctx = canvas.getContext('2d')!
let W = 0, H = 0, queued = false
const draw = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; paint() }) } }

/** Canvas needs real colours, so resolve the page's theme tokens. */
function colours() {
  const probe = document.createElement('i')
  document.body.append(probe)
  const out: Record<string, string> = {}
  for (const n of ['bg', 'ink', 'soft', 'line', 'fill', 'red', 'blue', 'amber', 'dry', 'p0', 'p1', 'p2', 'p3', 'p4', 'p5', ...Array.from({ length: HEAT_STEPS }, (_, i) => `h${i}`)]) {
    probe.style.color = `var(--${n})`
    out[n] = getComputedStyle(probe).color
  }
  probe.remove()
  return out
}
/** The population layer: 13 steps of one blue, from 100 people a hex to ten billion. */
const HEAT_STEPS = 13, HEAT_FROM = 2, HEAT_TO = 10
let ink = colours()
/** The tech layer on the same ramp, spread over the levels that matter: TL 6 or less is the palest step, TL 15 the darkest. */
const TECH_FROM = 6, TECH_TO = 15
const techStep = (tl: number) => Math.round((C.clamp(tl, TECH_FROM, TECH_TO) - TECH_FROM) / (TECH_TO - TECH_FROM) * (HEAT_STEPS - 1))
const heatStep = (v: number) => Math.round((C.clamp(v, HEAT_FROM, HEAT_TO) - HEAT_FROM) / (HEAT_TO - HEAT_FROM) * (HEAT_STEPS - 1))
let heatOf: { sector: C.Sector; cells: [C.Hex, number][] } | null = null
/** People per hex: a world's own hex, and a faint halo of a hundredth as many in the hexes next to it. Log10 of the total, from 1,000 up. */
function heatCells(): [C.Hex, number][] {
  if (heatOf?.sector === sector) return heatOf.cells
  const sum = new Map<string, { h: C.Hex; n: number }>()
  for (const w of sector.worlds) if (w.population) {
    const people = Math.max(1, w.popModifier) * 10 ** w.population
    for (const h of C.hexesWithin(w, 1, stars.shape)) {
      const key = C.hexId(h), cell = sum.get(key) ?? sum.set(key, { h, n: 0 }).get(key)!
      cell.n += C.distance(w, h) ? people / 100 : people
    }
  }
  const cells = [...sum.values()].map(c => [c.h, Math.log10(c.n)] as [C.Hex, number]).filter(c => c[1] >= 3)
  heatOf = { sector, cells }
  return cells
}
const tint = (slot: number) => ink['p' + slot]

/** Breakaway powers are hatched as well as coloured, so nobody has to tell six colours apart. */
function hatch(colour: string, scale: number, crossed = false): CanvasPattern {
  const t = document.createElement('canvas')
  t.width = t.height = 12
  const x = t.getContext('2d')!
  x.strokeStyle = colour
  x.lineWidth = crossed ? 1.5 : 3
  x.beginPath()
  for (const o of [-12, 0, 12]) { x.moveTo(o - 2, 14); x.lineTo(o + 14, -2); if (crossed) { x.moveTo(o - 2, -2); x.lineTo(o + 14, 14) } }
  x.stroke()
  const p = ctx.createPattern(t, 'repeat')!
  p.setTransform(new DOMMatrix().scale(scale / 2))
  return p
}

const route = (): C.World[] | null => {
  const { origin, selected, jump, avoidRed, needFuel } = state
  if (!origin || !selected || origin === selected) return null
  return sector.path(origin, selected, jump, w => !(avoidRed && w.zone === 'R') && !(needFuel && C.fuel(w) === 'none'))
}
let currentRoute: C.World[] | null = null

function paint() {
  const v = state.view
  if (!v || !W) return
  const R = v.zoom, X = (x: number) => (x - v.x) * R + W / 2, Y = (y: number) => (y - v.y) * R + H / 2
  const font = (size: number, weight = 500, cond = true) =>
    ctx.font = `${weight} ${size}px ${cond ? '"Barlow Condensed","Arial Narrow"' : 'Barlow,"Helvetica Neue"'},sans-serif`
  const dpr = canvas.width / W
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = ink.bg
  ctx.fillRect(0, 0, W, H)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = ctx.lineCap = 'round'

  const onScreen = (x: number, y: number, m: number) => x > -m && x < W + m && y > -m && y < H + m
  const hexPath = (h: C.Hex) => {
    const cx = X(px(h)), cy = Y(py(h)), a = R / 2, b = R * S3 / 2
    ctx.moveTo(cx + R, cy); ctx.lineTo(cx + a, cy + b); ctx.lineTo(cx - a, cy + b)
    ctx.lineTo(cx - R, cy); ctx.lineTo(cx - a, cy - b); ctx.lineTo(cx + a, cy - b); ctx.closePath()
  }
  const then = past(), heat = state.layer === 'people' || state.layer === 'tech', reach = state.layer === 'frontier' && !!then
  // The population and tech layers replace the powers' colours, and go under everything.
  if (state.layer === 'tech') {
    const steps: C.Hex[][] = Array.from({ length: HEAT_STEPS }, () => [])
    for (const w of sector.worlds) if (w.population && onScreen(X(px(w)), Y(py(w)), R * 2)) steps[techStep(w.tech)].push(w)
    steps.forEach((list, i) => { if (!list.length) return; ctx.beginPath(); for (const h of list) hexPath(h); ctx.fillStyle = ink[`h${i}`]; ctx.fill() })
  } else if (heat) {
    const steps: C.Hex[][] = Array.from({ length: HEAT_STEPS }, () => [])
    for (const [h, n] of heatCells()) if (onScreen(X(px(h)), Y(py(h)), R * 2)) steps[heatStep(n)].push(h)
    steps.forEach((list, i) => { if (!list.length) return; ctx.beginPath(); for (const h of list) hexPath(h); ctx.fillStyle = ink[`h${i}`]; ctx.fill() })
  }
  // Territory first, under everything
  if (then) {
    ctx.save()
    ctx.translate(W / 2 - v.x * R, H / 2 - v.y * R)
    ctx.scale(R, R)
    if (wilds) {
      if (!heat) {
        ctx.globalAlpha = 0.5
        ctx.fillStyle = hatch(ink.soft, 1 / R, true)
        ctx.fill(wilds.fill)
        ctx.globalAlpha = 1
      }
      ctx.setLineDash([0.28, 0.2])
      ctx.strokeStyle = ink.ink
      ctx.lineWidth = Math.min(2.5, 1 + R / 25) / R
      ctx.stroke(wilds.border)
      ctx.setLineDash([])
    }
    for (const realm of land) {
      if (reach) {
        // Heartland in grey, frontier in the Amber zones' colour, hatched so it doesn't rest on colour alone.
        ctx.globalAlpha = 0.3
        ctx.fillStyle = ink.soft
        ctx.fill(realm.inner)
        ctx.fillStyle = ink.amber
        ctx.fill(realm.edge)
        ctx.globalAlpha = 0.8
        ctx.fillStyle = hatch(ink.amber, 1 / R)
        ctx.fill(realm.edge)
        ctx.globalAlpha = 1
      } else if (!heat) {
        ctx.globalAlpha = realm.hatched ? 0.4 : 0.22
        ctx.fillStyle = realm.hatched ? hatch(tint(realm.colour), 1 / R) : tint(realm.colour)
        ctx.fill(realm.fill)
        ctx.globalAlpha = 1
      }
      ctx.strokeStyle = tint(realm.colour)
      ctx.lineWidth = Math.min(3, 1.2 + R / 20) / R
      ctx.stroke(realm.border)
      ctx.strokeStyle = ink.red
      ctx.lineWidth = Math.min(5, 2 + R / 12) / R
      ctx.stroke(realm.front)
    }
    ctx.restore()
  }
  // On the Frontiers layer, with the Reaping in play, the worlds it has reaped and nobody has resettled are dark hexes.
  if (reach && board?.config.endgame?.includes('interloper')) {
    ctx.beginPath()
    for (const w of sector.worlds) { const h = then!.worlds[w.id]; if (h?.razed !== undefined && !h.pop && onScreen(X(px(w)), Y(py(w)), R * 2)) hexPath(w) }
    ctx.globalAlpha = 0.55
    ctx.fillStyle = ink.ink
    ctx.fill()
    ctx.globalAlpha = 0.5
    ctx.fillStyle = hatch(ink.bg, R / 10)
    ctx.fill()
    ctx.globalAlpha = 1
  }
  // On the Frontiers layer, Red Zone systems get a red hex of their own: non-aligned, borderland, pirate, quarantined or dead.
  if (reach) {
    ctx.beginPath()
    for (const w of sector.worlds) if (w.zone === 'R' && onScreen(X(px(w)), Y(py(w)), R * 2)) hexPath(w)
    ctx.globalAlpha = 0.3
    ctx.fillStyle = ink.red
    ctx.fill()
    ctx.globalAlpha = 0.9
    ctx.strokeStyle = ink.red
    ctx.lineWidth = Math.min(2.5, 1 + R / 25)
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  const sel = state.selected ? sector.world(state.selected) : undefined

  // Jump range around the chosen world
  if (sel && R > 3.5) {
    ctx.beginPath()
    for (const h of C.hexesWithin(sel, state.jump, stars.shape)) hexPath(h)
    ctx.fillStyle = then || heat ? ink.ink : ink.fill
    ctx.globalAlpha = then || heat ? 0.1 : 1
    ctx.fill()
    ctx.globalAlpha = 1
  }

  // Hex grid
  if (R >= 7) {
    ctx.beginPath()
    const a = hexAt((0 - W / 2) / R + v.x, (0 - H / 2) / R + v.y), b = hexAt((W - W / 2) / R + v.x, (H - H / 2) / R + v.y)
    for (let q = Math.max(0, a.q - 1); q <= Math.min(stars.shape.w - 1, b.q + 1); q++)
      for (let r = Math.max(0, a.r - 1); r <= Math.min(stars.shape.h - 1, b.r + 1); r++) hexPath({ q, r })
    ctx.strokeStyle = ink.line
    ctx.lineWidth = 1
    ctx.stroke()
  }

  // Subsector and sector borders
  ctx.strokeStyle = ink.soft
  ctx.lineWidth = 1
  sector.subsectors.forEach((name, i) => {
    const b = subRect(i)
    ctx.strokeRect(X(b.x), Y(b.y), b.w * R, b.h * R)
    if (R >= 4.5 && R < 24 && !then) {
      font(Math.min(22, R * 1.9), 600)
      ctx.globalAlpha = 0.5
      ctx.fillStyle = ink.soft
      ctx.fillText(name, X(b.x + b.w / 2), Y(b.y + b.h / 2))
      ctx.globalAlpha = 1
    }
  })
  ctx.strokeStyle = ink.ink
  ctx.lineWidth = 2.5
  const E = edge()
  ctx.strokeRect(X(E.x), Y(E.y), E.w * R, E.h * R)

  // Routes
  const lane = (a: C.Hex, b: C.Hex) => { ctx.moveTo(X(px(a)), Y(py(a))); ctx.lineTo(X(px(b)), Y(py(b))) }
  const lanes = (routes: C.Route[], width: (r: C.Route) => number, colour: string, alpha: number) => {
    ctx.strokeStyle = colour
    ctx.globalAlpha = alpha
    const byWidth = new Map<number, [C.Hex, C.Hex][]>()
    for (const r of routes) {
      const w = width(r), ends: [C.Hex, C.Hex] = [sector.world(r.a)!, sector.world(r.b)!]
      if (w) byWidth.get(w)?.push(ends) ?? byWidth.set(w, [ends])
    }
    for (const [w, list] of byWidth) {
      ctx.beginPath()
      for (const [a, b] of list) lane(a, b)
      ctx.lineWidth = w
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }
  const k = Math.max(0.35, Math.min(1.6, R / 22))
  if (state.trade !== 'off' && !playing && !working)
    lanes(sector.trade, r => state.trade === 'main' && r.traffic < MAIN_TRAFFIC ? 0 : Math.round((0.8 + Math.min(8, r.traffic) * 0.75) * k * 4) / 4, then || heat ? ink.ink : ink.blue, then || heat ? 0.3 : 0.5)
  if (state.comms) lanes(sector.comms, () => Math.max(1, 1.8 * k), then ? ink.soft : ink.red, 0.85)

  if (currentRoute) {
    for (const [w, c] of [[Math.max(7, R * 0.32), ink.bg], [Math.max(4, R * 0.18), ink.ink]] as const) {
      ctx.beginPath()
      currentRoute.slice(1).forEach((n, i) => lane(currentRoute![i], n))
      ctx.lineWidth = w
      ctx.strokeStyle = c
      ctx.stroke()
    }
  }

  // Worlds
  const stops = new Set(currentRoute?.map(w => w.id))
  for (const w of sector.worlds) {
    const x = X(px(w)), y = Y(py(w))
    if (onScreen(x, y, R * 1.2)) world(w, x, y, R, font, stops.has(w.id), then)
  }

  pins = []
  if (then) {
    const taken: [number, number, number][] = []
    if (R < 22) for (const realm of [...land].sort((a, b) => b.worlds - a.worlds)) {
      if (realm.worlds < 3) continue
      const size = C.clamp(8 + Math.sqrt(realm.worlds) * 1.1, 14, R < 7 ? 17 : 22), x = X(realm.x), y = Y(realm.y)
      const label = R < 7 ? then.powers[realm.id].short : realm.name
      font(size, 600, false)
      const half = ctx.measureText(label).width / 2
      if (taken.some(([tx, ty, th]) => Math.abs(tx - x) < th + half && Math.abs(ty - y) < 20)) continue
      taken.push([x, y, half])
      ctx.lineWidth = 5
      ctx.strokeStyle = ink.bg
      ctx.strokeText(label, x, y)
      ctx.fillStyle = ink.ink
      ctx.fillText(label, x, y)
    }
    if (R >= 7) for (const x of wilds?.bands ?? []) {
      font(13, 600, false)
      ctx.lineWidth = 4
      ctx.strokeStyle = ink.bg
      ctx.strokeText(x.name, X(x.x), Y(x.y) - R * 1.05)
      ctx.fillStyle = ink.red
      ctx.fillText(x.name, X(x.x), Y(x.y) - R * 1.05)
    }
    marks(then, X, Y, R)
  }

  for (const [id, colour] of [[state.origin, ink.blue], [state.selected, ink.red]] as const) {
    const w = id ? sector.world(id) : undefined
    if (!w) continue
    ctx.beginPath()
    if (R >= 9) hexPath(w)
    else ctx.arc(X(px(w)), Y(py(w)), 9, 0, 7)
    ctx.strokeStyle = colour
    ctx.lineWidth = 3
    ctx.stroke()
  }
}

/** The marks on screen, for tapping and hovering. */
let pins: { x: number; y: number; r: number; id: C.WorldId; title: string }[] = []
const shapes = Object.fromEntries(ALL.map(g => [g, new Path2D(GROUPS[g].icon)])) as Record<Group, Path2D>
/** Is this news on the map at all? Small news would cover it. */
const marked = (e: Hist.HEvent) => e.worlds.length > 0 && e.weight >= 2 && !(e.kind === 'founding' && !e.turn) && e.kind !== 'tech' && !(e.kind === 'war' && !e.title.includes('conquers')) && !state.mute.includes(groupOf(e.kind))

/** News of this step, each with the same icon as in the log, and if asked the scars of older battles. */
function marks(then: Hist.HState, X: (n: number) => number, Y: (n: number) => number, R: number) {
  if (state.marks === 'off') return
  const size = C.clamp(R * 0.5, 7, 17)
  const icon = (g: Group, x: number, y: number, s: number, strong: boolean) => {
    const colour = g === 'war' ? ink.red : ink.ink
    if (strong) { ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fillStyle = colour; ctx.fill(); ctx.strokeStyle = ink.bg; ctx.lineWidth = 1.5; ctx.stroke() }
    ctx.save()
    ctx.translate(x - s * 0.66, y - s * 0.66)
    ctx.scale(s * 1.32 / 24, s * 1.32 / 24)
    ctx.strokeStyle = strong ? ink.bg : colour
    ctx.lineWidth = strong ? 3 : 4
    ctx.stroke(shapes[g])
    ctx.restore()
  }
  const place = (id: C.WorldId) => { const w = sector.world(id)!; return [X(px(w)) + (R > 16 ? R * 0.5 : 0), Y(py(w)) + (R > 16 ? R * 0.08 : 0)] as const }
  if (state.marks === 'all' && !state.mute.includes('war'))
    for (const [id, h] of Object.entries(then.worlds)) if (h.battles) icon('war', ...place(id), size * Math.min(1, 0.6 + h.battles * 0.1), false)
  // One mark per world: the biggest news wins.
  const top = new Map<C.WorldId, Hist.HEvent>()
  for (const e of then.events.slice(firstOf(then))) if (marked(e) && e.weight > (top.get(e.worlds[0])?.weight ?? 0)) top.set(e.worlds[0], e)
  for (const [id, e] of top) {
    const [x, y] = place(id), s = size * (0.75 + e.weight * 0.1)
    icon(groupOf(e.kind), x, y, s, true)
    pins.push({ x, y, r: s, id, title: `${e.year}: ${e.title}` })
  }
}
/** Index of the first event of the current step. */
const firstOf = (s: Hist.HState) => { let i = s.events.length; while (i && s.events[i - 1].turn === s.turn) i--; return i }

function world(w: C.World, x: number, y: number, R: number, font: (s: number, wt?: number, c?: boolean) => void, onRoute: boolean, then?: Hist.HState) {
  const h = then?.worlds[w.id], power = then && h && h.pop && h.owner >= 0 ? then.powers[h.owner] : undefined
  if (then && h?.dark !== undefined) {
    // A dead star: a black disc in a red ring, black in dark mode too.
    ctx.beginPath()
    ctx.arc(x, y, Math.max(1.8, R * 0.14), 0, 7)
    ctx.fillStyle = '#000'
    ctx.fill()
    ctx.strokeStyle = ink.red
    ctx.lineWidth = Math.max(0.8, R * 0.04)
    ctx.stroke()
    if (R >= 24) { font(R * 0.26, 500); ctx.fillStyle = ink.soft; ctx.fillText(w.name, x, y + R * 0.42, R * 1.45) }
    return
  }
  // Small obelisks beside the world: solid for an ascended power's monument, hollow for a precursor ruin somebody has found.
  const ruin = then && board?.config.endgame?.includes('precursors') && board.luck.get(w.id)!.site === 'ruins' && !!h?.known.length
  if (then && (h?.monument || ruin) && R >= 5) {
    const k = Math.max(4.5, R * 0.16), mx = x + R * 0.34 + Math.max(0, 6 - R * 0.34), my = y + R * 0.06
    ctx.beginPath()
    ctx.moveTo(mx, my - k * 1.4); ctx.lineTo(mx + k * 0.42, my + k * 0.6); ctx.lineTo(mx - k * 0.42, my + k * 0.6); ctx.closePath()
    if (h?.monument) { ctx.fillStyle = ink.ink; ctx.fill() }
    else { ctx.fillStyle = ink.bg; ctx.fill(); ctx.strokeStyle = ink.ink; ctx.lineWidth = Math.max(1.2, R * 0.03); ctx.stroke() }
  }
  if (then && !w.population) {
    // Nobody lives here: a faint ring, or just a speck if nobody has even looked.
    const charted = !!h?.known.length
    ctx.beginPath()
    ctx.arc(x, y, charted ? Math.max(1.4, R * 0.11) : Math.max(0.9, R * 0.06), 0, 7)
    ctx.strokeStyle = ctx.fillStyle = w.zone === 'R' ? ink.red : ink.soft
    ctx.lineWidth = Math.max(0.7, R * 0.03)
    charted ? ctx.stroke() : ctx.fill()
    if (R >= 24 && charted) { font(R * 0.26, 500); ctx.fillStyle = ink.soft; ctx.fillText(w.name, x, y + R * 0.42, R * 1.45) }
    return
  }
  if (power?.capital === w.id) {
    ctx.beginPath()
    ctx.arc(x, y, Math.max(5.5, R * 0.34), 0, 7)
    ctx.fillStyle = ink.bg
    ctx.fill()
    ctx.strokeStyle = ink.ink
    ctx.lineWidth = Math.max(1.5, R * 0.05)
    ctx.stroke()
  }
  const r = Math.max(1.3, R * (R < 16 ? 0.1 + w.population * 0.022 : 0.2))
  if (w.zone && R >= (then ? 12 : 7)) {
    ctx.beginPath()
    ctx.arc(x, y, R * 0.74, 0, 7)
    ctx.strokeStyle = w.zone === 'R' ? ink.red : ink.amber
    ctx.lineWidth = Math.max(1.5, R * 0.07)
    ctx.stroke()
  }
  // Blue: open water. Sand: dry. Hollow: no breathable air. Dots: asteroid belt.
  if (w.size === 0 && R >= 16 && !then) {
    ctx.fillStyle = ink.ink
    for (const [dx, dy, s] of [[-.16, -.06, .06], [.02, -.14, .05], [.15, .02, .07], [-.05, .1, .06], [.1, .15, .04], [-.17, .13, .04]]) {
      ctx.beginPath(); ctx.arc(x + dx * R, y + dy * R, s * R, 0, 7); ctx.fill()
    }
  } else {
    const size = r + (onRoute && R < 16 ? 2 : 0)
    ctx.beginPath()
    if (w.natives) { // a diamond marks the home of somebody who was here first
      const k = Math.max(size * 1.5, R * 0.26)
      ctx.moveTo(x, y - k); ctx.lineTo(x + k, y); ctx.lineTo(x, y + k); ctx.lineTo(x - k, y); ctx.closePath()
    } else ctx.arc(x, y, size, 0, 7)
    const airless = w.atmosphere <= 1 || (w.atmosphere >= 10 && w.atmosphere <= 12)
    const tech = state.layer === 'tech' && w.population > 0 && !w.natives && R >= 16
    if (tech) { ctx.beginPath(); ctx.arc(x, y, R * 0.23, 0, 7) } // room for the tech level inside
    ctx.fillStyle = state.layer === 'people' || state.layer === 'tech' ? ink.bg : state.layer === 'frontier' && then ? (power && (power.capital === w.id || h!.pop >= 7) ? ink.ink : ink.bg) : then ? (power ? tint(power.colour) : h?.band !== undefined ? ink.ink : ink.bg) : airless ? ink.bg : w.hydro ? ink.blue : ink.dry
    ctx.fill()
    ctx.strokeStyle = ink.ink
    ctx.lineWidth = Math.max(0.8, R * 0.035)
    ctx.stroke()
    if (tech) { font(R * (w.tech >= 10 ? 0.26 : 0.3), 600); ctx.fillStyle = ink.ink; ctx.fillText(String(w.tech), x, y + R * 0.01) }
  }
  if (R < 16) return
  ctx.fillStyle = ink.ink
  font(R * 0.36, 600)
  ctx.fillText(w.starport, x, y - R * 0.42)
  if (w.gasGiants) { ctx.beginPath(); ctx.arc(x + R * 0.42, y - R * 0.3, R * 0.07, 0, 7); ctx.fill() }
  if (w.base) {
    font(R * 0.28, 600)
    ctx.fillStyle = w.pirate ? ink.red : ink.ink
    ctx.fillText(w.naval && w.scout ? '★▲' : w.naval ? '★' : w.pirate ? (w.scout ? '▲P' : 'P') : '▲', x - R * 0.44, y - R * 0.3)
  }
  if (R < 24) return
  ctx.fillStyle = ink.ink
  ctx.strokeStyle = ink.bg
  ctx.lineWidth = R * 0.12
  font(R * 0.34, w.population >= 9 ? 600 : 500)
  const name = w.population >= 9 ? w.name.toUpperCase() : w.name
  ctx.strokeText(name, x, y + R * 0.42, R * 1.45)
  ctx.fillText(name, x, y + R * 0.42, R * 1.45)
  if (R < 38) return
  font(R * 0.25, 500)
  ctx.strokeText(w.uwp, x, y + R * 0.69)
  ctx.fillText(w.uwp, x, y + R * 0.69)
  ctx.fillStyle = ink.soft
  font(R * 0.2, 500)
  ctx.fillText(w.hex, x, y - R * 0.72)
}

// ---------- panels ----------

const listItem = (w: C.World, note: string) =>
  `<li><button data-go="${w.id}"><b>${w.name}</b><i>${w.uwp}</i><span>${note}</span></button></li>`

function people(w: C.World): string {
  if (!w.population) return 'Nobody'
  const n = w.popModifier * 10 ** w.population
  const [unit, word] = n >= 1e9 ? [1e9, ' billion'] : n >= 1e6 ? [1e6, ' million'] : [1, '']
  return (n / unit).toLocaleString('en') + word
}

function worldPanel() {
  const w = state.selected ? sector.world(state.selected) : undefined
  const el = $('p-world')
  if (!w) { el.innerHTML = '<p>Tap a world on the map, or look one up under Find.</p>'; return }
  const codes = w.trade.map(c => `<span class="chip">${c} ${T.TRADE_CODES.find(t => t.code === c)!.name}</span>`).join('')
  const zone = w.zone ? `<span class="chip ${w.zone}">${w.zone === 'A' ? 'Amber' : 'Red'} Zone</span>` : ''
  const bases = [w.naval && 'Naval', w.scout && 'Scout', w.pirate && 'Pirate'].filter(Boolean).join(', ')
  const gear = T.ATMOSPHERE_GEAR[w.atmosphere], law = Math.min(10, w.law)
  const fuels = { refined: 'Refined, at the starport', unrefined: 'Unrefined, at the starport', wilderness: `Free, from ${w.gasGiants ? 'a gas giant' : 'open water'}`, none: 'None' }
  const row = (k: string, v: string) => `<dt>${k}</dt><dd>${v}</dd>`
  const near = sector.near(w, state.jump).filter(n => state.mode === 'book' || n.population)
  const origin = state.origin ? sector.world(state.origin) : undefined

  let trip = `<button id="origin">Plan a route from here</button>`
  if (origin) {
    const same = origin.id === w.id
    const parsecs = (currentRoute ?? []).slice(1).reduce((n, x, i) => n + C.distance(currentRoute![i], x), 0)
    trip = `<h3>Route from ${origin.name}</h3><p>${same ? 'Now pick where to go.'
      : currentRoute ? `${plural(currentRoute.length - 1, 'jump')}, ${plural(parsecs, 'parsec')}, about ${plural((currentRoute.length - 1) * 2 - 1, 'week')}`
        : `No way there at Jump-${state.jump} with these limits.`}</p>
      ${currentRoute ? `<ol class="list">${currentRoute.slice(1).map((x, i) => listItem(x, plural(C.distance(currentRoute![i], x), 'pc', 'pc'))).join('')}</ol>` : ''}
      <label class="check"><input type="checkbox" id="avoid" ${state.avoidRed ? 'checked' : ''}>Keep out of Red Zones</label>
      <label class="check"><input type="checkbox" id="needfuel" ${state.needFuel ? 'checked' : ''}>Only stop where there is fuel</label>
      <div class="row">${same ? '' : '<button id="origin">Start from here instead</button>'}<button id="clear">Clear route</button></div>`
  }

  const then = past(), h = then?.worlds[w.id], local = then?.events.filter(e => e.worlds.includes(w.id)) ?? []
  const happened = local.length ? `<h3 id="here">What happened here</h3>${news(local.slice(-12).reverse(), false)}` : ''
  // The stats always come first. News from the years on screen gets a line under the name that jumps down to it.
  const fresh = local.filter(e => e.turn === then!.turn), latest = fresh.reduce<Hist.HEvent | undefined>((a, e) => !a || e.weight > a.weight ? e : a, undefined)
  const headline = latest ? `<p class="headline">${svg(groupOf(latest.kind))}<button data-here>${latest.title}${fresh.length > 1 ? `, and ${plural(fresh.length - 1, 'more')}` : ''} ↓</button></p>` : ''
  const flag = h?.pop && h.owner >= 0 ? then!.powers[h.owner] : undefined
  const standing = !then ? '' : `<p>${flag ? `${swatch(flag)} ${flag.capital === w.id ? 'Capital of the ' : ''}${flag.name}` : h?.band !== undefined ? `Held by the ${then!.bands[h.band].name}` : h?.border !== undefined ? `Borderland since ${h.border}: nobody governs here` : h?.pop ? (h.native ? 'Free natives' : 'Non-aligned') : h?.dark !== undefined ? `Its star went out in ${h.dark}. Nothing lives here, and nothing will.` : h?.burnt !== undefined ? `Burnt by the great filter in ${h.burnt}` : h?.razed !== undefined ? `Razed in ${h.razed}: nobody is left` : h?.emptied !== undefined ? `Emptied by an Ascension in ${h.emptied}. The cities still stand.` : h?.known.length ? 'Charted, but nobody lives here' : 'Uncharted: nobody has been here yet'}</p>`
  el.innerHTML = `<div class="row" style="justify-content:space-between"><h2>${w.name}</h2><span class="soft">${w.hex}</span></div>${standing}
    ${headline}<p class="uwp">${w.uwp}</p><div>${zone}${codes}</div>
    <dl>${row('Starport', `${w.starport}: ${T.STARPORTS[w.starport]}`)}
    ${row('Size', `${T.DIAMETER_KM[w.size].toLocaleString('en')} km, ${T.GRAVITY[w.size]}`)}
    ${row('Atmosphere', T.ATMOSPHERES[w.atmosphere] + (gear ? ` (${gear})` : ''))}
    ${row('Water', w.hydro === 0 ? 'Up to 5%' : w.hydro === 10 ? '96% or more' : `About ${w.hydro * 10}%`)}
    ${row('People', people(w))}
    ${w.natives ? row('Natives', `The ${w.natives}${h && !h.known.length ? ', not yet found by anyone' : ''}`) : ''}
    ${w.population ? row('Government', T.GOVERNMENTS[w.government]) + row('Law level', `${w.law}. ${law ? 'Banned up to: ' + T.LAWS[law].toLowerCase().replace('wmd', 'WMD') : T.LAWS[0]}`) + row('Tech level', String(w.tech)) : ''}
    ${bases ? row('Bases', bases) : ''}
    ${h?.pop ? row('In the game', `${h.pop >= 7 ? 'Core world' : h.pop >= 4 ? 'Colony' : 'Outpost'}, population ${h.pop} with ${plural(h.marks ?? 0, 'growth mark')}${Hist.canGrow(board!, w.id, h) ? `, can grow to ${board!.cap(w.id, h)}` : ', fully grown'}. ${h.owner >= 0 ? `Pays ${Hist.worldIncome(board!, then!, w.id)} RU a turn${h.unrest ? ' because of unrest' : ''}` : ''}`) : then && board!.cap(w.id, h) ? row('In the game', `Can grow to ${board!.cap(w.id, h)}`) : ''}
    ${board?.config.endgame?.includes('precursors') && board.luck.get(w.id)!.site === 'ruins' && h?.known.length ? row('Precursors', then!.ends?.precursors ? `A precursor ruin. It woke in ${then!.ends.precursors.year}.` : `A precursor ruin, dormant. ${[...board.luck.entries()].filter(([id, l]) => l.site === 'ruins' && !then!.worlds[id]?.known.length && then!.worlds[id]?.dark === undefined).length || 'No'} more ${[...board.luck.entries()].filter(([id, l]) => l.site === 'ruins' && !then!.worlds[id]?.known.length).length === 1 ? 'is' : 'are'} still to be found.`) : ''}
    ${h?.monument ? row('Monument', `Left by the ${h.monument.name} when they ascended in ${h.monument.year}`) : ''}
    ${h?.relic ? row('Relics', `Cities and ports left behind by an Ascension. They count as ruins for whoever holds the world: +1 on Research`) : ''}
    ${h?.failing !== undefined && h.dark === undefined ? row('Star', `Failing since ${h.failing}. It goes out in ${h.failing + 2 * Hist.YEARS}${h.pop ? ', and the evacuation has begun' : ''}.`) : ''}
    ${h?.depot ? row('Depot', `Settled as a stepping stone: its port is kept at Class ${h.pop >= 4 ? 'B' : 'C'} or better for through traffic`) : ''}
    ${h?.pop && h.owner >= 0 && flag ? row('Comms', flag.capital === w.id ? 'The capital: the news starts here' : Hist.inTouch(board!, then!, sector.comms, flag).has(w.id) ? 'In touch with the capital' : 'Out of touch: no comm line to the capital passes within 2 parsecs. It gives trouble first.') : ''}
    ${h?.pop && h.shift ? row('Limit', `${board!.cap(w.id, h)}, ${h.shift > 0 ? `up ${h.shift}: people moved here` : `down ${-h.shift}: war and emigration`}. It started at ${board!.start(w.id, h)}.`) : ''}
    ${h?.pop && Hist.draw(board!, w.id, h) ? row('Draw', `${Hist.draw(board!, w.id, h)}: ${[board!.luck.get(w.id)!.site === 'lode' && 'rich strike', h.pop >= 7 && [0, 1, 2, 4, 7, 9].includes(w.atmosphere) && 'industry', w.size === 0 && 'belt mining'].filter(Boolean).join(', ')} pulls in workers`) : ''}
    ${row('System', `${plural(w.gasGiants, 'gas giant')}, ${plural(w.belts, 'planetoid belt')}`)}
    ${row('Fuel', fuels[C.fuel(w)])}
    ${w.hazards.length ? row('Hazards', w.hazards.join(', ')) : ''}
    ${h?.settled ? row('Settled', `Year ${h.settled}${h.why ? `, ${linked(h.why)}` : ''}`) : ''}</dl>
    ${happened}
    <div style="margin-top:16px">${trip}</div>
    <h3>${near.length ? plural(near.length, state.mode === 'book' ? 'world' : 'settled world') : state.mode === 'book' ? 'No worlds' : 'No settled worlds'} within Jump-${state.jump}</h3>
    <div class="seg" role="group" aria-label="Jump drive" style="margin-top:8px">${[1, 2, 3, 4, 5, 6].map(j => `<button data-jump="${j}" aria-pressed="${j === state.jump}" aria-label="Jump ${j}">${j}</button>`).join('')}</div>
    <ul class="list">${near.slice(0, 40).map(n => listItem(n, `${C.distance(w, n)} pc`)).join('')}</ul>
    ${near.length > 40 ? `<p class="soft">The nearest 40 are listed.</p>` : ''}`
}

// ---------- history panel ----------

/** A power's colour, hatched if it was born on the map, as on the map itself. */
const swatch = (p: Hist.Power) => `<i class="sw${p.from ? '' : ' h'}" style="background-color:var(--p${p.colour})"></i>`
/** World names in running text become links that select the world and zoom to it. A name right before another capitalised word or a dash belongs to a power or a band ("Rikus League", "Rikus–Zuror War") and is left alone; so are names that two worlds share. */
let names: { stars: C.Sector; find: RegExp; ids: Map<string, C.WorldId> } | null = null
function linked(text: string): string {
  if (names?.stars !== stars) {
    const count = new Map<string, number>()
    for (const w of stars.worlds) count.set(w.name, (count.get(w.name) ?? 0) + 1)
    const ids = new Map(stars.worlds.filter(w => count.get(w.name) === 1).map(w => [w.name, w.id]))
    const alts = [...ids.keys()].sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    names = { stars, ids, find: new RegExp(`(?<![\\p{L}–-])(${alts.join('|') || '(?!)'})(?![\\p{L}–-]|\\s\\p{Lu})`, 'gu') }
  }
  return text.replace(names.find, n => `<button class="wl" data-see="${names!.ids.get(n)}">${n}</button>`)
}
const news = (list: Hist.HEvent[], go = true) => `<ol class="news">${list.map(e => `<li class="w${e.weight}">${go ? `<button class="yr" data-turn="${e.turn}" aria-label="Go to year ${e.year}">${e.year}</button>` : `<span class="yr">${e.year}</span>`}${svg(groupOf(e.kind))}<div>${go && e.worlds.length ? `<button data-see="${e.worlds[0]}">${e.title}</button>` : `<b>${linked(e.title)}</b>`}<p>${linked(e.text)}</p>${e.roll ? `<p class="roll">${e.roll}</p>` : ''}</div></li>`).join('')}</ol>`
const notes = (title: string, list: Note[]) => list.length ? `<h3>${title}</h3><ul class="notes">${list.map(n => `<li>${n.world ? `<button data-see="${n.world}">${n.title}</button>` : `<b>${linked(n.title)}</b>`}<p>${linked(n.text)}</p></li>`).join('')}</ul>` : ''
let told: { state: Hist.HState; brief: Brief } | null = null

const noHistory = '<h2>No history yet</h2><p style="margin-top:8px">The map shows every world as the book’s dice made it, all at once. A history starts with expeditions at the edges and fills the map one colony at a time.</p><div class="row" style="margin-top:12px"><button class="go" id="begin">Start a history</button></div>'

let logLength = 60
/** Everything that has happened up to the year on the map, newest first. */
function logPanel() {
  const s = past(), list = $('loglist')
  $('logtools').hidden = !s
  if (!s) { list.innerHTML = noHistory; return }
  $<HTMLSelectElement>('level').value = String(state.level)
  $('kinds').innerHTML = ALL.map(g => `<button data-kind="${g}" aria-pressed="${!state.mute.includes(g)}">${svg(g)}${GROUPS[g].label}</button>`).join('')
  const all = s.events.filter(e => e.weight >= state.level && !state.mute.includes(groupOf(e.kind))), cap = playing || working ? 25 : logLength
  const fresh = all.filter(e => e.turn === s.turn).reverse(), older = all.filter(e => e.turn < s.turn).reverse()
  list.innerHTML = `${s.turn ? `<h3>${s.year - Hist.YEARS + 1} to ${s.year}</h3>${fresh.length ? news(fresh) : '<p class="soft" style="margin-top:6px">Nothing to report at this level.</p>'}` : ''}
    ${older.length ? `<h3>${s.turn ? 'Before that' : 'Year 0'}</h3>${news(older.slice(0, cap))}` : s.turn ? '' : news(fresh)}
    ${older.length > cap && !playing && !working ? `<div class="row" style="margin-top:12px"><button id="more">Show older news</button></div>` : ''}`
}

/** The borderlands and the bands in them, as a table under the powers. */
function lawless(s: Hist.HState): string {
  const wild = Object.values(s.worlds).filter(h => h.border !== undefined).length
  return wild ? `<table><thead><tr><th>Borderlands, ${plural(wild, 'world')}</th><th>Worlds</th><th>Strength</th></tr></thead><tbody>${Hist.bandsOf(s).map(x =>
    `<tr><td><button data-see="${x.base}">${x.name}</button></td><td>${Object.values(s.worlds).filter(h => h.band === x.id).length}</td><td>${x.strength}</td></tr>`).join('') || '<tr><td>No pirate band so far</td><td></td><td></td></tr>'}</tbody></table>` : ''
}

/** Good years to start, read from the whole history. Worked out in the background, a slice at a time, without touching the timeline. */
let scan: { key: string; s: Hist.HState; list: Moment[] | null } | null = null
let yearsOpen = true
const TAG_GROUP: Record<string, Group> = { end: 'trouble', 'eve of the end': 'trouble', 'eve of war': 'war', upheaval: 'upheaval', find: 'finds', contact: 'diplomacy', peace: 'diplomacy', politics: 'upheaval', lawless: 'trouble', trouble: 'trouble' }
function readAhead() {
  const mine = scan = { key: boardKey, s: frames[frames.length - 1], list: null as Moment[] | null }
  const slice = () => {
    if (scan !== mine || boardKey !== mine.key) return
    const until = performance.now() + 30
    while (mine.s.turn < LAST && performance.now() < until) mine.s = Hist.step(board!, mine.s)
    if (mine.s.turn < LAST) {
      const el = document.getElementById('scanning')
      if (el) el.textContent = `Reading the history: year ${mine.s.year} of ${LAST * Hist.YEARS}`
      setTimeout(slice)
      return
    }
    mine.list = moments(mine.s)
    if (state.tab === 'campaign' && !playing && !working) campaignPanel()
  }
  setTimeout(slice)
}
function goodYears(s: Hist.HState): string {
  if (scan?.key !== boardKey) readAhead()
  const list = scan!.list
  const body = !list ? `<p class="soft" id="scanning" role="status">Reading the history</p>`
    : !list.length ? '<p class="soft">Nothing much happens in this history. Any year will do.</p>'
    : `<p class="soft" style="margin-top:4px">Turning points in ${LAST * Hist.YEARS} years of this history. Pick one to see the map and the campaign start for that year. The “then” lines are for the referee.</p>
      <ol class="news years">${list.map(m => `<li class="w3${m.turn === s.turn ? ' here' : ''}"><button class="yr" data-open="${m.turn} ${m.world ?? ''}" aria-label="Go to year ${m.year}">${m.year}</button>${svg(TAG_GROUP[m.tag])}<div><button data-open="${m.turn} ${m.world ?? ''}">${m.title}</button>${m.turn === s.turn ? ' <span class="chip">On the map</span>' : ''}<p>${linked(m.text)}</p>${m.next.length ? `<p class="then">Then: ${m.next.map(n => `${n.year} ${linked(n.title)}`).join('; ')}</p>` : ''}</div></li>`).join('')}</ol>`
  return `<details class="years" id="years"${yearsOpen ? ' open' : ''}><summary>Good years to start</summary>${body}</details>`
}

function campaignPanel() {
  const el = $('p-campaign'), s = past()
  if (!s || !board) { el.innerHTML = noHistory; return }
  const powers = Hist.living(s).sort((a, b) => b.worlds - a.worlds), gone = s.powers.filter(p => p.ended !== null)
  const table = `<table><thead><tr><th>Power</th><th>Worlds</th><th>Tech</th><th>RU</th><th>Fleet</th></tr></thead><tbody>${powers.map(p =>
    `<tr><td><button data-see="${p.capital}">${swatch(p)}${p.name}</button></td><td>${p.worlds}</td><td>${p.tech}</td><td>${signed(p.income)}</td><td>${p.fleet}</td></tr>`).join('')}</tbody></table>`
  const head = `<h2>Year ${s.year}</h2>`
  if (playing || working) { el.innerHTML = head + table; return }
  if (told?.state !== s) told = { state: s, brief: brief(board, s, sector) }
  const x = told.brief
  el.innerHTML = `${goodYears(s)}${head}<p>${x.summary.replace(/^Year \d+\. /, '')}</p>${table}
    ${lawless(s)}
    ${gone.length ? `<p class="soft" style="margin-top:8px">Gone: ${gone.map(p => `${p.name} (${p.founded}–${p.ended})`).join(', ')}</p>` : ''}
    <div class="row" style="margin-top:14px"><button class="go" id="cbrief">Copy campaign start for ${s.year}</button></div>
    ${notes('Where things stand', x.situation)}${notes('Good places to start', x.starts)}${notes('Flashpoints', x.flashpoints)}${notes('Hooks', x.hooks)}
    <h3>The powers</h3><ul class="notes">${x.powers.map(p => `<li>${linked(p.text)}</li>`).join('')}</ul>`
}

/** Worlds held by each power over time, with war years marked along the top. */
function strip() {
  const el = $<HTMLCanvasElement>('stripc'), b = el.getBoundingClientRect(), x = el.getContext('2d')!, dpr = Math.min(3, devicePixelRatio || 1)
  if (!b.width || !frames.length) return
  el.width = b.width * dpr; el.height = b.height * dpr
  x.scale(dpr, dpr)
  const span = Number($<HTMLInputElement>('scrub').max), w = b.width - 16, h = b.height - 8, at = (n: number) => 8 + n / span * w
  x.fillStyle = ink.fill
  x.fillRect(8, 7, w, h)
  const most = Math.max(40, ...frames.map(f => f.powers.reduce((n, p) => n + (p.ended === null ? p.worlds : 0), 0))), base = frames.map(() => 0)
  const every = frames[frames.length - 1].powers
  for (const p of every) {
    const have = (f: Hist.HState) => f.powers[p.id]?.ended === null ? f.powers[p.id].worlds : 0
    if (!frames.some(have)) continue
    const y = (n: number) => 7 + h - n / most * h
    x.beginPath()
    frames.forEach((_, i) => x.lineTo(at(i), y(base[i])))
    for (let i = frames.length - 1; i >= 0; i--) { base[i] += have(frames[i]); x.lineTo(at(i), y(base[i])) }
    x.closePath()
    x.fillStyle = !p.from ? hatch(tint(p.colour), 1) : tint(p.colour)
    x.fill()
    x.strokeStyle = ink.bg
    x.lineWidth = 1
    x.stroke()
  }
  x.fillStyle = ink.red
  frames.forEach((f, i) => { if (f.wars.some(k => k.ended === null || k.ended === f.year)) x.fillRect(at(i - 0.5), 1, w / span + 0.5, 4) })
}

function timeline() {
  $('time').hidden = state.mode !== 'history'
  const s = past()
  if (!s) return
  const scrub = $<HTMLInputElement>('scrub')
  scrub.max = String(Math.max(40, Math.min(LAST, Math.ceil((frames.length + 5) / 20) * 20)))
  if (!scrubbing) scrub.value = String(s.turn)
  scrub.setAttribute('aria-valuetext', `Year ${s.year}`)
  $('year').textContent = `Year ${s.year}`
  $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play')
  $('play').querySelector('path')!.setAttribute('d', playing ? 'M4 2h4v14H4zM11 2h4v14h-4z' : 'M4 2v14l11-7z')
  strip()
}

function sectorPanel() {
  const s = sector, n = s.worlds.length
  const ports = (['A', 'B', 'C', 'D', 'E', 'X'] as const).map(p => [p, s.worlds.filter(w => w.starport === p).length] as const)
  const most = Math.max(1, ...ports.map(p => p[1]))
  const total = s.worlds.reduce((t, w) => t + w.popModifier * 10 ** w.population, 0)
  const top = s.worlds.filter(w => w.population).sort((a, b) => b.popModifier * 10 ** b.population - a.popModifier * 10 ** a.population).slice(0, 5)
  $('stats').innerHTML = `<h2>${s.name}</h2>
    <p>${plural(n, 'world')}, ${total >= 1e9 ? `${Math.round(total / 1e9).toLocaleString('en')} billion` : `${Math.round(total / 1e6)} million`} people, ${plural(s.worlds.filter(w => w.zone === 'A').length, 'Amber Zone')}, ${plural(s.worlds.filter(w => w.zone === 'R').length, 'Red Zone')}</p>
    <h3>Subsectors</h3><div class="subs" style="grid-template-columns:repeat(${Math.min(4, s.shape.cols)},minmax(0,1fr))">${s.subsectors.map((name, i) => `<button data-sub="${i}">${name}</button>`).join('')}</div>
    <h3>Starports</h3>${ports.map(([p, c]) => `<div class="bar"><span>${p}</span><div><div style="width:${c / most * 100}%"></div></div><span>${c}</span></div>`).join('')}
    <h3>Most people</h3><ul class="list">${top.map(w => listItem(w, w.hex)).join('')}</ul>`
  setupFields()
}

function findPanel() {
  const q = $<HTMLInputElement>('q').value.trim().toLowerCase(), port = $<HTMLSelectElement>('fport').value
  const sort = $<HTMLSelectElement>('fsort').value as 'population' | 'tech' | 'name'
  const code = T.TRADE_CODES.find(t => t.code.toLowerCase() === q || t.name.toLowerCase() === q)?.code
  const hits = sector.worlds.filter(w => (!port || w.starport === port) && (!q
    || (code ? w.trade.includes(code) : w.name.toLowerCase().includes(q) || w.hex.startsWith(q) || w.uwp.toLowerCase().startsWith(q))))
  hits.sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : b[sort] - a[sort] || b.popModifier - a.popModifier || a.name.localeCompare(b.name))
  $('found').textContent = (hits.length ? plural(hits.length, 'world') : 'No worlds match') + (hits.length > 60 ? ', first 60 listed' : '')
  $('results').innerHTML = hits.slice(0, 60).map(w => listItem(w, sort === 'tech' ? `TL ${w.tech}` : w.hex)).join('')
}

function setupFields() {
  const c = state.config
  $<HTMLInputElement>('seed').value = c.seed
  $<HTMLSelectElement>('density').value = c.density
  $<HTMLSelectElement>('layout').value = c.layout ?? 'even'
  $<HTMLSelectElement>('zones').value = c.rules.zones
  $<HTMLSelectElement>('mode').value = state.mode
  $<HTMLSelectElement>('size').value = c.size
  const most = C.maxPowers(c.size)
  $('npowers').innerHTML = Array.from({ length: 6 }, (_, i) => `<option value="${i + 1}"${i + 1 > most ? ' disabled' : ''}>${i + 1}</option>`).join('')
  $<HTMLSelectElement>('npowers').value = String(state.history.powers)
  $('zones').parentElement!.hidden = state.mode === 'history'
  const ps = $<HTMLSelectElement>('pscope'), keep = ps.value, here = state.selected ? sector.world(state.selected) : undefined
  ps.innerHTML = `<option value="all">Everything: ${sizeName(c.size)}</option>${sector.subsectors.map((name, i) => `<option value="${i}">Subsector ${'ABCDEFGHIJKLMNOP'[i]}: ${name}</option>`).join('')}`
  ps.value = keep && [...ps.options].some(o => o.value === keep) ? keep : here && sector.subsectors.length > 1 ? String(C.subsectorIndex(here, sector.shape)) : 'all'
  $('printgo').textContent = state.mode === 'history' ? `Print year ${past()?.year ?? 0}` : 'Print'
  const ends = state.history.endgame ?? []
  $('endgame').hidden = state.mode !== 'history'
  $('endgame').innerHTML = `<legend>End game</legend><p class="soft">Each ticked ending begins when its own trigger is met, so several can happen in one history. The Rules tab has the details.</p>${(Object.keys(ENDINGS) as Ending[]).map(k => `<label class="check ending"><input type="checkbox" data-end="${k}"${ends.includes(k) ? ' checked' : ''}><span><b>${ENDINGS[k].name}</b><span class="soft">${ENDINGS[k].short}</span><span class="when">Trigger: ${ENDINGS[k].trigger.replace(/ With this ending.*$/, '')}</span></span></label>`).join('')}`
  for (const id of ['rerun', 'cbrief2']) $(id).hidden = state.mode !== 'history'
}

function refresh() {
  currentRoute = route()
  for (const t of TABS) {
    $('t-' + t).setAttribute('aria-selected', String(t === state.tab))
    $('p-' + t).hidden = t !== state.tab
  }
  ;({ log: logPanel, campaign: campaignPanel, world: worldPanel, find: findPanel, rules: rulesPanel, sector: sectorPanel })[state.tab]()
  $<HTMLSelectElement>('trade').value = state.trade
  $('comms').setAttribute('aria-pressed', String(state.comms))
  const layer = $<HTMLSelectElement>('layer'), byPower = state.mode === 'history'
  layer.querySelector<HTMLOptionElement>('[value=frontier]')!.disabled = !byPower
  layer.value = state.layer === 'frontier' && !byPower ? '' : state.layer ?? ''
  $('legend').hidden = state.layer !== 'people' && state.layer !== 'tech'
  const techKey = state.layer === 'tech', mark = (label: string, at: number) => `<span style="left:${(at * 100).toFixed(1)}%">${label}</span>`
  $('legendtitle').textContent = techKey ? 'Tech level of each world' : 'People in each hex'
  $('legendticks').innerHTML = techKey ? [6, 9, 12, 15].map(tl => mark(`${tl === 6 ? '≤ ' : ''}TL ${tl}`, (techStep(tl) + 0.5) / HEAT_STEPS)).join('') : mark('1,000', 0.125) + mark('1 million', 0.5) + mark('1 billion', 0.875)
  $('reach').hidden = !(state.layer === 'frontier' && byPower)
  $('reaped').hidden = !state.history.endgame?.includes('interloper')
  $<HTMLSelectElement>('marks').value = state.marks
  $('marks').hidden = state.mode !== 'history'
  timeline()
  $('full').setAttribute('aria-pressed', String(state.full))
  document.body.classList.toggle('wide-map', state.full)
  $('where').textContent = `${sector.name} ${C.areaName(state.config.size)}`
  if (!working) save()
  draw()
}

// ---------- rules and balance ----------

const LIMITS: Record<NumberKey, [number, number]> = { startTech: [9, 15], startRU: [0, 30], homeIncome: [0, 12], settleCost: [0, 8], squadronCost: [0, 8], marks: [4, 80], actions: [1, 8], extraCost: [1, 20], attacks: [0, 6], warAt: [3, 9], attritionFrom: [1, 12], calmAfter: [1, 20], rebuildOn: [1, 7] }
const isNumber = (k: string): k is NumberKey => k in NUMBERS
const tweaks = (): Tweaks => state.history.tweaks ?? {}
const changed = () => Object.keys(tweaks()) as (NumberKey | TableKey)[]
const ruleName = (k: NumberKey | TableKey) => isNumber(k) ? NUMBERS[k].text : `DM on ${TABLES[k].name} rolls`
const ruleValue = (k: NumberKey | TableKey, t = tweaks()) => isNumber(k) ? String(t[k] ?? NUMBERS[k].value) : t[k] ? signed(t[k]!) : '0'

/** Enough Markdown for the rulebook: headings, tables, lists, bold. Each ## becomes a part that opens. */
function markdown(text: string): string {
  const line = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  const block = (b: string) => {
    const rows = b.split('\n')
    if (b.startsWith('### ')) return `<h3>${line(b.slice(4))}</h3>`
    if (b.startsWith('|')) {
      const cells = (r: string, tag: string) => `<tr>${r.slice(1, -1).split('|').map(c => `<${tag}>${line(c.trim())}</${tag}>`).join('')}</tr>`
      return `<div class="scroll"><table class="rb"><thead>${cells(rows[0], 'th')}</thead><tbody>${rows.slice(2).map(r => cells(r, 'td')).join('')}</tbody></table></div>`
    }
    if (/^- /.test(b)) return `<ul>${rows.map(r => `<li>${line(r.slice(2))}</li>`).join('')}</ul>`
    if (/^1\. /.test(b)) return `<ol>${rows.map(r => `<li>${line(r.replace(/^\d+\. /, ''))}</li>`).join('')}</ol>`
    return `<p>${line(b)}</p>`
  }
  const [intro, ...parts] = text.trim().split('\n## ')
  return intro.split('\n\n').slice(1).map(block).join('') + parts.map(p => {
    const [title, ...rest] = p.split('\n\n')
    return `<details><summary>${line(title)}</summary>${rest.map(b => block(b.trim())).join('')}</details>`
  }).join('')
}

let trial: { key: string; labs: Lab[]; n: number; results: Result[] | null } | null = null
const trialKey = () => JSON.stringify([tweaks(), state.history.powers, state.config.density, state.config.size, state.config.layout ?? 'even', state.history.endgame ?? []])

/** Play the same maps by the standard rules and by the changed ones, one history at a time so that the page stays alive. */
function runTrial(n: number) {
  const sets = changed().length ? [{}, tweaks()] : [{}]
  const mine = trial = { key: trialKey(), labs: sets.map(t => new Lab({ density: state.config.density, size: state.config.size, powers: state.history.powers, layout: state.config.layout, endgame: state.history.endgame }, { ...t })), n, results: null as Result[] | null }
  const next = () => {
    if (trial !== mine) return
    const lab = mine.labs.find(l => l.done < n)
    if (!lab) { mine.results = mine.labs.map(l => l.result()); trialView(); return }
    lab.next()
    const at = mine.labs.reduce((t, l) => t + l.done, 0), bar = document.getElementById('trialbar')
    if (bar) { bar.style.width = `${at / (n * mine.labs.length) * 100}%`; $('trialtext').textContent = `${at} of ${n * mine.labs.length} histories` }
    setTimeout(next)
  }
  trialView()
  setTimeout(next)
}

function trialView() {
  const el = document.getElementById('trial')
  if (!el) return
  if (trial && trial.key !== trialKey()) trial = null
  if (!trial) { el.innerHTML = `<button class="go" id="try">${changed().length ? 'Compare with the standard rules' : 'Test the standard rules'}</button>`; return }
  if (!trial.results) { el.innerHTML = `<p id="trialtext" role="status">Starting</p><div class="track"><div id="trialbar"></div></div><button id="stoptrial" style="margin-top:8px">Stop</button>`; return }
  const pct = (x: number) => `${Math.round(x * 100)}%`, one = (x: number) => x.toFixed(1), year = (y: number | null) => y === null ? 'never' : `year ${y}`
  const rows: [string, (r: Result) => string][] = [
    ['First contact', r => year(r.contact)], ['First war', r => year(r.firstWar)], ['Worlds settled by year 50', r => pct(r.settled[0])], ['By year 100', r => pct(r.settled[1])], ['By year 150', r => pct(r.settled[2])],
    ['Biggest power’s share in year 150', r => pct(r.largest[2])], ['Leader of year 50 still leads in 150', r => pct(r.first)], ['Powers in year 150', r => one(r.powers[2])],
    ['Wars', r => one(r.wars)], ['Years a war lasts', r => one(r.warYears)], ['Battles', r => one(r.battles)], ['Attacks that take the world', r => pct(r.captured)],
    ['Borderland worlds in year 150', r => one(r.borderlands[2])], ['Pirate bands in year 150', r => one(r.bands[2])], ['Raids', r => one(r.raids)], ['Migrations', r => one(r.migrations)], ['Population codes lost to war', r => one(r.warLosses)], ['Worlds grown past their start in 150', r => one(r.drawn)], ['Worlds scarred in 150', r => one(r.scarred)], ['Powers fallen', r => one(r.fallen)], ['Secessions', r => one(r.secessions)], ['Worlds breaking away', r => one(r.breakaways)], ['Best tech level in year 100', r => one(r.tech)],
  ]
  const table = (head: string, list: [string, (r: Result) => string][]) => `<table><thead><tr><th>${head}</th><th>Standard</th>${trial!.results!.length > 1 ? '<th>Yours</th>' : ''}</tr></thead><tbody>${list.map(([name, f]) => `<tr><td>${name}</td>${trial!.results!.map(r => `<td>${f(r)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
  el.innerHTML = `<p>${trial.n} maps of ${sizeName(state.config.size)}, 200 years each, ${plural(state.history.powers, 'power')}, ${state.config.density} density${state.config.layout === 'clustered' ? ', clustered stars' : ''}.</p>${table('Typical history', rows)}
    ${table('Worlds in year 150, 1.00 is a fair share', Object.entries(FORMS).map(([g, f]) => [f.noun, r => r.forms[Number(g)].seats ? r.forms[Number(g)].fortune.toFixed(2) : '–']))}
    <p class="soft" style="margin-top:8px">Small differences are luck. With ${trial.n} maps, a government’s figure can be off by about ${(0.55 / Math.sqrt(trial.n * state.history.powers / 11)).toFixed(1)}.</p>
    <button id="try" style="margin-top:12px">Run it again with ${trial.n >= 200 ? 400 : trial.n * 2} maps</button>`
}

function rulesPanel() {
  const step = (k: NumberKey | TableKey) => `<div class="step${k in tweaks() ? ' on' : ''}"><span>${ruleName(k)}</span><button data-rule="${k}" data-by="-1" aria-label="${ruleName(k)}: less">−</button><b>${ruleValue(k)}</b><button data-rule="${k}" data-by="1" aria-label="${ruleName(k)}: more">+</button></div>`
  $('knobs').innerHTML = `${changed().length ? `<p>Changed: ${changed().map(k => `${ruleName(k).toLowerCase()} ${ruleValue(k)}`).join(', ')}. The map now plays by these rules.</p><button id="standard" style="margin-top:8px">Back to the standard rules</button>` : '<p>Change a rule and the history on the map is replayed with it. Then compare it with the standard rules over many maps.</p>'}
    <div id="trial" style="margin-top:12px"></div>
    <details${open.has('numbers') ? ' open' : ''} data-keep="numbers"><summary>Costs and limits</summary>${(Object.keys(NUMBERS) as NumberKey[]).map(step).join('')}</details>
    <details${open.has('tables') ? ' open' : ''} data-keep="tables"><summary>Make a table kinder or harsher</summary>${(Object.keys(TABLES) as TableKey[]).filter(k => k !== 'event').map(step).join('')}</details>`
  trialView()
  if (!$('rulebook').innerHTML) $('rulebook').innerHTML = markdown(rulebook())
}
const open = new Set<string>(['numbers'])

// ---------- actions ----------

const ZMIN = 1.2, ZMAX = 80
const limit = (z: number) => Math.max(ZMIN, Math.min(ZMAX, z))

let toastTimer = 0
function toast(text: string, canUndo = false) {
  const t = $('toast')
  t.querySelector('span')!.textContent = text
  t.querySelector('button')!.hidden = !canUndo
  t.classList.add('on')
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => t.classList.remove('on'), canUndo ? 8000 : 3500)
}

/** True while the view still shows the whole map, so it can follow a change of size. */
let fitted = false
function fit() {
  fitted = true
  const E = edge(), m = 0.6, w = E.w + 2 * m, h = E.h + 2 * m, zoom = limit(Math.min(W / w, (H - 60) / h))
  state.view = { x: E.x + E.w / 2, y: E.y + E.h / 2 + 30 / zoom, zoom } // clear of the buttons along the bottom
}

function select(id: C.WorldId, centre: boolean) {
  const w = sector.world(id)!
  state.selected = id
  state.tab = 'world'
  if (centre) fitted = false, state.view = { x: px(w), y: py(w), zoom: Math.max(state.view?.zoom ?? 0, 26) }
  refresh()
  $('p-world').scrollTop = 0
}

/** Rebuild after the config changed, dropping choices that no longer exist. */
function rebuild() {
  if (JSON.stringify(stars.config) !== JSON.stringify(state.config)) stars = C.Sector.generate(state.config)
  playing = false
  const { powers, run, turn, tweaks, endgame } = state.history
  const key = JSON.stringify([state.config, powers, run, tweaks ?? {}, endgame ?? []])
  if (state.mode === 'history' && key !== boardKey) {
    boardKey = key
    told = null
    try {
      board = new Hist.Board(stars, { powers, run, ...(tweaks && Object.keys(tweaks).length ? { tweaks } : {}), ...(endgame?.length ? { endgame } : {}) })
      frames = [Hist.begin(board)]
    } catch (e) {
      state.mode = 'book'
      boardKey = ''
      toast((e as Error).message)
    }
  }
  if (state.mode === 'history') goTo(turn)
  else { sector = stars; land = []; wilds = null }
  const there = (id: C.WorldId | null) => id && stars.world(id) ? id : null
  state.selected = there(state.selected)
  state.origin = there(state.origin)
}
let boardKey = ''

// ---------- time ----------

/** Put one worked-out step on the map. */
function show(turn: number) {
  state.history.turn = turn
  sector = Hist.sectorAt(board!, frames[turn])
  ;({ land, wilds } = realms(board!, frames[turn]))
}

/** Step forward until `done` says so, in slices short enough to keep the page responsive. */
function advance(done: (turn: number) => boolean, after: () => void = refresh) {
  const mine = boardKey
  let turn = state.history.turn
  working = true
  const slice = () => {
    if (mine !== boardKey || !working) return
    const until = performance.now() + 40
    let hit = false
    while (!hit && turn < LAST && performance.now() < until) {
      turn++
      if (turn >= frames.length) frames.push(Hist.step(board!, frames[frames.length - 1]))
      hit = done(turn)
    }
    show(turn)
    if (hit || turn >= LAST) { working = false; after() } else { refresh(); setTimeout(slice) }
  }
  slice()
}
function goTo(turn: number) {
  working = false
  turn = C.clamp(turn, 0, LAST)
  if (turn < frames.length) show(turn)
  else { show(frames.length - 1); if (turn > state.history.turn) advance(t => t >= turn) }
}
let playTimer = 0
function play(on: boolean) {
  playing = on && state.history.turn < LAST
  clearTimeout(playTimer)
  if (playing) {
    const beat = () => {
      if (!playing) return
      goTo(state.history.turn + 1)
      if (state.history.turn >= LAST) playing = false
      refresh()
      playTimer = window.setTimeout(beat, 420)
    }
    beat()
  } else refresh()
}

function change(edit: (s: State) => void, message: string) {
  undo = structuredClone(state)
  edit(state)
  rebuild()
  refresh()
  toast(message, true)
}

/** Open on the busiest starport, or on the whole map when there is a history to watch. */
function openOn() {
  if (state.mode === 'history') { fit(); return }
  const best = [...sector.worlds].sort((a, b) => Number(C.isHub(b)) - Number(C.isHub(a)) || b.population - a.population || b.tech - a.tech)[0]
  if (best) { state.selected = best.id; state.view = { x: px(best), y: py(best), zoom: 30 } } else fit()
}

function newSector(seed: string) {
  change(s => {
    s.config = { ...C.newConfig(seed, s.config.density, s.config.size, s.config.layout), rules: s.config.rules }
    s.selected = s.origin = null
    s.history = { ...s.history, turn: 0 }
  }, 'New map')
  openOn()
  refresh()
}

async function copy(text: string, what: string) {
  $('manual').innerHTML = ''
  try { await navigator.clipboard.writeText(text); toast(`Copied ${what}`) } catch {
    $('manual').innerHTML = '<p style="margin-top:8px">The browser blocked copying. Select the text below and copy it yourself.</p><textarea readonly id="manualtext" aria-label="Text to copy"></textarea>'
    $<HTMLTextAreaElement>('manualtext').value = text
    $<HTMLTextAreaElement>('manualtext').select()
  }
}

// ---------- events ----------

function listen() {
  const on = (id: string, type: string, f: (e: any) => void) => $(id).addEventListener(type, f)

  // Map: drag, pinch, wheel, tap
  const fingers = new Map<number, { x: number; y: number }>()
  let moved = 0
  const spot = (e: MouseEvent) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top } }
  const zoomAt = (p: { x: number; y: number }, factor: number) => {
    const v = state.view!, z = limit(v.zoom * factor), dx = p.x - W / 2, dy = p.y - H / 2
    fitted = false
    state.view = { x: v.x + dx / v.zoom - dx / z, y: v.y + dy / v.zoom - dy / z, zoom: z }
    draw()
  }
  on('chart', 'pointerdown', (e: PointerEvent) => {
    canvas.setPointerCapture(e.pointerId)
    if (!fingers.size) moved = 0
    fingers.set(e.pointerId, spot(e))
  })
  on('chart', 'pointermove', (e: PointerEvent) => {
    const was = fingers.get(e.pointerId)
    if (!was) {
      const p = spot(e)
      canvas.title = pins.find(q => Math.hypot(q.x - p.x, q.y - p.y) <= q.r)?.title ?? ''
      return
    }
    const now = spot(e), v = state.view!
    if (fingers.size === 1) {
      moved += Math.hypot(now.x - was.x, now.y - was.y)
      if (moved > 6) fitted = false, state.view = { ...v, x: v.x - (now.x - was.x) / v.zoom, y: v.y - (now.y - was.y) / v.zoom }
      draw()
    } else {
      moved = 99
      const other = [...fingers].find(([id]) => id !== e.pointerId)![1]
      const mid = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 }
      const old = { x: (was.x + other.x) / 2, y: (was.y + other.y) / 2 }
      state.view = { ...v, x: v.x - (mid.x - old.x) / v.zoom, y: v.y - (mid.y - old.y) / v.zoom }
      zoomAt(mid, Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y)))
    }
    fingers.set(e.pointerId, now)
  })
  on('chart', 'pointerup', (e: PointerEvent) => {
    const tap = fingers.size === 1 && moved <= 6
    fingers.delete(e.pointerId)
    if (!tap) { save(); return }
    const p = spot(e), v = state.view!, x = (p.x - W / 2) / v.zoom + v.x, y = (p.y - H / 2) / v.zoom + v.y
    const h = hexAt(x, y)
    const pin = pins.find(q => Math.hypot(q.x - p.x, q.y - p.y) <= Math.max(12, q.r))
    if (pin) { select(pin.id, false); return }
    // Zoomed out, a fingertip covers several hexes: take the nearest world under it.
    const reach = Math.min(8, Math.ceil(16 / (v.zoom * 1.6)))
    const hit = sector.at(h) ?? sector.near(h, reach)
      .map(w => ({ w, d: Math.hypot(px(w) - x, py(w) - y) * v.zoom })).filter(o => o.d < 20).sort((a, b) => a.d - b.d)[0]?.w
    if (hit) select(hit.id, false)
  })
  on('chart', 'pointercancel', (e: PointerEvent) => fingers.delete(e.pointerId))
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoomAt(spot(e), Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))) }, { passive: false })
  on('chart', 'keydown', (e: KeyboardEvent) => {
    const step = 60 / state.view!.zoom, v = state.view!
    const pan = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (pan) fitted = false, state.view = { ...v, x: v.x + pan[0], y: v.y + pan[1] }
    else if (e.key === '+' || e.key === '=') zoomAt({ x: W / 2, y: H / 2 }, 1.3)
    else if (e.key === '-') zoomAt({ x: W / 2, y: H / 2 }, 1 / 1.3)
    else return
    e.preventDefault()
    draw()
  })
  const centre = () => ({ x: W / 2, y: H / 2 })
  on('zin', 'click', () => { zoomAt(centre(), 1.5); save() })
  on('zout', 'click', () => { zoomAt(centre(), 1 / 1.5); save() })
  on('fit', 'click', () => { fit(); refresh() })
  on('trade', 'change', e => { state.trade = e.target.value; refresh() })
  on('comms', 'click', () => { state.comms = !state.comms; refresh() })
  on('layer', 'change', e => { state.layer = e.target.value || undefined; refresh() })
  on('full', 'click', () => { state.full = !state.full; refresh() })
  $('toast').querySelector('button')!.addEventListener('click', () => {
    if (!undo) return
    const resized = undo.config.size !== state.config.size
    state = undo
    undo = null
    rebuild()
    if (resized) openOn()
    refresh()
    toast('Undone')
  })

  // Panel
  on('marks', 'change', e => { state.marks = e.target.value; refresh() })
  on('play', 'click', () => play(!playing))
  on('back', 'click', () => { play(false); goTo(state.history.turn - 1); refresh() })
  on('next', 'click', () => { play(false); goTo(state.history.turn + 1); refresh(); $('loglist').scrollTop = 0 })
  on('big', 'click', () => {
    play(false)
    state.tab = 'log'
    advance(t => frames[t].events.some(e => e.turn === t && e.weight === 4), () => { refresh(); $('loglist').scrollTop = 0 })
  })
  on('scrub', 'pointerdown', () => { scrubbing = true })
  for (const type of ['pointerup', 'pointercancel', 'change']) on('scrub', type, () => { scrubbing = false; timeline() })
  on('scrub', 'input', e => { playing = false; goTo(Number(e.target.value)); refresh() })
  for (const t of TABS) on('t-' + t, 'click', () => {
    state.tab = t
    refresh()
  })
  on('panel', 'click', (e: MouseEvent) => {
    const b = (e.target as HTMLElement).closest('button')
    if (!b) return
    const d = b.dataset
    if (d.go) select(d.go, true)
    else if (d.see) {
      const w = sector.world(d.see)!
      state.selected = w.id
      fitted = false
      state.view = { x: px(w), y: py(w), zoom: Math.max(state.view!.zoom, b.classList.contains('wl') ? 24 : 16) }
      refresh()
    }
    else if (b.id === 'cbrief' || b.id === 'cbrief2') copy(campaignText(board!, past()!, sector), `the campaign start for year ${past()!.year}`)
    else if (d.rule) {
      const k = d.rule as NumberKey | TableKey, now = { ...tweaks() }, standard = isNumber(k) ? NUMBERS[k].value : 0, [lo, hi] = isNumber(k) ? LIMITS[k] : [-4, 4]
      const value = C.clamp((now[k] ?? standard) + Number(d.by), lo, hi)
      if (value === standard) delete now[k]
      else now[k] = value
      state.history = { ...state.history, tweaks: now }
      rebuild()
      refresh()
      $('knobs').querySelector<HTMLElement>(`[data-rule="${k}"][data-by="${d.by}"]`)?.focus()
    }
    else if (b.id === 'standard') { state.history = { ...state.history, tweaks: {} }; rebuild(); refresh() }
    else if (b.id === 'try') runTrial(trial?.results ? (trial.n >= 200 ? 400 : trial.n * 2) : 25)
    else if (b.id === 'stoptrial') { trial = null; trialView() }
    else if (d.turn) { play(false); goTo(Number(d.turn)); refresh() }
    else if (d.open) {
      const [turn, id] = d.open.split(' ')
      play(false)
      goTo(Number(turn))
      if (id) state.selected = id
      yearsOpen = false // fold the list away, so the campaign start for that year is right there
      refresh()
      $('p-campaign').scrollTop = 0
    }
    else if (d.kind) { const k = d.kind as Group; state.mute = state.mute.includes(k) ? state.mute.filter(g => g !== k) : [...state.mute, k]; refresh() }
    else if (b.id === 'more') { logLength += 100; refresh() }
    else if (b.id === 'begin') { state.mode = 'history'; rebuild(); fit(); refresh() }
    else if (b.id === 'rerun') {
      change(s => { s.history = { ...s.history, run: s.history.run + 1, turn: 0 }; s.tab = 'log' }, 'Same stars, new history')
      fit()
      refresh()
    }
    else if (d.jump) { state.jump = Number(d.jump); refresh() }
    else if (d.sub) {
      const r = subRect(Number(d.sub))
      fitted = false
      state.view = { x: r.x + r.w / 2, y: r.y + r.h / 2, zoom: limit(Math.min(W / r.w, H / r.h) * 0.97) }
      refresh()
    } else if (d.here !== undefined) document.getElementById('here')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    else if (b.id === 'origin') { state.origin = state.selected; refresh() }
    else if (b.id === 'clear') { state.origin = null; refresh() }
  })
  $('p-campaign').addEventListener('toggle', e => { if ((e.target as HTMLElement).id === 'years') yearsOpen = (e.target as HTMLDetailsElement).open }, true)
  $('knobs').addEventListener('toggle', e => { const t = e.target as HTMLDetailsElement, k = t.dataset.keep; if (k) t.open ? open.add(k) : open.delete(k) }, true)
  on('panel', 'change', (e: Event) => {
    const t = e.target as HTMLInputElement
    if (t.id === 'level') { state.level = Number(t.value) as State['level']; refresh() }
    else if (t.id === 'mode') { change(s => { s.mode = t.value as State['mode'] }, t.value === 'book' ? 'Worlds as the book rolls them' : 'Back to history') }
    else if (t.id === 'npowers') change(s => { s.history = { ...s.history, powers: Number(t.value), turn: 0 } }, `${plural(Number(t.value), 'power')} at the start`)
    else if (t.id === 'size') {
      change(s => {
        s.config = { ...s.config, size: t.value as C.Size }
        s.history = { ...s.history, powers: Math.min(s.history.powers, C.maxPowers(s.config.size)), turn: 0 }
        s.selected = s.origin = null
      }, `The map is now ${sizeName(t.value as C.Size)}`)
      openOn()
      refresh()
    }
    else if (t.id === 'avoid') { state.avoidRed = t.checked; refresh() }
    else if (t.id === 'needfuel') { state.needFuel = t.checked; refresh() }
    else if (t.dataset.end) {
      const k = t.dataset.end as Ending
      change(s => { const now = (s.history.endgame ?? []).filter(x => x !== k).concat(t.checked ? [k] : []), { endgame: _, ...rest } = s.history; s.history = now.length ? { ...rest, endgame: (Object.keys(ENDINGS) as Ending[]).filter(x => now.includes(x)) } : rest }, `${ENDINGS[k].name} ${t.checked ? 'may now end the history' : 'is off'}`)
    }
    else if (t.id === 'layout') change(s => { const { layout: _, ...rest } = s.config; s.config = t.value === 'clustered' ? { ...rest, layout: 'clustered' } : rest; s.history.turn = 0 }, t.value === 'clustered' ? 'The stars now gather in clusters' : 'The stars are now spread evenly, as in the book')
    else if (t.id === 'density') change(s => { s.config = { ...s.config, density: t.value as C.Density }; s.history.turn = 0 }, `Density is now ${t.value}`)
    else if (t.id === 'zones') change(s => { s.config = { ...s.config, rules: { zones: t.value as C.Rules['zones'] } } }, 'Travel zones changed')
    else if (t.id === 'seed') { if (t.value.trim() && t.value.trim() !== state.config.seed) newSector(t.value.trim()) }
  })
  on('reroll', 'click', () => {
    const d = new C.Dice(`${Date.now()} ${Math.random()}`)
    newSector(`${C.rollName(d)} ${C.rollName(d)}`.toLowerCase())
    state.tab = 'log'
    refresh()
  })
  // Print: the report goes into a hidden part of the page that only the printer sees.
  const report = () => { const v = $<HTMLSelectElement>('pscope').value; return printHtml(state.mode === 'history' ? board : null, past() ?? null, sector, { subsector: v === 'all' ? null : Number(v) }, PRINT_CSS) }
  on('printgo', 'click', () => {
    const doc = new DOMParser().parseFromString(report(), 'text/html')
    $('print').innerHTML = `<style>${PRINT_CSS}</style><div class="print">${doc.body.innerHTML}</div>`
    try { window.print() } catch { toast('This browser blocked printing here. Use Save as a page, then print that.') }
  })
  // Inside a claude.ai artifact a plain download does nothing, so it goes through the viewer's own save.
  type Saver = { save(f: { filename: string, data: string }): Promise<unknown> }
  const host = (window as unknown as { claude?: { use?(n: string): Promise<Saver | null> } }).claude
  let saver: Saver | null = null
  host?.use?.('downloads').then(d => { saver = d }, () => {})
  on('psave', 'click', () => {
    const year = past()?.year, filename = `${sector.name}${year !== undefined ? ` year ${year}` : ''}.html`
    if (saver) { saver.save({ filename, data: report() }).catch(() => toast('The page was not saved.')); return }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([report()], { type: 'text/html' }))
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  })
  on('cjson', 'click', () => copy(JSON.stringify({ ...C.exportSector(sector), ...(past() ? { history: { config: board!.config, state: past() } } : {}) }), 'the map as JSON'))
  on('ctext', 'click', () => copy(C.sectorText(sector), 'the world list'))
  for (const id of ['q', 'fport', 'fsort']) on(id, 'input', findPanel)

  new ResizeObserver(() => {
    const b = canvas.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1)
    W = b.width; H = b.height
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr)
    if (!state.view && W) { openOn(); refresh() } else if (fitted && W) fit()
    paint()
    if (frames.length) strip()
  }).observe(canvas)
  const recolour = () => { ink = colours(); draw(); timeline() }
  new MutationObserver(recolour).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolour)
  Promise.all(['500 16px "Barlow Condensed"', '600 16px "Barlow Condensed"', '600 16px Barlow'].map(f => document.fonts.load(f))).then(draw, () => {})
}

function start(saved: Partial<State>) {
  let old: Partial<State> = saved?.config ? saved : {}
  if (!old.config) try { old = JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { /* unreadable or blocked: start fresh */ }
  if (old.config?.seed) {
    // Saves from before version 0.3 could hold several sectors, and other tabs.
    // Saves from before version 0.7 have no size: they were all 2 x 2.
    const { seed, density, rules, densities, size, layout } = old.config as C.SectorConfig & { densities?: Record<string, C.Density> }
    state = { ...state, ...old, config: { seed, size: C.SIZES.includes(size) ? size : '2x2', density: densities?.['0,0'] ?? density, rules, ...(layout === 'clustered' ? { layout } : {}) } }
    state.history.powers = Math.max(1, Math.min(C.maxPowers(state.config.size), Math.round(Number(state.history.powers)) || 3))
    if (!TABS.includes(state.tab)) state.tab = 'log'
    // Saves from before version 0.18 had a People switch instead of a choice of layers.
    const { heat } = state as State & { heat?: boolean }
    if (heat) state.layer = 'people'
    delete (state as State & { heat?: boolean }).heat
  }
  rebuild()
  listen()
  refresh()
}
hot?.snapshot(() => state)
if (hot?.ready) hot.ready(start)
else start(hot?.data ?? {})
