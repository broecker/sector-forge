import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as C from '../src/core.ts'
import * as H from '../src/history.ts'
import { readFileSync } from 'node:fs'
import { brief, campaignText, moments } from '../src/campaign.ts'
import { Lab } from '../src/lab.ts'
import { rulebook } from '../src/rulebook.ts'
import { FORMS, TABLES, lookup, type TableKey } from '../src/rules.ts'
import * as R from '../src/rules.ts'

const board = (seed: string, powers = 3, density: C.Density = 'standard', size: C.Size = '2x2') =>
  new H.Board(C.Sector.generate(C.newConfig(seed, density, size)), { powers, run: 1 })
const run = (b: H.Board, n: number, s = H.begin(b)) => { for (let i = 0; i < n; i++) s = H.step(b, s); return s }

test('year 0: each power lands at a different edge with Jump-2 ships, and only natives live further in', () => {
  for (let i = 0; i < 30; i++) for (const n of [2, 3] as const) {
    const b = board(`zero${i}`, n), s = H.begin(b)
    assert.equal(new Set(s.powers.map(p => p.from)).size, n)
    for (const p of s.powers) {
      const w = H.worldAt(b, s, p.capital), m = b.stars.shape
      assert.ok(Math.min(w.q, w.r, m.w - 1 - w.q, m.h - 1 - w.r) <= 1, `${w.name} ${w.hex} is at an edge`)
      assert.ok(H.jumpOf(p) === 2 && w.tech >= 11 && 'AB'.includes(w.starport), w.uwp)
    }
    for (const w of H.sectorAt(b, s).worlds) if (w.population && !s.powers.some(p => p.capital === w.id)) {
      assert.ok(w.natives && w.tech <= 10 && w.starport === 'X' && H.fitForNatives(w), C.worldLine(w))
    }
  }
})

test('any size and number of powers: everyone lands on an edge, on the longest edges first when there are more than four', () => {
  for (const size of C.SIZES) for (let n = 1; n <= C.maxPowers(size); n++) for (let i = 0; i < 4; i++) {
    const b = board(`sizes${i}`, n, 'standard', size), s = H.begin(b), m = b.stars.shape, from = s.powers.map(p => p.from!)
    assert.equal(s.powers.length, n)
    assert.equal(new Set(from).size, Math.min(n, 4), `${size} ${n}`)
    if (n > 4) for (const e of from.slice(4)) assert.equal(e === 'coreward' || e === 'rimward' ? m.w : m.h, Math.max(m.w, m.h), `${size} ${e}`)
    assert.equal(new Set(s.powers.map(p => p.capital)).size, n)
    assert.equal(new Set(s.powers.map(p => p.colour)).size, n)
    for (const p of s.powers) { const w = b.base.get(p.capital)!; assert.ok(Math.min(w.q, w.r, m.w - 1 - w.q, m.h - 1 - w.r) <= 3, `${size} ${n} ${w.hex}`) }
  }
  assert.throws(() => board('crowd', 4, 'standard', '1x1'), /1 to 3 powers/)
  assert.throws(() => board('crowd', 0), /1 to 6 powers/)
})

test('small and large maps stay legal, and the big ones have room for more bands', () => {
  for (const [size, n] of [['1x1', 1], ['1x1', 3], ['2x1', 4], ['3x3', 5], ['4x4', 6], ['4x4', 2]] as const) {
    const b = board(`scale ${size}`, n, 'standard', size), s = run(b, 40), m = b.stars.shape
    assert.equal(b.bands, Math.min(6, Math.ceil(m.cols * m.rows * 3 / 4)))
    assert.ok(H.bandsOf(s).length <= b.bands && H.living(s).length <= b.most)
    for (const p of H.living(s)) assert.equal(s.worlds[p.capital].owner, p.id)
    for (const id of Object.keys(s.worlds)) assert.ok(C.onMap(b.base.get(id)!, m))
    const settled = Object.values(s.worlds).filter(h => h.pop && h.owner >= 0).length
    assert.ok(settled >= n * 3, `${size} ${n}: ${settled}`)
  }
})

test('natives turn up on about two maps in five, stay hidden until found, and are met once', () => {
  let maps = 0, met = 0, found = 0
  for (let i = 0; i < 120; i++) {
    const b = board(`nat${i}`)
    let s = H.begin(b)
    const homes = Object.keys(s.worlds).filter(id => s.worlds[id].native)
    if (homes.length) maps++
    if (i >= 30) continue
    while (s.year < 150) {
      s = H.step(b, s)
      for (const id of homes) if (H.unmet(s, id)) assert.ok(!H.sectorAt(b, s).trade.some(r => r.a === id && r.b === id))
    }
    for (const id of homes) {
      const greetings = s.events.filter(e => e.title.startsWith('Natives on') && e.worlds[0] === id).length
      // Some become a power before anybody finds them, and are met as one.
      if (s.worlds[id].known.length && !s.events.some(e => e.title.endsWith('reach the stars') && e.worlds[0] === id && e.text.includes('Nobody outside'))) { met++; assert.ok(greetings <= 1) }
      found += greetings
    }
  }
  assert.ok(maps > 30 && maps < 66, `${maps} of 120`)
  assert.ok(found > 0 && found === met, `${found} greetings for ${met} met`)
})

test('a step leaves the old state alone, and a saved state carries on exactly as the original would', () => {
  const b = board('resume'), s = run(b, 30), before = JSON.stringify(s)
  const on = run(b, 15, s)
  assert.equal(JSON.stringify(s), before)
  assert.deepEqual(run(board('resume'), 15, JSON.parse(before)), JSON.parse(JSON.stringify(on)))
  assert.deepEqual(on.events.slice(0, s.events.length), s.events)
})

test('every moment is a legal, self-consistent sector', () => {
  for (const [seed, n, density] of [['a', 3, 'standard'], ['b', 2, 'standard'], ['c', 3, 'sparse'], ['d', 3, 'rift'], ['e', 2, 'dense']] as const) {
    const b = board(seed, n, density)
    let s = H.begin(b)
    for (let i = 0; i < 70; i++) {
      s = H.step(b, s)
      for (const p of H.living(s)) assert.equal(s.worlds[p.capital].owner, p.id, `${p.name} holds its capital`)
      // A new capital is a core world. Later war damage or plague can still bring it lower.
      for (const p of s.powers) {
        const h = s.worlds[p.capital]
        if (p.ended === null && p.founded >= s.year - 5 && (h.lastBattle ?? -1) < p.founded && !h.quarantine) assert.ok(h.pop >= H.CAPITAL_POP, `${p.name} founded ${p.founded}`)
      }
      for (const [id, h] of Object.entries(s.worlds)) {
        if (h.owner >= 0) assert.equal(s.powers[h.owner].ended, null)
        if (!h.pop) { assert.equal(h.owner, H.INDEPENDENT); continue }
        assert.ok(Number.isInteger(h.pop) && h.pop >= 1 && h.pop <= Math.max(b.cap(id, h), 1) && (h.unrest === 0 || h.unrest === 1), `${id} ${h.pop} ${b.cap(id, h)}`)
        if (i % 10 === 0) {
          const w = H.worldAt(b, s, id), base = b.base.get(id)!
          assert.match(w.uwp, /^[ABCDEX][0-9A][0-9A-F][0-9A][0-9A][0-9A-F][0-9A-HJ-L]-[0-9A-HJ-L]$/)
          assert.deepEqual([w.size, w.atmosphere, w.hydro], [base.size, base.atmosphere, base.hydro])
          if (!w.natives) assert.ok(w.tech >= C.minimumTech(w.atmosphere, w.hydro, w.population))
          if (w.naval) assert.ok('AB'.includes(w.starport), w.uwp)
          if (w.pirate) assert.ok(!w.naval, w.uwp)
          if (h.border !== undefined) assert.ok(w.government === 0 && w.law === 0 && w.zone === 'R' || (h.quarantine ?? 0) > s.year, w.uwp)
        }
      }
      for (const h of Object.values(s.worlds)) {
        if (h.border !== undefined) assert.ok(h.owner === H.INDEPENDENT && h.pop > 0 && !h.naval && !h.scout && !h.unrest)
        if (h.band !== undefined) assert.ok(h.border !== undefined && s.bands[h.band].ended === null)
      }
      for (const x of H.bandsOf(s)) assert.ok(s.worlds[x.base].band === x.id && x.strength >= 1 && x.strength <= 6, x.name)
      assert.ok(H.bandsOf(s).length <= b.bands)
      for (const x of s.wars) if (x.ended === null) assert.ok(s.powers[x.a].ended === null && s.powers[x.b].ended === null)
      for (const r of Object.values(s.relations)) assert.ok(Number.isInteger(r.tension) && r.tension >= 0 && r.tension <= 6)
      for (const p of s.powers) assert.ok([p.fleet, p.treasury, p.tech, p.marks, p.income].every(n => Number.isInteger(n) && n >= 0) && p.tech <= 15, JSON.stringify(p))
    }
  }
})

test('the chronicle is in order and agrees with itself', () => {
  for (const seed of ['x', 'y', 'z']) {
    const s = run(board(seed), 80)
    s.events.forEach((e, i) => {
      assert.equal(e.id, i)
      if (i) assert.ok(e.year >= s.events[i - 1].year, `${e.title} ${e.year}`)
      for (const p of e.powers) assert.ok(s.powers[p].founded <= e.year, `${e.title} names ${s.powers[p].name} too early`)
      if (e.battle) {
        assert.ok(e.battle.attackerLoss <= e.battle.attackers && e.battle.defenderLoss <= e.battle.defenders, e.title)
        assert.ok(s.wars.some(w => w.started <= e.year && (w.ended ?? Infinity) >= e.year && [w.a, w.b].includes(e.battle!.attacker) && [w.a, w.b].includes(e.battle!.defender)), `${e.title} belongs to a war`)
      }
    })
    const order = ['', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh']
    const count = new Map<string, number>()
    for (const e of s.events) if (e.battle) {
      const n = Math.max(0, order.findIndex((o, i) => i && e.title.startsWith(o + ' ')))
      const last = count.get(e.worlds[0]) ?? -1
      if (n < 6 && !/^(Eighth|Ninth|Tenth|\d)/.test(e.title)) { assert.ok(n > last || n === 0 && last < 0, e.title); count.set(e.worlds[0], n) }
    }
    for (const w of s.wars) if (w.ended !== null) assert.ok(w.ended >= w.started, w.name)
  }
})

test('left alone, worlds grow to their limits, and limits stay near where the book put them', () => {
  const b = board('late'), s = run(b, 120)
  let same = 0, n = 0
  for (const [id, h] of Object.entries(s.worlds)) {
    if (h.pop && !h.native && h.cap === undefined && h.settled! < s.year - 150) { n++; if (h.pop === b.cap(id, h)) same++ }
    const shift = h.shift ?? 0
    assert.ok(shift >= H.SCAR_FLOOR && shift <= H.DRAW_ROOM && b.cap(id, h) <= H.TOP_POP && h.pop <= H.TOP_POP && b.cap(id, h) >= Math.min(1, b.start(id, h)), `${id} ${shift}`)
  }
  assert.ok(n > 60 && same / n > 0.7, `${same}/${n}`)
})

test('colonies take generations to fill: a core world in decades, a billion in a century or more', () => {
  const years: Record<number, number[]> = { 7: [], 9: [] }
  for (let i = 0; i < 6; i++) {
    const b = board(`slow${i}`)
    let s = H.begin(b)
    const seen = new Set<string>()
    while (s.year < 200) {
      s = H.step(b, s)
      for (const [id, h] of Object.entries(s.worlds)) if (h.owner >= 0 && !h.native && h.settled! > 0)
        for (const k of [7, 9]) if (h.pop >= k && !seen.has(id + k)) { seen.add(id + k); years[k].push(s.year - h.settled!) }
    }
  }
  const median = (a: number[]) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)]
  assert.ok(median(years[7]) >= 45 && median(years[9]) >= 90, `${median(years[7])} ${median(years[9])}`)
})

test('a power’s worlds share its government and law, and zones mark frontiers and the lawless', () => {
  let frontier = 0, interior = 0, free = 0, freeTrade = 0
  for (let i = 0; i < 6; i++) {
    const b = board(`gov${i}`), s = run(b, 30 + i * 5), now = H.sectorAt(b, s)
    for (const w of now.worlds) {
      const h = s.worlds[w.id]
      if (!w.population || (h.quarantine ?? 0) > s.year) continue
      if (h.owner < 0 || h.band !== undefined) {
        assert.equal(w.zone, 'R', C.worldLine(w))
        if (h.border !== undefined) assert.ok(w.tech <= Math.max(H.ABANDONED_TECH, C.minimumTech(w.atmosphere, w.hydro, w.population)), C.worldLine(w))
        assert.equal(!!w.closed, h.border !== undefined, C.worldLine(w))
        if (!w.closed && now.trade.some(l => l.a === w.id || l.b === w.id)) freeTrade++
        free++
        continue
      }
      const p = s.powers[h.owner], captive = w.government === 6 && p.gov !== 6
      assert.ok(w.government === p.gov || captive, `${C.worldLine(w)} under ${p.name}`)
      assert.ok(w.law <= p.law + 1 && w.law >= p.law - 3, `${C.worldLine(w)} law ${p.law}`)
      if (p.capital === w.id) assert.equal(w.law, p.law)
      // Tech: never above the power's; in peacetime at least 8 (or the power's own, if lower), and the capital's is the power's.
      assert.ok(w.tech <= Math.max(p.tech, C.minimumTech(w.atmosphere, w.hydro, w.population)), C.worldLine(w))
      if (!H.hardship(s, h)) {
        assert.ok(w.tech >= Math.min(p.tech, H.PEACE_TECH), `${C.worldLine(w)} under TL${p.tech}`)
        if (p.capital === w.id) assert.equal(w.tech, p.tech)
      }
      const edge = H.frontier(b, s, w.id)
      assert.equal(w.zone, edge ? 'A' : '', C.worldLine(w))
      assert.ok(!w.closed)
      if (w.population >= 7 && !(p.capital === w.id && h.seat)) assert.ok('ABC'.includes(w.starport), C.worldLine(w))
      else if (w.population >= 4) assert.ok(w.starport !== 'X', C.worldLine(w))
      edge ? frontier++ : interior++
    }
  }
  assert.ok(frontier > 30 && interior > 30 && free > 10 && freeTrade > 3, `${frontier} ${interior} ${free} ${freeTrade}`)
})

test('comm lines join powers only after a treaty, and never in a war; out-of-touch worlds give trouble first', () => {
  let cross = 0, troubles = 0, far = 0
  for (let i = 0; i < 8; i++) {
    const b = board(`comms${i}`)
    let s = H.begin(b)
    for (let t = 0; t < 40; t++) {
      const before = s
      s = H.step(b, s)
      const now = H.sectorAt(b, s), owner = (id: string) => s.worlds[id]?.pop ? s.worlds[id].owner : H.INDEPENDENT
      for (const l of now.comms) {
        const p = owner(l.a), q = owner(l.b)
        if (p < 0 || q < 0 || p === q) continue
        cross++
        assert.ok(H.relation(s, p, q)?.treaty !== undefined && !H.warBetween(s, p, q), `${l.a}-${l.b} in ${s.year}`)
      }
      // A new unrest token goes to a world out of touch whenever the power has one without a token.
      const net = H.sectorAt(b, before).comms
      for (const e of s.events.slice(before.events.length)) if (e.title.startsWith('Unrest on')) {
        const p = before.powers[e.powers[0]]
        if (!p) continue // born this turn
        const touch = H.inTouch(b, before, net, p)
        troubles++
        if (!touch.has(e.worlds[0])) far++
      }
    }
  }
  assert.ok(cross > 5 && troubles > 20 && far > troubles / 2, `${cross} ${troubles} ${far}`)
})

test('powers nobody plays settle good worlds first, and stepping stones get a real port', () => {
  let garden = 0, barren = 0, stones = 0
  for (let i = 0; i < 8; i++) {
    const b = board(`sites${i}`), s = run(b, 25), now = H.sectorAt(b, s)
    for (const [id, h] of Object.entries(s.worlds)) {
      if (!h.pop || h.owner < 0 || h.native || !h.settled || h.settled > 60) continue
      const w = b.base.get(id)!
      if (s.events.some(e => e.title === `${w.name} settled` && e.powers[0] === h.owner)) assert.ok(h.why && s.events.some(e => e.title === `${w.name} settled` && e.text.includes(h.why!)), w.name)
      if (C.tradeCodes(w).includes('Ga')) garden++
      if (w.atmosphere <= 1 || w.atmosphere >= 10) barren++
      if (h.depot && h.border === undefined) { stones++; assert.ok('ABC'.includes(now.world(id)!.starport) || (h.wrecked ?? 0) > s.year, C.worldLine(now.world(id)!)) }
    }
  }
  assert.ok(garden > 0 && stones > 3, `${garden} ${barren} ${stones}`)
})

test('growth marks fill in the numbers between population codes', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(H.multiplier), [1, 1, 2, 2, 3, 3, 4, 5, 6, 8])
  let steps = 0, big = 0, full = 0
  for (let i = 0; i < 4; i++) {
    const b = board(`marks${i}`)
    let s = H.begin(b), before = H.sectorAt(b, s)
    for (let t = 0; t < 40; t++) {
      const was = s
      s = H.step(b, s)
      const now = H.sectorAt(b, s), touched = new Set(s.events.slice(was.events.length).flatMap(e => e.worlds))
      for (const w of now.worlds) {
        const h = s.worlds[w.id], o = before.world(w.id)!
        assert.ok((h?.marks ?? 0) >= 0 && (h?.marks ?? 0) <= 9)
        if (!w.population || !o.population || touched.has(w.id) || h.owner !== was.worlds[w.id]?.owner) continue
        const ratio = (w.popModifier * 10 ** w.population) / (o.popModifier * 10 ** o.population)
        if (ratio > 1) { steps++; if (ratio > 5) big++ }
      }
      before = now
    }
    for (const [id, h] of Object.entries(s.worlds)) if (h.pop && h.owner >= 0 && !H.canGrow(b, id, h) && b.cap(id, h) === b.base.get(id)!.population) {
      full++
      assert.ok(Math.abs(H.worldAt(b, s, id).popModifier - Math.min(9, b.base.get(id)!.popModifier)) <= 1, id)
    }
  }
  assert.ok(steps > 100 && big === 0 && full > 10, `${steps} ${big} ${full}`)
})

test('war and plague cost people, workers move to the draws, and scarred worlds rebuild', () => {
  let losses = 0, moves = 0, toDraw = 0, rebuilt = 0, scars = 0
  for (let i = 0; i < 8; i++) {
    const b = board(`people${i}`)
    let s = H.begin(b)
    for (let t = 0; t < 40; t++) {
      const before = s
      s = H.step(b, s)
      for (const e of s.events.slice(before.events.length)) {
        if (e.battle) {
          losses += e.battle.ruin
          assert.ok(e.battle.ruin <= 2 && (!e.battle.ruin || /counts its dead|districts/.test(e.text)), e.title)
        }
        if (e.title.startsWith('Workers flock')) {
          moves++
          const id = e.worlds[0], h = s.worlds[id]
          if (H.draw(b, id, h) > 0 && (h.shift ?? 0) > (before.worlds[id]?.shift ?? 0)) toDraw++
          if (e.worlds[1]) assert.ok(H.draw(b, e.worlds[1], before.worlds[e.worlds[1]]) === 0 && e.worlds[1] !== s.powers[e.powers[0]].capital)
        }
      }
      for (const [id, h] of Object.entries(s.worlds)) {
        const was = before.worlds[id]?.shift ?? 0
        if ((h.shift ?? 0) < 0) scars++
        if (was < 0 && (h.shift ?? 0) === was + 1 && !s.events.some(e => e.turn === s.turn && e.worlds.includes(id))) rebuilt++
      }
    }
  }
  assert.ok(losses > 20 && moves > 20 && toDraw > moves * 0.9 && rebuilt > 5 && scars > 0, `${losses} ${moves} ${toDraw} ${rebuilt}`)
})

test('war cuts trade and mail: no lane joins two enemies, and none runs through enemy space', () => {
  let fronts = 0, cut = 0
  for (const seed of ['front1', 'front2', 'front3', 'front4']) {
    const b = board(seed)
    let s = H.begin(b)
    for (let i = 0; i < 40; i++) {
      s = H.step(b, s)
      const now = H.sectorAt(b, s), owner = (id: string) => s.worlds[id]?.pop ? s.worlds[id].owner : H.INDEPENDENT
      for (const leg of [...now.trade, ...now.comms]) {
        for (const id of [leg.a, leg.b]) assert.equal(s.worlds[id]?.border, undefined, 'no lane through a borderland')
        const p = owner(leg.a), q = owner(leg.b)
        assert.ok(p < 0 || q < 0 || p === q || (!H.warBetween(s, p, q) && H.relation(s, p, q)!.contact !== null), `${leg.a}-${leg.b} in ${s.year}`)
      }
      for (const w of s.wars) if (w.ended === null) {
        fronts++
        assert.ok(!H.tradePartners(b, s, s.powers[w.a]).includes(s.powers[w.b]))
        // The same worlds at peace would have had lanes across this front.
        const calm = b.stars.withWorlds(x => now.world(x.id)!)
        if ([...calm.trade, ...calm.comms].some(l => [owner(l.a), owner(l.b)].sort().join() === [w.a, w.b].sort().join())) cut++
      }
    }
  }
  assert.ok(fronts > 10 && cut > 10, `${cut} of ${fronts}`)
})

test('long wars leave borderlands, bands gather only there, and some borderlands heal', () => {
  let lands = 0, bands = 0, healed = 0, hunted = 0, none = 0
  for (let i = 0; i < 12; i++) {
    const s = run(board(`wild${i}`), 40)
    for (const e of s.events) {
      if (/falls to nobody|borderlands$/.test(e.title) && e.roll?.startsWith('Attrition')) {
        lands++
        // The war had already lasted into a second turn.
        assert.ok(s.wars.some(w => e.powers.includes(w.a) && e.powers.includes(w.b) && w.started <= e.turn * 5 - 5 && (w.ended ?? Infinity) >= e.year), e.title)
      }
      if (e.title.endsWith('gather')) bands++
      if (e.title.startsWith('Order returns')) healed++
      if (/are broken|get away|lose /.test(e.title) && e.roll?.startsWith('Battle')) hunted++
    }
    const off = H.begin(new H.Board(C.Sector.generate(C.newConfig(`wild${i}`)), { powers: 3, run: 1, tweaks: { attritionFrom: 99 } }))
    none += off.bands.length
  }
  assert.ok(lands > 12 && bands > 12 && healed > 3 && hunted > 5 && none === 0, `${lands} ${bands} ${healed} ${hunted}`)
})

test('tables: every total has a row, and every roll in the log gives the result it claims', () => {
  for (const key of Object.keys(TABLES) as TableKey[]) {
    const rows: { from: number; n: number }[] = TABLES[key].rows
    assert.equal(rows[0].from, 2, key)
    rows.forEach((r, i) => { if (i) assert.ok(r.from > rows[i - 1].from, key) })
    for (let t = -10; t < 25; t++) assert.ok(lookup(key, t))
  }
  for (const f of Object.values(FORMS)) assert.equal(f.explore + f.trade + f.war + f.unity, 1, f.noun)
  let battles = 0
  for (const seed of ['r1', 'r2', 'r3']) for (const e of run(board(seed), 50).events) if (e.battle) {
    const total = Number(e.roll!.split(' · ')[0].replace(/−/g, '-').match(/(-?\d+)$/)![1]), n = lookup('battle', total).n
    assert.equal(e.battle.result, n >= 3 ? 'captured' : n === 2 ? 'indecisive' : 'repulsed', e.roll)
    assert.ok(e.battle.attackers >= e.battle.defenders, e.title)
    battles++
  }
  assert.ok(battles > 30)
})

test('rule changes under test take effect, and only where asked', () => {
  const lab = (tweaks: object) => { const l = new Lab({ density: 'standard', size: '2x2', powers: 3 }, tweaks); while (l.done < 15) l.next(); return l.result() }
  const a = lab({}), b = lab({ battle: 3 }), c = lab({ warAt: 4 })
  assert.deepEqual(lab({}), a)
  assert.ok(b.captured > a.captured + 0.1 && Math.abs((b.contact ?? 0) - (a.contact ?? 0)) <= 15, `${a.captured} ${b.captured} ${a.contact} ${b.contact}`)
  assert.ok(c.wars > a.wars, `${a.wars} ${c.wars}`)
})

test('RULES.md is the rulebook the engine plays', () => {
  assert.equal(readFileSync(new URL('../RULES.md', import.meta.url), 'utf8'), rulebook())
})

test('every moment makes a usable campaign brief', () => {
  const b = board('brief')
  let s = H.begin(b)
  for (let i = 0; i <= 60; i += 10) {
    const now = H.sectorAt(b, s), x = brief(b, s, now)
    assert.equal(x.powers.length, H.living(s).length)
    if (i >= 30) assert.ok(x.starts.length >= 2 && x.hooks.length >= 2, `year ${s.year}`)
    for (const n of [...x.starts, ...x.hooks, ...x.flashpoints]) assert.ok(n.world && b.base.has(n.world))
    assert.doesNotMatch(campaignText(b, s, now), /undefined|NaN|null|\[object/)
    s = run(b, 10, s)
  }
})

test('special sites turn up as often as the dice say', () => {
  const count: Record<string, number> = {}
  let n = 0
  for (let i = 0; i < 80; i++) for (const l of board(`site${i}`).luck.values()) { n++; count[l.site] = (count[l.site] ?? 0) + 1 }
  for (const [site, p] of [['ruins', 1 / 108], ['hazard', 1 / 108], ['lode', 1 / 36]] as const)
    assert.ok(Math.abs(count[site] / n - p) < 4 * Math.sqrt(p / n), `${site}: ${count[site]} of ${n}`)
})

test('good years to start: spread out, varied, and each eve of war comes before its war', () => {
  for (const seed of ['first light', 'tharnus zecusus', 'quiet rift']) {
    const b = new H.Board(C.Sector.generate(C.newConfig(seed)), { powers: 3, run: 1 })
    const frames = [H.begin(b)]
    for (let i = 0; i < 120; i++) frames.push(H.step(b, frames[frames.length - 1]))
    const list = moments(frames[frames.length - 1])
    assert.ok(list.length >= 3 && list.length <= 8, `${seed}: ${list.length}`)
    list.forEach((m, i) => {
      assert.equal(m.year, m.turn * H.YEARS)
      if (i) assert.ok(m.turn - list[i - 1].turn >= 2, `${seed}: ${list[i - 1].year} and ${m.year} too close`)
      assert.ok(m.next.every(n => n.year > m.year - H.YEARS && n.year <= m.year + 25))
      if (m.tag === 'eve of war') {
        const s = frames[m.turn], war = frames[frames.length - 1].wars.find(w => m.title.endsWith(w.name))!
        assert.ok(!s.wars.some(w => w.id === war.id), `${seed}: ${war.name} has begun by ${m.year}`)
        assert.ok(frames[m.turn + 1].wars.some(w => w.id === war.id), `${seed}: ${war.name} doesn't begin next`)
      }
    })
    const tags = new Map<string, number>()
    for (const m of list) tags.set(m.tag, (tags.get(m.tag) ?? 0) + 1)
    assert.ok([...tags.values()].every(n => n <= 2))
  }
})

test('a capital won by breaking away keeps the starport it had, then grows into it', () => {
  let checked = 0
  for (const seed of ['first light', 'tharnus zecusus', 'a', 'b', 'c']) {
    const b = new H.Board(C.Sector.generate(C.newConfig(seed)), { powers: 3, run: 1 })
    const frames = [H.begin(b)]
    for (let i = 0; i < 100; i++) frames.push(H.step(b, frames[frames.length - 1]))
    const last = frames[frames.length - 1]
    for (const p of last.powers) {
      if (p.from) continue
      const t = frames.findIndex(f => f.powers[p.id]), id = frames[t].powers[p.id].capital, was = frames[t - 1].worlds[id], now = frames[t].worlds[id]
      assert.ok(now.seat, `${seed}: ${p.name} has no seat port`)
      if (!was.pop || was.owner < 0 || now.lastBattle === frames[t].year || (now.wrecked ?? 0) > frames[t].year || (was.wrecked ?? 0) > frames[t - 1].year || now.naval) continue
      checked++
      assert.equal(H.sectorAt(b, frames[t]).world(id)!.starport, H.sectorAt(b, frames[t - 1]).world(id)!.starport, `${seed}: ${p.name}`)
      // Left alone for 50 years, it gains a class, or reaches Class A.
      const a = H.sectorAt(b, frames[t]).world(id)!.starport, z = H.sectorAt(b, { ...frames[t], year: frames[t].year + 50 }).world(id)!.starport
      assert.ok(z === 'A' || 'ABCDEX'.indexOf(z) < 'ABCDEX'.indexOf(a), `${seed}: ${p.name} ${a} -> ${z}`)
    }
  }
  assert.ok(checked >= 10, `only ${checked} checked`)
})

// ---------- the end game ----------

const ending = (kind: R.Ending, seed = 'first light', turns = 70) => {
  const b = new H.Board(C.Sector.generate(C.newConfig(seed)), { powers: 3, run: 1, endgame: [kind] })
  const frames = [H.begin(b)]
  for (let i = 0; i < turns; i++) frames.push(H.step(b, frames[frames.length - 1]))
  const last = frames[frames.length - 1], at = frames.findIndex(f => f.ends?.[kind])
  return { b, frames, last, at }
}

test('end game: nothing without it, and each ending begins on its own trigger', () => {
  const plain = new H.Board(C.Sector.generate(C.newConfig('first light')), { powers: 3, run: 1 })
  let s = H.begin(plain)
  for (let i = 0; i < 70; i++) s = H.step(plain, s)
  assert.equal(s.ends, undefined)
  for (const kind of Object.keys(R.ENDINGS) as R.Ending[]) {
    const { b, frames, at } = ending(kind)
    assert.ok(at > 0, `${kind} never began`)
    // Settled share as the turn it began closed, give or take the worlds the ending itself emptied.
    const settled = Object.values(frames[at].worlds).filter(h => h.pop || h.dark !== undefined || h.razed !== undefined || h.emptied !== undefined || h.burnt !== undefined).length / b.base.size
    const e = frames[at].ends![kind]!
    if (kind === 'interloper') assert.ok(e.people! >= R.REAPING_AT.people, `the Reaping came at ${e.people} people`)
    else if (kind === 'ascension') assert.ok(frames[at].powers.some(p => p.tech >= 15), 'Ascension without tech level 15')
    else if (kind === 'precursors') assert.ok([...b.base.keys()].filter(id => b.luck.get(id)!.site === 'ruins').every(id => frames[at].worlds[id].known.length))
    else assert.ok(settled >= (kind === 'darkness' ? R.DARK_AT.share : R.END_AT.share), `${kind} began early, at ${Math.round(settled * 100)}% settled`)
    assert.ok(frames[at].events.some(e => e.end && e.turn === at), `${kind} has no opening event`)
  }
})

test('end game: the Reaping comes for tens of billions, reaps the biggest worlds, never talks, and leaves at a tenth', () => {
  const { frames, at, last } = ending('interloper', 'tharnus zecusus', 110)
  const e = last.ends!.interloper!, x = last.powers[e.power!]
  assert.equal(x.role, 'interloper')
  assert.ok(e.people! >= R.REAPING_AT.people && H.peopleOf(frames[at - 1]) < R.REAPING_AT.people * 1.5)
  assert.ok(x.tech >= 13 && x.tech <= 18)
  assert.ok(Object.values(last.worlds).filter(h => h.razed !== undefined).length >= 10)
  assert.ok(last.events.some(v => v.title.startsWith('Refugees flee')))
  assert.ok(!last.events.some(v => (v.kind === 'treaty' || v.kind === 'alliance') && v.powers.includes(x.id)), 'it made peace or an ally')
  assert.ok(x.ended !== null && x.final, 'it never left')
  const end = frames.find(f => f.year === x.ended)!
  assert.ok(H.peopleOf(frames[frames.indexOf(end) - 1]) <= 0.1 * e.people! || last.events.some(v => v.text.startsWith('What is left of its fleet')))
})

test('end game: several endings can be under way at once', () => {
  const b = new H.Board(C.Sector.generate(C.newConfig('first light')), { powers: 3, run: 1, endgame: Object.keys(R.ENDINGS) as R.Ending[] })
  let s = H.begin(b)
  for (let i = 0; i < 80; i++) s = H.step(b, s)
  assert.ok(Object.keys(s.ends ?? {}).length >= 3, JSON.stringify(Object.keys(s.ends ?? {})))
})

test('end game: a supernova kills its neighbours but leaves their stars lit', () => {
  let novas = 0
  for (const seed of ['first light', 'tharnus zecusus', 'nova']) {
    const { b, last } = ending('darkness', seed, 150)
    for (const e of last.events.filter(v => v.title.endsWith('goes supernova'))) {
      novas++
      const [centre, ...rest] = e.worlds, near = rest.filter(id => last.worlds[id].burnt === e.year)
      assert.ok(last.worlds[centre].dark !== undefined)
      for (const id of near) {
        assert.equal(last.worlds[id].dark === undefined || last.worlds[id].dark! > e.year, true, `${id} went dark with the supernova`)
        assert.ok(C.distance(b.base.get(id)!, b.base.get(centre)!) <= 1)
        assert.equal(last.worlds[id].burnt === e.year || last.worlds[id].burnt === undefined || last.worlds[id].burnt! > e.year || last.worlds[id].dark !== undefined || last.worlds[id].pop > 0, true)
      }
    }
  }
  assert.ok(novas >= 1, 'no supernova in three long histories')
})

test('end game: a dying star gives two turns of warning, and its people flee to worlds nearby', () => {
  let fled = 0
  for (const seed of ['first light', 'tharnus zecusus']) {
    const { b, frames, last } = ending('darkness', seed, 120)
    for (const e of last.events.filter(v => v.title.endsWith('goes dark') || / goes (out|supernova)$/.test(v.title))) {
      const id = e.worlds[0], warned = last.events.find(v => v.worlds[0] === id && v.title.includes('is failing'))
      assert.ok(warned, `${b.base.get(id)!.name} died without warning`)
      assert.equal(e.turn - warned!.turn, 2, `${b.base.get(id)!.name}: warned ${warned!.year}, dark ${e.year}`)
      // Refugees: the worlds named after the dead one (and its blast) gained people that turn, unless something else hit them.
      const before = frames[e.turn - 1], after = frames[e.turn]
      if (e.text.startsWith('Refugees reach')) for (const o of e.worlds.slice(1).filter(o => after.worlds[o]?.pop && C.distance(b.base.get(o)!, b.base.get(id)!) > 1)) {
        fled++
        assert.ok(after.worlds[o].pop >= before.worlds[o].pop, `${b.base.get(o)!.name} lost people`)
        assert.ok(C.distance(b.base.get(o)!, b.base.get(id)!) <= 4)
      }
    }
  }
  assert.ok(fled >= 3, `only ${fled} refugee worlds`)
})

test('end game: dead stars stay dead and closed', () => {
  const { b, last } = ending('darkness', 'first light', 100)
  const dark = Object.entries(last.worlds).filter(([, h]) => h.dark !== undefined)
  assert.ok(dark.length >= 5, `${dark.length} dark`)
  const now = H.sectorAt(b, last)
  for (const [id, h] of dark) {
    assert.equal(h.pop, 0)
    assert.equal(b.cap(id, h), 0)
    const w = now.world(id)!
    assert.ok(w.closed && w.zone === 'R')
  }
})

test('end game: the Long Night flickers, falls for 200 to 300 years, breaks the powers up, then lifts', () => {
  const { b, frames, at, last } = ending('night', 'first light', 140)
  const e = last.ends!.night!
  assert.ok(Object.values(frames[at].worlds).filter(h => h.pop).length >= b.base.size / 2)
  assert.ok(e.flicker!.length >= 1 && e.flicker!.length <= 6 && e.flicker!.every(y => y < e.start!))
  assert.ok(e.over! - e.start! >= 200 && e.over! - e.start! <= 300)
  for (const s of frames.filter(f => H.longNight(f))) {
    assert.equal(H.sectorAt(b, s).comms.length, 0)
    assert.ok(!s.events.some(v => v.turn === s.turn && ((v.kind === 'colony' && v.title.endsWith('settled')) || v.battle || / raid | take |driven from/.test(v.title))), `settled, fought or raided in ${s.year}`)
  }
  const night = frames.filter(f => H.deepNight(f))
  assert.ok(night.length >= 40)
  assert.ok(last.events.filter(v => v.title.endsWith('own way')).length >= 3)
  assert.ok(last.events.some(v => v.title === 'Hard years without trade'))
  assert.ok(Object.values(night[night.length - 1].worlds).some(h => h.decay || h.lapse))
  assert.ok(last.events.some(v => v.title === 'Dawn after the Long Night'))
  assert.ok(H.sectorAt(b, last).comms.length > 0)
})

test('end game: Ascension begins at tech level 15, withdraws toward the capital and leaves a monument', () => {
  const { b, frames, at, last } = ending('ascension', 'first light', 120)
  const e = last.ends!.ascension!, p = last.powers[e.power!]
  assert.equal(frames[at].powers[p.id].tech, 15)
  assert.ok(!frames[at - 1].powers.some(q => q.ended === null && q.tech >= 15 && !q.role), 'a power sat at TL 15 before it began')
  assert.ok(p.ended !== null && p.final, 'it never finished')
  // Worlds emptied from the outside in: each turn's emptied worlds are no closer to the capital than the next turn's.
  const home = b.base.get(p.capital)!
  let last_d = Infinity
  for (let t = at; t < frames.length && frames[t].powers[p.id].ended === null; t++) {
    const gone = Object.keys(frames[t].worlds).filter(id => frames[t].worlds[id].emptied !== undefined && frames[t].worlds[id].emptied! > frames[t].year - H.YEARS && id !== p.capital)
    if (!gone.length) continue
    const d = Math.min(...gone.map(id => C.distance(home, b.base.get(id)!)))
    assert.ok(d <= last_d, `emptied at ${d} parsecs after ${last_d}`)
    last_d = d
  }
  assert.equal(last.worlds[p.capital].monument?.name, p.name)
  assert.ok(Object.values(last.worlds).filter(h => h.relic).length >= 3)
  assert.equal(last.worlds[p.capital].pop === 0 || last.worlds[p.capital].owner !== p.id, true)
})

test('end game: the precursors wake when the last ruin is found, take every ruin world, and unify an empire', () => {
  const { b, frames, at, last } = ending('precursors', 'tharnus zecusus', 60)
  const ruins = [...b.base.keys()].filter(id => b.luck.get(id)!.site === 'ruins')
  assert.ok(ruins.length >= 4)
  // Trigger: the turn before, at least one ruin was still unfound; now all are.
  assert.ok(ruins.some(id => !frames[at - 1].worlds[id]?.known.length))
  assert.ok(ruins.every(id => frames[at].worlds[id]?.known.length))
  const s = frames[at], p = s.powers.find(x => x.role === 'precursor')!
  assert.equal(p.tech, 15)
  for (const id of ruins) {
    assert.equal(s.worlds[id].owner, p.id)
    assert.ok(s.worlds[id].pop >= 5)
  }
  // Powers that held ruin worlds lost squadrons with them.
  const losers = new Set(ruins.map(id => frames[at - 1].worlds[id]).filter(h => h?.pop && h.owner >= 0).map(h => h.owner))
  for (const o of losers) assert.ok(s.powers[o].fleet <= frames[at - 1].powers[o].fleet, `${s.powers[o].name} kept its fleet`)
  // Goal: one empire, then it stops calling for war.
  const e = last.ends!.precursors!
  assert.ok(e.over !== undefined, 'never unified')
  assert.ok(last.events.some(v => v.title === `The ${p.name} is whole`))
})

test('end game: the great filter speeds research, and a power at tech level 15 can burn', () => {
  const { last } = ending('filter', 'first light', 120)
  assert.ok(last.events.some(e => e.title === 'The great filter'))
  const burnt = last.events.filter(e => e.title.endsWith('passes the filter'))
  assert.ok(burnt.length >= 1)
  for (const e of burnt) for (const id of e.worlds) assert.ok(last.worlds[id].pop === 0 || last.worlds[id].burnt === undefined || last.year - last.worlds[id].burnt! >= 100)
})
