import { nameOf, type Pt, type Space } from '../world'

// Compact rows for the handbook. Runs are continuous within one layer and row.
// Keep design markers out of the measured ground changes and material counts.
export function planningNotes(s: Space, room: string) {
  const results: string[] = []
  const d = s.design
  const title = room === 'world' ? '城镇' : s.label
  const coord = ({ x, z }: Pt, y?: number) =>
    'X ' +
    x +
    ' ' +
    (s.initial ? 'Y ' : 'Z ') +
    z +
    (y === undefined ? '' : ' ' + (s.initial ? 'Z ' : 'Y ') + y)
  const note = (what: string, where: string) => results.push(title + ' · ' + what + '　' + where)
  for (const zone of s.zones)
    if (zone.name.startsWith('栖息地 · ')) note(zone.name, coord(zone) + ' · ' + zone.w + ' × ' + zone.d)
  if (!d) return results
  for (const f of d.flags || []) note(f.action + ' · ' + f.name, coord(f, f.y))
  if (d.center) note('中心入口', coord(d.center))
  for (const l of d.lines || []) {
    const pts = l.points.filter((p, i, a) => {
      const first = a[i - 1],
        last = a[i + 1]
      return (
        !first ||
        !last ||
        first.x + last.x !== 2 * p.x ||
        first.z + last.z !== 2 * p.z ||
        first.y + last.y !== 2 * p.y
      )
    })
    note(l.kind + ' · ' + l.points.length + ' 节点', pts.map((p) => coord(p, p.y)).join(' → '))
  }
  const cells = [...(d.voxels || [])].sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x)
  for (let i = 0; i < cells.length; ) {
    const v = cells[i++]
    while (
      i < cells.length &&
      cells[i].y === v.y &&
      cells[i].z === v.z &&
      cells[i].id === v.id &&
      cells[i].x === cells[i - 1].x + 1
    )
      i++
    const last = cells[i - 1]
    const label = v.id === -1 ? '挖空' : v.id === 0 ? '引水' : '铺设 · ' + nameOf(v.id)
    note(label + ' × ' + (last.x - v.x + 1), coord(v, v.y + 1) + (last === v ? '' : ' 至 X ' + last.x))
  }
  return results
}
