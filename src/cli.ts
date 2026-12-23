// Add --year 150 [--powers 1-6] [--run 1] for a simulated history, printed as a campaign start.
// node src/cli.ts [--seed NAME] [--size 1x1|2x1|2x2|3x2|3x3|4x4] [--density rift|sparse|standard|dense] [--layout even|clustered] [--zones rolled|all|none] [--json] [--endgame interloper,darkness,filter,night,ascension,precursors]
import { parseArgs } from 'node:util'
import { DENSITY_DM, LAYOUTS, SIZES, Sector, exportSector, newConfig, sectorText, type Density, type Layout, type Rules, type Size } from './core.ts'
import { Board, YEARS, begin, sectorAt, step } from './history.ts'
import { campaignText } from './campaign.ts'
import { ENDINGS, type Ending } from './rules.ts'

const { values: v } = parseArgs({
  options: {
    seed: { type: 'string', default: 'first light' }, size: { type: 'string', default: '2x2' }, density: { type: 'string', default: 'standard' }, layout: { type: 'string', default: 'even' },
    zones: { type: 'string', default: 'rolled' }, json: { type: 'boolean', default: false },
    year: { type: 'string' }, endgame: { type: 'string' }, powers: { type: 'string', default: '3' }, run: { type: 'string', default: '1' },
  },
})
const fail = (msg: string): never => { console.error(msg); process.exit(1) }
if (!(v.density in DENSITY_DM)) fail(`Unknown density "${v.density}". Use rift, sparse, standard or dense.`)
if (!SIZES.includes(v.size as Size)) fail(`Unknown size "${v.size}". Use ${SIZES.join(', ')}.`)
if (!LAYOUTS.includes(v.layout as Layout)) fail(`Unknown layout "${v.layout}". Use even or clustered.`)
if (!['rolled', 'all', 'none'].includes(v.zones)) fail(`Unknown zones "${v.zones}". Use rolled, all or none.`)

const g = Sector.generate({ ...newConfig(v.seed, v.density as Density, v.size as Size, v.layout as Layout), rules: { zones: v.zones as Rules['zones'] } })
if (v.year !== undefined) {
  const year = Number(v.year), run = Number(v.run)
  if (!Number.isInteger(year) || year < 0) fail('Give the year as a whole number, such as 150.')
  if (!Number.isInteger(run)) fail('Give the run as a whole number.')
  let b!: Board
  const endgame = (v.endgame ?? '').split(',').filter(Boolean) as Ending[]
  for (const k of endgame) if (!(k in ENDINGS)) fail(`Unknown ending "${k}". Use ${Object.keys(ENDINGS).join(', ')}.`)
  try { b = new Board(g, { powers: Number(v.powers), run, ...(endgame.length ? { endgame } : {}) }) } catch (e) { fail((e as Error).message) }
  let s = begin(b)
  while (s.year + YEARS <= year) s = step(b, s)
  const now = sectorAt(b, s)
  process.stdout.write(v.json ? JSON.stringify({ ...exportSector(now), history: { config: b.config, state: s } }, null, 1) + '\n' : campaignText(b, s, now))
} else process.stdout.write(v.json ? JSON.stringify(exportSector(g), null, 1) + '\n' : sectorText(g))
