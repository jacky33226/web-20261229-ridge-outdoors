// Run against the local site or the public Pages URL in a fresh Chrome context.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const url = process.argv[2] || 'http://127.0.0.1:49168/'
const widths = (process.env.WIDTHS || '1440,390,768,320,1024').split(',').map(Number)
const errors = []
async function check(browser, width) {
  const page = await browser.newPage({
    viewport: { width, height: width > 800 ? 930 : 844 },
    reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(6000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url() + ' ' + r.status())
  })
  const loc = (s) => page.locator(s)
  const act = (a, root = '') =>
    loc(root + ' [data-act="' + a + '"]:visible')
      .first()
      .click()
  const leave = () => act('close')
  const nav = async (a) => {
    if (width <= 1120) {
      await act('menu')
      await act(a, 'dialog')
    } else await act(a, 'header')
  }
  const lang = async (i) => {
    await act('drop:lang-menu')
    await act('lang:' + i, '#lang-menu')
  }
  const fit = async (label) => {
    const dims = await page.evaluate(() =>
      [document.scrollingElement, ...document.querySelectorAll('dialog[open] .body')].map(
        (el) => el.scrollWidth - el.clientWidth,
      ),
    )
    assert(
      dims.every((n) => n <= 1),
      label + ' ' + width + ' overflow ' + dims,
    )
    assert(!/undefined|NaN/.test(await loc('body').innerText()))
  }
  const snap = async (key) => {
    if (process.env.SHOTS)
      await page.screenshot({ path: process.env.SHOTS + '/ridge-' + width + '-' + key + '.png' })
  }
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 45000 })
    await loc('.grid .card').first().waitFor()
    assert.equal(await loc('.grid .card').count(), 8)
    assert.equal(
      await page.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0)),
      true,
    )
    await fit('home')
    await snap('home')
    await act('scene')
    assert.equal(await loc('dialog .row').count(), 3)
    await act('item:tent', 'dialog')
    await fit('tent')
    const photo = await loc('dialog .preview img').evaluate((el) => {
      const parent = el.parentElement.getBoundingClientRect()
      const pic = el.getBoundingClientRect()
      return pic.top >= parent.top - 1 && pic.bottom <= parent.bottom + 1
    })
    assert(photo, 'cropped product image')
    await snap('tent')
    await act('fav:tent', 'dialog')
    await act('pack:tent')
    await act('back')
    await leave()
    await act('drop:sort-menu')
    await act('sort:low')
    assert.equal(await loc('.card').count(), 9)
    assert.equal(await loc('.card').first().getAttribute('data-act'), 'item:flask')
    await act('cat:packs', '.filters')
    assert.equal(await loc('.card').count(), 2)
    await nav('best')
    assert.equal(await loc('.card').count(), 3)
    await nav('new')
    assert.equal(await loc('.card').count(), 3)
    await fit('new')
    await lang(1)
    await fit('new-en')
    await page.reload()
    await loc('[lang="en"] .grid').waitFor()
    assert.equal(await loc('html').getAttribute('lang'), 'en')
    await fit('english')
    await snap('en')
    if (await loc('header .saved-head').isVisible()) await act('favorite', 'header')
    else {
      await act('menu')
      await act('favorite', 'dialog')
    }
    assert.equal(await loc('dialog .row').count(), 1)
    await leave()
    await act('search')
    await loc('#search').fill('xyz-missing')
    assert.equal(await loc('#results .row').count(), 0)
    await loc('#search').fill('保溫瓶')
    assert.equal(await loc('#results .row').count(), 1)
    await act('item:flask', 'dialog')
    await act('inc:detail')
    await act('add:flask')
    await loc('dialog [data-act=checkout]').waitFor()
    await fit('bag')
    assert.equal(await loc('dialog .summary strong').innerText(), 'NT$1,660')
    await act('dec:flask')
    await loc('dialog .qty span').filter({ hasText: /^1$/ }).waitFor()
    await leave()
    await page.reload()
    await act('bag', 'header')
    assert.equal(await loc('dialog .summary strong').innerText(), 'NT$880')
    await act('checkout')
    await loc('input[value=pickup]').check()
    assert.equal(await loc('#totals strong').innerText(), 'NT$780')
    await snap('checkout')
    await act('confirm')
    await loc('dialog .receipt').waitFor()
    assert.equal(await loc('#panel-title').innerText(), 'Demo order created')
    await leave()
    await act('history', 'footer')
    assert.equal(await loc('.receipt').count(), 1)
    await leave()
    await lang(2)
    await loc('[lang="ja"] .grid').waitFor()
    await fit('japanese')
    await snap('ja')
    await nav('list')
    assert.equal(await loc('.checkrow').count(), 1)
    await act('preset:night')
    await act('preset:night')
    await loc('.checkrow').nth(5).waitFor()
    assert.equal(await loc('.checkrow').count(), 6)
    await loc('.checkrow input').first().check()
    await loc('#custom input').fill('<img onerror=bad()>予備の服')
    await loc('#custom button').click()
    await loc('.checkrow').nth(6).waitFor()
    assert.equal(await loc('.checkrow').count(), 7)
    assert.equal(await loc('.checkrow').last().locator('img').count(), 0)
    await fit('packing')
    await snap('list')
    if (process.env.SHOTS && width === 1440)
      await page.pdf({ path: process.env.SHOTS + '/ridge-print.pdf', format: 'A4' })
    await act('listBag')
    await loc('dialog [data-act=checkout]').waitFor()
    assert.equal(await loc('dialog .row').count(), 5)
    assert.equal(await loc('dialog .summary strong').innerText(), 'NT$9,600')
    await leave()
    await page.goto(url + '#gear/lantern/en')
    assert.match(await loc('dialog .description h2').innerText(), /Ember Camp lantern/)
    await page.keyboard.press('Escape')
    await loc('dialog').waitFor({ state: 'hidden' })
    await act('explore')
    await act('cat:all', '.filters')
    await page.waitForFunction(() => [...document.images].every((i) => i.naturalWidth > 0))
    assert.equal(await loc('.card').count(), 9)
    await fit('all')
    console.log(
      'PASS',
      width,
      'px · zh, en, ja · catalog, search, favorites, packing, checkout, storage, deep link',
    )
  } catch (err) {
    console.error('Failed', width, await page.title(), (await loc('body').innerText()).slice(-550))
    await snap('failed')
    throw err
  } finally {
    await page.close()
  }
}
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    for (const width of widths) await check(browser, width)
    assert.deepEqual(errors, [])
    console.log('No page errors or HTTP failures.')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
