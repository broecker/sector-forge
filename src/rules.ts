// SPDX-License-Identifier: CC-BY-SA-4.0
// Sector Forge rules, copyright 2026 Markus Broecker. See LICENSES/CC-BY-SA-4.0.txt.
//
// The rules of the history as dice tables. The engine, the rulebook and the page all read them from here.
// House rules. The worlds themselves come from the Cepheus Engine SRD (see tables.ts).

export type Trait = 'explore' | 'trade' | 'war' | 'unity'
export type Action = 'survey' | 'settle' | 'research' | 'build' | 'talk' | 'pacify' | 'attack'

export interface Row { from: number; text: string; /** The number the engine uses. */ n: number }
export interface Table { name: string; when: string; dms: string[]; rows: Row[] }

/** Every table is rolled on 2D6. A row counts from its number up to the next row. */
export const TABLES = {
  survey: {
    name: 'Survey', when: 'Action, free. Chart worlds within Jump +2 parsecs of your own, nearest first.',
    dms: ['Explore DM', '+1 if you have a scout base'],
    rows: [{ from: 2, n: 1, text: 'Chart 1 world' }, { from: 6, n: 2, text: 'Chart 2' }, { from: 9, n: 3, text: 'Chart 3' }, { from: 12, n: 4, text: 'Chart 4' }],
  },
  settle: {
    name: 'Settle', when: 'Action, 2 RU. Pick a charted, empty world within Jump range of a colony, a core world or your capital.',
    dms: ['Explore DM', '+1 for atmosphere 5, 6 or 8', '-1 for atmosphere 0-3 or 10+', '-1 if a power you know has a world within 2 parsecs'],
    rows: [{ from: 2, n: 0, text: 'The expedition fails' }, { from: 5, n: 1, text: 'An outpost' }, { from: 11, n: 2, text: 'A colony at once, if the world can support one' }],
  },
  research: {
    name: 'Research', when: 'Action, 3 RU. Marks add up from turn to turn; enough of them raise your tech level by 1 (15 at most).',
    dms: ['+1 if you know another power, +1 more if one you know is ahead of you', '+1 at war', '+1 if you hold a rich strike or an industrial core world', '+1 if you hold ruins', '+1 with 4 or more core worlds'],
    rows: [{ from: 2, n: 0, text: 'Nothing' }, { from: 7, n: 1, text: '1 mark' }, { from: 10, n: 2, text: '2 marks' }, { from: 13, n: 3, text: '3 marks' }],
  },
  talk: {
    name: 'Talk', when: 'Action, free. Pick a power you know and are not at war with.',
    dms: ['Trade DM', '-1 if you took a world from them in the last 25 years'],
    rows: [{ from: 2, n: 1, text: 'Tension +1' }, { from: 4, n: 0, text: 'No change' }, { from: 8, n: -1, text: 'Tension -1' }, { from: 11, n: -2, text: 'Tension -2' }],
  },
  annex: {
    name: 'Annex', when: 'Talk action on a free or native world within Jump range. Use your Trade DM to win it over, or your War DM (at least 2 squadrons) to take it.',
    dms: ['Trade DM or War DM', '-1 for natives', '-1 for natives of TL6 or more if you use force'],
    rows: [{ from: 2, n: 0, text: 'They refuse' }, { from: 9, n: 1, text: 'The world is yours. If you used force, it gets an unrest token' }],
  },
  pacify: {
    name: 'Pacify', when: 'Action, free.',
    dms: ['Unity DM'],
    rows: [{ from: 2, n: 0, text: 'Nothing' }, { from: 6, n: 1, text: 'Remove 1 unrest token' }, { from: 9, n: 2, text: 'Remove 2' }, { from: 12, n: 3, text: 'Remove 3' }],
  },
  battle: {
    name: 'Battle', when: 'Attack action. Pick an enemy world within Jump range of one of yours. Both sides commit squadrons, then the attacker rolls.',
    dms: ['Odds DM (see below)', '+1 or -1 per tech level of difference, 2 at most', 'Attacker’s War DM, minus the defender’s', '-1 against a core world', '-2 against a naval base', '-2 against a capital'],
    rows: [
      { from: 2, n: 0, text: 'Routed. Attacker loses half (round up)' }, { from: 5, n: 1, text: 'Repulsed. Attacker loses a third (round up)' },
      { from: 7, n: 2, text: 'Indecisive. Each side loses 1' }, { from: 9, n: 3, text: 'Captured. Each side loses 1' },
      { from: 11, n: 4, text: 'Captured. Defender loses half (round up)' }, { from: 14, n: 5, text: 'Overrun. Defender loses all it committed, and 2 outposts within 2 parsecs fall as well' },
    ],
  },
  growth: {
    name: 'Growth', when: 'Once a turn for each world you hold that can still grow. Ten growth marks make one step.',
    dms: ['+1 for standard air (atmosphere 5, 6 or 8) with water', '-1 for a poor world (atmosphere 2-5, water 0-3)', '-2 for vacuum, trace or hostile air (atmosphere 0, 1 or 10+)', '-2 for a core world'],
    rows: [
      { from: 2, n: 0, text: 'No growth' }, { from: 5, n: 1, text: '1 growth mark' }, { from: 7, n: 2, text: '2 marks' },
      { from: 9, n: 3, text: '3 marks' }, { from: 11, n: 4, text: '4 marks' },
    ],
  },
  ruin: {
    name: 'War damage', when: 'After every battle, for the world fought over.',
    dms: ['+2 if it was captured', '+1 if it saw battle in the last 10 years', '-1 for a naval base'],
    rows: [
      { from: 2, n: 0, text: 'The cities are spared' }, { from: 7, n: 1, text: 'Population -1' },
      { from: 10, n: 2, text: 'Population -1, and its limit -1: whole districts are gone' }, { from: 12, n: 3, text: 'Population -2, and its limit -1' },
    ],
  },
  migration: {
    name: 'Migration', when: 'Once a turn for each power with 4 or more worlds and a draw that can still grow (see Population).',
    dms: ['Trade DM', '-1 if at war'],
    rows: [
      { from: 2, n: 0, text: 'People stay where they are' },
      { from: 7, n: 1, text: 'Workers move. The best draw gets limit +1, and a colony grows one step at once. The biggest world without a draw loses 1 population and 1 limit' },
      { from: 11, n: 2, text: 'A rush. As above, for the two best draws' },
    ],
  },
  relations: {
    name: 'Relations', when: 'Once a turn for each pair of powers that know each other and are not at war. Tension runs from 0 to 6, and at 6 they go to war.',
    dms: ['Both War DMs', '-3 if no worlds are within 2 parsecs of each other', '+1 if 5 or more are, +2 if 10 or more', '-1 if either has a Trade DM of +1 or better', '-2 for a pact', '-3 for a common enemy'],
    rows: [{ from: 2, n: -1, text: 'Tension -1. At 0 already: a pact' }, { from: 5, n: 0, text: 'No change' }, { from: 9, n: 1, text: 'Tension +1' }, { from: 12, n: 2, text: 'Tension +2, and a quarrel over a border world' }],
  },
  peace: {
    name: 'Peace', when: 'Once a turn for each war, after all actions.',
    dms: ['+1 for each turn the war has lasted', '+1 if one side is 4 or more points ahead', '+2 if a side has no squadrons left', 'Minus both War DMs, if together above 0'],
    rows: [{ from: 2, n: 0, text: 'The war goes on' }, { from: 10, n: 1, text: 'Peace. A side ahead by 3 or more also gets 1D3 border worlds. If neither is ahead by 2, the world they fought over most becomes borderland. Tension 2, truce for 1D6+2 turns' }],
  },
  attrition: {
    name: 'Attrition', when: 'Once a turn for each war that goes on past its first turn, right after the Peace roll.',
    dms: ['+1 for each turn past the second', '+1 if there were 3 or more battles this turn'],
    rows: [{ from: 2, n: 0, text: 'The front holds' }, { from: 6, n: 1, text: '1 front world becomes borderland' }, { from: 9, n: 2, text: '2 front worlds do' }, { from: 11, n: 3, text: '3 front worlds do' }],
  },
  band: {
    name: 'Band', when: 'Once a turn for each pirate band.',
    dms: ['+1 at strength 3 or more, +2 at 5 or more', '-1 if there is a naval base within 2 parsecs of its base'],
    rows: [
      { from: 2, n: 0, text: 'They fall out. Strength -1, and at 0 the band is gone' }, { from: 5, n: 1, text: 'They lie low' }, { from: 7, n: 2, text: 'Raid. The richest world within 3 parsecs loses its owner 1D3 RU' },
      { from: 9, n: 3, text: 'Raid, and strength +1 (6 at most)' }, { from: 11, n: 4, text: 'They take a world within 2 parsecs and gain strength +1: a borderland first, otherwise an outpost or colony without a naval base' },
    ],
  },
  unrest: {
    name: 'Unrest', when: 'Once a turn for each power.',
    dms: ['Minus Unity DM', '+1 for every 3 unrest tokens', '+1 above 25 worlds, +2 above 45', '+1 if at war for 3 turns or more', '+3 in the turn the capital falls', '+1 if most of your colonies and core worlds are out of touch'],
    rows: [
      { from: 2, n: 0, text: 'Calm. Remove 1 unrest token' }, { from: 7, n: 1, text: 'Grumbling. No effect' }, { from: 9, n: 2, text: 'Trouble. The world farthest from the capital gets a token, out of touch first' },
      { from: 12, n: 3, text: 'A world with a token breaks away, out of touch first. Without one, as Trouble' }, { from: 14, n: 4, text: 'Secession. The region around a token (4 or more worlds within 3 parsecs) becomes a new power. If no region is big enough, one world breaks away' },
    ],
  },
  event: {
    name: 'Events', when: 'Once a turn for the whole map, from turn 6.',
    dms: [],
    rows: [
      { from: 2, n: 2, text: 'Plague. A colony or core world and 1D3 neighbours close for 2 turns, and each colony or core world among them loses 1 population' }, { from: 3, n: 3, text: 'Crash. A power loses its treasury and gets an unrest token' },
      { from: 4, n: 4, text: 'Succession crisis. A power gets 2 unrest tokens' }, { from: 5, n: 5, text: 'Pirates. A band forms in the borderlands. If there are none, a pirate base on a world with a Class C to E starport' },
      { from: 6, n: 6, text: 'Nothing' }, { from: 9, n: 9, text: 'Free settlers. A new non-aligned outpost' }, { from: 10, n: 10, text: 'Boom. A power gains 1D6 RU' },
      { from: 11, n: 11, text: 'Breakthrough. A power gains 2 research marks' }, { from: 12, n: 12, text: 'Border incident. Two powers get tension +2' },
    ],
  },
} satisfies Record<string, Table>
export type TableKey = keyof typeof TABLES

export const ODDS: { atLeast: number; dm: number; text: string }[] = [
  { atLeast: 3, dm: 4, text: '3 to 1 or better, or no defenders' }, { atLeast: 2, dm: 2, text: '2 to 1' }, { atLeast: 1.5, dm: 1, text: '3 to 2' },
  { atLeast: 1, dm: 0, text: 'Even' }, { atLeast: 0.5, dm: -2, text: 'Outnumbered' }, { atLeast: 0, dm: -4, text: 'Outnumbered more than 2 to 1' },
]

/** Numbers that are not on a table. The balance test can change these and add a DM to any table. */
export const NUMBERS = {
  startTech: { value: 11, text: 'Tech level at the start' },
  startRU: { value: 6, text: 'RU at the start' },
  homeIncome: { value: 3, text: 'RU a turn from the homeland' },
  settleCost: { value: 2, text: 'RU to settle a world' },
  squadronCost: { value: 2, text: 'RU for a squadron' },
  marks: { value: 40, text: 'Research marks for a tech level' },
  actions: { value: 3, text: 'Free actions a turn' },
  extraCost: { value: 5, text: 'RU for the first extra action, and as much again for each one after' },
  attacks: { value: 2, text: 'Attacks a turn, at most' },
  warAt: { value: 6, text: 'Tension that starts a war' },
  attritionFrom: { value: 2, text: 'Turn of a war from which attrition starts' },
  calmAfter: { value: 7, text: 'Turns until a borderland without pirates settles down' },
  rebuildOn: { value: 6, text: 'Rebuilding die succeeds on' },
}
export type NumberKey = keyof typeof NUMBERS
/** Changes to the rules: a DM for a table, or a new value for a number. */
export type Tweaks = Partial<Record<TableKey | NumberKey, number>>

/** How a power that nobody plays ranks the worlds it could settle. The highest total wins. */
export const SITE_SCORE: { key: string; score: number; text: string }[] = [
  { key: 'garden', score: 4, text: 'Garden world (trade code Ga)' },
  { key: 'lode', score: 3, text: 'Rich strike' },
  { key: 'water', score: 2, text: 'Liquid water: water 1+ and atmosphere 2-9' },
  { key: 'ruins', score: 2, text: 'Ruins' },
  { key: 'strategic', score: 2, text: 'Strategic outpost (see below)' },
  { key: 'fuel', score: 1, text: 'A planetoid belt or gas giant' },
  { key: 'dense', score: 1, text: 'Dense atmosphere (8 or 9)' },
  { key: 'seas', score: 1, text: 'Water 50-90% (5-9)' },
  { key: 'gravity', score: 1, text: 'Gravity 0.7 to 1.3 g (size 6-9)' },
  { key: 'barren', score: -3, text: 'Atmosphere 0-1 or 10+, unless it is a strategic outpost' },
  { key: 'distance', score: -1, text: 'Each parsec from the world it is settled from' },
  { key: 'limit', score: 1, text: 'Every 3 points of its limit' },
]
export const siteScore = (key: string) => SITE_SCORE.find(x => x.key === key)!.score

/** What a power that nobody plays does with each action: 1D6 under its situation. */
export type Posture = 'expand' | 'full' | 'tense' | 'war'
export const POSTURES: Record<Posture, { name: string; when: string; rows: (Action | 'trait')[] }> = {
  war: { name: 'War', when: 'at war', rows: ['build', 'build', 'attack', 'attack', 'attack', 'settle'] },
  tense: { name: 'Tense', when: 'tension 4 or more with anyone', rows: ['build', 'build', 'settle', 'settle', 'talk', 'trait'] },
  expand: { name: 'Open', when: 'there is a world it could settle', rows: ['survey', 'settle', 'settle', 'settle', 'research', 'trait'] },
  full: { name: 'Full', when: 'otherwise', rows: ['survey', 'research', 'research', 'build', 'talk', 'trait'] },
}
export const TRAIT_ACTION: Record<Trait, Action> = { explore: 'survey', trade: 'talk', war: 'build', unity: 'pacify' }

/** Form of government: the Cepheus code, and DMs that always add up to +1. */
export const FORMS: Record<number, { noun: string; what: string } & Record<Trait, number>> = {
  1: { noun: 'Combine', what: 'a company state', explore: 0, trade: 2, war: -1, unity: 0 },
  2: { noun: 'Commonwealth', what: 'a participating democracy', explore: 0, trade: 1, war: -1, unity: 1 },
  3: { noun: 'League', what: 'an oligarchy', explore: 1, trade: 1, war: 0, unity: -1 },
  4: { noun: 'Republic', what: 'a representative democracy', explore: 1, trade: 0, war: 0, unity: 0 },
  5: { noun: 'Technate', what: 'a feudal technocracy', explore: 2, trade: 0, war: 0, unity: -1 },
  8: { noun: 'Union', what: 'a civil service bureaucracy', explore: 0, trade: 0, war: 0, unity: 1 },
  9: { noun: 'Directorate', what: 'an impersonal bureaucracy', explore: 0, trade: -1, war: 1, unity: 1 },
  10: { noun: 'Dominion', what: 'ruled by one charismatic leader', explore: 0, trade: -1, war: 2, unity: 0 },
  11: { noun: 'Hegemony', what: 'ruled by an unloved strongman', explore: 0, trade: 0, war: 2, unity: -1 },
  12: { noun: 'Compact', what: 'run by a charismatic few', explore: 1, trade: 0, war: 1, unity: -1 },
  13: { noun: 'Covenant', what: 'a religious state', explore: 0, trade: -1, war: 0, unity: 2 },
}

/** Jump-1 at TL9, Jump-2 at TL11, Jump-3 at TL13, Jump-4 at TL15. */
export const jumpAt = (tech: number) => Math.max(1, Math.min(4, Math.floor((tech - 7) / 2)))

export const signed = (n: number) => n < 0 ? `−${-n}` : `+${n}`
export function lookup(key: TableKey, total: number): Row {
  const rows: Row[] = TABLES[key].rows
  return rows.findLast(r => r.from <= total) ?? rows[0]
}

// ---------- the end game ----------

export type Ending = 'interloper' | 'darkness' | 'filter' | 'night' | 'ascension' | 'precursors'
/** Once half the worlds are settled, 2D6 each turn: on 10+ one of the endings chosen at setup begins, picked at random. */
/** The usual trigger: once half the worlds are settled, 2D6 each turn, 10+. */
export const END_AT = { share: 0.5, roll: 10 }
/** The Reaping comes once the map holds this many people (and 10+ on 2D6), and leaves once a tenth of them are left. */
/** The precursors: their edge in battle, attacking or defending, and the squadrons they gain each turn until their empire is whole. */
export const PRECURSORS = { battle: 2, reinforce: 3 }
export const REAPING_AT = { people: 20e9, leaveAt: 0.1, battle: 3 }
/** The stars may start to go out once this share of the worlds is settled: then 1D6 each turn, and it begins on a 6. */
export const DARK_AT = { share: 0.75, roll: 6 }
/** Each ending in three parts: what sets it off, what happens, and what, if anything, ends it. Plus a name and a short pitch for the setup screen. */
export interface EndingRules { name: string; short: string; trigger: string; happens: string; goal: string }
const USUAL = `Once half the worlds are settled, 2D6 at the end of each turn: it begins on 10+.`
export const ENDINGS: Record<Ending, EndingRules> = {
  interloper: {
    name: 'The Reaping', short: 'Once the map holds tens of billions, something comes from beyond an edge to harvest them. It goes for the biggest cities first, and leaves only when nine in ten are gone.',
    trigger: 'Once 20 billion people live on the map, 2D6 at the end of each turn: it begins on 10+. Not while the jump drives are down.',
    happens: 'An alien power lands on a world along a random edge, at tech level 13 to 18 (12 + 1D6), with twice the biggest fleet on the map (12 squadrons at least). It does not play by the powers\' rules: it never talks, settles, researches or makes peace, and gets 3 more squadrons every turn (60 at most). Each turn it strikes up to three times, always at the most populous world within 4 parsecs of its landing or of a world it has already struck, so its reach grows along its trail. A world with a power\'s fleet to defend it is fought for; a world without one is simply taken. Whatever it takes it razes: the people are gone, the cities stand empty. Within 3 parsecs of each strike, every world with 2 or more population rolls 1D6: on 4+ one population step flees to a world farther from the strike, its own power\'s first. Powers fighting it make peace and ally more easily (+2 on Peace rolls, +2 toward an alliance); neighbours it spares turn on those it hits (+2 on Relations rolls).',
    goal: 'To reap the most populous worlds. It leaves over its edge once the map holds a tenth of the people it held when the Reaping began, or if its fleet is destroyed.',
  },
  darkness: {
    name: 'The stars go out', short: 'Stars start to fail at random, with ten years to evacuate, now and then as a supernova that sterilises its neighbours. Nothing lives in a dead system again, and nobody knows which is next.',
    trigger: `Once ${DARK_AT.share * 100}% of the worlds are settled, 1D6 at the end of each turn: it begins on a ${DARK_AT.roll}.`,
    happens: 'One star starts to fail at once, chosen at random. After that, roll 1D6 at each check: on 3+ another star starts to fail, and the number rolled is how many turns until the next check, so about one star every 25 years. A failing star gives 2 turns (10 years) of warning: its system is an Amber Zone (Red if no power holds it) and nobody settles there. Then it goes out. Refugees escape first: 1 population step from an outpost, 2 from a colony, 3 from a core world, each to a different settled world within 4 parsecs, the same power\'s first, then the nearest. Each world that takes them in gains 1 population, and 1 on its limit if it has no room. Everyone else dies, and the dead system is closed for good. One dying star in six (6 on a second 1D6) is a supernova: every settled world within 1 parsec dies with it, without warning, and stays closed for 100 years, but those stars stay lit. A power that loses its capital moves, or fades away with fewer than 3 worlds.',
    goal: 'None. It never stops.',
  },
  filter: {
    name: 'The great filter', short: 'Science races ahead toward tech level 15, and any power that gets there may destroy itself and everything nearby.',
    trigger: USUAL,
    happens: 'Physicists everywhere publish the same warning. Research gets +1 for every power from now on. A power at tech level 15 rolls 2D6 each turn: on 10+ it destroys itself. Every world within 2 to 4 parsecs of its capital (2 + 1D6÷3) dies with it, whoever owns it, and stays closed for 100 years. Its other worlds become borderlands.',
    goal: 'None. Every power that reaches tech level 15 runs the risk, for the rest of the history.',
  },
  night: {
    name: 'The Long Night', short: 'Jump drives flicker, then fail for two to three centuries. Without trade, worlds go hungry and forget their skills, and the far ones stop answering to anyone.',
    trigger: USUAL,
    happens: 'First the drives flicker: they fail 1 to 3 times (1D6: 1–2 once, 3–4 twice, 5–6 three times), each time for one turn longer, with a turn of light between. Then the Long Night falls for 40 + 4 × (1D6 − 1) turns: 200 to 300 years. While the drives are down, every comm line is dark, so every world is out of touch; nobody researches, settles, annexes or attacks; pirate bands neither raid nor spread and nobody hunts them; no power arrives from beyond the map and no natives take to the stars; income is halved. In the night itself, each power loses a tech level on a 1 on 1D6 each turn, down to 9. Every settled world rolls 2D6 plus its environment (+1 for good air and water, −1 for poor, −2 for vacuum or hostile air) each turn: on 3 or less, 1D6: 1–2 it loses 1 population, 3–4 its port runs down a step (−2 on the starport, 3 steps at most), 5–6 its people lose a skill (−1 tech level, 4 at most). And each world except a capital rolls 2D6 plus half its parsecs from the capital: on 13+ it goes its own way and is non-aligned.',
    goal: 'To disconnect the worlds. Dawn comes when the night is over: comm lines, trade, research and settlement return, and ports and skills mend one step at a time (5+ on 1D6 a turn). The worlds that left stay gone until someone brings them back.',
  },
  ascension: {
    name: 'Ascension', short: 'The first power to reach tech level 15 leaves the galaxy. Its people draw in toward the capital, world by world, and vanish, leaving empty cities and a monument behind.',
    trigger: 'The first time a power reaches tech level 15. No roll.',
    happens: 'That power stops fighting, talking and settling. Its wars end, its fleet is called home, and nobody makes war or treaties with it. Each turn its outermost worlds, those within 1 parsec of the farthest from the capital, empty: their people move to the nearest of its worlds closer to the capital, which gains 1 population (and 1 on its limit if full), and the rest are gone. The emptied worlds keep their limits, ports and cities: they count as ruins for whoever settles them (+1 on Research). When only the capital is left, it empties too, and a monument stands on it.',
    goal: 'To ascend all its people from the map. When the capital is empty the power is gone for good.',
  },
  precursors: {
    name: 'Precursors wake', short: 'Ancient ruins are scattered across the map, dormant. When the last of them is found, they all switch on at once, and their builders set out to rebuild their empire.',
    trigger: 'Once every precursor ruin on the map has been found (charted by any power). No roll. With this ending in play the map holds at least one precursor ruin for each subsector.',
    happens: 'All the ruins switch on at once. Everyone living on a ruin world is gone, and each power that held ruin worlds loses the same share of its fleet as the share of its worlds it lost. A precursor power at tech level 15 holds every ruin world, each with 5 population or more (up to 7), with 20 squadrons plus 3 for each ruin, and governs from the ruin with the most others within 4 parsecs. It is at war with every power that lost a world to it, and with every power it can reach, until its empire is whole. Until then it gets 3 more squadrons every turn (50 at most) and one more attack each turn, and is −2 on Peace rolls. Its old technology gives it +2 in every battle, attacking or defending, for good.',
    goal: 'To unify a new precursor empire: at least 5 worlds, each within 2 parsecs of another, all joined to the capital. Then it stops calling for war and becomes a power like any other, if a hard one.',
  },
}
