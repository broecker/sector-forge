// A printable report for one year: maps, factions, the big events, and a gazetteer of every system with a short history.
// Everything is black and white: territory is told apart by line patterns, zones by ring styles.
import * as C from './core.ts'
import * as H from './history.ts'
import * as T from './tables.ts'
import { brief } from './campaign.ts'
import { ENDINGS, FORMS, type Ending } from './rules.ts'
import { CORNERS, WILD, across, claims } from './territory.ts'

export interface PrintScope {
  /** Subsector index, or null for all of them. */
  subsector: number | null
}

const S3 = Math.sqrt(3)
const px = (h: C.Hex) => h.q * 1.5
const py = (h: C.Hex) => S3 * (h.r + (h.q & 1) / 2)
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const n = (x: number) => +x.toFixed(3)
const plural = (k: number, one: string, many = one + 's') => `${k.toLocaleString('en')} ${k === 1 ? one : many}`
const people = (w: C.World) => {
  if (!w.population) return 'nobody'
  const k = Math.max(1, w.popModifier) * 10 ** w.population
  return k >= 1e9 ? `${+(k / 1e9).toFixed(1)} billion` : k >= 1e6 ? `${+(k / 1e6).toFixed(1)} million` : k.toLocaleString('en')
}

/** Six line patterns, one per power, that read in black and white. */
const PATTERNS = [
  '<path d="M0 6L6 0" stroke="#000" stroke-width="0.5"/>',
  '<path d="M0 0L6 6" stroke="#000" stroke-width="0.5"/>',
  '<circle cx="3" cy="3" r="0.7" fill="#000"/>',
  '<path d="M0 3H6" stroke="#000" stroke-width="0.5"/>',
  '<path d="M3 0V6" stroke="#000" stroke-width="0.5"/>',
  '<path d="M0 6L6 0M0 0L6 6" stroke="#000" stroke-width="0.4"/>',
]
const patternDefs = (id: string, scale: number) => `<defs>${PATTERNS.map((p, i) => `<pattern id="${id}p${i}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="scale(${n(scale)})">${p}</pattern>`).join('')}<pattern id="${id}wild" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="scale(${n(scale)})"><path d="M0 6L6 0M0 0L6 6" stroke="#000" stroke-width="0.25" stroke-dasharray="1 1"/></pattern></defs>`

/** Which pattern a power gets: by its order among the powers on this page, so six on a page never clash. */
function slots(powers: H.Power[]) { return new Map(powers.map((p, i) => [p.id, i % PATTERNS.length])) }

const hexPoints = (h: C.Hex) => CORNERS.map(([cx, cy]) => `${n(px(h) + cx)},${n(py(h) + cy)}`).join(' ')

/** A map of a block of hexes as SVG, in black and white. `detail` adds names, profiles and hex numbers, as on a subsector map. */
function svgMap(b: H.Board | null, s: H.HState | null, sector: C.Sector, q0: number, r0: number, w: number, h: number, detail: boolean, id: string, slot: Map<number, number>): string {
  const inside = (x: C.Hex) => x.q >= q0 && x.q < q0 + w && x.r >= r0 && x.r < r0 + h
  const x0 = px({ q: q0, r: 0 }) - 1.1, y0 = S3 * r0 - S3 / 2 - 0.1, W = w * 1.5 + 0.7, Hh = h * S3 + S3 / 2 + 0.3
  const out: string[] = [`<svg class="map" viewBox="${n(x0)} ${n(y0)} ${n(W)} ${n(Hh)}" xmlns="http://www.w3.org/2000/svg">`, patternDefs(id, detail ? 0.06 : 0.12)]
  const cells: C.Hex[] = []
  for (let q = q0; q < q0 + w; q++) for (let r = r0; r < r0 + h; r++) cells.push({ q, r })
  // Territory, then the grid, then borders, then worlds.
  const claim = b && s ? claims(b, s) : null
  if (claim) for (const c of cells) {
    const k = claim.get(C.hexId(c))
    if (!k) continue
    const fill = k.owner === WILD ? `url(#${id}wild)` : slot.has(k.owner) ? `url(#${id}p${slot.get(k.owner)})` : ''
    if (fill) out.push(`<polygon points="${hexPoints(c)}" fill="${fill}" stroke="none"/>`)
  }
  out.push(`<g fill="none" stroke="#999" stroke-width="${detail ? 0.02 : 0.03}">${cells.map(c => `<polygon points="${hexPoints(c)}"/>`).join('')}</g>`)
  if (claim) {
    const lines: string[] = []
    for (const c of cells) {
      const me = claim.get(C.hexId(c))?.owner
      if (me === undefined) continue
      for (let i = 0; i < 6; i++) {
        const o = across(c, i), them = claim.get(C.hexId(o))?.owner
        if (them === me) continue
        if (them !== undefined && C.hexId(o) < C.hexId(c) && inside(o)) continue // draw each shared edge once
        const [a, z] = [CORNERS[i], CORNERS[(i + 1) % 6]]
        lines.push(`M${n(px(c) + a[0])} ${n(py(c) + a[1])}L${n(px(c) + z[0])} ${n(py(c) + z[1])}`)
      }
    }
    out.push(`<path d="${lines.join('')}" fill="none" stroke="#000" stroke-width="${detail ? 0.09 : 0.14}" stroke-linecap="round"/>`)
  }
  for (const wd of sector.worlds) {
    if (!inside(wd)) continue
    const x = px(wd), y = py(wd), hw = s?.worlds[wd.id]
    if (detail) out.push(`<text x="${n(x)}" y="${n(y - 0.68)}" class="hexno">${wd.hex}</text>`)
    if (hw?.dark !== undefined) { out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="0.16" fill="#000"/><path d="M${n(x - 0.22)} ${n(y - 0.22)}L${n(x + 0.22)} ${n(y + 0.22)}M${n(x + 0.22)} ${n(y - 0.22)}L${n(x - 0.22)} ${n(y + 0.22)}" stroke="#000" stroke-width="0.04"/>`); continue }
    const r = detail ? 0.17 : 0.2, settled = !!wd.population
    if (wd.zone === 'R') out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="0.62" fill="none" stroke="#000" stroke-width="${detail ? 0.07 : 0.1}"/>`)
    if (wd.zone === 'A') out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="0.62" fill="none" stroke="#000" stroke-width="${detail ? 0.045 : 0.07}" stroke-dasharray="0.12 0.09"/>`)
    if (wd.size === 0 && detail) out.push([[-0.12, -0.04], [0.02, -0.11], [0.11, 0.02], [-0.04, 0.08], [0.08, 0.12]].map(([dx, dy]) => `<circle cx="${n(x + dx)}" cy="${n(y + dy)}" r="0.035" fill="#000"/>`).join(''))
    else if (s && !settled) out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${r * 0.45}" fill="#fff" stroke="#000" stroke-width="0.03"/>`)
    else out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${wd.hydro && wd.atmosphere > 1 ? '#000' : '#fff'}" stroke="#000" stroke-width="${detail ? 0.035 : 0.05}"/>`)
    const capital = s && hw && hw.owner >= 0 && s.powers[hw.owner].capital === wd.id && s.powers[hw.owner].ended === null
    if (capital) out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r + 0.12)}" fill="none" stroke="#000" stroke-width="0.04"/>`)
    if (!detail) continue
    out.push(`<text x="${n(x)}" y="${n(y - 0.3)}" class="port">${wd.starport}</text>`)
    if (wd.gasGiants) out.push(`<circle cx="${n(x + 0.42)}" cy="${n(y - 0.32)}" r="0.06" fill="#000"/>`)
    if (wd.base) out.push(`<text x="${n(x - 0.42)}" y="${n(y - 0.26)}" class="base">${wd.naval && wd.scout ? '★▲' : wd.naval ? '★' : wd.pirate ? 'P' : '▲'}</text>`)
    if (hw?.monument || (b?.config.endgame?.includes('precursors') && b.luck.get(wd.id)!.site === 'ruins' && hw?.known.length)) out.push(`<path d="M${n(x + 0.3)} ${n(y - 0.1)}l0.08 0.3h-0.16z" fill="${hw?.monument ? '#000' : '#fff'}" stroke="#000" stroke-width="0.025"/>`)
    if (settled || !s) out.push(`<text x="${n(x)}" y="${n(y + 0.44)}" class="${wd.population >= 9 ? 'name big' : 'name'}">${esc(wd.population >= 9 ? wd.name.toUpperCase() : wd.name)}</text><text x="${n(x)}" y="${n(y + 0.66)}" class="uwp">${wd.uwp}</text>`)
    else if (hw?.known.length) out.push(`<text x="${n(x)}" y="${n(y + 0.44)}" class="name dim">${esc(wd.name)}</text>`)
  }
  if (!detail && s) for (const p of H.living(s)) {
    const c = b!.base.get(p.capital)!
    if (inside(c)) out.push(`<text x="${n(px(c))}" y="${n(py(c) - 0.55)}" class="realm">${esc(p.name)}</text>`)
  }
  out.push('</svg>')
  return out.join('')
}

/** Three or four sentences on what happened to a system, up to this year. */
function story(s: H.HState, w: C.World): string {
  const h = s.worlds[w.id], ev = s.events.filter(e => e.worlds.includes(w.id))
  const owner = h?.pop && h.owner >= 0 ? s.powers[h.owner] : undefined, out: string[] = []
  if (h?.dark !== undefined) out.push(`Its star went out in ${h.dark}.`)
  if (h?.settled != null && h.settled > 0) out.push(`Settled in ${h.settled}${h.why ? `, ${h.why}` : ''}.`)
  else if (h?.native) out.push(`Home of the ${h.native}, who were here first.`)
  else if (h?.settled === 0) out.push('Settled before the history begins.')
  const big = ev.filter(e => e.kind !== 'colony' || !e.title.endsWith('settled')).filter(e => e.weight >= 2).sort((x, y) => y.weight - x.weight || y.year - x.year).slice(0, 2).sort((x, y) => x.year - y.year)
  for (const e of big) out.push(`${e.year}: ${e.title}.`)
  if (h?.dark !== undefined) out.push('Nothing lives there now.')
  else if (owner) out.push(`Now ${owner.capital === w.id ? 'the capital' : h.pop >= 7 ? 'a core world' : h.pop >= 4 ? 'a colony' : 'an outpost'} of the ${owner.name}, home to ${people(w)}.`)
  else if (h?.band !== undefined) out.push(`Now held by the ${s.bands[h.band].name}.`)
  else if (h?.border !== undefined) out.push(`A borderland since ${h.border}: nobody governs it.`)
  else if (h?.pop) out.push(`Now non-aligned, home to ${people(w)}.`)
  else if (h?.razed !== undefined) out.push(`Reaped in ${h.razed}; empty since.`)
  else if (h?.emptied !== undefined) out.push(`Emptied by an Ascension in ${h.emptied}; its cities still stand.`)
  else if (h?.known.length) out.push('Charted, but nobody lives there.')
  else out.push('Nobody has charted it yet.')
  if (h?.monument) out.push(`A monument of the ${h.monument.name} stands there.`)
  return out.slice(0, 4).join(' ')
}

function entry(s: H.HState | null, w: C.World): string {
  const h = s?.worlds[w.id], owner = s && h?.pop && h.owner >= 0 ? s.powers[h.owner] : undefined
  const codes = w.trade.join(' '), zone = w.zone === 'A' ? 'Amber Zone' : w.zone === 'R' ? 'Red Zone' : ''
  const facts = [w.population ? `${people(w)}` : '', w.population ? `${T.GOVERNMENTS[w.government]}, law ${w.law}` : '', w.population ? `TL ${w.tech}` : '', codes, zone,
    w.gasGiants ? plural(w.gasGiants, 'gas giant') : '', w.naval ? 'naval base' : '', w.scout ? 'scout base' : '', w.pirate ? 'pirates' : ''].filter(Boolean).join(' · ')
  return `<div class="entry"><div class="head"><b>${esc(w.name)}</b><span>${w.hex}</span><code>${w.uwp}</code><i>${owner ? esc(owner.short) : h?.band !== undefined ? 'Pirates' : w.population ? 'Non-aligned' : ''}</i></div>
    <p class="facts">${esc(facts)}</p>${s ? `<p>${esc(story(s, w))}</p>` : ''}</div>`
}

/** The whole report as one HTML document. */
export function printHtml(b: H.Board | null, s: H.HState | null, sector: C.Sector, scope: PrintScope, css: string): string {
  const m = sector.shape, year = s ? `Year ${s.year}` : 'As the book rolls it'
  const subs = scope.subsector === null ? sector.subsectors.map((_, i) => i) : [scope.subsector]
  const living = s ? H.living(s).sort((x, y) => y.worlds - x.worlds) : []
  const slot = slots(living)
  const legend = living.length ? `<div class="legend">${living.map(p => `<span><svg viewBox="0 0 12 8" class="sw">${patternDefs(`lg${p.id}`, 0.6)}<rect width="12" height="8" fill="url(#lg${p.id}p${slot.get(p.id)})" stroke="#000" stroke-width="0.6"/></svg>${esc(p.name)}</span>`).join('')}<span><svg viewBox="0 0 12 8" class="sw">${patternDefs('lgw', 0.6)}<rect width="12" height="8" fill="url(#lgwwild)" stroke="#000" stroke-width="0.6"/></svg>Borderland</span></div>` : ''
  const key = `<p class="key">● world with water &nbsp; ○ dry or airless &nbsp; ◎ capital &nbsp; dashed ring Amber Zone &nbsp; solid ring Red Zone &nbsp; ★ naval base &nbsp; ▲ scout base &nbsp; • gas giant &nbsp; ✕ dead star${b?.config.endgame?.includes('precursors') ? ' &nbsp; △ precursor ruin' : ''}</p>`
  const parts: string[] = []
  // Cover: title, overview map, the state of things.
  const total = sector.worlds.reduce((t, w) => t + (w.population ? Math.max(1, w.popModifier) * 10 ** w.population : 0), 0)
  parts.push(`<section class="cover"><h1>${esc(sector.name)} ${C.areaName(sector.config.size)}</h1><p class="sub">${year}${scope.subsector !== null ? ` · ${esc(sector.subsectors[scope.subsector])} subsector` : ''} · seed “${esc(sector.config.seed)}” · ${plural(sector.worlds.length, 'system')}, ${total >= 1e9 ? `${+(total / 1e9).toFixed(1)} billion` : `${Math.round(total / 1e6)} million`} people</p>
    ${svgMap(b, s, sector, 0, 0, m.w, m.h, false, 'ov', slot)}${legend}`)
  if (b && s) {
    const x = brief(b, s, sector)
    parts.push(`<p>${esc(x.summary)}</p>`)
    if (s.ends && Object.keys(s.ends).length) parts.push(`<h2>The end game</h2>${(Object.entries(s.ends) as [Ending, H.EndState][]).map(([k, e]) => `<p><b>${ENDINGS[k].name}</b>, since ${e.year}${e.over !== undefined && e.over <= s.year ? `, over in ${e.over}` : ''}.</p>`).join('')}`)
    parts.push(`<h2>Where things stand</h2><ul class="notes">${x.situation.map(nn => `<li><b>${esc(nn.title)}.</b> ${esc(nn.text)}</li>`).join('')}</ul></section>`)
    // Factions.
    parts.push(`<section><h2>The powers</h2><table><thead><tr><th>Power</th><th>Government</th><th>Capital</th><th>Worlds</th><th>TL</th><th>Fleet</th><th>RU</th><th>Since</th></tr></thead><tbody>${living.map(p => `<tr><td>${esc(p.name)}</td><td>${p.role ? (p.role === 'interloper' ? 'Alien' : 'Precursor') : FORMS[p.gov].noun}</td><td>${esc(sector.world(p.capital)?.name ?? '')}</td><td>${p.worlds}</td><td>${p.tech}</td><td>${p.fleet}</td><td>${p.income}</td><td>${p.founded}</td></tr>`).join('')}</tbody></table>
      ${x.powers.map(pp => `<p>${esc(pp.text)}</p>`).join('')}
      ${s.powers.some(p => p.ended !== null) ? `<p class="dim">Gone: ${s.powers.filter(p => p.ended !== null).map(p => `${esc(p.name)} (${p.founded}–${p.ended})`).join(', ')}.</p>` : ''}
      <h2>Important events</h2><ol class="events">${s.events.filter(e => e.weight >= 3).map(e => `<li><span>${e.year}</span><b>${esc(e.title)}.</b> ${esc(e.text)}</li>`).join('')}</ol></section>`)
  } else parts.push('</section>')
  // One page per subsector: its map, then its gazetteer.
  for (const i of subs) {
    const q0 = (i % m.cols) * C.SUB_W, r0 = Math.floor(i / m.cols) * C.SUB_H
    const worlds = sector.worlds.filter(w => C.subsectorIndex(w, m) === i).sort((x, y) => x.hex.localeCompare(y.hex))
    parts.push(`<section class="sub"><h2>Subsector ${'ABCDEFGHIJKLMNOP'[i]}: ${esc(sector.subsectors[i])}</h2><p class="sub">${year} · ${plural(worlds.length, 'system')}</p>
      ${svgMap(b, s, sector, q0, r0, C.SUB_W, C.SUB_H, true, `s${i}`, slot)}${legend}${key}</section>
      <section class="gaz"><h3>Gazetteer: ${esc(sector.subsectors[i])}</h3><div class="entries">${worlds.map(w => entry(s, w)).join('')}</div></section>`)
  }
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(sector.name)} ${year}</title><style>${css}</style></head><body class="print">${parts.join('')}</body></html>`
}

/** Styles for the printed report: black on white, sized for A4 or Letter. */
export const PRINT_CSS = `
@page{margin:14mm 12mm}
.print{color:#000;background:#fff;font:10pt/1.35 Barlow,"Helvetica Neue",Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact;color-scheme:light}
.print h1{font-size:22pt;margin:0}.print h2{font-size:14pt;margin:14pt 0 4pt;border-bottom:1.5pt solid #000}.print h3{font-size:12pt;margin:0 0 6pt}
.print p{margin:3pt 0}.print .sub{color:#333;margin:2pt 0 8pt}.print .dim{color:#555}
.print section{break-after:page}.print section:last-child{break-after:auto}.print section.sub{break-inside:avoid}
.print svg.map{display:block;width:100%;max-height:205mm;margin:6pt 0}.print .cover svg.map{max-height:150mm}
.print svg text{font-family:"Barlow Condensed","Arial Narrow",sans-serif;text-anchor:middle;fill:#000}
.print .hexno{font-size:0.17px;fill:#555}.print .port{font-size:0.3px;font-weight:600}.print .base{font-size:0.22px}.print .name{font-size:0.24px;font-weight:500}.print .name.big{font-weight:700}.print .name.dim{fill:#666}
.print .uwp{font-size:0.18px}.print .realm{font-size:0.75px;font-weight:700;paint-order:stroke;stroke:#fff;stroke-width:0.2px}
.print .legend{display:flex;flex-wrap:wrap;gap:4pt 14pt;margin:4pt 0}.print .legend span{display:flex;align-items:center;gap:5pt}.print .sw{width:22pt;height:14pt}
.print .key{font-size:8.5pt;color:#333}
.print table{border-collapse:collapse;width:100%;margin:4pt 0 8pt}.print th,.print td{border-bottom:0.5pt solid #999;padding:2pt 4pt;text-align:left;font-size:9pt}.print th{border-bottom:1pt solid #000}
.print ul.notes{padding-left:12pt;margin:2pt 0}.print ul.notes li{margin:2pt 0}
.print ol.events{list-style:none;padding:0;columns:2;column-gap:14pt;font-size:8.5pt}.print ol.events li{break-inside:avoid;margin:0 0 3pt}.print ol.events span{font-weight:600;margin-right:4pt}
.print .entries{columns:2;column-gap:14pt}.print .entry{break-inside:avoid;margin:0 0 7pt;font-size:9pt}
.print .entry .head{display:flex;gap:6pt;align-items:baseline;border-bottom:0.5pt solid #000}.print .entry code{font-family:"Barlow Condensed","Arial Narrow",sans-serif;font-size:10pt;letter-spacing:.03em}.print .entry i{margin-left:auto;font-style:normal;color:#333}
.print .entry .facts{color:#333;font-size:8.5pt}
.print th,.print td{height:auto}.print ul.notes li{padding:0;border:0}.print h2{margin-top:14pt}
`
