# Sector Forge: the rules

Rival powers cross the edges of an unknown stretch of space. They explore it, settle it, trade, and sooner or later fight over it. One turn is five years. All rolls are 2D6 plus DMs, unless a rule says otherwise.

These are house rules, version 0.24, still being balanced. The worlds come from the Cepheus Engine.

## Set up

1. Choose the map: 1, 2, 4, 6, 9 or 16 subsectors (1 x 1, 2 x 1, 2 x 2, 3 x 2, 3 x 3 or a full sector of 4 x 4). The standard game is a quadrant of 2 x 2.
2. Make it with the Cepheus rules. Each world's population code is its limit: what it can grow to. Nobody lives there yet.
3. Choose how many powers start: 1 to 6, and no more than two above the number of subsectors. The standard game has 3.
4. Each power picks a different edge and a world within 2 hexes of it. A fifth and sixth power use the longest edges a second time, as far as they can from the power already there. That world is its capital, a core world of population 7.
5. Each power starts at tech level 11 with 3 squadrons, 6 resource units (RU) and a form of government. It has charted the empty worlds next to its capital.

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

- 2 RU for the capital, and 3 from the homeland if you came in over an edge
- 1 RU for each colony, 2 for each core world
- +1 for a colony or core world with trade code Ag, Hi, In or Ri
- +2 for a rich strike
- +1 for each power you trade with, or +2 if your Trade DM is +1 or better. You trade with powers you know, are at peace with, and have a world within 4 parsecs of.

Worlds with unrest, pirates or a quarantine pay nothing. War stops trade and mail between the two sides. Goods and messages can't cross the front, and your own routes can't pass through enemy worlds.

### Growth

Roll on the Growth table for each world you hold that can still grow. Worlds with unrest or a quarantine don't grow. Ten growth marks make one step: 1 population code, ten times as many people. Keep the marks left over.

### Growth

Once a turn for each world you hold that can still grow. Ten growth marks make one step.

DMs: +1 for standard air (atmosphere 5, 6 or 8) with water; -1 for a poor world (atmosphere 2-5, water 0-3); -2 for vacuum, trace or hostile air (atmosphere 0, 1 or 10+); -2 for a core world.

| 2D6 | Result |
| --- | --- |
| 4 or less | No growth |
| 5-6 | 1 growth mark |
| 7-8 | 2 marks |
| 9-10 | 3 marks |
| 11+ | 4 marks |

The marks also tell you how many people live there, as the population multiplier of the Cepheus rules: people = multiplier x 10 to the power of the population code.

| Marks | 0-1 | 2-3 | 4-5 | 6 | 7 | 8 | 9 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Multiplier | 1 | 2 | 3 | 4 | 5 | 6 | 8 |

A world at its limit keeps gaining marks until its multiplier is the book's, and stops there. A new colony on a pleasant world takes about 70 years to reach a million people, on an average one about 85, on a poor one about a century. Becoming a core world takes another 15 to 30 years, and a billion people far longer. People moving in can speed a colony up (see Population). Free worlds roll for growth too, at -2.

### Population

Write each world's limit next to it. It starts at the population the book gave it, and moves:

- **Up** for a draw that people move to, at most 2 above where it started and never above 9.
- **Down** after war damage and emigration, at most 3 below where it started and never below 1.
- If the limit falls below the population, the population falls with it.

A **draw** is a colony or core world that pulls in workers. Add up:

- 2 for a rich strike
- 1 for an industrial core world: atmosphere 0-2, 4, 7 or 9
- 1 for a belt colony: size 0

### Migration

Once a turn for each power with 4 or more worlds and a draw that can still grow (see Population).

DMs: Trade DM; -1 if at war.

| 2D6 | Result |
| --- | --- |
| 6 or less | People stay where they are |
| 7-10 | Workers move. The best draw gets limit +1, and a colony grows one step at once. The biggest world without a draw loses 1 population and 1 limit |
| 11+ | A rush. As above, for the two best draws |

The best draw has the most points, then the most people. A colony or outpost that gets limit +1 grows one step at once, if it can. A core world only gets the room, and still grows on its own roll. The world people leave is your biggest without a draw, with 5 or more, other than the capital, that has not already lost 2 limit. If there is none, the settlers come from all over.

**Rebuilding:** a world below its starting limit that has seen no battle for 10 years rolls 1D6 each turn: on 6+ it gets 1 back.

### Actions

You have 3 free actions. You may then buy more: the first costs 5 RU, the second 10, the third 15 and so on. You may repeat an action, but attack only twice a turn.

Jump range is 1 parsec at tech level 9, 2 at 11, 3 at 13 and 4 at 15.

A tech level takes 40 research marks. For a power that researches most turns that is about a century, faster at war, with neighbours and with resources, and three or four centuries for one alone with none of those.

### Survey

Action, free. Chart worlds within Jump +2 parsecs of your own, nearest first.

DMs: Explore DM; +1 if you have a scout base.

| 2D6 | Result |
| --- | --- |
| 5 or less | Chart 1 world |
| 6-8 | Chart 2 |
| 9-11 | Chart 3 |
| 12+ | Chart 4 |

The first time anybody charts a world, roll 2D6. On a 12 it is a rich strike: its limit is at least 6. On a 2 roll 1D6:

| 1D6 | Found |
| --- | --- |
| 1-2 | Ruins |
| 3-4 | A deadly world. Closed for 1D6 x 10 + 10 years |
| 5 | A derelict ship. Gain 1 squadron |
| 6 | Natives, if the world has size 3+, atmosphere 4-9 and water 2+. Otherwise a derelict |

### Settle

Action, 2 RU. Pick a charted, empty world within Jump range of a colony, a core world or your capital.

DMs: Explore DM; +1 for atmosphere 5, 6 or 8; -1 for atmosphere 0-3 or 10+; -1 if a power you know has a world within 2 parsecs.

| 2D6 | Result |
| --- | --- |
| 4 or less | The expedition fails |
| 5-10 | An outpost |
| 11+ | A colony at once, if the world can support one |

If a power you know has a world within 2 parsecs, tension with it also goes up by 1.

### Build

Action, 2 RU for each squadron. Build 1, plus 1 for each Class A starport you hold, 3 at most. You can keep 2 squadrons, plus 1 for every 3 RU of income.

### Research

Action, 3 RU. Marks add up from turn to turn; enough of them raise your tech level by 1 (15 at most).

DMs: +1 if you know another power, +1 more if one you know is ahead of you; +1 at war; +1 if you hold a rich strike or an industrial core world; +1 if you hold ruins; +1 with 4 or more core worlds.

| 2D6 | Result |
| --- | --- |
| 6 or less | Nothing |
| 7-9 | 1 mark |
| 10-12 | 2 marks |
| 13+ | 3 marks |

### Talk

Action, free. Pick a power you know and are not at war with.

DMs: Trade DM; -1 if you took a world from them in the last 25 years.

| 2D6 | Result |
| --- | --- |
| 3 or less | Tension +1 |
| 4-7 | No change |
| 8-10 | Tension -1 |
| 11+ | Tension -2 |

### Annex

Talk action on a free or native world within Jump range. Use your Trade DM to win it over, or your War DM (at least 2 squadrons) to take it.

DMs: Trade DM or War DM; -1 for natives; -1 for natives of TL6 or more if you use force.

| 2D6 | Result |
| --- | --- |
| 8 or less | They refuse |
| 9+ | The world is yours. If you used force, it gets an unrest token |

### Pacify

Action, free.

DMs: Unity DM.

| 2D6 | Result |
| --- | --- |
| 5 or less | Nothing |
| 6-8 | Remove 1 unrest token |
| 9-11 | Remove 2 |
| 12+ | Remove 3 |

## War

A power at tension 6 goes to war, and the side with more squadrons counts as the one that started it. Allies of the other side roll 2D6 plus their Unity DM: on 8+ they join, otherwise the pact is over.

### Battle

Attack action. Pick an enemy world within Jump range of one of yours. Both sides commit squadrons, then the attacker rolls.

DMs: Odds DM (see below); +1 or -1 per tech level of difference, 2 at most; Attacker’s War DM, minus the defender’s; -1 against a core world; -2 against a naval base; -2 against a capital.

| 2D6 | Result |
| --- | --- |
| 4 or less | Routed. Attacker loses half (round up) |
| 5-6 | Repulsed. Attacker loses a third (round up) |
| 7-8 | Indecisive. Each side loses 1 |
| 9-10 | Captured. Each side loses 1 |
| 11-13 | Captured. Defender loses half (round up) |
| 14+ | Overrun. Defender loses all it committed, and 2 outposts within 2 parsecs fall as well |

| Attackers to defenders | Odds DM |
| --- | --- |
| 3 to 1 or better, or no defenders | +4 |
| 2 to 1 | +2 |
| 3 to 2 | +1 |
| Even | 0 |
| Outnumbered | −2 |
| Outnumbered more than 2 to 1 | −4 |

- Keep score: 1 point for a captured world, +1 for a core world, +3 for a capital. A failed attack gives the defender 1 point.
- A captured world gets an unrest token, unless it was yours before.
- After every battle, roll War damage for the world fought over. Outposts an overrun sweeps up lose 1 population each.

### War damage

After every battle, for the world fought over.

DMs: +2 if it was captured; +1 if it saw battle in the last 10 years; -1 for a naval base.

| 2D6 | Result |
| --- | --- |
| 6 or less | The cities are spared |
| 7-9 | Population -1 |
| 10-11 | Population -1, and its limit -1: whole districts are gone |
| 12+ | Population -2, and its limit -1 |
- If your capital falls, your biggest world takes over. With fewer than 3 worlds left you are out, and the rest go to the victor.
- A power from over the edge can come back. From 40 years after it left, roll 1D6 each turn: on a 6 it lands on its old edge with 6 squadrons and 8 RU.

### Peace

Once a turn for each war, after all actions.

DMs: +1 for each turn the war has lasted; +1 if one side is 4 or more points ahead; +2 if a side has no squadrons left; Minus both War DMs, if together above 0.

| 2D6 | Result |
| --- | --- |
| 9 or less | The war goes on |
| 10+ | Peace. A side ahead by 3 or more also gets 1D3 border worlds. If neither is ahead by 2, the world they fought over most becomes borderland. Tension 2, truce for 1D6+2 turns |

## Borderlands

A long war wears out the worlds between the two sides until neither can hold them.

### Attrition

Once a turn for each war that goes on past its first turn, right after the Peace roll.

DMs: +1 for each turn past the second; +1 if there were 3 or more battles this turn.

| 2D6 | Result |
| --- | --- |
| 5 or less | The front holds |
| 6-8 | 1 front world becomes borderland |
| 9-10 | 2 front worlds do |
| 11+ | 3 front worlds do |

Front worlds are those of either side within 2 parsecs of an enemy world. The most fought over go first, then the smallest. Capitals never fall this way.

- A borderland belongs to nobody. It loses its bases and one size: a core world becomes a colony, a colony an outpost.
- It is a Red Zone with no government and no law. Trade and mail go around it, or not at all.
- No power can settle, annex or attack it. The exception is a band's base.
- After 7 turns without a band it becomes an ordinary free world, which can be annexed.

## Pirates

Each turn, roll 2D6 for every borderland without a band: on 10+ a band of strength 2 forms there. There are never more than 3 bands for every 4 subsectors, rounded up and at most 6, and never two within 3 parsecs of each other. That is 3 on the standard map. The worlds a band holds are Red Zones.

### Band

Once a turn for each pirate band.

DMs: +1 at strength 3 or more, +2 at 5 or more; -1 if there is a naval base within 2 parsecs of its base.

| 2D6 | Result |
| --- | --- |
| 4 or less | They fall out. Strength -1, and at 0 the band is gone |
| 5-6 | They lie low |
| 7-8 | Raid. The richest world within 3 parsecs loses its owner 1D3 RU |
| 9-10 | Raid, and strength +1 (6 at most) |
| 11+ | They take a world within 2 parsecs and gain strength +1: a borderland first, otherwise an outpost or colony without a naval base |

- **Hunting them:** use an Attack action on a band's base within Jump range. No war is needed. Roll on the Battle table with the Odds DM, your War DM and -1. The band's strength counts as its squadrons.
- If you capture the base, the world is yours, with an unrest token. The band loses strength as a defender would lose squadrons. It moves to another of its worlds, or is finished if it has none.
- If a band captures or raids a world of a power nobody plays, that power hunts it with its first action next turn, if it can send more squadrons than the band has strength.
- **Pirate kings:** a band of strength 5 with 3 worlds becomes a power, if there is room for one more (see Natives and free worlds). Its strength becomes its squadrons, and it starts 1 tech level behind the leader with 6 RU.

## Peace and quiet

### Relations

Once a turn for each pair of powers that know each other and are not at war. Tension runs from 0 to 6, and at 6 they go to war.

DMs: Both War DMs; -3 if no worlds are within 2 parsecs of each other; +1 if 5 or more are, +2 if 10 or more; -1 if either has a Trade DM of +1 or better; -2 for a pact; -3 for a common enemy.

| 2D6 | Result |
| --- | --- |
| 4 or less | Tension -1. At 0 already: a pact |
| 5-8 | No change |
| 9-11 | Tension +1 |
| 12+ | Tension +2, and a quarrel over a border world |

### Unrest

Once a turn for each power.

DMs: Minus Unity DM; +1 for every 3 unrest tokens; +1 above 25 worlds, +2 above 45; +1 if at war for 3 turns or more; +3 in the turn the capital falls; +1 if most of your colonies and core worlds are out of touch.

| 2D6 | Result |
| --- | --- |
| 6 or less | Calm. Remove 1 unrest token |
| 7-8 | Grumbling. No effect |
| 9-11 | Trouble. The world farthest from the capital gets a token, out of touch first |
| 12-13 | A world with a token breaks away, out of touch first. Without one, as Trouble |
| 14+ | Secession. The region around a token (4 or more worlds within 3 parsecs) becomes a new power. If no region is big enough, one world breaks away |

### Events

Once a turn for the whole map, from turn 6.

| 2D6 | Result |
| --- | --- |
| 2 or less | Plague. A colony or core world and 1D3 neighbours close for 2 turns, and each colony or core world among them loses 1 population |
| 3 | Crash. A power loses its treasury and gets an unrest token |
| 4 | Succession crisis. A power gets 2 unrest tokens |
| 5 | Pirates. A band forms in the borderlands. If there are none, a pirate base on a world with a Class C to E starport |
| 6-8 | Nothing |
| 9 | Free settlers. A new non-aligned outpost |
| 10 | Boom. A power gains 1D6 RU |
| 11 | Breakthrough. A power gains 2 research marks |
| 12+ | Border incident. Two powers get tension +2 |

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
| Combine | 0 | +2 | −1 | 0 |
| Commonwealth | 0 | +1 | −1 | +1 |
| League | +1 | +1 | 0 | −1 |
| Republic | +1 | 0 | 0 | 0 |
| Technate | +2 | 0 | 0 | −1 |
| Union | 0 | 0 | 0 | +1 |
| Directorate | 0 | −1 | +1 | +1 |
| Dominion | 0 | −1 | +2 | 0 |
| Hegemony | 0 | 0 | +2 | −1 |
| Compact | +1 | 0 | +1 | −1 |
| Covenant | 0 | −1 | 0 | +2 |

## Powers nobody plays

For each action, find the power's situation, the first of these that fits, and roll 1D6:

- **War:** at war
- **Tense:** tension 4 or more with anyone
- **Open:** there is a world it could settle
- **Full:** otherwise

If it can't do what the table says, take the next one down, going back to the top after 6.

| 1D6 | War | Tense | Open | Full |
| --- | --- | --- | --- | --- |
| 1 | Build | Build | Survey | Survey |
| 2 | Build | Build | Settle | Research |
| 3 | Attack | Settle | Settle | Research |
| 4 | Attack | Settle | Settle | Build |
| 5 | Attack | Talk | Research | Talk |
| 6 | Settle | By trait | By trait | By trait |

"By trait" depends on its best DM: Explore, Survey; Trade, Talk; War, Build; Unity, Pacify. On a tie take the first of these.

- **Extra actions:** it buys one whenever it would have 5 RU left.
- **Settle:** the world with the highest score:

| The world | Score |
| --- | --- |
| Garden world (trade code Ga) | +4 |
| Rich strike | +3 |
| Liquid water: water 1+ and atmosphere 2-9 | +2 |
| Ruins | +2 |
| Strategic outpost (see below) | +2 |
| A planetoid belt or gas giant | +1 |
| Dense atmosphere (8 or 9) | +1 |
| Water 50-90% (5-9) | +1 |
| Gravity 0.7 to 1.3 g (size 6-9) | +1 |
| Atmosphere 0-1 or 10+, unless it is a strategic outpost | −3 |
| Each parsec from the world it is settled from | −1 |
| Every 3 points of its limit | +1 |

A **strategic outpost** is a stepping stone, if the world has no liquid water or rich strike of its own but settling it brings into Jump range a charted, empty world that has, and that none of the power's worlds reaches yet, or a fuel stop: a world with a gas giant where none of the power's worlds within 2 parsecs has one.

**Stepping stones** get a port built for through traffic: a Class C starport at least, and Class B once the world is a colony. This holds for players too. A Class B port makes the world a comm hub. The port is lost if the world becomes borderland.

- **Talk:** a free world in range first, the biggest. Otherwise the power it has the most tension with.
- **Attack:** the world they quarrel over, otherwise the biggest. It sends half its squadrons, or as many as it takes to match the defenders. It never attacks at worse than even odds, and goes for a capital only with twice the enemy's whole fleet, sending everything.
- **Defend:** everything for a capital, half for a naval base or a disputed world, otherwise a third.

## End game (optional)

At setup, tick any of the endings below. Each has three parts: what sets it off, what happens, and what, if anything, ends it. Each ticked ending begins when its own trigger is met, so several can happen in one history, one after another or at once. An ending never happens twice. With none ticked, the history simply goes on.

### The Reaping

**Trigger:** Once 20 billion people live on the map, 2D6 at the end of each turn: it begins on 10+. Not while the jump drives are down.

**What happens:** An alien power lands on a world along a random edge, at tech level 13 to 18 (12 + 1D6), with twice the biggest fleet on the map (12 squadrons at least). It does not play by the powers' rules: it never talks, settles, researches or makes peace, and gets 3 more squadrons every turn (60 at most). Each turn it strikes up to three times, always at the most populous world within 4 parsecs of its landing or of a world it has already struck, so its reach grows along its trail. A world with a power's fleet to defend it is fought for; a world without one is simply taken. Whatever it takes it razes: the people are gone, the cities stand empty. Within 3 parsecs of each strike, every world with 2 or more population rolls 1D6: on 4+ one population step flees to a world farther from the strike, its own power's first. Powers fighting it make peace and ally more easily (+2 on Peace rolls, +2 toward an alliance); neighbours it spares turn on those it hits (+2 on Relations rolls).

**Goal:** To reap the most populous worlds. It leaves over its edge once the map holds a tenth of the people it held when the Reaping began, or if its fleet is destroyed.

### The stars go out

**Trigger:** Once 75% of the worlds are settled, 1D6 at the end of each turn: it begins on a 6.

**What happens:** One star starts to fail at once, chosen at random. After that, roll 1D6 at each check: on 3+ another star starts to fail, and the number rolled is how many turns until the next check, so about one star every 25 years. A failing star gives 2 turns (10 years) of warning: its system is an Amber Zone (Red if no power holds it) and nobody settles there. Then it goes out. Refugees escape first: 1 population step from an outpost, 2 from a colony, 3 from a core world, each to a different settled world within 4 parsecs, the same power's first, then the nearest. Each world that takes them in gains 1 population, and 1 on its limit if it has no room. Everyone else dies, and the dead system is closed for good. One dying star in six (6 on a second 1D6) is a supernova: every settled world within 1 parsec dies with it, without warning, and stays closed for 100 years, but those stars stay lit. A power that loses its capital moves, or fades away with fewer than 3 worlds.

**Goal:** None. It never stops.

### The great filter

**Trigger:** Once half the worlds are settled, 2D6 at the end of each turn: it begins on 10+.

**What happens:** Physicists everywhere publish the same warning. Research gets +1 for every power from now on. A power at tech level 15 rolls 2D6 each turn: on 10+ it destroys itself. Every world within 2 to 4 parsecs of its capital (2 + 1D6÷3) dies with it, whoever owns it, and stays closed for 100 years. Its other worlds become borderlands.

**Goal:** None. Every power that reaches tech level 15 runs the risk, for the rest of the history.

### The Long Night

**Trigger:** Once half the worlds are settled, 2D6 at the end of each turn: it begins on 10+.

**What happens:** First the drives flicker: they fail 1 to 3 times (1D6: 1–2 once, 3–4 twice, 5–6 three times), each time for one turn longer, with a turn of light between. Then the Long Night falls for 40 + 4 × (1D6 − 1) turns: 200 to 300 years. While the drives are down, every comm line is dark, so every world is out of touch; nobody researches, settles, annexes or attacks; pirate bands neither raid nor spread and nobody hunts them; no power arrives from beyond the map and no natives take to the stars; income is halved. In the night itself, each power loses a tech level on a 1 on 1D6 each turn, down to 9. Every settled world rolls 2D6 plus its environment (+1 for good air and water, −1 for poor, −2 for vacuum or hostile air) each turn: on 3 or less, 1D6: 1–2 it loses 1 population, 3–4 its port runs down a step (−2 on the starport, 3 steps at most), 5–6 its people lose a skill (−1 tech level, 4 at most). And each world except a capital rolls 2D6 plus half its parsecs from the capital: on 13+ it goes its own way and is non-aligned.

**Goal:** To disconnect the worlds. Dawn comes when the night is over: comm lines, trade, research and settlement return, and ports and skills mend one step at a time (5+ on 1D6 a turn). The worlds that left stay gone until someone brings them back.

### Ascension

**Trigger:** The first time a power reaches tech level 15. No roll.

**What happens:** That power stops fighting, talking and settling. Its wars end, its fleet is called home, and nobody makes war or treaties with it. Each turn its outermost worlds, those within 1 parsec of the farthest from the capital, empty: their people move to the nearest of its worlds closer to the capital, which gains 1 population (and 1 on its limit if full), and the rest are gone. The emptied worlds keep their limits, ports and cities: they count as ruins for whoever settles them (+1 on Research). When only the capital is left, it empties too, and a monument stands on it.

**Goal:** To ascend all its people from the map. When the capital is empty the power is gone for good.

### Precursors wake

**Trigger:** Once every precursor ruin on the map has been found (charted by any power). No roll. With this ending in play the map holds at least one precursor ruin for each subsector.

**What happens:** All the ruins switch on at once. Everyone living on a ruin world is gone, and each power that held ruin worlds loses the same share of its fleet as the share of its worlds it lost. A precursor power at tech level 15 holds every ruin world, each with 5 population or more (up to 7), with 20 squadrons plus 3 for each ruin, and governs from the ruin with the most others within 4 parsecs. It is at war with every power that lost a world to it, and with every power it can reach, until its empire is whole. Until then it gets 3 more squadrons every turn (50 at most) and one more attack each turn, and is −2 on Peace rolls. Its old technology gives it +2 in every battle, attacking or defending, for good.

**Goal:** To unify a new precursor empire: at least 5 worlds, each within 2 parsecs of another, all joined to the capital. Then it stops calling for war and becomes a power like any other, if a hard one.

## Licence

These rules are copyright 2026 Markus Broecker and licensed under Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0): you may copy, change and share them, also commercially, if you credit Sector Forge and share your changes under the same licence. Full text: https://creativecommons.org/licenses/by-sa/4.0/

The worlds they are played on come from the Cepheus Engine System Reference Document, Open Game Content under the Open Game License 1.0a. That part keeps its own licence.
