# Sector Forge

A seeded sector generator, history simulator and map explorer, built on the open rules of the Cepheus Engine SRD. Version 0.25.

**Try it: https://broecker.github.io/sector-forge/** — rebuilt from `main` on every push.

- `src/core.ts` generates everything: worlds, trade and communications routes, pathfinding. It has no UI and no dependencies, so game experiments can import it directly.
- `src/tables.ts` holds the SRD tables and trade codes.
- `RULES.md` is the rulebook: everything the simulator does, playable with dice. It is generated, so edit the tables instead.
- `src/rules.ts` holds the rules as tables and numbers. The engine, rulebook, page and balance test all read it.
- `src/history.ts` plays those rules, five years per turn.
- `src/rulebook.ts` writes the rulebook around the tables.
- `src/lab.ts` plays many histories and adds up what matters for balance.
- `src/campaign.ts` turns any step into a campaign start: powers, flashpoints, starting worlds, hooks.
- `src/territory.ts` works out borders for the map.
- `src/news.ts` sorts events into seven kinds with one icon each, shared by the log and the map.
- `src/campaign.ts` also picks good years to start a campaign (`moments`): the eve of each war, secessions, falls and succession crises, finds and natives, first contacts, treaties, new borderlands and pirates, plagues and crashes. At most 8, 10 years apart, 2 of a kind, each with the big news of the next 25 years for the referee. The Campaign tab reads the whole history ahead in the background to list them.
- `src/print.ts` makes a black-and-white report for the year on the map (`printHtml`): an overview map, the state of things, the powers, the important events, then for each subsector (or one) a map and a gazetteer with a short history of every system. Setup has Print and Save as a page.
- `src/app.ts` and `web/index.html` are the map explorer. The map shades one of four layers: Powers (each power's colour), People (a heatmap of people per hex), Tech level (each world's hex on the same ramp, TL 6 or less to TL 15, with the number written in when zoomed in) and Frontiers (each power's heartland in grey, its frontier hatched amber, Red Zone systems in red, borderlands cross-hatched, capitals and core worlds as solid dots).
- `src/cli.ts` prints sectors as text or JSON.

## Run it

Needs Node 22.18 or later.

```
npm install
npm test          # type check, then tests
npm run build     # writes RULES.md and dist/index.html, one self-contained page
npm run balance -- --n 100                  # what a typical history looks like
npm run balance -- --n 100 --size 4x4 --powers 6   # on another map
npm run balance -- --n 100 growOn=5 battle=1   # the same maps with changed rules, side by side
node src/cli.ts --seed "first light"
node src/cli.ts --seed "first light" --json > map.json
node src/cli.ts --seed "first light" --year 150 --powers 3 --run 1          # a campaign start
node src/cli.ts --seed "first light" --size 3x3 --year 150 --powers 5      # a bigger one
node src/cli.ts --seed "first light" --year 150 --json > year150.json
```

Options: `--size 1x1|2x1|2x2|3x2|3x3|4x4`, `--density rift|sparse|standard|dense`, `--zones rolled|all|none`. `--powers` takes 1 to 6, up to two more than the map has subsectors.

## How it behaves

- The map is 1 to 16 subsectors: 1 x 1, 2 x 1, 2 x 2, 3 x 2, 3 x 3 or a full sector of 4 x 4. The standard is a quadrant of 2 x 2, 16 x 20 hexes, about 160 worlds at standard density; a full sector has about 640. `size` in the sector config sets it.
- A smaller map is the top-left corner of a bigger one with the same seed: same worlds, same subsector names. Seeds from version 0.3 give the same 2 x 2 worlds.
- A history starts with 1 to 6 powers, but no more than two above the number of subsectors. Each takes a different edge; a fifth and sixth share the longest edges. Up to 5 powers can be alive at once, or two more than started. Pirate bands are capped at 3 for every 4 subsectors, rounded up, and 6 at most.
- A seed always gives the same sector. Every hex has its own dice, so generation order doesn't matter.
- Making a sector thinner removes worlds but never alters the ones that stay.

## Where the SRD leaves it to the Referee

Occurrence, UWP, trade codes, bases, belts and gas giants follow chapter 12 as written. These parts are house rules:

| Topic | What this does |
| --- | --- |
| Amber and Red Zones | Each Amber candidate rolls 2D6, +1 per reason after the first. 9+ Amber, 13+ Red. Marking every candidate, as the SRD suggests considering, would cover half the map. An empty world counts only its atmosphere. |
| Trade routes | The SRD wants partners within 4 parsecs and a Jump-1 or Jump-2 route between them. Here the whole route must also fit in 4 parsecs. Empty worlds and closed worlds (`World.closed`) don't trade, and no route passes through a closed world. On the book map every Red Zone is closed; in a history only borderlands, pirate worlds and quarantine are, so free worlds trade although they are Red. Each leg records its `traffic`: how many pairs use it. |
| Communications | Class A and B starports (not Red) link up within 4 parsecs unless a third hub is closer to both. This leaves backwaters, as the SRD asks. |
| Fuel | Class D starports sell unrefined fuel, per the starport table. (The SRD's fuel section lists only A to C.) |
| Allegiance | On the book map every world is `Na`, non-aligned. In a history it is the power's two-letter code. |

A Population Modifier can come out as 10, shown as `A`, because the SRD rolls it on 2D6-2.

## Simulated history

`RULES.md` has the rules. `step(board, state)` plays one turn and returns a new state. A state is plain JSON and holds everything so far, so it can be saved, resumed or played from. Same seed, same `run`, same history.

How the code relates to the table:

- Everything is whole numbers, and every choice of outcome is a roll on a table in `src/rules.ts`. Events keep the roll that decided them.
- A power that nobody plays picks its actions from a table too. Each action is its own method in `src/history.ts`, with the choice of target at the top. That choice is what a player would make instead.
- `HistoryConfig.tweaks` changes rules for a test: a number replaces one in `NUMBERS`, and a table's name adds a DM to it.
- Some things are rolled before play so that a seed always gives the same map: what a first survey finds, natives, and each world's starport, government and law dice.
- War closes lanes. No trade or communications leg joins two powers at war, and no trade route passes through enemy worlds or borderlands.
- A colony grows to the population the book's dice gave its world. Amber means unrest, pirates, recent fighting or a lasting danger. Red means quarantine, or a pirate band's world.
- No world holds more than population 9, a few billion people; a book world of A is read as 9. Every world rolls on the Growth table each turn for growth marks: 2D6 plus an environment DM (`environment`: +1 standard air with water, -1 poor, -2 vacuum or hostile, -2 more for a core world). Ten marks make one population code (`HWorld.marks`), and the marks also give the Cepheus population multiplier (`multiplier`), so numbers rise smoothly: 400,000, 600,000, 1 million, 2 million. A colony on a pleasant world takes about 70 years to reach a million, on a poor one about a century. A power's colonies keep at least a Class E starport, its core worlds Class C.
- A world's limit is `board.cap(id, h)`: where it started (`board.start`) plus `h.shift`. Migration moves people toward draws (rich strikes, industrial core worlds, belt colonies) and raises their limit by up to 2. War damage and emigration lower limits by up to 3, and scarred worlds rebuild once the fighting stops. Battles, plague and pirates cost population, which then has to regrow.
- A power's worlds share its government and follow its law level (`Power.law`, rolled once), laxer on outposts, colonies and frontier worlds, stricter under occupation. Free worlds keep the book's dice.
- Travel zones in a history: Amber for a power's frontier worlds (within 2 parsecs of a settled world it doesn't hold), Red for non-aligned worlds, borderlands, pirate worlds and quarantine. Free worlds stay in the trade network; borderlands, pirate worlds and quarantine are closed to it.
- Comm lines matter in a history. Between two powers they need a treaty (`Relation.treaty`, set by a peace or a pact) and are cut by war. A power's worlds within 2 parsecs of its comm network (`network`, `inTouch`) are in touch with the capital. The others get unrest tokens and break away first, and a power with most of its colonies out of touch rolls Unrest at +1. News between two powers that haven't met travels in 10 years instead of 20 when comm lines join their capitals.
- Powers nobody plays rank worlds to settle with `siteValue` and the `SITE_SCORE` table: garden worlds, liquid water and rich strikes first, airless and hostile worlds last unless they are strategic outposts (`strategic`). A stepping stone, a world settled for its position, gets a port of Class C, or B once a colony (`HWorld.depot`). Each settlement records why it was made (`HWorld.why`, from `reasonFor`), shown in the log and the World tab.
- Technology is slow: a tech level takes 40 research marks, about a century for a power that researches most turns. Contact with other powers, war, a rich strike or industrial core world, ruins and 4+ core worlds each add +1 to the Research roll.
- An optional end game (`endgame` in the history config, checkboxes in Setup, `--endgame` in both tools). Each ending has a trigger, what happens and a goal (`ENDINGS` in `rules.ts`), and each ticked ending begins on its own trigger, so several can run at once (`HState.ends`). The stars go out once 75% of the worlds are settled, on a 6 on 1D6 each turn: then 1D6 at each check, 3+ dooms a star, and the roll is the wait to the next check. A doomed star gives 2 turns of warning (`failing`), its refugees move 1 to 3 population steps to the nearest worlds within 4 parsecs (`refuge`), and a 6 on a second die makes it a supernova that sterilises every settled world within 1 parsec. Ascension begins when a power first reaches tech level 15: its people withdraw toward the capital ring by ring (`ascend`), leaving relic cities (`relic`, +1 on Research) and a monument on the homeworld (`monument`). The Long Night begins once half the worlds are settled, on 10+ on 2D6 each turn: the drives flicker out 1 to 3 times, then fail for 200 to 300 years (`fall`, `darkYears`); worlds without trade lose people, ports (`decay`) and skills (`lapse`), and far worlds break away (2D6 + half the parsecs to the capital, 13+). The Reaping (key `interloper`) comes once 20 billion people live on the map, on 10+ on 2D6 each turn: an alien power at TL 13 to 18 lands on an edge, strikes the most populous worlds within reach of its trail each turn (`reap`), razes what it takes, sends refugees fleeing, and leaves when a tenth of the people are left (`REAPING_AT`). The precursors wake once every seeded ruin has been found (`wake`): a TL 15 power takes every ruin world, wiping out who lived there and the squadrons based there, and fights everyone in reach with +2 in battle until its worlds are one connected empire (`unified`). The great filter begins once half the worlds are settled, on 10+ on 2D6 each turn. RULES.md has the details. Histories without an end game are unchanged.
- Two star layouts: `even` rolls each hex alone, as the book does; `clustered` (`--layout clustered`) reads the same die as a fraction against odds set by seeded fBm value noise (`fbm`, `starChance`), about 7 hexes from one cluster to the next. Each density keeps the book's average, and thinner or smaller maps keep a subset of the same worlds.
- Starports: a power from beyond the map lands with a Class A port. A capital won by breaking away, raised by pirates or natives, or moved after the old one fell keeps the port it had (`seat`), then gains half a class every 25 years (`SEAT_GROWTH`).
- A world's tech level is what it can build itself. A power's worlds get at least its tech level -1 (core), -2 (colony) or -3 (outpost), -1 more on the frontier or under occupation, and never below 8 in peacetime (`techFloor`). Recent fighting and war scars take 1 each off (`hardship`); borderlands fall from 7 by 1 a decade, pirate worlds 1 lower.
- Borderlands are worlds without an owner that have `border` set. Bands live in `state.bands` and mark their worlds with `band`. A band is not a power until it grows into one.

Events carry a weight: 1 local, 2 known across a power, 3 big news, 4 turning point. The map marks events of weight 2 and up from the current five years.

Version 0.9, averages over 200 histories of 200 years on the standard map at standard density:

| | 2 powers | 3 powers |
| --- | --- | --- |
| First contact (median) | year 80 | year 54 |
| First war (median) | year 95 | year 77 |
| Worlds settled in year 50 / 100 / 150 | 19% / 41% / 67% | 27% / 57% / 82% |
| Largest power's share in year 150 | 50% | 38% |
| Wars | 6.2 | 9.0 |
| Battles | 35 | 55 |
| Borderland worlds in year 100 / 150 | 1.2 / 3.7 | 2.7 / 6.8 |
| Pirate bands in year 150 | 0.9 | 1.6 |
| Migrations | 11 | 14 |
| Population codes lost to war damage | 27 | 42 |
| Worlds above / below their starting limit, year 150 | 3.5 / 4.8 | 4.9 / 7.8 |

With 3 powers, the leader of year 50 is still ahead in year 150 in 47% of histories. Governments end up with 0.87 to 1.16 of a fair share. Figures within about 0.07 of each other are not a real difference.

Other sizes, 100 histories each, from version 0.7 (before population changes; the shape is the same):

| Map | Powers | First contact | First war | Settled in year 100 / 200 | Largest share, year 150 | Wars | Borderlands, year 150 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 x 1 | 1 | – | year 104 | 82% / 94% | 81% | 1.5 | 1.1 |
| 1 x 1 | 2 | year 26 | year 53 | 92% / 94% | 60% | 2.6 | 1.3 |
| 1 x 1 | 3 | year 12 | year 34 | 93% / 94% | 47% | 3.7 | 2.0 |
| 2 x 1 | 2 | year 47 | year 73 | 72% / 93% | 55% | 4.8 | 3.1 |
| 2 x 1 | 4 | year 18 | year 39 | 90% / 93% | 36% | 8.1 | 4.2 |
| 2 x 2 | 1 | – | year 124 | 22% / 68% | 81% | 2.8 | 1.3 |
| 2 x 2 | 4 | year 40 | year 67 | 73% / 93% | 31% | 11.4 | 8.5 |
| 2 x 2 | 6 | year 16 | year 40 | 85% / 93% | 25% | 16.6 | 10.0 |
| 3 x 2 | 4 | year 48 | year 74 | 53% / 90% | 30% | 13.9 | 10.0 |
| 3 x 3 | 3 | year 75 | year 95 | 29% / 70% | 36% | 8.0 | 5.1 |
| 3 x 3 | 6 | year 41 | year 67 | 54% / 91% | 21% | 21.8 | 14.3 |
| 4 x 4 | 2 | year 142 | year 114 | 12% / 34% | 47% | 4.9 | 2.5 |
| 4 x 4 | 4 | year 85 | year 96 | 23% / 58% | 28% | 9.1 | 5.0 |
| 4 x 4 | 6 | year 55 | year 80 | 33% / 76% | 20% | 17.5 | 9.3 |

A lone power still fights: its own breakaways and secessions. On big maps the first war often comes before the founders meet, for the same reason. A full sector takes three to four centuries to fill.

## How connected the maps are

Share of the worlds in the largest connected cluster, averaged over 40 maps:

| Density | Jump-1 | Jump-2 | Jump-3 |
| --- | --- | --- | --- |
| Rift | 11% | 43% | 92% |
| Sparse | 20% | 95% | 100% |
| Standard | 64% | 100% | 100% |
| Dense | 96% | 100% | 100% |

At standard density a Jump-2 ship can reach everything. Jump-1 at standard density, or Jump-2 in a rift, gives real mains, gaps and chokepoints.

## Building a game on top

```ts
import { Sector, newConfig, distance, fuel } from './src/core.ts'

const g = Sector.generate(newConfig('first light'))
const home = g.worlds.findLast(w => w.starport === 'A')!
g.near(home, 2)                                    // worlds within Jump-2
g.path(home.id, g.worlds[0].id, 3, w => fuel(w) !== 'none')  // fewest jumps, fuel stops only
g.trade                                            // legs with traffic
```

```ts
import { Board, begin, step, sectorAt } from './src/history.ts'
import { brief } from './src/campaign.ts'

const b = new Board(g, { powers: 3, run: 1 })
let s = begin(b)
while (s.year < 150) s = step(b, s)
const now = sectorAt(b, s)                         // a normal Sector: near(), path(), trade and comms all work
brief(b, s, now).starts                            // three suggested starting worlds
```

Keep game state (ships, markets, control) in your own map keyed by `world.id`, beside the sector and not inside it. A save file is then just the config plus that map.

## Licence

Three licences, by part:

| What | Licence | File |
| --- | --- | --- |
| The rules: `RULES.md`, and `src/rules.ts` and `src/rulebook.ts` that it is generated from | CC BY-SA 4.0 | `LICENSES/CC-BY-SA-4.0.txt` |
| World generation from the Cepheus Engine SRD: `src/tables.ts` and the generation functions in `src/core.ts` (dice, UWP, trade codes, bases, zones) | Open Game License 1.0a | `OGL.txt` |
| All other code | MIT | `LICENSE` |

The built page (`npm run build`) contains all three and shows the OGL in full.

Compatible with the rules of Cepheus Engine. Cepheus Engine and Samardan Press are the trademarks of Jason "Flynn" Kemp. This project is not affiliated with Jason "Flynn" Kemp or Samardan Press™.

**Open Game Content and Product Identity.** The material from the Cepheus Engine SRD named above is Open Game Content. Everything else, including the name Sector Forge, the history rules and their text, is not Open Game Content; the rules are offered under CC BY-SA 4.0 instead.
