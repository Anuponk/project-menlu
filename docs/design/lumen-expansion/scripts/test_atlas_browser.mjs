/**
 * Offline smoke for the generated editorial atlas. No application, accounts,
 * HTTP server or game grids. Dependency: Playwright with Chromium installed.
 * Run from anywhere: node scripts/test_atlas_browser.mjs
 * CHROMIUM_EXECUTABLE and PLAYWRIGHT_MODULE can override local installations.
 * --allow-partial is only for in-progress atlases, never final acceptance.
 */
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { realpathSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const defaultAtlas = fileURLToPath(new URL('../atlas/html/Lumen-Atlas-Chapitres-03-10.html', import.meta.url))
const partial = process.argv.includes('--allow-partial')
const file = realpathSync(process.argv.slice(2).find(arg => !arg.startsWith('--')) ?? defaultAtlas)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}),
})

const context = await browser.newContext({
  viewport: { width: 393, height: 852 },
  isMobile: true,
  deviceScaleFactor: 1,
  hasTouch: true,
  offline: true,
  serviceWorkers: 'block',
})
const network = []
const errors = []
const external = /^https?:\/\//i
await context.route(external, route => route.abort('internetdisconnected'))
context.on('request', request => { if (external.test(request.url())) network.push(request.url()) })
const page = await context.newPage()
page.on('pageerror', error => errors.push(error.message))
const loc = id => page.locator('#' + id)
const buttons = page.locator('#tiles button[data-id]')
const text = s => s.replace(/\s+/gu, ' ').trim()
const stripAccents = value => value.normalize('NFD').replace(/\p{M}/gu, '')
const assertCount = async (...gold) => assert.equal(await buttons.count(), gold[0], gold[1])
const selectChapter = chapter => loc('chapter').selectOption(String(chapter.number))
const selectAdventure = adventure => loc('adventure').selectOption(adventure.id)
const tile = c => page.locator(`#tiles button[data-id="${c.id}"]`)
const hasPanel = async item => assert.equal(text(await page.locator('#panel h2').innerText()), text(item.name))

async function assertMobileFits(description) {
  const size = await page.evaluate(() => ({
    layout: window.innerWidth,
    root: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }))
  assert.equal(size.layout, 393, 'mobile layout viewport')
  assert.ok(size.root <= 393 && size.body <= 393, `${description}: horizontal overflow ${JSON.stringify(size)}`)
}

try {
  await page.goto(pathToFileURL(file).href, { waitUntil: 'load' })
  assert.equal(new URL(page.url()).protocol, 'file:')
  const data = JSON.parse(await loc('dataset').textContent())
  const chapters = data.filter(x => x.adventures.length)
  const adventures = chapters.flatMap(x => x.adventures)
  const figures = adventures.flatMap(x => x.constellations)
  assert.ok(figures.length, 'atlas embeds at least one figure')
  if (!partial) {
    assert.deepEqual(chapters.map(x => x.number), [3, 4, 5, 6, 7, 8, 9, 10])
    assert.equal(adventures.length, 80)
    assert.equal(figures.length, 800)
    assert.ok(chapters.every(x => x.adventures.length === 10))
    assert.ok(adventures.every(x => x.constellations.length === 10))
  }
  assert.match(await loc('totals').innerText(), new RegExp(`^${figures.length} constellations`))
  assert.equal(await loc('chapter').locator('option').count(), chapters.length + 1)

  // Navigate across chapter and adventure boundaries, including the latest chapter.
  const current = chapters.at(-1)
  await selectChapter(current)
  assert.equal(await loc('adventure').locator('option').count(), current.adventures.length + 1)
  assert.equal(await loc('adventure').inputValue(), current.adventures[0].id)
  await assertCount(current.adventures[0].constellations.length, 'chapter defaults to its first adventure')
  const chosenAdventure = current.adventures.at(-1)
  await selectAdventure(chosenAdventure)
  const subset = chosenAdventure.constellations
  await assertCount(subset.length, 'chosen adventure contents')
  const featured = subset[0]
  assert.equal(await tile(featured).count(), 1)
  await assertMobileFits('chapter and adventure filters')

  // Search by stable ID plus accent-insensitive name, empty state and density.
  await loc('search').fill(featured.id.toLowerCase())
  await assertCount(1, 'unique case-insensitive ID')
  await hasPanel(featured)
  const accented = subset.find(c => stripAccents(c.name) !== c.name) ?? featured
  await loc('search').fill(stripAccents(accented.name).toLowerCase())
  assert.equal(await tile(accented).count(), 1, 'accent-insensitive name')
  await loc('search').fill('__aucune_constellation__')
  await assertCount(0, 'unmatched filter')
  assert.match(await loc('tiles').innerText(), /Aucun résultat/u)
  await loc('search').fill('')
  await loc('density').selectOption('dense')
  await assertCount(subset.filter(c => c.figure.starCount >= 30).length, 'density >= 30')
  await loc('density').selectOption('airy')
  await assertCount(subset.filter(c => c.figure.starCount < 30).length, 'density < 30')
  await loc('density').selectOption('')

  // Compare ordinary tiles. Three exposed slots; selection overflow drops oldest.
  const compareSamples = subset.slice(0, 4)
  assert.ok(compareSamples.length >= 2, 'at least two comparison samples')
  await loc('compareToggle').click()
  assert.equal(await loc('compareToggle').getAttribute('aria-pressed'), 'true')
  for (const sample of compareSamples) {
    await tile(sample).click()
    assert.equal(await tile(sample).getAttribute('aria-pressed'), 'true')
  }
  assert.equal(await page.locator('#comparison article').count(), Math.min(3, compareSamples.length))
  assert.deepEqual(await page.locator('#comparison article h3').allTextContents(), compareSamples.slice(-3).map(c => c.name))
  await assertMobileFits('comparison panels')
  await loc('clear').click()
  assert.equal(await page.locator('#comparison article').count(), 0)
  assert.equal(await loc('clear').isVisible(), false)
  await loc('compareToggle').click()

  // Timeline 0,1,10 verifies stars and edges from the embedded reference data.
  await tile(featured).click()
  await hasPanel(featured)
  const svg = page.locator('#graph svg')
  const lines = svg.locator('line')
  const stars = svg.locator('circle[fill]:not([fill="none"])')
  const assertReveal = async step => {
    const keyFigure = featured.figure
    assert.equal(await lines.count(), keyFigure.segments.filter(e => e.reveal <= step).length, 'stage edges: ' + step)
    assert.equal(await stars.count(), keyFigure.stars.filter(e => e.reveal <= step).length, 'stage stars: ' + step)
    assert.match(await loc('stepLabel').innerText(), new RegExp(`${step} / 10`, 'u'))
  }
  await loc('zero').click()
  await assertReveal(0)
  assert.equal(await svg.getAttribute('aria-label'), 'Aucun tracé révélé')
  await loc('step').focus()
  await loc('step').press('ArrowRight')
  assert.equal(await loc('step').inputValue(), '1')
  await assertReveal(1)
  assert.ok(await lines.count(), 'stage one contains at least one visible edge')
  await loc('ten').click()
  await assertReveal(10)
  assert.equal(await svg.getAttribute('aria-label'), featured.alt)

  await loc('storyTab').click()
  const sheet = text(await loc('panel').innerText())
  for (const item of [featured.latin, featured.region, featured.star, featured.legend,
    featured.trivia, featured.anecdote, featured.alt, 'Imaginaire']) {
    assert.ok(sheet.includes(text(item)), 'sheet contains ' + item.slice(0, 65))
  }
  assert.equal(await loc('storyTab').getAttribute('aria-pressed'), 'true')
  await assertMobileFits('complete short sheet')

  // Open a sourced sheet without visiting the external source itself.
  const sourced = figures.find(c => c.sources.length)
  if (sourced) {
    await selectChapter(chapters.find(c => c.number === sourced.chapter))
    await loc('adventure').selectOption(sourced.adventureId)
    await tile(sourced).click()
    await loc('storyTab').click()
    assert.deepEqual(await loc('panel').locator('a').evaluateAll(nodes => nodes.map(n => n.getAttribute('href'))),
      sourced.sources.map(s => s.url))
    await assertMobileFits('sourced sheet')
  }
  assert.deepEqual(errors, [], 'no uncaught page JavaScript errors')
  assert.deepEqual(network, [], 'no HTTP or HTTPS requests under offline routing')
  console.log(`PASS file:// Chromium 393×852 offline: ${chapters.length} chapitres, ${adventures.length} aventures, ${figures.length} constellations ; 0 requête réseau. Filtres, comparaison, niveaux 0/1/10 et fiches OK.`)
} finally {
  await context.close()
  await browser.close()
}
