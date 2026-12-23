import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as C from '../src/core.ts'

const sector = (seed: string, density: C.Density = 'standard') => C.Sector.generate(C.newConfig(seed, density))
const D2 = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1].map(n => n / 36)
const cl = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

// Worlds from 160 maps, about 25,000.
const many = Array.from({ length: 160 }, (_, i) => sector(`stat${i}`).worlds).flat()
const share = (f: (w: C.World) => boolean) => many.filter(f).length / many.length
const near = (got: number, want: number, what: string) => {
  const sd = Math.sqrt(want * (1 - want) / many.length)
  assert.ok(Math.abs(got - want) <= 4.5 * sd + 1e-9, `${what}: got ${got.toFixed(4)}, expected ${want.toFixed(4)}`)
}

test('digits match the exact odds, worked out separately from the generator', () => {
  const size: number[] = Array(11).fill(0), atm: number[] = Array(16).fill(0), hyd: number[] = Array(11).fill(0)
  const pop: number[] = Array(11).fill(0), port: Record<string, number> = {}, gov: number[] = Array(16).fill(0), law: number[] = Array(21).fill(0)
  for (let a = 2; a <= 12; a++) {
    const s = a - 2
    size[s] += D2[a]
    for (let b = 2; b <= 12; b++) {
      const at = s === 0 ? 0 : cl(b - 7 + s, 0, 15)
      atm[at] += D2[a] * D2[b]
      for (let c = 2; c <= 12; c++) {
        const hdm = [0, 1, 10, 11, 12].includes(at) ? -4 : at === 14 ? -2 : 0
        const h = s <= 1 ? 0 : cl(c - 7 + s + hdm, 0, 10)
        hyd[h] += D2[a] * D2[b] * D2[c]
        for (let e = 2; e <= 12; e++) {
          const dm = (s <= 2 ? -1 : 0) + (at >= 10 ? -2 : 0) + (at === 6 ? 3 : 0) + (at === 5 || at === 8 ? 1 : 0) + (h === 0 && at < 3 ? -2 : 0)
          pop[cl(e - 2 + dm, 0, 10)] += D2[a] * D2[b] * D2[c] * D2[e]
        }
      }
    }
  }
  pop.forEach((p, n) => {
    for (let b = 2; b <= 12; b++) {
      const v = b - 7 + n, cls = v >= 11 ? 'A' : v >= 9 ? 'B' : v >= 7 ? 'C' : v >= 5 ? 'D' : v >= 3 ? 'E' : 'X'
      port[cls] = (port[cls] ?? 0) + p * D2[b]
      const g = n === 0 ? 0 : cl(b - 7 + n, 0, 15)
      gov[g] += p * D2[b]
      for (let c = 2; c <= 12; c++) law[g === 0 ? 0 : Math.max(0, c - 7 + g)] += p * D2[b] * D2[c]
    }
  })
  size.forEach((p, n) => near(share(w => w.size === n), p, `size ${n}`))
  atm.forEach((p, n) => near(share(w => w.atmosphere === n), p, `atmosphere ${n}`))
  hyd.forEach((p, n) => near(share(w => w.hydro === n), p, `hydrographics ${n}`))
  pop.forEach((p, n) => near(share(w => w.population === n), p, `population ${n}`))
  Object.entries(port).forEach(([k, p]) => near(share(w => w.starport === k), p, `starport ${k}`))
  gov.forEach((p, n) => near(share(w => w.government === n), p, `government ${n}`))
  law.forEach((p, n) => near(share(w => w.law === n), p, `law ${n}`))
  near(share(w => w.gasGiants > 0), 30 / 36, 'gas giants')
  near(share(w => w.belts > 0), 33 / 36 + (1 / 36) * (3 / 36), 'belts')
})

test('tech level stays inside its dice and minimums', () => {
  const dm = (w: C.World) =>
    ({ A: 6, B: 4, C: 2, D: 0, E: 0, X: -4 })[w.starport] + (w.size <= 1 ? 2 : w.size <= 4 ? 1 : 0)
    + (w.atmosphere <= 3 || w.atmosphere >= 10 ? 1 : 0) + (w.hydro === 0 || w.hydro === 9 ? 1 : w.hydro === 10 ? 2 : 0)
    + (w.population >= 1 && w.population <= 5 || w.population === 9 ? 1 : w.population === 10 ? 2 : 0)
    + (w.government === 0 || w.government === 5 ? 1 : w.government === 7 ? 2 : w.government === 13 || w.government === 14 ? -2 : 0)
  for (const w of many) {
    if (!w.population) { assert.equal(w.tech, 0); continue }
    const min = C.minimumTech(w.atmosphere, w.hydro, w.population)
    assert.ok(w.tech >= Math.max(min, dm(w) + 1, 0) && w.tech <= Math.max(min, dm(w) + 6), C.worldLine(w))
  }
})

test('bases follow their starports', () => {
  for (const w of many) {
    if (w.naval) assert.ok('AB'.includes(w.starport))
    if (w.scout) assert.ok('ABCD'.includes(w.starport))
    if (w.pirate) assert.ok(w.starport !== 'A' && !w.naval)
  }
  const of = (cls: string, f: (w: C.World) => boolean) => {
    const list = many.filter(w => w.starport === cls)
    return list.filter(f).length / list.length
  }
  assert.ok(Math.abs(of('A', w => w.naval) - 15 / 36) < 0.04)
  assert.ok(Math.abs(of('D', w => w.scout) - 21 / 36) < 0.03)
  assert.ok(Math.abs(of('C', w => w.scout) - 15 / 36) < 0.03)
})

test('a known UWP gets the right trade codes', async () => {
  const { TRADE_CODES } = await import('../src/tables.ts')
  const codes = (size: number, atmosphere: number, hydro: number, population: number, government: number, law: number, tech: number) =>
    TRADE_CODES.filter(t => t.test({ size, atmosphere, hydro, population, government, law, tech })).map(t => t.code).join(' ')
  assert.equal(codes(8, 6, 7, 6, 4, 4, 8), 'Ag Ga Ni Ri')
  assert.equal(codes(0, 0, 0, 0, 0, 0, 0), 'As Ba Lt Va')
  assert.equal(codes(4, 2, 0, 9, 8, 8, 12), 'De Hi Ht In Na Po')
  assert.equal(codes(9, 11, 10, 2, 3, 1, 9), 'Fl Lo Wa')
})

test('density: expected world counts, and thin sectors are subsets of dense ones', () => {
  const maps = ['dens', 'densa', 'densb', 'densc'], by = (['rift', 'sparse', 'standard', 'dense'] as const).map(d => maps.flatMap(m => sector(m, d).worlds.map(w => ({ ...w, id: m + w.id }))))
  ;[1 / 6, 1 / 3, 1 / 2, 2 / 3].forEach((p, i) => assert.ok(Math.abs(by[i].length / (maps.length * 16 * 20) - p) < 0.05, `${i}: ${by[i].length}`))
  for (let i = 1; i < 4; i++) {
    const uwps = new Map(by[i].map(w => [w.id, w.uwp + w.name]))
    for (const w of by[i - 1]) assert.equal(uwps.get(w.id), w.uwp + w.name)
  }
})

const M = C.shapeOf('2x2')

test('hexes: neighbours are one step apart on the drawn map, and nothing lies beyond the edge', () => {
  for (const h of [{ q: 5, r: 5 }, { q: 8, r: 10 }, { q: 11, r: 14 }]) {
    assert.equal(C.hexesWithin(h, 1, M).length, 7)
    assert.equal(C.hexesWithin(h, 4, M).length, 61)
    const at = (p: C.Hex) => [p.q * 1.5, Math.sqrt(3) * (p.r + (p.q & 1) / 2)]
    for (const n of C.hexesWithin(h, 1, M)) if (n.q !== h.q || n.r !== h.r)
      assert.ok(Math.abs(Math.hypot(at(n)[0] - at(h)[0], at(n)[1] - at(h)[1]) - Math.sqrt(3)) < 1e-9)
  }
  assert.equal(C.hexesWithin({ q: 0, r: 0 }, 1, M).length, 3)
  assert.equal(C.hexLabel({ q: 0, r: 0 }), '0101')
  assert.equal(C.hexLabel({ q: M.w - 1, r: M.h - 1 }), '1620')
  assert.equal(C.hexLabel({ q: 31, r: 39 }), '3240')
  for (const size of C.SIZES) {
    const m = C.shapeOf(size), ids = Array.from({ length: m.w * m.h }, (_, i) => C.subsectorIndex({ q: i % m.w, r: Math.floor(i / m.w) }, m))
    assert.deepEqual([...new Set(ids)].sort((a, b) => a - b), Array.from({ length: m.cols * m.rows }, (_, i) => i), size)
  }
})

test('sizes: a smaller map is the top-left corner of a bigger one with the same seed', () => {
  const full = C.Sector.generate(C.newConfig('nest', 'standard', '4x4'))
  assert.equal(full.worlds.length > 560 && full.worlds.length < 720, true, String(full.worlds.length))
  for (const size of C.SIZES) {
    const s = C.Sector.generate(C.newConfig('nest', 'standard', size))
    assert.equal(s.subsectors.length, s.shape.cols * s.shape.rows)
    assert.equal(s.name, full.name)
    s.subsectors.forEach((name, i) => assert.equal(name, full.subsectors[(i % s.shape.cols) + 4 * Math.floor(i / s.shape.cols)], `${size} ${i}`))
    assert.deepEqual(s.worlds.map(w => w.uwp + w.name), full.worlds.filter(w => w.q < s.shape.w && w.r < s.shape.h).map(w => w.uwp + w.name), size)
    assert.ok(s.worlds.every(w => C.onMap(w, s.shape)))
    assert.match(C.sectorText(s), new RegExp(`^${full.name} ${C.areaName(size)}`))
  }
  assert.deepEqual(C.SIZES.map(C.maxPowers), [3, 4, 6, 6, 6, 6])
})

test('same seed, same sector', () => {
  assert.deepEqual(C.exportSector(sector('join')), C.exportSector(sector('join')))
  assert.notDeepEqual(sector('join').worlds, sector('joim').worlds)
})

test('comms routes link hubs within 4 parsecs and join up every hub that can be joined', () => {
  const s = sector('comms'), hubs = s.worlds.filter(C.isHub)
  const groups = (links: (w: C.World) => C.World[]) => {
    const seen = new Set<string>()
    let n = 0
    for (const h of hubs) if (!seen.has(h.id)) {
      n++
      const todo = [h]
      while (todo.length) { const w = todo.pop()!; if (seen.has(w.id)) continue; seen.add(w.id); todo.push(...links(w)) }
    }
    return n
  }
  for (const r of s.comms) assert.ok(r.parsecs <= 4 && C.isHub(s.world(r.a)!) && C.isHub(s.world(r.b)!))
  assert.equal(groups(w => s.comms.filter(r => r.a === w.id || r.b === w.id).map(r => s.world(r.a === w.id ? r.b : r.a)!)), groups(w => s.near(w, 4).filter(C.isHub)))
})

test('trade legs are Jump-2 at most; every trading pair within Jump-2 has a leg out of it', () => {
  const g = sector('trade'), legs = g.trade
  const ends = new Set(legs.flatMap(l => [l.a, l.b]))
  for (const l of legs) assert.ok(l.parsecs <= 2)
  for (const w of g.worlds)
    if (g.near(w, 2).some(o => C.trades(w, o))) assert.ok(ends.has(w.id), w.name)
})

test('path finds the fewest jumps and the fewest parsecs, against brute force', () => {
  const g = sector('path', 'sparse'), worlds = g.worlds, jump = 3
  const a = worlds[10]
  const cost = new Map([[a.id, 0]]) // jumps * 1000 + parsecs, Bellman-Ford
  for (let changed = true; changed;) {
    changed = false
    for (const u of worlds) {
      const cu = cost.get(u.id)
      if (cu === undefined) continue
      for (const v of worlds) {
        const d = C.distance(u, v)
        if (d && d <= jump && cu + 1000 + d < (cost.get(v.id) ?? Infinity)) { cost.set(v.id, cu + 1000 + d); changed = true }
      }
    }
  }
  for (const b of worlds) {
    const p = g.path(a.id, b.id, jump)
    const got = p && p.slice(1).reduce((n, w, i) => n + 1000 + C.distance(p[i], w), 0)
    assert.equal(got ?? undefined, cost.get(b.id), b.name)
  }
})

test('names are unique, and the export survives JSON', () => {
  const s = sector('names'), data = JSON.parse(JSON.stringify(C.exportSector(s)))
  assert.equal(new Set(s.worlds.map(w => w.name)).size, s.worlds.length)
  assert.deepEqual(C.Sector.generate(data.config).worlds, data.worlds)
})

test('clustered stars: same seed same map, about the book density, nested by density and size, and lumpier than even', () => {
  const cfg = (density: C.Density, size: C.Size = '2x2') => C.newConfig('lumpy', density, size, 'clustered')
  assert.deepEqual(C.Sector.generate(cfg('standard')).worlds.map(w => w.uwp), C.Sector.generate(cfg('standard')).worlds.map(w => w.uwp))
  const ids = (c: C.SectorConfig) => new Set(C.Sector.generate(c).worlds.map(w => w.id))
  const thin = ids(cfg('sparse')), mid = ids(cfg('standard')), big = ids(cfg('standard', '4x4'))
  for (const id of thin) assert.ok(mid.has(id), `${id} is in the sparse map but not the standard one`)
  for (const id of mid) assert.ok(big.has(id), `${id} is in the 2x2 map but not the 4x4 one`)
  // Over many seeds: the same share of hexes as the book, but more spread from subsector to subsector.
  const share = (layout: C.Layout) => {
    const counts: number[] = []
    for (let i = 0; i < 30; i++) {
      const s = C.Sector.generate(C.newConfig(`seed ${i}`, 'standard', '4x4', layout))
      for (let k = 0; k < 16; k++) counts.push(s.worlds.filter(w => C.subsectorIndex(w, s.shape) === k).length)
    }
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length
    return { mean, sd: Math.sqrt(counts.reduce((a, b) => a + (b - mean) ** 2, 0) / counts.length) }
  }
  const even = share('even'), lumpy = share('clustered')
  assert.ok(Math.abs(lumpy.mean - even.mean) < 4, `${lumpy.mean} worlds a subsector against ${even.mean}`)
  assert.ok(lumpy.sd > even.sd * 2, `spread ${lumpy.sd} against ${even.sd}`)
  assert.equal(C.Sector.generate(C.newConfig('lumpy')).config.layout, undefined)
})

test('print: a report for one year, in black and white, with a gazetteer entry for every system', async () => {
  const H = await import('../src/history.ts')
  const { printHtml, PRINT_CSS } = await import('../src/print.ts')
  const b = new H.Board(C.Sector.generate(C.newConfig('first light')), { powers: 3, run: 1 })
  let s = H.begin(b)
  for (let i = 0; i < 30; i++) s = H.step(b, s)
  const now = H.sectorAt(b, s)
  const all = printHtml(b, s, now, { subsector: null }, PRINT_CSS), one = printHtml(b, s, now, { subsector: 2 }, PRINT_CSS)
  assert.equal((all.match(/class="entry"/g) ?? []).length, now.worlds.length)
  assert.equal((one.match(/class="entry"/g) ?? []).length, now.worlds.filter(w => C.subsectorIndex(w, now.shape) === 2).length)
  assert.ok(all.includes('The powers') && all.includes('Important events') && all.includes(`Year ${s.year}`))
  for (const p of H.living(s)) assert.ok(all.includes(p.name))
  // Only black, white and greys.
  for (const c of (all + PRINT_CSS).match(/#[0-9a-f]{3,6}\b/gi) ?? []) assert.ok(/^#(000|fff|333|555|666|999)$/i.test(c), c)
  // The book map prints too, without a history.
  assert.ok(printHtml(null, null, C.Sector.generate(C.newConfig('first light')), { subsector: 0 }, PRINT_CSS).includes('Gazetteer'))
})
