// Works out which power each hex belongs to and turns that into shapes the map can draw at any zoom.
import * as C from './core.ts'
import { bandsOf, frontier, living, warBetween, type Board, type HState } from './history.ts'

export interface Realm { id: number; colour: number; /** Born on the map, so drawn hatched. */ hatched: boolean; name: string; fill: Path2D; /** The same hexes split in two: claimed by an interior world, or by a world on the frontier. */ inner: Path2D; edge: Path2D; border: Path2D; /** The part of the border that faces an enemy. */ front: Path2D; x: number; y: number; worlds: number }

const S3 = Math.sqrt(3)
export const WILD = -2
/** Corners of a hex of radius 1, and the neighbour across each edge (corner i to i+1). */
export const CORNERS = [[1, 0], [0.5, S3 / 2], [-0.5, S3 / 2], [-1, 0], [-0.5, -S3 / 2], [0.5, -S3 / 2]]
export const across = (h: C.Hex, i: number): C.Hex => {
  const low = h.q & 1
  return [{ q: h.q + 1, r: h.r + low }, { q: h.q, r: h.r + 1 }, { q: h.q - 1, r: h.r + low }, { q: h.q - 1, r: h.r + low - 1 }, { q: h.q, r: h.r - 1 }, { q: h.q + 1, r: h.r + low - 1 }][i]
}

/** Borderlands, whoever or whatever runs them. */
export interface Wilds { fill: Path2D; border: Path2D; bands: { name: string; x: number; y: number }[] }

/** A hex goes to the nearest settled world, up to 1 parsec away, or 2 for worlds of a million people or more. Owner WILD is borderland. */
export function claims(b: Board, s: HState): Map<string, { h: C.Hex; owner: number; rank: number; id: string }> {
  const claim = new Map<string, { h: C.Hex; owner: number; rank: number; id: string }>()
  for (const [id, w] of Object.entries(s.worlds)) {
    if (!w.pop) continue
    const c = b.base.get(id)!
    for (const h of C.hexesWithin(c, w.pop >= 6 ? 2 : 1, b.stars.shape)) {
      const rank = C.distance(c, h) * 20 - w.pop, key = C.hexId(h)
      if (rank < (claim.get(key)?.rank ?? Infinity)) claim.set(key, { h, owner: w.border !== undefined ? WILD : w.owner, rank, id })
    }
  }
  return claim
}

export function realms(b: Board, s: HState): { land: Realm[]; wilds: Wilds } {
  const claim = claims(b, s)
  const out = new Map<number, Realm>(), centre = new Map<number, [number, number, number]>()
  for (const p of living(s)) out.set(p.id, { id: p.id, colour: p.colour, hatched: !p.from, name: p.name, fill: new Path2D(), inner: new Path2D(), edge: new Path2D(), border: new Path2D(), front: new Path2D(), x: 0, y: 0, worlds: p.worlds })
  const wilds: Wilds = { fill: new Path2D(), border: new Path2D(), bands: bandsOf(s).map(x => { const w = b.base.get(x.base)!; return { name: x.name, x: w.q * 1.5, y: S3 * (w.r + (w.q & 1) / 2) } }) }
  const edgy = new Map<string, boolean>(), onEdge = (id: string) => edgy.get(id) ?? edgy.set(id, frontier(b, s, id)).get(id)!
  for (const { h, owner, id } of claim.values()) {
    const realm = owner === WILD ? { ...wilds, front: wilds.border } : out.get(owner)
    if (!realm) continue
    const x = h.q * 1.5, y = S3 * (h.r + (h.q & 1) / 2), m = centre.get(owner) ?? [0, 0, 0]
    centre.set(owner, [m[0] + x, m[1] + y, m[2] + 1])
    for (const path of 'inner' in realm ? [realm.fill, onEdge(id) ? realm.edge : realm.inner] : [realm.fill]) {
      CORNERS.forEach(([cx, cy], i) => i ? path.lineTo(x + cx, y + cy) : path.moveTo(x + cx, y + cy))
      path.closePath()
    }
    for (let i = 0; i < 6; i++) {
      const other = claim.get(C.hexId(across(h, i)))?.owner
      if (other === owner) continue
      const line = other !== undefined && other >= 0 && out.has(other) && warBetween(s, owner, other) ? realm.front : realm.border
      // Drawn a little inside the edge, so that two powers' borders lie side by side.
      const [a, z] = [CORNERS[i], CORNERS[(i + 1) % 6]], k = 0.93
      line.moveTo(x + a[0] * k, y + a[1] * k)
      line.lineTo(x + z[0] * k, y + z[1] * k)
    }
  }
  // The label goes on the claimed hex nearest the middle, so it never lands in someone else's space.
  for (const realm of out.values()) {
    const m = centre.get(realm.id)
    if (!m) continue
    let best = Infinity
    for (const { h, owner } of claim.values()) if (owner === realm.id) {
      const x = h.q * 1.5, y = S3 * (h.r + (h.q & 1) / 2), far = (x - m[0] / m[2]) ** 2 + (y - m[1] / m[2]) ** 2
      if (far < best) { best = far; realm.x = x; realm.y = y }
    }
  }
  return { land: [...out.values()].filter(x => centre.has(x.id)), wilds }
}
