type Put = (x: number, z: number, y: number, id: number, r?: number, tint?: string) => void

// Origin is the upper-left corner of the inset floor plan at 23:13.
// Interior floor is y=0. "top" is the walking surface in the glass lantern.
export function beaconInterior(put: Put, top: number) {
  const blue = '#91acd0',
    brown = '#67412d',
    black = '#434959',
    white = '#fff9f4'
  const brick = (x: number, z: number, y: number) => put(x, z, y, 1104, 0, brown)
  const clapboard = (x: number, z: number, y: number) => put(x, z, y, 1106, 0, blue)

  // 22:52–23:58. Reception hatch, service corridor and two doors to the kitchen.
  for (let y = 1; y <= 5; y++) {
    for (const z of [7, 8]) clapboard(4, z, y)
    if (y > 3) for (const z of [9, 10]) clapboard(4, z, y)
    if (y >= 4) for (let x = 1; x <= 3; x++) brick(x, 7, y)
    for (let x = 1; x <= 10; x++) {
      // Recessed shelves in the brick wall, with the exterior boards behind.
      if (y === 3 && x === 5) put(x, 3, y, 1380)
      else if ((y === 3 && (x === 7 || x === 8)) || (y === 2 && (x === 8 || x === 9))) put(x, 3, y, 1853)
      else brick(x, 3, y)
    }
    for (const z of [1, 2, 3]) put(11, z, y, 1100)
    brick(11, 6, y)
    if (y > 2) {
      for (const z of [4, 5]) brick(11, z, y)
      for (const x of [12, 13]) clapboard(x, 6, y)
    }
  }
  for (const z of [9, 10]) put(4, z, 1, 451, 1, blue)
  for (const z of [4, 5]) put(11, z, 1, 1799, 1)
  for (const x of [12, 13]) put(x, 6, 1, 1589)
  for (const x of [1, 2, 3]) put(x, 7, 1, 1730, 0, white)
  put(3, 7, 2, 1325, 2)
  put(3, 8, 1, 1374)
  put(1, 4, 1, 1770)
  put(2, 5, 5, 2079)
  put(2, 5, 4, 651)

  // 23:59–25:40. The shell leaves four floor openings over a dry trench.
  // Four ovens, lit in two batches, produce the steam. The lids sit on
  // coloured blocks, and the row of small lights faces up like menu cards.
  for (const x of [5, 10]) put(x, 6, 1, 1102, 0, brown)
  for (let i = 0; i < 4; i++) {
    const x = 6 + i
    put(x, 6, -1, 1302, i < 2 ? 1 : 3)
    put(x, 6, 1, [1013, 1197, 1038, 1078][i])
    put(x, 6, 2, 1635)
    put(x, 7, 2, 618, 0, brown)
  }
  for (let x = 5; x <= 10; x++) {
    put(x, 7, 1, 1730, 0, brown)
    for (const z of [5, 6, 7]) {
      const corner = (x === 5 || x === 10) && z !== 6
      if (corner) put(x, z, 5, 2079)
      else if ((x + z) % 2) put(x, z, 5, 1209)
      put(x, z, 4, 663, 0, brown)
      put(x, z, 3, z === 6 && [5, 8, 10].includes(x) ? 651 : (x + z) % 2 ? 776 : 1203)
    }
  }
  put(5, 7, 2, 1826)
  put(10, 7, 2, 2064)

  // 26:00. Two differently coloured dispensers with sinks, generators
  // and different lids. The two uppermost supports in the video are temporary.
  for (const z of [8, 9]) {
    const tint = z === 8 ? brown : black
    for (const y of [1, 2]) put(14, z, y, 1730, 1, tint)
    put(13, z, 1, 1640, 1, tint)
    put(13, z, 2, 1849, 1, tint)
    if (z === 8) put(13, z, 3, 1472, 1, brown)
    else put(13, z, 3, 1635, 1)
  }
  put(13, 10, 1, 1623, 1)
  put(13, 10, 2, 1566)

  // 26:22. Pair two antique tables to make each 2×2 tabletop. Back-to-back
  // sofas separate the two booths. The aisle runs across the room at z=9.
  for (const x of [5, 9]) {
    put(x, 11, 1, 1511, 3)
    put(x + 3, 11, 1, 1511, 1)
    for (const z of [11, 12]) put(x + 1, z, 1, 1501)
  }
  put(6, 11, 2, 1825)
  put(7, 12, 2, 2064)
  put(10, 12, 2, 1830)
  put(11, 11, 2, 1566)
  put(13, 12, 1, 1530)
  for (const [x, z, y] of [
    [7, 10, 4],
    [9, 9, 3],
    [10, 10, 5],
  ]) {
    for (let h = y + 1; h <= 5; h++) put(x, z, h, 2079)
    put(x, z, y, 1346)
  }

  // 27:34–29:17. Two garden-facing windows in the cook's 4×5 room.
  put(12, 1, 1, 1510)
  put(14, 1, 1, 1511, 0, '#468577')
  put(14, 2, 1, 459)
  put(14, 2, 2, 2064)
  for (const z of [3, 4]) {
    put(15, z, 1, 1639, 1, white)
    put(15, z, 2, z === 3 ? 1304 : 1303, 1)
  }
  put(15, 5, 1, 1730, 0, white)
  put(15, 5, 2, 1301)
  put(14, 5, 1, 1640, 2, white)
  put(16, 3, 3, 2086, 1)
  put(16, 4, 3, 1740, 1)

  // 21:01–22:30. Local electricity supply below the lantern. The four
  // suspended spotlights face outwards, with two strings flanking each.
  for (const x of [12, 13, 14]) put(x, 3, top - 2, 1849)
  for (const x of [11, 15]) put(x, 3, top - 2, 605)
  for (let r = 0; r < 4; r++) {
    const dx = [0, -1, 0, 1][r],
      dz = [1, 0, -1, 0][r]
    for (const i of [-1, 0, 1]) put(13 + 2 * dx + i * dz, 3 + 2 * dz - i * dx, top + 2, i ? 1380 : 1381, r)
  }
  put(13, 3, top + 2, 1346, 0, white)
  put(15, 2, top, 1650, 1, white)
  put(15, 2, top + 1, 1676, 1, white)
  put(14, 2, top, 1552, 3, white)
  put(15, 4, top, 1553, 1, white)
  put(14, 5, top, 1530)
  put(12, 4, top, 1652, 2, white)
  put(11, 3, top, 1654, 3, white)
  put(12, 3, top, 459, 3, white)
  put(12, 3, top + 1, 2064)
  put(11, 2, top, 623)
}
