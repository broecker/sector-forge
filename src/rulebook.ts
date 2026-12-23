// SPDX-License-Identifier: CC-BY-SA-4.0
// Sector Forge rules, copyright 2026 Markus Broecker. See LICENSES/CC-BY-SA-4.0.txt.
//
// The rulebook, written around the tables the engine plays. `npm run rules` saves it as RULES.md; the page shows the same text.
import { ENDINGS, FORMS, NUMBERS, ODDS, POSTURES, SITE_SCORE, TABLES, TRAIT_ACTION, signed, type Action, type NumberKey, type TableKey, type Trait } from './rules.ts'

const n = (key: NumberKey) => NUMBERS[key].value
const range = (from: number, next: number | undefined, first: boolean) => next === undefined ? `${from}+` : first ? `${next - 1} or less` : next - 1 === from ? `${from}` : `${from}-${next - 1}`

export function tableText(key: TableKey): string {
  const t = TABLES[key], rows: { from: number; text: string }[] = t.rows, dms: string[] = t.dms
  return [`### ${t.name}`, '', t.when, '', ...(dms.length ? [`DMs: ${dms.join('; ')}.`, ''] : []),
    '| 2D6 | Result |', '| --- | --- |', ...rows.map((r, i) => `| ${range(r.from, rows[i + 1]?.from, i === 0)} | ${r.text} |`)].join('\n')
}
const ACTION: Record<Action | 'trait', string> = { survey: 'Survey', settle: 'Settle', research: 'Research', build: 'Build', talk: 'Talk', pacify: 'Pacify', attack: 'Attack', trait: 'By trait' }
const TRAIT: Record<Trait, string> = { explore: 'Explore', trade: 'Trade', war: 'War', unity: 'Unity' }

export function rulebook(): string {
  const t = (...keys: TableKey[]) => keys.map(tableText).join('\n\n')
  const postures = Object.values(POSTURES)
  return `# Sector Forge: the rules

Rival powers cross the edges of an unknown stretch of space. They explore it, settle it, trade, and sooner or later fight over it. One turn is five years. All rolls are 2D6 plus DMs, unless a rule says otherwise.

These are house rules, version 0.24, still being balanced. The worlds come from the Cepheus Engine.

## Set up

1. Choose the map: 1, 2, 4, 6, 9 or 16 subsectors (1 x 1, 2 x 1, 2 x 2, 3 x 2, 3 x 3 or a full sector of 4 x 4). The standard game is a quadrant of 2 x 2.
2. Make it with the Cepheus rules. Each world's population code is its limit: what it can grow to. Nobody lives there yet.
3. Choose how many powers start: 1 to 6, and no more than two above the number of subsectors. The standard game has 3.
4. Each power picks a different edge and a world within 2 hexes of it. A fifth and sixth power use the longest edges a second time, as far as they can from the power already there. That world is its capital, a core world of population 7.
5. Each power starts at tech level ${n('startTech')} with 3 squadrons, ${n('startRU')} resource units (RU) and a form of government. It has charted the empty worlds next to its capital.

## What you keep track of

- **Each power:** tech level, research marks, RU, squadrons, income.
- **Each world you hold:** its population code, its limit, an unrest token if it has one, and any base.
- **Each pair of powers that have met:** tension, from 0 to 6.

| Size | Population code | People | Income |
| --- | --- | --- | --- |
| Outpost | 1-3 | up to thousands | 0 |
| Colony | 4-6 | tens of thousands to millions | 1 RU |
| Core world | 7-9 | tens of millions to a few billion | 2 RU |

A capital is always a core world. When a world becomes one, for a new power or because the old capital fell, its population and its limit rise to 7 if they are lower.

A world's limit is the population the book gave it, but never more than 9: a book world of A is read as 9. A world never grows past its limit. A limit of 3 stays an outpost for ever, and a limit of 6 stays a colony. The limit can move: up where people move to, down after war damage and emigration (see Population).

## The turn

1. Every power rolls 1D6. The highest goes first.
2. On its turn, a power collects income, grows, then takes its actions.
3. When all are done, draw the comm lines. Then roll Relations for each pair that has met and isn't at war. Two powers that have both known a third for 20 years now meet.
4. Roll Peace for each war. If it goes on past its first turn, roll Attrition. Then roll Band for each pirate band.
5. Roll Unrest for each power, then Migration.
6. From turn 6, roll once for Events.
7. Place new bases, and roll for scarred worlds to rebuild. Powers with worlds within Jump range of each other now meet.

### Income

- 2 RU for the capital, and ${n('homeIncome')} from the homeland if you came in over an edge
- 1 RU for each colony, 2 for each core world
- +1 for a colony or core world with trade code Ag, Hi, In or Ri
- +2 for a rich strike
- +1 for each power you trade with, or +2 if your Trade DM is +1 or better. You trade with powers you know, are at peace with, and have a world within 4 parsecs of.

Worlds with unrest, pirates or a quarantine pay nothing. War stops trade and mail between the two sides. Goods and messages can't cross the front, and your own routes can't pass through enemy worlds.

### Growth

Roll on the Growth table for each world you hold that can still grow. Worlds with unrest or a quarantine don't grow. Ten growth marks make one step: 1 population code, ten times as many people. Keep the marks left over.\n\n${t('growth')}\n\nThe marks also tell you how many people live there, as the population multiplier of the Cepheus rules: people = multiplier x 10 to the power of the population code.\n\n| Marks | 0-1 | 2-3 | 4-5 | 6 | 7 | 8 | 9 |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n| Multiplier | 1 | 2 | 3 | 4 | 5 | 6 | 8 |\n\nA world at its limit keeps gaining marks until its multiplier is the book's, and stops there. A new colony on a pleasant world takes about 70 years to reach a million people, on an average one about 85, on a poor one about a century. Becoming a core world takes another 15 to 30 years, and a billion people far longer. People moving in can speed a colony up (see Population). Free worlds roll for growth too, at -2.

### Population

Write each world's limit next to it. It starts at the population the book gave it, and moves:

- **Up** for a draw that people move to, at most 2 above where it started and never above 9.
- **Down** after war damage and emigration, at most 3 below where it started and never below 1.
- If the limit falls below the population, the population falls with it.

A **draw** is a colony or core world that pulls in workers. Add up:

- 2 for a rich strike
- 1 for an industrial core world: atmosphere 0-2, 4, 7 or 9
- 1 for a belt colony: size 0

${t('migration')}

The best draw has the most points, then the most people. A colony or outpost that gets limit +1 grows one step at once, if it can. A core world only gets the room, and still grows on its own roll. The world people leave is your biggest without a draw, with 5 or more, other than the capital, that has not already lost 2 limit. If there is none, the settlers come from all over.

**Rebuilding:** a world below its starting limit that has seen no battle for 10 years rolls 1D6 each turn: on ${n('rebuildOn')}+ it gets 1 back.

### Actions

You have ${n('actions')} free actions. You may then buy more: the first costs ${n('extraCost')} RU, the second ${n('extraCost') * 2}, the third ${n('extraCost') * 3} and so on. You may repeat an action, but attack only ${n('attacks') === 2 ? 'twice' : `${n('attacks')} times`} a turn.

Jump range is 1 parsec at tech level 9, 2 at 11, 3 at 13 and 4 at 15.

A tech level takes ${n('marks')} research marks. For a power that researches most turns that is about a century, faster at war, with neighbours and with resources, and three or four centuries for one alone with none of those.

${t('survey')}

The first time anybody charts a world, roll 2D6. On a 12 it is a rich strike: its limit is at least 6. On a 2 roll 1D6:

| 1D6 | Found |
| --- | --- |
| 1-2 | Ruins |
| 3-4 | A deadly world. Closed for 1D6 x 10 + 10 years |
| 5 | A derelict ship. Gain 1 squadron |
| 6 | Natives, if the world has size 3+, atmosphere 4-9 and water 2+. Otherwise a derelict |

${t('settle')}

If a power you know has a world within 2 parsecs, tension with it also goes up by 1.

### Build

Action, ${n('squadronCost')} RU for each squadron. Build 1, plus 1 for each Class A starport you hold, 3 at most. You can keep 2 squadrons, plus 1 for every 3 RU of income.

${t('research', 'talk', 'annex', 'pacify')}

## War

A power at tension ${n('warAt')} goes to war, and the side with more squadrons counts as the one that started it. Allies of the other side roll 2D6 plus their Unity DM: on 8+ they join, otherwise the pact is over.

${t('battle')}

| Attackers to defenders | Odds DM |
| --- | --- |
${ODDS.map(o => `| ${o.text} | ${o.dm ? signed(o.dm) : '0'} |`).join('\n')}

- Keep score: 1 point for a captured world, +1 for a core world, +3 for a capital. A failed attack gives the defender 1 point.
- A captured world gets an unrest token, unless it was yours before.
- After every battle, roll War damage for the world fought over. Outposts an overrun sweeps up lose 1 population each.

${t('ruin')}
- If your capital falls, your biggest world takes over. With fewer than 3 worlds left you are out, and the rest go to the victor.
- A power from over the edge can come back. From 40 years after it left, roll 1D6 each turn: on a 6 it lands on its old edge with 6 squadrons and 8 RU.

${t('peace')}

## Borderlands

A long war wears out the worlds between the two sides until neither can hold them.

${t('attrition')}

Front worlds are those of either side within 2 parsecs of an enemy world. The most fought over go first, then the smallest. Capitals never fall this way.

- A borderland belongs to nobody. It loses its bases and one size: a core world becomes a colony, a colony an outpost.
- It is a Red Zone with no government and no law. Trade and mail go around it, or not at all.
- No power can settle, annex or attack it. The exception is a band's base.
- After ${n('calmAfter')} turns without a band it becomes an ordinary free world, which can be annexed.

## Pirates

Each turn, roll 2D6 for every borderland without a band: on 10+ a band of strength 2 forms there. There are never more than 3 bands for every 4 subsectors, rounded up and at most 6, and never two within 3 parsecs of each other. That is 3 on the standard map. The worlds a band holds are Red Zones.

${t('band')}

- **Hunting them:** use an Attack action on a band's base within Jump range. No war is needed. Roll on the Battle table with the Odds DM, your War DM and -1. The band's strength counts as its squadrons.
- If you capture the base, the world is yours, with an unrest token. The band loses strength as a defender would lose squadrons. It moves to another of its worlds, or is finished if it has none.
- If a band captures or raids a world of a power nobody plays, that power hunts it with its first action next turn, if it can send more squadrons than the band has strength.
- **Pirate kings:** a band of strength 5 with 3 worlds becomes a power, if there is room for one more (see Natives and free worlds). Its strength becomes its squadrons, and it starts 1 tech level behind the leader with 6 RU.

## Peace and quiet

${t('relations', 'unrest', 'event')}

## Natives and free worlds

- Natives have a tech level of 2D6-2 and a population code of 5, +1 for every 3 tech levels. Each turn after somebody finds them, roll 2D6: on 10+ it goes up by 1.
- Free natives who reach tech level 9 build starships and become a power with 2 squadrons and 4 RU.
- Taking over natives raises tension by 1 with every other power that knows them.
- A world that broke away can't be annexed for 25 years.
- A free world that can still grow does so on 11+ on 2D6 each turn.
- A seceding region takes along its share of the squadrons, plus 1. It starts 1 tech level behind (9 at least), with 4 RU and a random form of government, and at war with the power it left.
- A power born on the map fades away when it has fewer than 3 worlds, is at peace and is more than 20 years old. Its worlds go free.
- There are never more than 5 powers at once, or two more than started if that is more. A new power waits until there is room.

## Government, law and travel zones

- **Tech level:** what a world can build and keep running itself. A capital has its power's tech level. Elsewhere a power's world has the book's tech roll, raised to at least the power's level -1 on a core world, -2 on a colony and -3 on an outpost, -1 more on a frontier or captive world, and never below 8 in peacetime. Hard times take it lower: -1 for fighting there in the last 10 years, -1 for a limit cut by war or emigration. A borderland drops to 7 and loses 1 every 10 years, pirates cost 1 more, and nothing falls below what the world needs to keep people alive. Free worlds keep the book's roll, at most 8 or the leading power -1.
- **Starports:** a world's starport is the book's 2D6-7 plus its population code, rolled once. On a power's worlds it is at least Class E on a colony and Class C on a core world, even after a battle. A capital has the roll +3, Class A at least, when its power came in from beyond the map. A capital won by breaking away, raised by pirates or natives, or a new seat after the old one falls, keeps the port it had, then gains 1 (half a class) every 25 years up to that. Naval bases and stepping stones get more (see there).
- **Government:** every world a power holds has the power's form of government. A world it took by force in the last 25 years is a captive government (code 6) instead.
- **Law level:** when a power is founded, roll 2D6-7 plus its government code (1 to 10). That is the law at its capital. Elsewhere: -2 on an outpost, -1 on a colony, -1 on a frontier world, +1 on a captive world.
- **Frontier world:** a power's world within 2 parsecs of a settled world it doesn't hold: another power's, a free world or a borderland.
- **Amber Zone:** a power's frontier worlds, and only those.
- **Red Zone:** every non-aligned world, natives included, every borderland and pirate world, and any world under quarantine. Free worlds still trade. Borderlands, pirate worlds and quarantined worlds are closed: no trade or mail goes to or through them.
- Free worlds keep the government and law the book's dice gave them.

## Comm lines

Comm lines carry mail, news and orders. Draw them after all powers have acted, before Relations.

- Link every two worlds with a Class A or B starport within 4 parsecs of each other, unless a third such world is closer to both.
- No line goes to a closed world (a borderland, a pirate world or a quarantine), or joins two powers at war.
- Between two powers' worlds, a line needs a treaty: they have made peace after a war, or signed a pact. A treaty stays good after the pact ends, but not during a war.
- A power's **network** is every world its capital reaches along comm lines, through anyone's worlds.
- A world is **in touch** if it lies within 2 parsecs of a world on its own power's network. Otherwise it is out of touch: news reaches it late, and the capital hears of its troubles late.
- Out-of-touch worlds give trouble first: on the Unrest table they get tokens, break away and secede before the others.
- Two powers that have both known a third for 20 years hear of each other, as above under Relations. If comm lines join their capitals, 10 years are enough.

## Bases

- Place 1 naval base for every 12 worlds, on a Class A or B starport. It guards the world and helps the fleet hold it.
- Place 1 scout base for every 8 worlds, on a Class A to D starport.
- A pirate base on a world you own goes on a 5+ on 1D6 each turn, if you have a squadron.

## Governments

Each form has DMs that add up to +1.

| Government | Explore | Trade | War | Unity |
| --- | --- | --- | --- | --- |
${Object.values(FORMS).map(f => `| ${f.noun} | ${(['explore', 'trade', 'war', 'unity'] as Trait[]).map(k => f[k] ? signed(f[k]) : '0').join(' | ')} |`).join('\n')}

## Powers nobody plays

For each action, find the power's situation, the first of these that fits, and roll 1D6:

${postures.map(p => `- **${p.name}:** ${p.when}`).join('\n')}

If it can't do what the table says, take the next one down, going back to the top after 6.

| 1D6 | ${postures.map(p => p.name).join(' | ')} |
| --- |${postures.map(() => ' --- |').join('')}
${[0, 1, 2, 3, 4, 5].map(i => `| ${i + 1} | ${postures.map(p => ACTION[p.rows[i]]).join(' | ')} |`).join('\n')}

"By trait" depends on its best DM: ${(Object.keys(TRAIT) as Trait[]).map(k => `${TRAIT[k]}, ${ACTION[TRAIT_ACTION[k]]}`).join('; ')}. On a tie take the first of these.

- **Extra actions:** it buys one whenever it would have 5 RU left.
- **Settle:** the world with the highest score:

| The world | Score |
| --- | --- |
${SITE_SCORE.map(x => `| ${x.text} | ${signed(x.score)} |`).join('\n')}

A **strategic outpost** is a stepping stone, if the world has no liquid water or rich strike of its own but settling it brings into Jump range a charted, empty world that has, and that none of the power's worlds reaches yet, or a fuel stop: a world with a gas giant where none of the power's worlds within 2 parsecs has one.

**Stepping stones** get a port built for through traffic: a Class C starport at least, and Class B once the world is a colony. This holds for players too. A Class B port makes the world a comm hub. The port is lost if the world becomes borderland.

- **Talk:** a free world in range first, the biggest. Otherwise the power it has the most tension with.
- **Attack:** the world they quarrel over, otherwise the biggest. It sends half its squadrons, or as many as it takes to match the defenders. It never attacks at worse than even odds, and goes for a capital only with twice the enemy's whole fleet, sending everything.
- **Defend:** everything for a capital, half for a naval base or a disputed world, otherwise a third.

## End game (optional)

At setup, tick any of the endings below. Each has three parts: what sets it off, what happens, and what, if anything, ends it. Each ticked ending begins when its own trigger is met, so several can happen in one history, one after another or at once. An ending never happens twice. With none ticked, the history simply goes on.

${Object.values(ENDINGS).map(x => `### ${x.name}\n\n**Trigger:** ${x.trigger}\n\n**What happens:** ${x.happens}\n\n**Goal:** ${x.goal}`).join('\n\n')}

## Licence

These rules are copyright 2026 Markus Broecker and licensed under Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0): you may copy, change and share them, also commercially, if you credit Sector Forge and share your changes under the same licence. Full text: https://creativecommons.org/licenses/by-sa/4.0/

The worlds they are played on come from the Cepheus Engine System Reference Document, Open Game Content under the Open Game License 1.0a. That part keeps its own licence.
`
}
