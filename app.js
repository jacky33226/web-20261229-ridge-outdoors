import { resume, sameEntry, update, unsaved, watch } from './storage.js'
import { languages, labels, categories, copy, products } from './catalog.js?v=2'

const $ = (s) => document.querySelector(s)
const panel = $('#panel')
const item = (id) => products.find((p) => p.id === id)
const escapeText = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
let state = await resume()
let linkLanguage = null
const translate = (a) => a[state.lang]
const t = (key) => translate(copy[key])
const price = (n) => 'NT$' + n.toLocaleString('en-US')
const weight = (n) =>
  n < 1000
    ? n + ' g'
    : (n / 1000).toLocaleString(languages[state.lang], { maximumFractionDigits: 3 }) + ' kg'
const title = (p) => p.model + ' ' + translate(p.name)
const count = (b = state.bag) => Object.values(b).reduce((a, v) => a + v, 0)
const total = (b) => Object.entries(b).reduce((a, [id, n]) => a + item(id).price * n, 0)
const presets = {
  night: ['tent', 'summit', 'sleep', 'lantern', 'cook', 'flask'],
  picnic: ['chair', 'table', 'flask', 'cook'],
  hike: ['daypack', 'flask'],
}
const view = {
  cat: 'all',
  mode: 'featured',
  order: 'default',
  stack: [],
  query: '',
  draft: '',
  receipt: null,
  qty: 1,
  method: 'delivery',
}
let timer
function toast(text) {
  clearTimeout(timer)
  const n = $('#toast')
  ;(panel.open ? panel : document.body).append(n)
  n.textContent = text
  n.classList.add('show')
  timer = setTimeout(() => n.classList.remove('show'), 2400)
}
function storageNotice() {
  return unsaved()
    ? `<div class="save-warning" role="alert"><span>${t('storage')}</span>${btn('retry', t('retry'))}</div>`
    : ''
}
function refresh(next) {
  if (linkLanguage !== null) next.lang = linkLanguage
  const old = state
  state = next
  const changed = (key) => JSON.stringify(old[key]) !== JSON.stringify(state[key])
  const language = old.lang !== state.lang
  if (language) render()
  else {
    counters()
    if (changed('fav')) {
      for (const el of document.querySelectorAll('#catalog .fav')) {
        const id = el.dataset.act.split(':')[1]
        if (el.getAttribute('aria-pressed') !== String(state.fav.includes(id)))
          el.outerHTML = favorite(item(id))
      }
    }
    const header = $('header')
    if (unsaved() && !header.querySelector('.save-warning'))
      header.insertAdjacentHTML('beforeend', storageNotice())
    if (!unsaved()) header.querySelector('.save-warning')?.remove()
  }
  if (!panel.open) return
  const k = current().split(':')[0]
  if (k === 'checkout' && view.submitting) return
  if (k === 'checkout' && !count()) {
    show('bag', true)
    return
  }
  const needsUpdate =
    language ||
    Boolean(panel.querySelector('.save-warning')) !== unsaved() ||
    (['bag', 'checkout'].includes(k) && changed('bag')) ||
    (['favorite', 'item'].includes(k) && changed('fav')) ||
    (['list', 'item'].includes(k) && changed('pack')) ||
    (k === 'history' && changed('orders'))
  if (needsUpdate) draw(true)
}
async function commit(action) {
  const { value, accepted } = await update(action)
  refresh(value)
  if (unsaved()) $('#toast').classList.remove('show')
  return accepted
}

const paths = {
  search: '<circle cx="10.7" cy="10.7" r="7.6"/><path d="m16.2 16.2 5 5"/>',
  heart: '<path d="M12 20.8 3.6 12.4C-2.6 5.8 6.3-.4 12 6.1c5.7-6.5 14.6-.3 8.4 6.3Z"/>',
  bag: '<path d="M4 7.3h16l1 14H3l1-14Z"/><path d="M8.5 9V6a3.5 3.5 0 0 1 7 0v3"/>',
  globe:
    '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.3" ry="9.5"/><path d="M2.6 12h18.8"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
  back: '<path d="M21 12H4m6 6-6-6 6-6"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  minus: '<path d="M4 12h16"/>',
  close: '<path d="M5 5 19 19M5 19 19 5"/>',
  menu: '<path d="M2 5h20M2 12h20M2 19h20"/>',
  check: '<path d="m4 12 5.5 5.5L20 6"/>',
  sort: '<path d="M7 21V3L3 7m14-4v18l4-4"/>',
  list: '<rect x="4" y="4.5" width="16" height="17" rx="2"/><rect x="9" y="2" width="6" height="5" rx="1" fill="white"/><path d="m8 14 2.6 2.6L16 11"/>',
  share:
    '<path d="m10 14 4-4m-5.5.5L6 13a3.54 3.54 0 0 0 5 5l2.5-2.5m2-2L18 11a3.54 3.54 0 0 0-5-5l-2.5 2.5"/>',
  scene: '<path d="M3 8V4h5m8 0h5v4m0 8v4h-5M8 20H3v-4"/><circle cx="12" cy="12" r="4"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  print: '<path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6z"/>',
  truck:
    '<path d="M3 18V5h12v13H9m6-10h3l4 6v4h-1m-6 0h2"/><circle cx="7" cy="18" r="2"/><circle cx="19" cy="18" r="2"/>',
}
function icon(k, size = 21, fill = false) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[k]}</svg>`
}
const btn = (act, txt, cls = '', attr = '') =>
  `<button type="button" data-act="${act}" class="${cls}" ${attr}>${txt}</button>`
const tool = (act, k, label, size = 21, cls = '', attr = '') =>
  btn(act, icon(k, size), 'tool ' + cls, `aria-label="${label}" title="${label}" ${attr}`)
const photo = (p, cls = 'thumb') =>
  `<span class="photo ${cls}"><img src="assets/${p.id}.webp" width="418" height="418" alt="${title(p)}"></span>`
const logo = () =>
  `<a class="logo" href="./" aria-label="RIDGE ${t('home')}"><img width="47" height="34" src="assets/mark.svg" alt="">RIDGE</a>`
const badge = (p) => (p.tag ? `<span class="tag ${p.tag}">${t(p.tag)}</span>` : '')
const favorite = (p) => {
  const on = state.fav.includes(p.id)
  const label = (on ? t('unsave') : t('save')) + ' ' + title(p)
  return btn(
    'fav:' + p.id,
    icon('heart', 21, on),
    'tool fav' + (on ? ' active' : ''),
    `aria-label="${label}" aria-pressed="${on}" title="${label}"`,
  )
}
const nav = () => ['best', 'new', 'list', 'story'].map((k) => btn(k, t(k))).join('')
const langOptions = () =>
  labels
    .map((l, i) =>
      btn('lang:' + i, l + (i === state.lang ? icon('check', 16) : ''), '', `lang="${languages[i]}"`),
    )
    .join('')
const categoryLinks = () =>
  categories.map((c) => btn('cat:' + c, t(c === 'all' ? 'allgear' : c))).join('')
const picker = (id, html, contents, label) =>
  `<div class="picker">${btn('drop:' + id, html, 'trigger', `aria-expanded="false" aria-label="${label}" aria-controls="${id}"`)}<div class="dropdown" id="${id}" hidden>${contents}</div></div>`
function header() {
  const shortLabel = ['繁中', 'EN', '日本語'][state.lang]
  return `<a class="skip" href="#catalog">${t('skip')}</a>
    <header><div class="wrap head">
      ${tool('menu', 'menu', t('menu'), 22, 'mobile')}${logo()}
      <nav>${picker('gear-menu', t('allgear') + icon('down', 14), categoryLinks(), t('allgear'))}${nav()}</nav>
      <div class="tools">
        ${picker('lang-menu', icon('globe', 18) + `<span lang="${languages[state.lang]}">${shortLabel}</span>` + icon('down', 13), langOptions(), shortLabel + ' · ' + t('lang'))}
        <i></i>${tool('search', 'search', t('search'), 22)}
        ${btn('favorite', icon('heart', 22) + '<span id="dot"></span>', 'tool saved-head', `aria-label="${t('favorite')}"`)}
        ${btn('bag', icon('bag', 22) + '<span id="counter"></span>', 'tool', `aria-label="${t('bag')}"`)}
      </div>
    </div>${storageNotice()}</header>`
}
function render() {
  document.documentElement.lang = languages[state.lang]
  document.title = 'RIDGE — ' + t('title')
  document.querySelector('meta[name="description"]').content = t('lead') + ' ' + t('demoShort')
  $('#app').innerHTML =
    header() +
    `<main>
    <section class="hero">
      <img class="scape" src="assets/ridge.webp" width="2098" height="749" fetchpriority="high" alt="${t('alt')}">
      <div class="wrap hero-wrap">
        <div class="intro">
          <div class="eyebrow" lang="en">RIDGE OUTDOORS</div>
          <h1>${t('hero')}</h1><p>${t('lead')}</p>
          ${btn('explore', t('explore') + icon('arrow', 19), 'cta')}
        </div>
        ${btn('scene', icon('scene', 19) + t('scene'), 'scene')}
      </div>
      ${btn('item:tent', icon('plus', 19) + `<span>Crest 2 · ${price(products[0].price)}</span>`, 'spot', `aria-label="${title(products[0])}"`)}
    </section>
    <section class="wrap catalog" id="catalog" tabindex="-1" aria-labelledby="heading"></section>
    <section class="planning"><div class="wrap plan-inner"><div><p class="eyebrow" lang="en">FIELD CHECKLIST</p><h2>${t('list')}</h2><p>${t('listIntro')}</p></div>${btn('list', icon('list') + t('list') + icon('arrow', 18), 'primary')}</div></section>
    </main>
    <footer class="wrap"><div>${logo()}<small>© 2026 RIDGE · ${t('demoShort')}</small></div><div>${btn('story', t('story'))}${btn('guide', t('guide'))}${btn('history', t('history'))}
    <a href="https://github.com/jacky33226/web-20261229-ridge-outdoors" target="_blank" rel="noopener">${t('source')} ↗</a></div></footer>`
  catalog()
}
function counters() {
  $('#dot').hidden = !state.fav.length
  $('#counter').textContent = count() || ''
  $('#counter').hidden = !count()
}
function catalog() {
  const match = { best: 'hot', new: 'fresh' }[view.mode]
  const list = products.filter(
    (p) => (!match || p.tag === match) && (view.cat === 'all' || view.cat === p.cat),
  )
  const featured = view.mode === 'featured' && view.cat === 'all' && view.order === 'default'
  if (featured) list.splice(8)
  if (view.order !== 'default')
    list.sort(
      (a, b) => ({ low: a.price - b.price, high: b.price - a.price, light: a.g - b.g })[view.order],
    )
  const sort = picker(
    'sort-menu',
    icon('sort', 19),
    ['default', 'low', 'high', 'light']
      .map((k) => btn('sort:' + k, t(k) + (view.order === k ? icon('check', 16) : '')))
      .join(''),
    t('sort'),
  )
  $('#catalog').innerHTML = `<div class="bar">
    <h2 id="heading">${t(featured ? 'featured' : match ? view.mode : 'allgear')}</h2>
    <div class="filters">${(match ? ['all'] : categories).map((c) => btn('cat:' + c, match ? t('allgear') + icon('arrow', 15) : t(c), 'chip', `aria-pressed="${!match && view.cat === c}"`)).join('')}</div>
    ${sort}</div>
    <div class="grid">${list
      .map(
        (p) => `<article>
       ${btn('item:' + p.id, photo(p, 'full') + badge(p) + `<span class="item-name">${title(p)}</span><span class="item-price">${price(p.price)}</span>`, 'card')}
       ${favorite(p)}${tool('quick:' + p.id, 'plus', t('add') + ' ' + title(p), 18, 'quick')}
    </article>`,
      )
      .join('')}</div>
    ${featured ? btn('cat:all', t('more') + icon('arrow', 18), 'more outline') : ''}`
  counters()
  revealFilter()
}
function revealFilter() {
  const chip = $('.filters [aria-pressed=true]')
  const strip = $('.filters')
  if (chip && strip.scrollWidth > strip.clientWidth)
    strip.scrollLeft = chip.offsetLeft - (strip.clientWidth - chip.offsetWidth) / 2
}
function browse(mode = 'allgear', cat = 'all') {
  dismiss()
  view.mode = mode
  view.cat = cat
  view.order = 'default'
  catalog()
  $('#catalog').focus({ preventScroll: true })
  $('#catalog').scrollIntoView({ block: 'start' })
}
function quantity(id, n) {
  return `<div class="qty">${tool('dec:' + id, 'minus', t('minus'), 15, '', n <= 1 ? 'disabled' : '')}<span>${n}</span>${tool('inc:' + id, 'plus', t('plus'), 15, '', n >= 9 ? 'disabled' : '')}</div>`
}
function row(p, kind = 'open', bag = state.bag) {
  let n = bag[p.id]
  const label = `<span><strong>${title(p)}</strong><small>${translate(p.color)} · ${weight(p.g)}</small><b>${price(p.price)}${kind === 'read' ? ' × ' + n : ''}</b></span>`
  const text = photo(p) + label
  return `<div class="row">${kind === 'read' ? text : btn('item:' + p.id, text, 'rowlink')}
    ${kind === 'bag' ? `<div class="rowtools">${tool('remove:' + p.id, 'trash', t('remove') + ' ' + title(p), 17)}${quantity(p.id, n)}</div>` : kind === 'fav' ? favorite(p) : kind === 'read' ? '' : tool('quick:' + p.id, 'plus', t('add') + ' ' + title(p), 18, 'outline')}</div>`
}
function detail(p) {
  const packed = state.pack.some((a) => a.id === p.id)
  return `<div class="detail">
    <div class="preview">${photo(p, 'full')}${badge(p)}${favorite(p)}</div>
    <div class="description">
    <div class="flex"><small>${t(p.cat)} / ${p.model}</small>${tool('share:' + p.id, 'share', t('share'), 24)}</div>
    <h2>${title(p)}</h2><b class="amount">${price(p.price)}</b><p>${translate(p.desc)}</p>
    <dl>${[
      ['color', translate(p.color)],
      ['weight', weight(p.g)],
      ['size', p.size],
      ['material', translate(p.material)],
    ]
      .map(([k, v]) => `<div><dt>${t(k)}</dt><dd>${v}</dd></div>`)
      .join('')}</dl>
    <div class="flex">${t('quantity')}${quantity('detail', view.qty)}</div>
    ${btn('add:' + p.id, icon('bag', 18) + t('add') + ' · ' + price(view.qty * p.price), 'primary block')}
    ${btn(packed ? 'list' : 'pack:' + p.id, icon(packed ? 'check' : 'list', 17) + t(packed ? 'onList' : 'addList'), 'block outline')}
    </div></div>`
}
const empty = (k, text) =>
  `<div class="empty">${icon(k, 40)}<p>${t(text)}</p>${btn('explore', t('explore') + icon('arrow', 18), 'primary')}</div>`
function summary(bag, method) {
  const sub = total(bag)
  const shipping = method === 'pickup' || sub >= 3000 ? 0 : 100
  return `<div class="summary"><div class="flex">${t('subtotal')} <span>${price(sub)}</span></div><div class="flex">${t('shipping')} <span>${shipping ? price(shipping) : t('free')}</span></div><div class="flex"><b>${t('total')}</b><strong>${price(sub + shipping)}</strong></div></div>`
}
const bagRows = (bag, mode) =>
  Object.keys(bag)
    .map((id) => row(item(id), mode, bag))
    .join('')
function bagContent() {
  const sub = total(state.bag)
  const history = btn('history', t('history') + icon('right', 15), 'block text-link')
  if (!sub) return empty('bag', 'emptyBag') + history
  return `<div class="notice">${icon('truck', 19)}${sub >= 3000 ? t('eligible') : t('away').replace('{price}', price(3000 - sub))}</div>
    ${bagRows(state.bag, 'bag')}${summary(state.bag, 'delivery')}
    ${btn('checkout', t('checkout') + icon('arrow', 18), 'primary block')}${history}<p class="note">${t('demo')}</p>`
}
function checkout() {
  return `<p class="notice">${t('demo')}</p>${bagRows(state.bag, 'read')}
    <fieldset><legend>${t('mode')}</legend>${['delivery', 'pickup'].map((m) => `<label><input type="radio" name="method" value="${m}" ${view.method === m ? 'checked' : ''}> ${t(m)}</label>`).join('')}</fieldset>
    <div id="totals">${summary(state.bag, view.method)}</div>
    ${btn('confirm', t('confirm') + icon('check', 18), 'primary block')}`
}
function receipt(o) {
  return `<div class="receipt"><div class="flex"><b>#${o.date.toString(36).toUpperCase()}</b><small>${new Date(o.date).toLocaleDateString(languages[state.lang])}</small></div>
   ${bagRows(o.bag, 'read')}<div class="flex">${t('mode')}<b>${t(o.method)}</b></div>${summary(o.bag, o.method)}</div>`
}
function checklist() {
  const pack = state.pack
  const grams = pack.reduce((a, r) => a + (item(r.id)?.g || 0), 0)
  const done = pack.filter((a) => a.done).length
  const missing = pack.some((r) => item(r.id) && !r.done)
  return `<p class="note">${t('listIntro')}</p>
    <div class="presets">${Object.keys(presets)
      .map((k) => btn('preset:' + k, icon('plus', 15) + t(k), 'chip'))
      .join('')}</div>
    <div class="metrics"><div class="flex"><b>${t('packed')} ${done} / ${pack.length}</b><span>${t('gearWeight')} · ${weight(grams)}</span></div>
    <progress aria-label="${t('packed')}" max="${pack.length || 1}" value="${done}"></progress></div>
    ${pack
      .map((r, i) => {
        const p = item(r.id)
        const name = p ? title(p) : escapeText(r.text)
        return `<div class="checkrow"><label><input data-index="${i}" type="checkbox" ${r.done ? 'checked' : ''}>${p ? photo(p) : ''}<span>${name}<small>${p ? weight(p.g) : t('personal')}</small></span></label>${tool('unpack:' + i, 'close', t('remove') + ' ' + name, 17)}</div>`
      })
      .join('')}
    <form id="custom"><input type="text" name="extra" value="${escapeText(view.draft)}" maxlength="60" required aria-label="${t('custom')}" placeholder="${t('custom')}"><button class="tool" aria-label="${t('addCustom')}">${icon('plus', 18)}</button></form>
    ${missing ? btn('listBag', icon('bag', 17) + t('listBag'), 'primary block') : ''}
    <p class="note">${t('listNote')}</p>
    ${pack.length ? btn('print', icon('print', 17) + t('print'), 'outline block') + btn('reset', t('resetList'), 'block text-link') : ''}`
}
function results() {
  const q = view.query.trim().toLowerCase().split(/\s+/)
  const matches = products.filter((p) => {
    const terms = [p.model, ...p.name, ...copy[p.cat], ...p.color, p.size].join(' ').toLowerCase()
    return q.every((word) => terms.includes(word))
  })
  return matches.length ? matches.map((p) => row(p)).join('') : `<p class="note">${t('empty')}</p>`
}
const current = () => view.stack.at(-1) || ''
function content(k, id) {
  switch (k) {
    case 'menu':
      return `<nav class="side-nav">${categoryLinks()}${nav()}${btn('favorite', t('favorite'))}${btn('history', t('history'))}${btn('guide', t('guide'))}</nav><div class="langs">${langOptions()}</div>`
    case 'scene':
      return (
        `<img class="scene-img" src="assets/ridge.webp" alt="${t('alt')}">` +
        ['tent', 'chair', 'lantern'].map((id) => row(item(id))).join('')
      )
    case 'search':
      return `<div class="search">${icon('search', 21)}<input id="search" type="search" value="${escapeText(view.query)}" placeholder="${t('placeholder')}" aria-label="${t('search')}"></div><div id="results" aria-live="polite">${results()}</div>`
    case 'item':
      return detail(item(id))
    case 'list':
      return checklist()
    case 'favorite':
      return state.fav.length
        ? state.fav.map((id) => row(item(id), 'fav')).join('')
        : empty('heart', 'emptyFav')
    case 'bag':
      return bagContent()
    case 'checkout':
      return checkout()
    case 'success':
      return (
        `<p class="notice">${t('demo')}</p>` +
        receipt(view.receipt) +
        btn('print', icon('print', 18) + t('print'), 'outline block') +
        btn('explore', t('again'), 'primary block')
      )
    case 'history':
      return state.orders.length
        ? `<p class="note">${t('privacy')}</p>` +
            state.orders.map(receipt).join('') +
            btn('clear', t('clear'), 'block outline')
        : empty('bag', 'noHistory')
    case 'story':
      return `<img class="scene-img tall" src="assets/ridge.webp" alt="${t('alt')}"><h2>${t('storyTitle')}</h2><p>${t('storyBody')}</p>${btn('list', t('list') + icon('arrow', 17), 'primary block')}<p class="note">${t('demo')}</p>`
    case 'guide':
      return (
        ['demo', 'shippingInfo', 'privacy'].map((k) => `<p>${t(k)}</p>`).join('') +
        btn('history', t('history'), 'block outline')
      )
  }
}
function show(route, replace = false) {
  if (replace) view.stack = []
  view.stack.push(route)
  if (route.startsWith('item:')) view.qty = 1
  if (route === 'search') view.query = ''
  if (route === 'checkout') view.method = 'delivery'
  draw()
}
function draw(keep = false) {
  const [k, id] = current().split(':')
  const scroll = keep ? $('.body')?.scrollTop || 0 : 0
  const oldFocus = keep ? document.activeElement?.dataset.act : null
  const editing = keep && document.activeElement === $('#custom input')
  const caret = editing
    ? [document.activeElement.selectionStart, document.activeElement.selectionEnd]
    : null
  const label = k === 'item' ? t('details') : k === 'success' && unsaved() ? t('pending') : t(k)
  document.body.append($('#toast'))
  panel.className = k === 'item' ? 'product-dialog' : 'drawer'
  panel.innerHTML = `<div class="panel-top">${view.stack.length > 1 ? tool('back', 'back', t('back')) : ''}<h2 id="panel-title">${label}${k === 'bag' ? ' (' + count() + ')' : ''}</h2>${tool('close', 'close', t('close'), 22)}</div>
    ${storageNotice()}<div class="body">${content(k, id)}</div>`
  if (!panel.open) panel.showModal()
  document.body.classList.add('modal-open')
  const focus = oldFocus && panel.querySelector('[data-act="' + oldFocus + '"]:not(:disabled)')
  const custom = editing && $('#custom input')
  ;(custom || focus || $('#search') || panel.querySelector('button')).focus({ preventScroll: true })
  if (custom) custom.setSelectionRange(...caret)
  $('.body').scrollTop = scroll
}
function dismiss() {
  document.body.append($('#toast'))
  view.stack = []
  panel.close()
  panel.innerHTML = ''
  document.body.classList.remove('modal-open')
  if (location.hash.startsWith('#gear/'))
    history.replaceState(null, '', location.pathname + location.search)
}
function dropdown(id) {
  document.querySelectorAll('.dropdown').forEach((el) => {
    el.hidden = el.id !== id || !el.hidden
    el.previousElementSibling.setAttribute('aria-expanded', String(!el.hidden))
  })
}
async function addBag(id, n) {
  const allowed = await commit({ type: 'add', id, n })
  if (!allowed) toast(t('max'))
  return allowed
}
async function share(id) {
  const link = location.origin + location.pathname + '#gear/' + id + '/' + languages[state.lang]
  try {
    await navigator.clipboard.writeText(link)
    toast(t('copied'))
  } catch {
    window.prompt(t('manual'), link)
  }
}
document.addEventListener('click', async (e) => {
  if (e.target === panel) {
    const rect = panel.getBoundingClientRect()
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    )
      dismiss()
    return
  }
  const b = e.target.closest('[data-act]')
  const [k, id] = (b?.dataset.act || '').split(':')
  dropdown(k === 'drop' ? id : null)
  if (!b || k === 'drop') return
  switch (k) {
    case 'retry':
      await commit()
      if (!unsaved()) toast(t('restored'))
      break
    case 'close':
      dismiss()
      break
    case 'back':
      view.stack.pop()
      draw()
      break
    case 'lang': {
      const y = window.scrollY
      const onGrid = $('#catalog').getBoundingClientRect().top < 120
      dismiss()
      linkLanguage = null
      await commit({ type: 'lang', n: Number(id) })
      window.scrollTo({
        top: onGrid ? $('#catalog').offsetTop - $('header').offsetHeight : y,
        behavior: 'instant',
      })
      break
    }
    case 'cat':
      browse('allgear', id)
      break
    case 'explore':
      browse('featured')
      break
    case 'new':
    case 'best':
      browse(k)
      break
    case 'sort':
      view.order = id
      catalog()
      $('#catalog .trigger').focus({ preventScroll: true })
      break
    case 'fav': {
      const on = state.fav.includes(id)
      await commit({ type: 'fav', id, selected: !on })
      if (current() !== 'favorite')
        (panel.open ? panel : document)
          .querySelector('[data-act="fav:' + id + '"]')
          ?.focus({ preventScroll: true })
      if (!unsaved()) toast(t(on ? 'unsaved' : 'saved'))
      break
    }
    case 'quick':
      if ((await addBag(id, 1)) && !unsaved()) toast(t('inBag'))
      break
    case 'add':
      if (await addBag(id, view.qty)) show('bag', true)
      break
    case 'share':
      share(id)
      break
    case 'inc':
    case 'dec': {
      const d = k === 'inc' ? 1 : -1
      if (id === 'detail') {
        view.qty += d
        draw(true)
      } else await commit({ type: 'adjust', id, n: d })
      break
    }
    case 'remove':
      await commit({ type: 'remove', id })
      break
    case 'confirm': {
      if (!count() || view.submitting) break
      view.submitting = true
      const order = { date: Date.now(), bag: { ...state.bag }, method: view.method }
      const accepted = await commit({ type: 'order', order })
      view.submitting = false
      if (!accepted) {
        show('bag', true)
        toast(t('bagChanged'))
        break
      }
      view.receipt = order
      show('success', true)
      break
    }
    case 'clear':
      if (window.confirm(t('clearCheck'))) await commit({ type: 'clear' })
      break
    case 'print':
      window.print()
      break
    case 'preset':
      await commit({ type: 'pack', ids: presets[id] })
      break
    case 'pack':
      await commit({ type: 'pack', ids: [id] })
      if (!unsaved()) toast(t('addedList'))
      break
    case 'unpack': {
      const target = state.pack[+id]
      if (target) await commit({ type: 'unpack', target })
      break
    }
    case 'reset':
      if (window.confirm(t('resetCheck'))) await commit({ type: 'reset' })
      break
    case 'listBag': {
      const ids = state.pack.filter((r) => item(r.id) && !r.done).map((r) => r.id)
      await commit({ type: 'listBag', ids })
      show('bag')
      break
    }
    default:
      show(b.dataset.act)
  }
})
panel.addEventListener('input', (e) => {
  if (e.target.name === 'extra') view.draft = e.target.value
  if (e.target.id === 'search') {
    view.query = e.target.value
    $('#results').innerHTML = results()
  }
})
panel.addEventListener('change', async (e) => {
  const field = e.target
  if (field.name === 'method') {
    view.method = field.value
    $('#totals').innerHTML = summary(state.bag, view.method)
  }
  if (field.type === 'checkbox') {
    const target = state.pack[+field.dataset.index]
    const checked = field.checked
    if (!target) return
    await commit({ type: 'check', target, checked })
    const index = state.pack.findIndex((a) => sameEntry(a, target))
    panel.querySelector('[data-index="' + index + '"]')?.focus({ preventScroll: true })
  }
})
panel.addEventListener('submit', async (e) => {
  e.preventDefault()
  const value = e.target.elements.extra.value.trim()
  if (!value || view.adding) return
  view.adding = true
  const accepted = await commit({ type: 'custom', text: value })
  view.adding = false
  if (!accepted) {
    toast(t('duplicate'))
    return
  }
  if (view.draft.trim() === value) {
    view.draft = ''
    if ($('#custom input')) $('#custom input').value = ''
  }
  $('#custom input')?.focus()
})
panel.addEventListener('cancel', (e) => {
  e.preventDefault()
  dismiss()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const open = $('.dropdown:not([hidden])')
    if (open) {
      open.previousElementSibling.focus()
      dropdown()
    }
  }
})
document.addEventListener('focusin', (e) => {
  if (!e.target.closest('.picker')) dropdown()
})
function route() {
  const [, id, lang] = location.hash.split('/')
  if (location.hash.startsWith('#gear/') && item(id)) {
    if (languages.includes(lang)) {
      linkLanguage = languages.indexOf(lang)
      state.lang = linkLanguage
      render()
    }
    show('item:' + id, true)
  } else if (panel.open) dismiss()
}
render()
route()
watch(refresh)
window.addEventListener('hashchange', route)
