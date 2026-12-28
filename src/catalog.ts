import { interiorItems } from './beaconInteriorItems'
import { marine } from './beacon'
import habitats from './design/habitats.json'
import facts from './facts.json'
export type Item = {
  id: number
  name: string
  size: number[]
  yield?: number
  needs?: Record<string, number>
  paint?: boolean
  get: string
  kind: string
  color: string
  cat: string
  kit?: string
  rooms?: number
  proxy?: boolean
}
export const cats = ['全部', '方块', '建筑', '家具', '自然', '套组', '壁纸', '扩展']
export const catalog: Record<number, Item> = {}
export const list: Item[] = []
function group(cat: string, kind: string, s: string) {
  for (const pair of s.split(' ')) {
    const [k, c] = pair.split(':')
    const id = +k
    const f = (facts as Record<string, Omit<Item, 'id' | 'kind' | 'color' | 'cat'>>)[k]
    if (!f) throw Error('缺失材料 ' + id)
    list.push((catalog[id] = { ...f, id, cat, kind, color: '#' + c }))
  }
}
group('方块', 'grass', '1002:c1d657')
group('方块', 'soil', '1001:b27a49')
group('方块', 'rock', '1007:aaa99e')
group('方块', 'wood', '1046:e5b06d 1042:b87a42')
group('方块', 'brick', '1105:c66242')
group('方块', 'stone', '1076:a1a5a3')
group('方块', 'plaster', '1100:fff1cf')
group('方块', 'cotton', '1136:f7f6fa')
group('方块', 'sand', '1010:f6da88')
group('建筑', 'log', '1483:99633b')
group('建筑', 'window', '1544:89cddd')
group('建筑', 'roof', '1409:d96238')
group('建筑', 'fence', '679:b47740')
group('建筑', 'stair', '1405:c78848')
group('建筑', 'door', '2057:965632')
group('自然', 'tree', '710:72aa3e 1229:418756 1235:64a844')
group('自然', 'flower', '2533:fffbdb 1214:ff9eb8 2559:c396e0 765:f5f2e0 439:ed78aa')
group('自然', 'bush', '1201:67ae3b')
group('自然', 'rock', '1292:828475')
group('自然', 'lily', '1221:95c960')
group('家具', 'pot', '2051:e88452')
group(
  '家具',
  'light',
  '1521:465652 3381:424e51 1703:566167 2050:595443 1353:be692c 449:b1422a 1330:d2ac65 1622:eee0c8 1538:db974b 2101:f2cb84 2105:eac799 1280:e5853e',
)
group('建筑', 'window', '1859:87c3e6 452:f6dbac')
group('建筑', 'door', '451:9c5232 2058:518b9b 2059:805643 1368:bb8755')
group('建筑', 'roof', '1977:677480 1981:64a988 454:5892ad 564:be5d58')
group('建筑', 'ridge', '1407:d55e34 1975:586778 1969:605964 453:578399')
group('建筑', 'fence', '561:af7839 562:fbe3b3 1520:a99e94')
group('建筑', 'stair', '1398:999691 1476:bf7057 1809:b6b6aa 530:d3c499')
group('建筑', 'ladder', '1369:85532f')
group('家具', 'bed', '1326:efba69 464:b8744d 1833:bc754c')
group('家具', 'table', '1324:dcad69 1340:c4894c 466:aa6741 2048:7b9e97 2088:da9c61')
group('家具', 'chair', '1328:e6bd71 465:ad6642 1985:9d663e 2046:618c79 1338:d09244')
group('家具', 'bench', '2047:5a877d 1351:587178 1517:9d9b8e 1339:b67945')
group('家具', 'chest', '2045:c28346')
group('家具', 'fireplace', '1723:b89b80')
group('家具', 'cake', '1830:ed989c')
group('家具', 'vine', '1557:528246')
group('方块', 'wood', '1187:eacc93 1152:ba8752 1059:a86a37 695:b77c45 1414:9b6636')
group(
  '方块',
  'stone',
  '1196:dcceb5 1044:d3c8b6 1119:b7aea1 1121:f3e8cf 1120:a7a4a1 1154:f5f7f1 1181:c79980 1171:b6ae9f 1061:999994 1147:ccbc97 1519:bdbaa9',
)
group('方块', 'brick', '1104:949180 1052:d78765 1055:e5ccad')
group('方块', 'plaster', '696:f4daa0 1135:e3e4d8 502:a0bece 1148:788a90 1163:495475 1115:969e9e 694:efc6a3')
group('方块', 'soil', '1004:946644 1005:be7956 1006:7d5438')
group('方块', 'rock', '1009:616164 1040:a96447')
group('壁纸', 'paper', '2661:b78356 2663:dfb57f 2660:a7a9a4 2665:e29878 2664:ede2cc 2667:48518b')
group('建筑', 'roof', '455:b9484b 456:b9484b 457:b9484b 470:c4534b 1391:f4eadb')
group('建筑', 'window', '1858:a1d7dd 666:a1d7dd')
group('建筑', 'door', '1522:e2ccad 2060:a7cdd4')
group('建筑', 'fence', '1384:c2d2de 1628:526370')
group('建筑', 'coastal', '664:b07544 1375:c29568 1913:d5cab8 1914:d5cab8 1915:d5cab8 2070:b27842 2085:b08766')
group('方块', 'wood', '1106:c58a55')
group('方块', 'brick', '1108:ba8c66')
group('方块', 'stone', '1035:b0a594')
group('自然', 'coastal', '1322:8f8883 1323:918782')
group(
  '家具',
  'coastal',
  '443:e76353 1374:aa5e38 1378:9b6636 1379:f6e1b3 1396:a48861 1410:f3efd9 1416:bd413e 1425:c58f58 1813:dfdfd6 2078:945e33',
)
group('建筑', 'coastal', '1404:e3e1d9')
for (const item of interiorItems) list.push((catalog[item.id] = item))
function kit(
  id: number,
  name: string,
  size: number[],
  color: string,
  needs: Record<string, number>,
  kit: string,
  rooms: number,
  level: number,
) {
  list.push(
    (catalog[id] = {
      id,
      name,
      size,
      color,
      cat: '套组',
      kind: 'kit',
      needs,
      kit,
      rooms,
      yield: 1,
      get: '商店 · 干巴巴荒野 Lv.' + level,
    }),
  )
}
kit(-1, '叶子小窝套组', [2, 2, 1], '#9dc854', { 结实的树枝: 3, 叶子: 3 }, '15 分钟 · 2 只 · 建造或工匠', 0, 3)
kit(
  -2,
  '叶子小屋套组',
  [3, 3, 3],
  '#97c053',
  { 叶子: 15, 木材: 15 },
  '1 小时 · 4 只 · 建造或工匠、伐木',
  0,
  2,
)
kit(
  -3,
  '叶子小家套组',
  [5, 3, 4],
  '#73ad61',
  { 叶子: 20, 石头: 20, 木材: 20 },
  '次日 · 6 只 · 建造或工匠、伐木、飞翔',
  1,
  4,
)
kit(
  -4,
  '叶子豪宅套组',
  [8, 5, 5],
  '#5aa582',
  { 叶子: 25, 石头: 25, 藤蔓绳: 25, 木材: 25 },
  '次日 · 8 只 · 建造或工匠、伐木、飞翔、栽培',
  2,
  5,
)
export const festive = { red: '#bf3738', green: '#516936', white: '#fff9f4' }
export const paints = [
  '',
  '#db6147',
  '#e59c36',
  '#f7d560',
  '#73af56',
  '#468577',
  '#5288be',
  '#a581c3',
  '#eda1ac',
  '#eee8d9',
  '#67412d',
  '#434959',
  ...Object.values(festive),
  ...Object.values(marine),
]
const paintNames = [
  '原色',
  '红',
  '橙',
  '黄',
  '绿',
  '青',
  '蓝',
  '紫',
  '粉',
  '米白',
  '棕',
  '黑',
  '砖红',
  '松绿',
  '雪白',
  '藏青',
  '酒红',
  '白',
  '棕砖',
  '深棕',
  '浅灰绿',
  '银白',
  '象牙白',
]
export const paintName = (tint: string) => paintNames[paints.indexOf(tint)] ?? tint
export function size(id: number, r = 0) {
  const [w, h, d] = catalog[id].size
  return r % 2 ? [d, h, w] : [w, h, d]
}

// Unmeasured parts are explicit planning markers. They have no invented recipes.
function placeholder(id: number, name: string) {
  if (!id || catalog[id]) return
  const kind = /灯|蜡烛|火炬|篝火/.test(name)
    ? 'light'
    : /草$|苔藓$/.test(name)
      ? 'bush'
      : /花$/.test(name)
        ? 'flower'
        : 'marker'
  const item: Item = {
    id,
    name,
    kind,
    cat: '扩展',
    proxy: true,
    size: [1, 1, 1],
    get: '规划占位 · 尺寸、用料与获取方式待核',
    color: kind === 'light' ? '#f2b848' : kind === 'bush' ? '#679d46' : '#849ba8',
  }
  list.push((catalog[id] = item))
}
export const facilities: Record<number, string> = {
  1377: '火力发电机',
  1378: '水力发电机',
  1379: '风力发电机',
  1396: '电线杆',
  1922: '无线输电箱',
  1463: '铁轨',
  1457: '缆车搭乘处',
  1469: '电梯搭乘处',
  1382: '洒水器',
  1800: '出水口',
  1297: '炽热岩石',
  1298: '冰冷岩石',
  1299: '沙沙岩石',
  1300: '潮湿岩石',
  1778: '篝火',
  1096: '冰块',
  1698: '空调',
}
for (const [k, name] of Object.entries({
  ...facilities,
  1231: '三角树的树桩',
  1333: '自然风衣柜',
  1360: '豪华梳妆台',
  1304: '平底锅',
  1373: '垃圾桶',
  1528: '展示台',
  1332: '自然风矮柜',
  1768: '画布（崭新）',
  1561: '箭头指示牌',
  778: '精致花篱',
}))
  placeholder(+k, name)
for (const h of habitats) for (const it of h.items) placeholder(it.id, it.name)
