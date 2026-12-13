import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { PNG } from 'pngjs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
const port = Number(process.env.TEST_PORT || 5197),
  origin = 'http://127.0.0.1:' + port
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: port } })
server.stderr.pipe(process.stderr)
const ready = once(server.stdout, 'data')
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.setDefaultTimeout(11000)
const watch = (p) => {
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.log('pageerror', e.message)
  })
}
watch(page)
const btn = (name, p = page) => p.getByRole('button', { name, exact: true }).first()
const tap = async (name, p) => btn(name, p).click()
const shot = async (name, p = page) => {
  await p.waitForTimeout(450)
  await p.screenshot({ path: '.cache/' + name + '.png' })
}
const close = () => tap('关闭')
const getProject = async () =>
  page.evaluate(
    async () =>
      new Promise((resolve, reject) => {
        let r = indexedDB.open('pokopia-builds')
        r.onsuccess = () => {
          const get = r.result.transaction('projects').objectStore('projects').get(localStorage.lastProject)
          get.onsuccess = () => resolve(get.result)
          get.onerror = () => reject(get.error)
        }
      }),
  )
const awaitSaved = async () => {
  await page.waitForTimeout(250)
  await page.locator('.project small').getByText('已保存').waitFor()
}
try {
  fs.mkdirSync('.cache', { recursive: true })
  await ready
  await page.goto(origin)
  await page.locator('.swatch img[src]').first().waitFor()
  await shot('home')
  const before = await getProject()
  const wordmark = await page
    .locator('.wordmark')
    .first()
    .evaluate((el) =>
      Array.from(el.children, (part) => [getComputedStyle(part).fontFamily, getComputedStyle(part).color]),
    )
  assert.match(wordmark[0][0], /Fredoka/)
  assert.match(wordmark[1][0], /Nunito/)
  assert.notEqual(wordmark[0][1], wordmark[1][1])
  await tap('镜头与实机对照')
  await tap('街景')
  await tap('收起镜头')
  await shot('street')
  await tap('镜头与实机对照')
  await page.locator('input[aria-label="实机画面"]').setInputFiles('.cache/street.png')
  await page.locator('.compare img').waitFor()
  await page.locator('.compareSlider input').press('ArrowRight')
  assert.equal(await page.locator('.compareSlider input').inputValue(), '51')
  await tap('结束对照')
  await tap('镜头与实机对照')
  await tap('标准')
  await tap('收起镜头')
  console.log('brand and camera comparison passed')
  await tap('俯视图')
  await shot('flat')
  await tap('3D 建造')
  await tap('漫游')
  await shot('walk')
  await page.keyboard.down('w')
  await page.waitForFunction(
    () => {
      const z = document.querySelector('.coords div').textContent.match(/Z (\d+)/)
      return z && Number(z[1]) <= 65
    },
    {},
    { timeout: 13000 },
  )
  await page.keyboard.up('w')
  await shot('inside')
  await page.keyboard.press('Escape')
  await page.keyboard.press('f')
  await tap('白天 · 切换光照')
  await tap('黄昏 · 切换光照')
  await shot('night')
  await tap('夜晚 · 切换光照')
  await tap('施工手册')
  await shot('bill')
  await page.locator('.dialog input[aria-label="库存 1046"]').fill('12')
  await awaitSaved()
  assert.equal((await getProject()).stock['1046'], 12)
  await page.locator('.dialog input[aria-label="库存 1046"]').fill('0')
  await awaitSaved()
  const [csv] = await Promise.all([page.waitForEvent('download'), tap('导出 CSV')])
  assert.match(fs.readFileSync(await csv.path(), 'utf8'), /木地板/)
  await tap('施工步骤')
  await shot('steps')
  const [png] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.dialog a[download]').click(),
  ])
  assert.ok(fs.statSync(await png.path()).size > 2000)
  await page.pdf({ path: '.cache/handbook.pdf', printBackground: true, preferCSSPageSize: true })
  assert.ok(fs.statSync('.cache/handbook.pdf').size > 40000)
  await close()
  console.log('views, bill, inventory, CSV, PNG and printable PDF passed')
  await tap('俯视图')
  await tap('木地板')
  await page.mouse.click(843, 487)
  await awaitSaved()
  const edits = await getProject()
  assert.equal(edits.spaces.world.plan.items.length, before.spaces.world.plan.items.length + 1)
  await tap('撤销 ⌘Z')
  await awaitSaved()
  assert.equal((await getProject()).spaces.world.plan.items.length, before.spaces.world.plan.items.length)
  await tap('重做 ⇧⌘Z')
  await awaitSaved()
  assert.equal((await getProject()).spaces.world.plan.items.length, edits.spaces.world.plan.items.length)
  await page.reload()
  await awaitSaved()
  assert.equal((await getProject()).spaces.world.plan.items.length, edits.spaces.world.plan.items.length)
  console.log('edit, undo, redo and IndexedDB reload passed')
  await tap('手机查看')
  await tap('开启临时分享')
  const share = page.locator('.share a')
  await share.waitFor({ timeout: 4000 })
  const url = await share.getAttribute('href')
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  watch(phone)
  await phone.goto(url)
  await phone.locator('.sheet img[src]').waitFor({ timeout: 6500 })
  await phone.locator('.stepnav select').selectOption('3')
  await shot('mobile', phone)
  assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await tap('标记本步已完成', phone)
  await page.waitForTimeout(2600)
  assert.equal((await getProject()).done.length, 1)
  const payload = await (await phone.request.get(url.replace('/s/', '/data/'))).json()
  assert.ok(payload.guide.pages.length > 0)
  assert.ok(!('spaces' in payload.guide))
  assert.ok(!JSON.stringify(payload.guide).includes('data:image/'))
  assert.equal((await phone.request.get(new URL('/api/terrain', url).href)).status(), 404)
  assert.equal((await phone.request.get(new URL('/api/design/library', url).href)).status(), 404)
  assert.equal((await phone.request.get(url.replace(/.$/, url.endsWith('x') ? 'y' : 'x'))).status(), 404)
  await tap('关闭局域网分享')
  await btn('开启临时分享').waitFor()
  assert.equal(
    await phone.request.get(url, { timeout: 1500 }).then(
      (r) => r.ok(),
      () => false,
    ),
    false,
  )
  await phone.close()
  await close()
  console.log('temporary LAN mobile page and progress sync passed')
  for (const [i, name] of [
    '暗沉沉海边',
    '凸隆隆山地',
    '亮晶晶空岛',
    '空空镇',
    '冒泡泡海底',
    '云岛',
    '干巴巴荒野',
  ].entries()) {
    await page.locator('.mapSelect').click()
    if (i === 0) await shot('maps')
    await page.locator('.maps button').filter({ hasText: name }).first().click()
    await awaitSaved()
    assert.equal((await getProject()).map, (i + 1) % 7)
  }
  await page.locator('.mapSelect').click()
  await tap('从初始地形新建')
  await page.keyboard.press('f')
  await tap('蓝图')
  await page.locator('.scheme').nth(1).click()
  await page.mouse.click(535, 271)
  await awaitSaved()
  assert.ok((await getProject()).spaces.world.plan.items.length >= 300)
  await shot('tea')
  console.log('7 maps and tea district placement passed')
  await page.locator('.project button').click()
  const [backup] = await Promise.all([page.waitForEvent('download'), tap('导出备份')])
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'plan.json',
      mimeType: 'application/json',
      buffer: fs.readFileSync(await backup.path()),
    })
  await awaitSaved()
  assert.ok((await getProject()).spaces.world.plan.items.length >= 300)
  await page.locator('.project button').click()
  await tap('校准')
  const image = new PNG({ width: 100, height: 100 })
  image.data.fill(185)
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'map.png', mimeType: 'image/png', buffer: PNG.sync.write(image) })
  await tap('点选两个地标')
  await page.mouse.click(714, 445)
  await page.mouse.click(803, 445)
  await tap('固定第一个点并校准比例')
  await awaitSaved()
  assert.ok((await getProject()).spaces.world.photo.scale !== 2.4)
  console.log('JSON transfer and photo calibration passed')
  await page.locator('.mapSelect').click()
  await tap('从初始地形新建')
  await page.keyboard.press('f')
  await tap('套组')
  await tap('叶子小家套组')
  await page.mouse.click(845, 486)
  await awaitSaved()
  await tap('选择')
  await page.mouse.click(851, 493)
  await tap('布置室内 · 1F')
  await tap('自然风椅子')
  await page.mouse.click(831, 500)
  await awaitSaved()
  const placed = await getProject(),
    room = Object.keys(placed.spaces).find((k) => k !== 'world')
  assert.ok(room && placed.spaces[room].plan.items.length === 1)
  await tap('回到城镇')
  await tap('俯视图')
  await page.locator('.mapSelect').click()
  await tap('从初始地形新建')
  await page.keyboard.press('f')
  await tap('蓝图')
  await page.locator('.scheme').nth(2).click()
  await page.mouse.click(432, 184)
  await awaitSaved()
  assert.ok((await getProject()).spaces.world.plan.items.length > 500)
  await shot('city')
  await tap('剖切与楼层')
  await tap('下一层')
  await page.locator('.layers label').click()
  await shot('city-open')
  console.log('kit interiors, modern town, cutaway passed')
  // Exercise the picker even on a checkout without any personal terrain files.
  const available = await (await page.request.get(origin + '/api/terrain')).json()
  assert.equal(available.length, 7)
  await page.route('**/api/terrain', (route) => route.fulfill({
    json: available.map((_, i) => ({ surface: i === 0, solid: i === 0 })),
  }))
  await page.route('**/api/terrain/0/*', (route) => {
    const solid = route.request().url().endsWith('/solid')
    return route.fulfill({
      json: {
        format: 'xyz-v1',
        datum: solid ? 29 : 59,
        rows: Array(240).fill((solid ? '1d002' : '3b15d').repeat(240)),
        materials: { 2: { id: 1001, name: '普通土' }, 349: { id: 0, name: '海水' } },
      },
    })
  })
  const oldKey = (await getProject()).key
  await tap('初始地图')
  await page.locator('.terrainReadout').getByText('海水').waitFor()
  await tap('去除流体')
  await page.locator('.terrainReadout').getByText('普通土').waitFor()
  assert.match(await page.locator('.terrainReadout').innerText(), /Z 29/)
  assert.equal((await getProject()).key, oldKey)
  await tap('新建方案')
  await awaitSaved()
  const terrainProject = await getProject()
  assert.notEqual(terrainProject.key, oldKey)
  assert.equal(terrainProject.spaces.world.initial.datum, 29)
  assert.equal(terrainProject.spaces.world.plan.items.length, 0)
  assert.equal(await page.locator('.stage').innerText(), '初始地形')
  console.log('initial terrain preview, variant switch and independent project passed')
  assert.deepEqual(errors, [])
} catch (err) {
  console.log('status', (await page.locator('body').innerText()).slice(-410))
  await shot('fail')
  throw err
} finally {
  await browser.close()
  server.kill()
}
