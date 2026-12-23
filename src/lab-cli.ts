// node src/lab-cli.ts [--n 100] [--powers 3] [--size 2x2] [--density standard] [--layout even|clustered] [--endgame interloper,night,...] [growth=1 battle=1 ...]
// A table's name adds a DM to it. A number's name replaces it. See NUMBERS and TABLES in rules.ts.
import { parseArgs } from 'node:util'
import { DENSITY_DM, LAYOUTS, SIZES, maxPowers, type Density, type Layout, type Size } from './core.ts'
import { Lab, type Result } from './lab.ts'
import { ENDINGS, FORMS, NUMBERS, TABLES, type Ending, type Tweaks } from './rules.ts'

const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { n: { type: 'string', default: '100' }, powers: { type: 'string', default: '3' }, size: { type: 'string', default: '2x2' }, density: { type: 'string', default: 'standard' }, layout: { type: 'string', default: 'even' }, endgame: { type: 'string', default: '' } } })
const fail = (msg: string): never => { console.error(msg); process.exit(1) }
const tweaks: Tweaks = {}
for (const p of positionals) {
  const [key, value] = p.split('=')
  if (!(key in NUMBERS) && !(key in TABLES)) fail(`Unknown rule "${key}". Use one of: ${[...Object.keys(NUMBERS), ...Object.keys(TABLES)].join(', ')}`)
  if (!value || !Number.isInteger(Number(value))) fail(`Give ${key} a whole number, such as ${key}=1`)
  tweaks[key as keyof Tweaks] = Number(value)
}
const n = Number(v.n)
if (!SIZES.includes(v.size as Size)) fail(`Use --size ${SIZES.join(', ')}`)
const size = v.size as Size, powers = Number(v.powers)
if (!LAYOUTS.includes(v.layout as Layout)) fail('Use --layout even or clustered')
const endgame = v.endgame.split(',').filter(Boolean) as Ending[]
for (const k of endgame) if (!(k in ENDINGS)) fail(`Use --endgame with any of ${Object.keys(ENDINGS).join(', ')}`)
if (!(n >= 1) || !(Number.isInteger(powers) && powers >= 1 && powers <= maxPowers(size)) || !(v.density in DENSITY_DM)) fail(`Use --n 100, --powers 1 to ${maxPowers(size)}, --density rift, sparse, standard or dense`)
const run = (t: Tweaks) => { const lab = new Lab({ density: v.density as Density, size, powers, layout: v.layout as Layout, endgame }, t); while (lab.done < n) lab.next(); return lab.result() }
const results = positionals.length ? [run({}), run(tweaks)] : [run({})]
const pct = (a: number[]) => a.map(x => `${Math.round(x * 100)}%`).join(' '), one = (x: number) => x.toFixed(1)
const rows: [string, (r: Result) => string][] = [
  ['First contact (year)', r => String(r.contact ?? 'never')], ['First war (year)', r => String(r.firstWar ?? 'never')],
  ['Settled, year 50/100/150/200', r => pct(r.settled)], ['Largest power, same years', r => pct(r.largest)], ['Powers, same years', r => r.powers.map(one).join(' ')],
  ['Wars', r => one(r.wars)], ['Years a war lasts', r => one(r.warYears)], ['Battles', r => one(r.battles)], ['Attacks that succeed', r => pct([r.captured])],
  ['Borderland worlds, same years', r => r.borderlands.map(one).join(' ')], ['Pirate bands, same years', r => r.bands.map(one).join(' ')], ['Raids', r => one(r.raids)],
  ['Migrations', r => one(r.migrations)], ['Population lost to war', r => one(r.warLosses)], ['Worlds above / below start, year 150', r => `${one(r.drawn)} / ${one(r.scarred)}`],
  ['Powers fallen', r => one(r.fallen)], ['Secessions', r => one(r.secessions)], ['Worlds breaking away', r => one(r.breakaways)], ['Best tech level, year 100', r => one(r.tech)],
  ['Leader of year 50 still ahead in 150', r => pct([r.first])], ...Object.entries(FORMS).map(([g, f]): [string, (r: Result) => string] => [`Fortune of a ${f.noun} (1 is fair)`, r => r.forms[Number(g)].fortune.toFixed(2)]),
]
console.log(`${n} histories of 200 years, ${powers} powers, ${size} subsectors, ${v.density} density${v.layout === 'clustered' ? ', clustered' : ''}${positionals.length ? `\n${''.padEnd(40)}${'standard'.padEnd(22)}${positionals.join(' ')}` : ''}`)
for (const [label, f] of rows) console.log(label.padEnd(40) + results.map(r => f(r).padEnd(22)).join(''))
