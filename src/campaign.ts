// Turns any moment of a simulated history into a campaign opening: who holds what, what is about to happen, where to start.
import * as C from './core.ts'
import { EDGES, INDEPENDENT, YEARS, bandsOf, draw, jumpOf, living, relation, relationKey, tradePartners, type Board, type EndState, type HState } from './history.ts'
import type { Sector, World, WorldId } from './core.ts'
import { ENDINGS, FORMS, type Ending } from './rules.ts'

export interface Note { title: string; text: string; world?: WorldId }
export interface Brief {
  year: number
  summary: string
  powers: { id: number; text: string }[]
  situation: Note[]
  flashpoints: Note[]
  starts: Note[]
  hooks: Note[]
}

const some = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

export function brief(b: Board, s: HState, now: Sector): Brief {
  const powers = living(s), name = (id: WorldId) => b.base.get(id)!.name
  const held = (id: WorldId) => { const o = s.worlds[id]?.owner ?? INDEPENDENT; return o >= 0 ? s.powers[o] : undefined }
  const d = new C.Dice(`${b.seed}|brief|${s.turn}`)
  const worlds = now.worlds, people = worlds.filter(w => w.population)
  const free = people.filter(w => !held(w.id)).length, dark = worlds.filter(w => !s.worlds[w.id]?.known.length).length
  const wars = s.wars.filter(w => w.ended === null)

  const about = powers.map(p => {
    const t = p.traits, bent = [t.war >= 1 && 'quick to fight', t.trade >= 1 && 'built on trade', t.explore >= 1 && 'always looking outward', t.unity >= 1 && 'close-knit', t.unity < 0 && 'always arguing with itself'].filter(Boolean)
    const long = wars.find(w => (w.a === p.id || w.b === p.id) && s.year - w.started >= 15)
    const role = p.role === 'interloper' ? `came in over the ${p.from} edge in ${p.founded} with a fleet nobody could match, and it talks to nobody. ` : p.role === 'precursor' ? `woke in the precursor ruins in ${p.founded}, and its ships are older than anyone's history. ` : ''
    if (role) return { id: p.id, text: `The ${p.name} ${role}It holds ${some(p.worlds, 'world')} from ${name(p.capital)}, at tech level ${p.tech}, with ${some(p.fleet, 'squadron')}.` }
    return { id: p.id, text: `The ${p.name} is ${FORMS[p.gov].what}${bent.length ? ', ' + bent.join(' and ') : ''}, with law level ${p.law} at home. ${p.from ? `It came in over the ${p.from} (${EDGES[p.from]}) edge, and its homeland lies beyond the map. ` : s.worlds[p.capital]?.native === p.short ? `It is the power of the ${p.short}, who were here first. ` : ''}It governs ${some(p.worlds, 'world')} from ${name(p.capital)}, flies Jump-${jumpOf(p)} ships at tech level ${p.tech}, earns ${p.income} RU a turn and keeps ${p.fleet ? some(p.fleet, 'squadron') : 'no squadrons'}${long ? '. Its people are tired of war' : ''}.` }
  })

  const situation: Note[] = []
  // The end game comes first: nothing else matters as much.
  for (const [kind, e] of Object.entries(s.ends ?? {}) as [Ending, EndState][]) {
    const x = e.power !== undefined && e.power >= 0 ? s.powers[e.power] : undefined, dark = Object.values(s.worlds).filter(h => h.dark !== undefined).length
    const novas = s.events.filter(v => v.title.endsWith('goes supernova')).length
    const text = kind === 'interloper' ? (x?.ended === null ? `The ${x.name} has been reaping the most populous worlds since ${e.year}. It will not leave until nine in ten of the people who lived here then are gone.` : `The ${x?.name ?? 'Reaping'} left in ${e.over ?? x?.ended}. Its borderlands are still there.`)
      : kind === 'darkness' ? `${some(dark, 'star')} ${dark === 1 ? 'has' : 'have'} gone out since ${e.year}${novas ? `, ${novas === 1 ? 'one' : novas} of them as ${novas === 1 ? 'a supernova' : 'supernovas'}` : ''}.${(e.doomed ?? []).length ? ` Failing now, and being evacuated: ${(e.doomed ?? []).map(x => `${name(x.id)} (dark by ${x.at})`).join(', ')}.` : ''} Nobody knows which is next.`
      : kind === 'filter' ? `Since ${e.year} every power knows what waits at tech level 15. ${s.powers.filter(p => s.events.some(v => v.title === `${p.name} passes the filter`)).length || 'No'} power${s.powers.filter(p => s.events.some(v => v.title === `${p.name} passes the filter`)).length === 1 ? ' has' : 's have'} gone through it so far.`
      : kind === 'night' ? ((e.over ?? 0) > s.year ? `Jump drives have been failing since ${e.year}. The comm lines are dark, and every world is on its own.` : `The Long Night lasted from ${e.year} to ${e.over}. Not everything came back.`)
      : kind === 'ascension' ? (x?.ended === null ? `The ${x.name} is leaving, world by world, drawing its people in toward ${name(x.capital)}.` : `The ${x?.name ?? 'old power'} ascended in ${e.over}. Its empty cities are there for the taking, and its monument stands on ${name(x!.capital)}.`)
      : x?.ended === null ? `The ${x.name} woke in the precursor ruins in ${e.year} and took back the worlds around them.` : `The precursors who woke in ${e.year} are gone again.`
    situation.push({ title: ENDINGS[kind].name, text, world: x?.capital })
  }
  for (const w of wars) {
    const last = s.events.findLast(e => e.battle && [w.a, w.b].includes(e.battle.attacker) && [w.a, w.b].includes(e.battle.defender))
    const lead = Math.abs(w.score) < 2 ? 'Neither side has the upper hand.' : `The ${s.powers[w.score > 0 ? w.a : w.b].name} has the upper hand.`
    situation.push({ title: `${w.name}, since ${w.started}`, text: `The ${s.powers[w.a].name} and the ${s.powers[w.b].name} are at war over ${w.cause}. ${lead}${last && last.year >= w.started ? ` Latest: ${last.title}, ${last.year}.` : ''}`, world: last?.worlds[0] })
  }
  for (let i = 0; i < powers.length; i++) for (let j = i + 1; j < powers.length; j++) {
    const p = powers[i], q = powers[j], r = relation(s, p.id, q.id)
    if (!r?.contact || wars.some(w => relationKey(w.a, w.b) === relationKey(p.id, q.id))) continue
    const pair = `${p.short} and ${q.short}`
    if (r.allied !== null) situation.push({ title: `${pair}: allies`, text: `The pact dates from ${r.allied}.` })
    else if (r.tension >= 4) situation.push({ title: `${pair}: close to war`, text: r.truce > s.year ? `Only the truce holds them back, and it runs out in ${r.truce}.` : `It would not take much${r.quarrel ? `, and ${name(r.quarrel)} may be enough` : ''}.`, world: r.quarrel ?? undefined })
    else if (r.truce > s.year) situation.push({ title: `${pair}: uneasy truce`, text: `It runs until ${r.truce}.` })
    else situation.push({ title: `${pair}: ${r.tension >= 2 ? 'wary neighbours' : 'at peace'}`, text: tradePartners(b, s, p).includes(q) ? 'Freighters cross between them every week, and both treasuries would miss them.' : 'Few ships cross between them.' })
  }
  const wild = people.filter(w => s.worlds[w.id].border !== undefined)
  if (wild.length) situation.push({ title: `The borderlands: ${some(wild.length, 'world')}`, world: wild[0].id, text: `${wild.slice(0, 6).map(w => w.name).join(', ')}${wild.length > 6 ? ' and others' : ''}. No power governs there, and none will say so in public.` })
  for (const x of bandsOf(s)) {
    const n = people.filter(w => s.worlds[w.id].band === x.id).length
    situation.push({ title: x.name, world: x.base, text: `A pirate band of strength ${x.strength}, running ${some(n, 'world')} from ${name(x.base)}.${x.raided && s.turn - x.raided.turn <= 2 ? ` The ${s.powers[x.raided.power].name} is its latest victim.` : ''}` })
  }
  if (powers.length > 1 && !situation.length) situation.push({ title: 'Nobody has met', text: 'Each power still believes it is alone out here.' })

  // Worlds where something could go wrong next week
  const heat = people.map(w => {
    const h = s.worlds[w.id], mine = held(w.id)
    const rivals = new Set(now.near(w, 3).map(n => held(n.id)).filter(p => p && p !== mine)), why: string[] = []
    let n = 0
    if (Object.values(s.relations).some(r => r.quarrel === w.id)) { n += 4; why.push('two powers claim it') }
    if (h.lastBattle !== undefined && s.year - h.lastBattle < 10) { n += 3; why.push(`${h.battles > 1 ? `fought over ${h.battles} times` : 'recently fought over'}`) }
    if (h.takenFrom !== undefined && h.taken !== undefined && s.year - h.taken < 25) { n += 2; why.push(`taken from the ${s.powers[h.takenFrom].name} in ${h.taken}`) }
    if (h.border !== undefined) { n += 2; why.push(h.band !== undefined ? `held by the ${s.bands[h.band].name}` : 'borderland') }
    if (h.unrest) { n += 2; why.push('close to revolt') }
    if (rivals.size) { n += rivals.size; if (rivals.size > 1) why.push(`${rivals.size} foreign powers within three parsecs`) }
    return { w, n: n + w.population / 4, why, mine }
  }).filter(x => x.why.length).sort((x, y) => y.n - x.n)
  const flashpoints = heat.slice(0, 6).map(({ w, why, mine }) => ({ title: w.name, text: `${mine ? `${mine.name}` : 'Non-aligned'}. ${why.join(', ').replace(/^./, c => c.toUpperCase())}.`, world: w.id }))

  // A good first port: a working starport, company nearby, trouble within reach but not on the doorstep
  const hot = heat.slice(0, 12).map(x => x.w)
  const ranked = people.filter(w => 'ABC'.includes(w.starport) && s.worlds[w.id].band === undefined && (s.worlds[w.id].quarantine ?? 0) <= s.year && w.population >= 4 && w.population <= 9).map(w => {
    const near = now.near(w, 2).filter(n => n.population), trouble = hot.filter(x => x !== w && C.distance(w, x) <= 4)
    const flags = new Set(now.near(w, 4).filter(n => n.population).map(n => held(n.id)?.id ?? INDEPENDENT))
    return { w, trouble, near, flags, n: Math.min(6, near.length) + Math.min(3, trouble.length) * 2 + flags.size * 2 + (w.starport === 'C' ? 0 : 1) + (w.zone ? -1 : 0) }
  }).sort((x, y) => y.n - x.n)
  const starts: Note[] = [], flagsUsed = new Set<number>()
  for (const x of ranked) {
    const flag = held(x.w.id)?.id ?? INDEPENDENT
    if (starts.length >= 3) break
    if (flagsUsed.has(flag) && ranked.some(y => !flagsUsed.has(held(y.w.id)?.id ?? INDEPENDENT))) continue
    flagsUsed.add(flag)
    starts.push({ title: x.w.name, world: x.w.id, text: `${flag >= 0 ? s.powers[flag].name : 'Non-aligned'}, Class ${x.w.starport} starport. ${some(x.near.length, 'settled world')} within Jump-2${x.trouble.length ? `, and ${x.trouble[0].name} is ${some(C.distance(x.w, x.trouble[0]), 'parsec')} away` : ''}.` })
  }

  const hooks: Note[] = []
  const natives = people.filter(w => w.natives && s.powers.every(p => p.short !== w.natives || p.ended !== null))
  for (const w of natives) {
    const h = s.worlds[w.id], flag = held(w.id)
    hooks.push({ title: `The ${w.natives} of ${w.name}`, world: w.id, text: !h.known.length ? `A whole people at tech level ${w.tech}, and no visitor has found them yet. The first crew to land decides how this goes.`
      : flag ? `The ${flag.name} speaks for them now. Some of them would like a word with somebody else.` : `They are free, at tech level ${w.tech}, and every power nearby has sent a friendly delegation. Each wants to know what the others offered.` })
  }
  const add = (pool: World[], make: (w: World) => Omit<Note, 'world'>) => { if (pool.length) { const w = d.pick(pool); hooks.push({ ...make(w), world: w.id }) } }
  const site = (kind: string) => worlds.filter(w => b.luck.get(w.id)!.site === kind && s.worlds[w.id]?.known.length)
  add(people.filter(w => s.worlds[w.id].takenFrom !== undefined && s.year - (s.worlds[w.id].taken ?? -99) < 20), w => ({ title: `The occupation of ${w.name}`, text: `The garrison answers to the ${held(w.id)?.name ?? 'last people to land one'}. The people still fly the old flag at night, and someone is paying for weapons.` }))
  add(people.filter(w => s.worlds[w.id].unrest > 0), w => ({ title: `${w.name} is about to blow`, text: 'The governor wants the ringleaders found. The ringleaders want a ship.' }))
  add(worlds.filter(w => s.worlds[w.id]?.monument), w => { const m = s.worlds[w.id].monument!; return { title: `The monument on ${w.name}`, text: `The ${m.name} left it when they ascended in ${m.year}. Nobody can read the inscription. Three universities, a cult and a mining company all want to be the first.` } })
  add(site('ruins'), w => ({ title: `The ruins on ${w.name}`, text: w.population ? 'The digs are closed to outsiders this season. No reason was given.' : 'Nobody lives there. Somebody has been landing there anyway.' }))
  add(worlds.filter(w => (s.worlds[w.id]?.quarantine ?? 0) > s.year), w => ({ title: `${w.name} is off limits`, text: `It is ${w.hazards[0]}. A client wants something brought out before then.` }))
  add(bandsOf(s).map(x => now.world(x.base)!), w => { const x = s.bands[s.worlds[w.id].band!]; return { title: `An offer from the ${x.name}`, text: `They need a crew with clean papers for one run out of ${w.name}. They pay in advance, which is the worrying part.` } })
  add(people.filter(w => s.worlds[w.id].border !== undefined && s.worlds[w.id].band === undefined), w => ({ title: `Nobody’s law on ${w.name}`, text: 'The people left behind will pay for medicine, spare parts or a way out. Both old garrisons left things they want back.' }))
  add(people.filter(w => w.pirate && s.worlds[w.id].band === undefined), w => ({ title: `Pirates at ${w.name}`, text: 'The insurers have stopped paying. The crew that finds out who sells the schedules can name its price.' }))
  add(site('lode').filter(w => !w.population), w => ({ title: `Claim race to ${w.name}`, text: 'The ore is real, the world is empty, and three companies have hired ships.' }))
  add(worlds.filter(w => !s.worlds[w.id]?.known.length && now.near(w, 4).some(n => n.population)), w => ({ title: `Off the charts at ${w.hex}`, text: 'No survey has ever been filed for this system. A collector offers good money for the first.' }))
  add(people.filter(w => s.worlds[w.id].freed !== undefined && s.year - s.worlds[w.id].freed! < 15), w => ({ title: `${w.name} on its own`, text: 'A government a few years old needs couriers, medicine and recognition, in that order.' }))
  add(people.filter(w => (s.worlds[w.id].shift ?? 0) > 0 && draw(b, w.id, s.worlds[w.id])), w => ({ title: `Boom town: ${w.name}`, text: 'Work for anyone who turns up, beds for nobody. The company town has a company police, and the newcomers have started to organise.' }))
  add(people.filter(w => (s.worlds[w.id].shift ?? 0) < 0 && !s.worlds[w.id].border), w => ({ title: `Half-empty ${w.name}`, text: 'Whole streets stand empty after the war and the moves away. Someone is buying up the deeds, quietly.' }))
  add(people.filter(w => s.worlds[w.id].battles > 0), w => ({ title: `Wrecks over ${w.name}`, text: `${some(s.worlds[w.id].battles, 'battle')} left a lot of hulls in orbit. Not all of them are empty.` }))
  for (const x of s.powers) if (x.ended !== null && s.year - x.ended < 30) { hooks.push({ title: `Heirs of the ${x.name}`, text: `It ended in ${x.ended}. An officer with its codes, and a fleet payroll nobody ever found, is looking for passage.`, world: x.capital }); break }

  const summary = `Year ${s.year}. ${some(people.length, 'settled world')} of ${worlds.length}, ${some(powers.length, 'power')}${free - wild.length ? `, ${free - wild.length} non-aligned` : ''}${wild.length ? `, ${wild.length} in the borderlands` : ''}${natives.length ? `, ${some(natives.length, 'native people', 'native peoples')}` : ''}${wars.length ? `, ${some(wars.length, 'war')} under way` : ', no open war'}${dark ? `. ${some(dark, 'world')} still uncharted` : ''}.`
  return { year: s.year, summary, powers: about, situation, flashpoints, starts, hooks }
}

/** The brief, the history behind it and the full world list, as plain text to keep or print. */
export function campaignText(b: Board, s: HState, now: Sector): string {
  const x = brief(b, s, now), out = [`CAMPAIGN START, YEAR ${s.year}`, `Seed "${b.stars.config.seed}", history ${b.config.run}, ${b.config.powers} founding powers${b.config.tweaks ? `, rule changes ${JSON.stringify(b.config.tweaks)}` : ''}`, '', x.summary]
  const part = (title: string, notes: Note[]) => { if (notes.length) out.push('', title.toUpperCase(), ...notes.map(n => `- ${n.title}${n.world && b.base.get(n.world) ? ` (${b.base.get(n.world)!.hex})` : ''}: ${n.text}`)) }
  out.push('', 'POWERS', ...x.powers.map(p => `- [${s.powers[p.id].code}] ${p.text}`))
  part('Where things stand', x.situation)
  part('Flashpoints', x.flashpoints)
  part('Good places to start', x.starts)
  part('Hooks', x.hooks)
  out.push('', 'HISTORY', ...s.events.filter(e => e.weight >= 3).map(e => `${String(e.year).padStart(4)}  ${e.title}. ${e.text}`))
  out.push('', C.sectorText(now).trimEnd())
  return out.join('\n') + '\n'
}

/** A good year to open a campaign: something has just happened, or is about to. */
export interface Moment {
  turn: number
  year: number
  /** What kind of opening: end, eve of the end, eve of war, upheaval, find, contact, peace, lawless, trouble or politics. */
  tag: string
  title: string
  text: string
  world?: WorldId
  /** The big news of the next 25 years, for the referee. */
  next: { year: number; title: string }[]
}

const HOOK: Record<string, string> = {
  end: 'The survivors start to count what is left.',
  upheaval: 'Old loyalties are not settled yet, and everybody is choosing a side.',
  find: 'Prospectors, scholars and claim-jumpers are already on their way.',
  contact: 'Nobody knows yet what the strangers want, or what they will pay for.',
  peace: 'The borders are new, and plenty of veterans need work.',
  lawless: 'Smugglers, deserters and would-be warlords are moving in.',
  trouble: 'Ports close, ships are turned away, and somebody has to carry the medicine.',
  politics: 'Envoys, spies and smugglers all have more work than usual, and every faction is hiring.',
}

/** Every opening worth suggesting in a history, read from its last state: at most 8, at least 10 years apart, no more than 2 of a kind. */
export function moments(last: HState, most = 8): Moment[] {
  const events = last.events, picks: (Omit<Moment, 'next'> & { score: number; skip?: number })[] = []
  const big = (turn: number, not?: number) => events.filter(e => e.turn === turn && e.weight >= 3 && e.id !== not).reduce((n, e) => n + e.weight, 0)
  // The eve of each war: one turn before it begins, so the players can see it coming.
  last.wars.forEach((w, i) => {
    const turn = Math.ceil(w.started / YEARS) - 1 // the turn before the one it begins in
    if (turn < 1) return
    const p = last.powers[w.a], q = last.powers[w.b], start = events.find(e => e.kind === 'war' && e.title === `${w.name} begins`)
    const long = (w.ended ?? last.year) - w.started
    picks.push({
      turn, year: turn * YEARS, tag: 'eve of war', title: `Eve of the ${w.name}`, world: start?.worlds[0] ?? q.capital, skip: start?.id,
      text: `The ${p.name} and the ${q.name} are five years from war over ${w.cause}. Start here and the players can see it coming, or try to stop it.${long >= 20 ? ` It will last ${long} years.` : ''}`,
      score: 5 + (i === 0 ? 1 : 0) + (long >= 20 ? 1 : 0),
    })
  })
  for (const e of events) {
    if (!e.turn) continue
    const t = e.title
    if (e.end) {
      // The end game, which outranks everything: its first year, the last quiet years before it, and how it ends.
      const first = e.kind !== 'fall' && t !== 'Dawn after the Long Night'
      picks.push({ turn: e.turn, year: e.turn * YEARS, tag: 'end', title: t, text: `${e.text} ${first ? 'Nothing on the map will be the same.' : t.endsWith('has ascended') ? 'Its empty cities are there for the taking.' : 'The survivors start to count what is left.'}`, world: e.worlds[0], skip: e.id, score: first ? 10 : 8 })
      if (first && e.turn > 2) picks.push({ turn: e.turn - 2, year: (e.turn - 2) * YEARS, tag: 'eve of the end', title: 'The last quiet years', text: `Ten years before: ${t}. The players have time to make plans that will not survive it.`, world: e.worlds[0], skip: e.id, score: 9 })
      continue
    }
    const [tag, score] =
      e.kind === 'disaster' && (t.endsWith('passes the filter') || t.endsWith('goes supernova')) ? ['end', 8]
      : e.kind === 'secession' ? ['upheaval', 5]
      : e.kind === 'fall' ? ['upheaval', 4]
      : e.kind === 'revolt' && t.startsWith('Succession crisis') ? ['politics', 4]
      : e.kind === 'revolt' && e.weight >= 2 ? ['upheaval', 2]
      : e.kind === 'war' && t.includes('government moves') ? ['upheaval', 3]
      : e.kind === 'contact' && t.startsWith('Natives') ? ['find', 4]
      : e.kind === 'discovery' ? ['find', t.startsWith('Ruins') ? 4 : 3]
      : e.kind === 'contact' && t.startsWith('First contact') ? ['contact', 4]
      : e.kind === 'treaty' ? ['peace', 3]
      : e.kind === 'disaster' && / (gather|take|falls to nobody|borderlands)/.test(t) ? ['lawless', 3]
      : e.kind === 'disaster' && (t.endsWith('plague') || t.endsWith(' crash')) ? ['trouble', 3]
      : e.kind === 'alliance' || (e.kind === 'diplomacy' && / (alliance ends|talks collapse)/.test(t)) ? ['politics', e.weight >= 3 ? 3 : 2]
      : ['', 0]
    if (!tag) continue
    picks.push({ turn: e.turn, year: e.turn * YEARS, tag, title: t, text: `${e.text} ${HOOK[tag]}`, world: e.worlds[0], skip: e.id, score: score + Math.min(2, big(e.turn, e.id) / 4) })
  }
  const chosen: typeof picks = [], kinds = new Map<string, number>()
  for (const x of picks.sort((a, z) => z.score - a.score || a.turn - z.turn)) {
    if (chosen.length >= most) break
    if ((kinds.get(x.tag) ?? 0) >= 2 || chosen.some(c => Math.abs(c.turn - x.turn) < 2)) continue
    chosen.push(x)
    kinds.set(x.tag, (kinds.get(x.tag) ?? 0) + 1)
  }
  return chosen.sort((a, z) => a.turn - z.turn).map(({ score: _, skip, ...x }) => ({
    ...x,
    next: events.filter(e => e.weight >= 3 && e.id !== skip && e.turn > x.turn && e.turn <= x.turn + 5).slice(0, 3).map(e => ({ year: e.year, title: e.title })),
  }))
}
