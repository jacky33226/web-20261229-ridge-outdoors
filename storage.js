import { products } from './catalog.js?v=2'

// Preserve the v1 format. The bag and order history must be committed together.
const key = 'ridge-outdoors-20261229-v1'
const known = (id) => products.some((p) => p.id === id)
const validBag = (bag) =>
  bag &&
  typeof bag === 'object' &&
  !Array.isArray(bag) &&
  Object.entries(bag).every(([id, n]) => known(id) && Number.isInteger(n) && n >= 1 && n <= 9)
function decode(raw) {
  const s = JSON.parse(raw)
  if (
    s &&
    [0, 1, 2].includes(s.lang) &&
    validBag(s.bag) &&
    Array.isArray(s.fav) &&
    s.fav.every(known) &&
    Array.isArray(s.pack) &&
    s.pack.every((a) => a && (known(a.id) || typeof a.text === 'string')) &&
    Array.isArray(s.orders) &&
    s.orders.every(
      (o) =>
        o && validBag(o.bag) && Number.isFinite(o.date) && ['delivery', 'pickup'].includes(o.method),
    )
  )
    return s
  return { lang: 0, bag: {}, fav: [], pack: [], orders: [] }
}

export const sameEntry = (a, b) => (a.id ? a.id === b.id : a.text === b.text)

// Apply a single user intent to the latest snapshot. No indexes from another tab.
function apply(s, action, replay = false) {
  const { type, id, n, ids, target, order, text } = action
  switch (type) {
    case 'lang':
      if (![0, 1, 2].includes(n)) return false
      s.lang = n
      break
    case 'fav':
      if (!known(id)) return false
      s.fav = s.fav.filter((i) => i !== id)
      if (action.selected) s.fav.unshift(id)
      break
    case 'add':
      if (!known(id) || !Number.isInteger(n) || n < 1 || n > 9) return false
      if (!replay && (s.bag[id] || 0) + n > 9) return false
      s.bag[id] = Math.min(9, (s.bag[id] || 0) + n)
      break
    case 'adjust':
      if (known(id) && s.bag[id] && [1, -1].includes(n))
        s.bag[id] = Math.max(1, Math.min(9, s.bag[id] + n))
      break
    case 'remove':
      if (known(id)) delete s.bag[id]
      break
    case 'order':
      if (
        !order ||
        !validBag(order.bag) ||
        !Number.isFinite(order.date) ||
        !['delivery', 'pickup'].includes(order.method)
      )
        return false
      if (s.orders.some((o) => o.date === order.date)) return false
      if (!replay && JSON.stringify(s.bag) !== JSON.stringify(order.bag)) return false
      s.orders = [order, ...s.orders].slice(0, 10)
      // A retry only consumes the original order, not later additions in another tab.
      for (const [product, qty] of Object.entries(order.bag)) {
        if (s.bag[product] > qty) s.bag[product] -= qty
        else delete s.bag[product]
      }
      break
    case 'clear':
      s.orders = []
      break
    case 'pack':
    case 'listBag':
      if (!Array.isArray(ids)) return false
      for (const product of ids.filter(known)) {
        if (type === 'listBag') s.bag[product] ??= 1
        else if (!s.pack.some((a) => a.id === product)) s.pack.push({ id: product, done: false })
      }
      break
    case 'unpack':
      if (target) s.pack = s.pack.filter((a) => !sameEntry(a, target))
      break
    case 'reset':
      s.pack = []
      break
    case 'check': {
      const entry = target && s.pack.find((a) => sameEntry(a, target))
      if (entry) entry.done = Boolean(action.checked)
      break
    }
    case 'custom':
      if (
        typeof text !== 'string' ||
        !text.trim() ||
        text.length > 60 ||
        s.pack.some((a) => a.text === text)
      )
        return false
      s.pack.push({ text, done: false })
      break
    default:
      return false
  }
  return true
}

// Saved data is the base. Keep failed edits as replayable, side-effect-free operations
// so a retry can include other tabs' work without replaying a successful write twice.
let base = null
const pending = []
export const unsaved = () => pending.length > 0
function read() {
  let readable = true
  try {
    base = localStorage.getItem(key)
  } catch {
    readable = false
  }
  let value
  try {
    value = decode(base)
  } catch {
    value = decode(null)
  }
  for (const action of pending) apply(value, action, true)
  return { value, readable }
}
const snapshot = () => read().value

// The click handler records queued actions synchronously, before awaiting a Web Lock.
// A reload during that wait resumes this tab's queue. Failed writes instead stay
// in memory with a warning until the visitor retries.
const queueKey = key + ':in-flight'
let queue = []
try {
  const saved = JSON.parse(sessionStorage.getItem(queueKey))
  if (Array.isArray(saved)) queue = saved.filter((a) => a && typeof a.type === 'string')
} catch {}
function rememberQueue() {
  try {
    if (queue.length) sessionStorage.setItem(queueKey, JSON.stringify(queue))
    else sessionStorage.removeItem(queueKey)
  } catch {}
}
function write(action) {
  const { value, readable } = read()
  const accepted = !action || apply(value, action)
  if (action && accepted) pending.push(action)
  if (readable && unsaved()) {
    try {
      const data = JSON.stringify(value)
      localStorage.setItem(key, data)
      base = data
      pending.length = 0
    } catch {
      // The v1 snapshot was not modified. Pending edits remain available for retry.
    }
  }
  if (action) {
    queue.shift()
    rememberQueue()
  }
  return { value, accepted }
}
function locked(action) {
  if (!navigator.locks) return write(action)
  return navigator.locks
    .request(key, () => write(action))
    .catch((error) => {
      if (error.name === 'SecurityError') return write(action)
      throw error
    })
}
export function update(action) {
  if (action) {
    queue.push(action)
    rememberQueue()
  }
  return locked(action)
}
export async function resume() {
  while (queue.length) await locked(queue[0])
  return snapshot()
}

export function watch(sync) {
  window.addEventListener('storage', (e) => {
    // Read the latest snapshot even if events were queued while the tab was hidden.
    if (e.key === key || e.key === null) sync(snapshot())
  })
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) sync(snapshot())
  })
}
