// Server module shared by Deno and isolated PostgreSQL staging. No browser imports.
const uuid = () => crypto.randomUUID()
const stamp = () => new Date().toISOString()
export const hash = async (value) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('')
function requireThat(ok, message = 'Access denied.', status = 403) {
  if (!ok) throw Object.assign(new Error(message), { status })
}
function valid(ok, msg = 'Check the information and try again.') {
  requireThat(ok, msg, 400)
}
const clean = (v, n = 80) =>
  String(v ?? '')
    .trim()
    .replace(/[<>\u0000-\u001f]/g, '')
    .slice(0, n)
function label(v, n) {
  const s = clean(v, n)
  valid(s)
  return s
}
function one(v, list) {
  valid(list.includes(v))
  return v
}
function integer(v, max = 10000, min = 1) {
  const n = Number(v)
  valid(Number.isSafeInteger(n) && n >= min && n <= max)
  return n
}
function cents(v, allowZero = false) {
  const match = /^(\d{1,11})(?:\.(\d{1,2}))?$/.exec(String(v))
  valid(match, 'Enter an amount with up to two decimal places.')
  return integer(
    Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')),
    allowZero ? 9000000000000 : 100000000000,
    allowZero ? 0 : 1,
  )
}
const amount = (n) => Number((n / 100).toFixed(2))
const wallet = (v) => one(v, ['checking', 'savings'])
const campus = (m) => m.campus || 'main'
const memberKey = (d, k) => {
  const n = clean(k).toUpperCase().replace(/^ACC/, '')
  if (!/^\d{1,15}$/.test(n)) return ''
  return [clean(k).toUpperCase(), n, 'ACC' + n].find((id) => Object.hasOwn(d.members, id)) || ''
}
const campuses = (d) => ({ main: 'Main Campus', west: 'West Campus', ...d.v2?.campuses })
const paused = (d, c, k) =>
  !!(
    d.devControls?.bank?.locked ||
    d.devControls?.campuses?.[c]?.locked ||
    d.devControls?.members?.[k]?.locked ||
    d.members[k]?.locked ||
    d.members[k]?.devLock?.locked ||
    d.members[k]?.archived
  )
function enabled(d, c, k, f) {
  const flags = d.v5Flags || {}
  return (
    flags.global?.[f] !== false && flags.campus?.[c]?.[f] !== false && flags.members?.[k]?.[f] !== false
  )
}
function feature(d, c, k, f) {
  requireThat(enabled(d, c, k, f), 'This service is paused.')
}
const pick = (o, fields) =>
  Object.fromEntries(
    fields
      .split(' ')
      .filter((k) => Object.hasOwn(o, k))
      .map((k) => [k, o[k]]),
  )
const list = (a = []) => (Array.isArray(a) ? a : [])
const find = (a, id) => {
  const v = list(a).find((x) => x.id === id)
  valid(v, 'Record unavailable.')
  return v
}
const access = {
  banker: ['cash', 'create', 'reset', 'issue', 'notes'],
  admin: ['teach', 'reward', 'approve', 'create', 'reset', 'issue', 'support', 'announce'],
  store: ['sell'],
  member: [],
}
function rights(d, i) {
  if (i.role === 'dev') return [...new Set(Object.values(access).flat())]
  const defaults = access[i.role]
  return defaults.filter((f) => d.v2?.grants?.[i.campus]?.[i.actor]?.[f] !== false)
}
function credential(d, i) {
  const c = i.campus
  if (i.role === 'member') {
    const m = d.members[i.account]
    return m && campus(m) === c ? m.pinHash : null
  }
  if (i.role === 'dev') return d.devAuth?.hash
  if (i.role === 'admin') {
    const a = d.coachAccounts || {}
    if (!d.coachRosterInitialized && !Object.keys(a).length && i.user === 'coach') return d.adminPinHash
    const r = Object.hasOwn(a, i.user) && a[i.user]
    return r?.enabled && [c, 'all'].includes(r.campus) ? r.pinHash : null
  }
  if (i.staff)
    return d.v2?.staff?.find((s) => s.user === i.user && s.campus === c && s.role === i.role && s.enabled)
      ?.pinHash
  if (d.v2?.namedOnly) return null
  return i.role === 'banker' ? d.bankerPinHash : d.storePinHash
}
async function verifyDev(secret, a) {
  if (!a?.hash || typeof secret !== 'string' || secret.length > 256) return false
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: Uint8Array.from(atob(a.salt), (c) => c.charCodeAt(0)),
      iterations: a.iterations || 170000,
    },
    key,
    256,
  )
  const b = new Uint8Array(bits),
    v = atob(a.hash)
  return v.length === b.length && b.reduce((diff, x, k) => diff | (x ^ v.charCodeAt(k)), 0) === 0
}
function notify(m, message, type = 'account') {
  m.notifications = [
    { id: uuid(), message, msg: message, type, date: stamp(), read: false },
    ...list(m.notifications),
  ]
}
function getSpace(d, c) {
  d.v2 ??= {}
  d.v2.spaces ??= {}
  const s = (d.v2.spaces[c] ??= {})
  for (const key of [
    'tickets',
    'orders',
    'products',
    'requests',
    'classes',
    'announcements',
    'drawers',
    'movements',
    'discounts',
  ])
    s[key] ??= []
  return s
}
function publicMember(k, m) {
  return {
    id: k,
    ...pick(m, 'name checking savings campus locked cardFrozen archived'),
    status: m.archived ? 'Archived' : m.locked || m.devLock?.locked ? 'Locked' : 'Active',
  }
}
function profile(d, i, revision) {
  const { role, campus: c, account: k, actor } = i,
    m = d.members[k],
    s = getSpace(d, c),
    r = rights(d, i)
  const dev = role === 'dev',
    self = role === 'member'
  const result = {
    revision,
    campuses: campuses(d),
    role,
    campus: c,
    account: k,
    actor,
    rights: r,
    name: self
      ? m.name
      : {
          banker: 'Teller',
          admin: d.coachAccounts?.[i.user]?.name || 'Coach',
          store: 'School store',
          dev: 'Developer',
        }[role],
    announcements: s.announcements.slice(0, 30),
  }
  if (self) {
    Object.assign(result, {
      member: pick(
        m,
        'name checking savings points rank goals notifications budget bills preferences nickname design limit countLimit cardFrozen replacement assignments',
      ),
      cards: list(m.v5Cards).map((x) => pick(x, 'id status issuedAt last4')),
      classes: s.classes.filter((x) => x.roster.includes(k)).map((x) => pick(x, 'id title task target')),
      tickets: s.tickets.filter((t) => t.member === k),
    })
  }
  if (self) {
    const rows = list(m.transactions)
    result.member.transactions = rows.slice(0, 24)
    result.member.historyCount = rows.length
    const spend = { 7: {}, 30: {}, 90: {} }
    let monthCents = 0
    for (const t of rows) {
      if (!(t.amount < 0) || ['Transfer', 'Goal'].includes(t.type)) continue
      const n = Math.round(Math.abs(t.amount) * 100)
      if (t.date?.slice(0, 7) === nowDay().slice(0, 7)) monthCents += n
      const category = ['Food & drink', 'Shopping', 'Activities', 'Bills', 'Payments'].includes(
        t.category,
      )
        ? t.category
        : 'Other'
      const age = Date.now() - Date.parse(t.date)
      for (const days of [7, 30, 90])
        if (age < days * 86400000) spend[days][category] = (spend[days][category] || 0) + n
    }
    result.member.spend = spend
    result.member.monthCents = monthCents
  }
  if (self || r.includes('sell')) {
    result.products = s.products
      .filter((p) => !self || p.active)
      .map((p) => pick(p, 'id title category price stock image active'))
    result.orders = s.orders.filter((o) => !self || o.member === k)
  }
  if (!self) {
    if (r.some((x) => ['cash', 'teach', 'issue', 'reset', 'approve', 'notes', 'reward'].includes(x)))
      result.members = Object.entries(d.members)
        .filter(([, a]) => (campus(a) === c && !a.archived) || (dev && campus(a) === c))
        .map(([id, a]) => {
          const basic = publicMember(id, a)
          if (!dev && !r.includes('cash') && !r.includes('approve'))
            (delete basic.checking, delete basic.savings)
          if (r.includes('notes')) basic.notes = s.notes?.[id]
          if (r.includes('teach')) basic.assignments = a.assignments
          if (dev || r.includes('issue'))
            basic.cards = list(a.v5Cards).map((x) => pick(x, 'id status last4'))
          return basic
        })
    if (r.includes('teach')) result.classes = s.classes
    if (r.includes('support')) result.tickets = s.tickets
    if (r.includes('sell')) result.discounts = s.discounts
    if (r.includes('approve') || r.includes('cash')) {
      result.movements = s.movements.filter((x) => r.includes('approve') || x.actor === actor)
      result.drawers = s.drawers.filter((x) => r.includes('approve') || x.actor === actor)
      result.requests = s.requests.filter((x) => r.includes('approve') || x.actor === actor)
    }
  }
  if (dev) {
    result.controls = {
      locked: !!d.devControls?.bank?.locked,
      local: !!d.devControls?.campuses?.[c]?.locked,
      flags: d.v5Flags?.campus?.[c] || {},
      namedOnly: !!d.v2.namedOnly,
    }
    result.staff = [
      ...list(d.v2.staff)
        .filter((x) => x.campus === c)
        .map((x) => pick(x, 'user role enabled')),
      ...Object.entries(d.coachAccounts || {})
        .filter(([, a]) => [c, 'all'].includes(a.campus))
        .map(([user, a]) => ({ user, role: 'admin', enabled: a.enabled })),
    ]
    result.grants = d.v2.grants?.[c] || {}
    result.audit = list(d.auditLog)
      .slice(0, 150)
      .map((x) => pick(x, 'id actor date action campus'))
    result.totals = Object.entries(campuses(d)).map(([id, name]) => {
      const all = Object.values(d.members).filter((x) => campus(x) === id)
      return {
        id,
        name,
        count: all.length,
        checking: amount(all.reduce((n, a) => n + cents(a.checking, true), 0)),
        savings: amount(all.reduce((n, a) => n + cents(a.savings, true), 0)),
      }
    })
  }
  return result
}
function post(m, w, n, note, type, id, category = 'Other') {
  const next = cents(m[wallet(w)], true) + n
  valid(next >= 0, 'Insufficient available balance.')
  valid(next <= 9000000000000 && Number.isSafeInteger(next))
  m[w] = amount(next)
  m.transactions = [
    { id: uuid(), ref: id, date: stamp(), type, account: w, amount: amount(n), note, category },
    ...list(m.transactions),
  ]
  notify(m, note + ' · ' + (n < 0 ? '−' : '+') + '$' + amount(Math.abs(n)).toFixed(2), type)
}
function pin(p) {
  valid(typeof p === 'string' && /^\d{4,6}$/.test(p), 'Use a 4–6 digit PIN.')
  return p
}
function targets(d, c, ids) {
  valid(Array.isArray(ids) && ids.length && ids.length <= 250, 'Choose 1–250 members.')
  const keys = ids.map((x) => memberKey(d, x))
  valid(new Set(keys).size === keys.length, 'Duplicate member.')
  requireThat(
    keys.every((k) => k && campus(d.members[k]) === c && !paused(d, c, k)),
    'Member unavailable on this campus.',
  )
  return keys
}
const nowDay = () => stamp().slice(0, 10)
function due(m, b, id) {
  valid(b.status === 'Scheduled' && b.date <= nowDay(), 'Payment is not due.')
  post(m, b.wallet, -b.cents, b.title, 'Bill', id, 'Bills')
  b.status = 'Paid'
}
function checkCard(m, total) {
  requireThat(
    !m.cardFrozen && list(m.v5Cards).some((x) => x.status === 'active') && !m.devCardFrozen,
    'Activate or unlock your card first.',
  )
  const today = list(m.transactions).filter(
    (t) => t.type === 'Card purchase' && t.date.slice(0, 10) === nowDay(),
  )
  valid(
    today.length < (m.countLimit ?? 10) &&
      today.reduce((n, t) => n + cents(Math.abs(t.amount)), total) <= (m.limit ?? 25000),
    'Daily card limit reached.',
  )
}
async function change(d, i, p, db) {
  const { op, id } = p,
    { campus: c, actor, account: k, role } = i,
    s = getSpace(d, c),
    m = d.members[k],
    dev = role === 'dev'
  const receipt = { id, op, date: stamp() },
    res = { receipt },
    grant = (f) => requireThat(rights(d, i).includes(f))
  const own = (f) => {
    requireThat(role === 'member')
    if (f) feature(d, c, k, f)
  }
  const single = () => targets(d, c, [p.member])[0]
  const log = (member, n, w, note, kind = op) =>
    s.movements.unshift({ id: uuid(), ref: id, date: stamp(), kind, actor, member, n, w, note })
  const fund = (rec, keys, w, n, note) => {
    for (const key of keys) {
      feature(d, c, key, op === 'reward' ? 'payroll' : n < 0 ? 'tellerWithdrawals' : 'deposits')
      post(d.members[key], w, n, note, op, id)
      log(key, n, w, note)
    }
    rec.total = amount(Math.abs(n) * keys.length)
  }
  const drawer = () => s.drawers.find((x) => x.actor === actor && !x.closed)
  const closed = () => valid(!paused(d, c, k), 'This campus is paused.')
  switch (op) {
    case 'transfer':
    case 'send':
    case 'withdraw': {
      own({ transfer: 'transfers', send: 'payments', withdraw: 'withdrawals' }[op])
      const n = cents(p.amount),
        w = wallet(p.from),
        to = w === 'checking' ? 'savings' : 'checking'
      if (op === 'transfer') {
        post(m, w, -n, 'To ' + to, 'Transfer', id)
        post(m, to, n, 'From ' + w, 'Transfer', id)
      } else if (op === 'send') {
        const dest = memberKey(d, p.member),
          other = d.members[dest]
        valid(dest && dest !== k && !paused(d, campus(other), dest), 'Recipient unavailable.')
        feature(d, campus(other), dest, 'payments')
        const note = clean(p.note)
        post(m, w, -n, 'To ' + dest + ' ' + note, 'Payment', id, 'Payments')
        post(other, 'checking', n, 'From ' + k + ' ' + note, 'Payment', id)
        ;(d.payments ??= []).unshift({ id, date: stamp(), from: k, to: dest, amount: amount(n), note })
      } else post(m, w, -n, 'ATM withdrawal', 'Withdrawal', id)
      receipt.total = amount(n)
      break
    }
    case 'budget':
      own()
      m.budget = cents(p.amount)
      break
    case 'goal':
      own()
      ;(m.goals ??= []).push({
        id: uuid(),
        name: label(p.title),
        saved: 0,
        target: amount(cents(p.amount)),
      })
      break
    case 'save': {
      own('transfers')
      const g = find(m.goals, p.goal),
        n = cents(p.amount),
        saved = cents(g.saved, true) + n
      valid(saved <= cents(g.target), 'That exceeds your goal.')
      post(m, 'savings', -n, 'Toward ' + g.name, 'Goal', id)
      g.saved = amount(saved)
      if (saved === cents(g.target)) m.points = (m.points || 0) + 50
      receipt.total = amount(n)
      break
    }
    case 'bill': {
      own('bills')
      valid(
        /^\d{4}-\d\d-\d\d$/.test(p.date) &&
          p.date >= nowDay() &&
          Number.isFinite(Date.parse(p.date)) &&
          new Date(p.date).toISOString().startsWith(p.date),
        'Choose a valid date from today onward.',
      )
      const record = {
        id: uuid(),
        date: p.date,
        title: label(p.title),
        cents: cents(p.amount),
        wallet: wallet(p.from),
        status: 'Scheduled',
      }
      ;(m.bills ??= []).unshift(record)
      if (p.date === nowDay()) due(m, record, id)
      break
    }
    case 'cancelBill': {
      own('bills')
      const b = find(m.bills, p.bill)
      valid(b.status === 'Scheduled')
      b.status = 'Canceled'
      break
    }
    case 'payDue': {
      requireThat(dev || role === 'billing')
      receipt.processed = 0
      for (const [key, a] of Object.entries(d.members)) {
        if (campus(a) !== c || paused(d, c, key) || !enabled(d, c, key, 'bills')) continue
        for (const b of list(a.bills))
          if (b.status === 'Scheduled' && b.date <= nowDay()) {
            receipt.processed++
            if (cents(a[b.wallet], true) >= b.cents) due(a, b, id)
            else {
              b.status = 'Failed'
              notify(a, 'Payment failed · ' + b.title)
            }
          }
      }
      break
    }
    case 'preferences':
      own()
      m.preferences = { browser: p.browser === true, activity: p.activity === true }
      m.nickname = clean(p.nickname, 30)
      break
    case 'read':
      own()
      for (const x of list(m.notifications)) x.read = true
      break
    case 'pin':
      own()
      requireThat(await db.check(pin(p.old), m.pinHash), 'Current PIN incorrect.')
      m.pinHash = await db.pin(pin(p.pin))
      res.endActor = actor
      notify(m, 'PIN updated.', 'Security')
      break
    case 'design':
      own('cards')
      m.design = one(p.design, ['Navy', 'Burgundy', 'Silver'])
      break
    case 'limits':
      own('cards')
      m.limit = cents(p.amount)
      m.countLimit = integer(p.count, 100)
      break
    case 'activate':
    case 'lock':
    case 'lost':
    case 'replace': {
      own('cards')
      const card = list(m.v5Cards).find((x) => ['issued', 'active'].includes(x.status))
      if (op === 'activate') {
        valid(card?.status === 'issued' && !m.devCardFrozen, 'Contact the office about this card lock.')
        card.status = 'active'
        m.cardFrozen = false
      }
      if (op === 'lock') {
        valid(card?.status === 'active')
        requireThat(!m.devCardFrozen, 'Contact the office about this card lock.')
        m.cardFrozen = !m.cardFrozen
      }
      if (op === 'lost' || op === 'replace') {
        if (op === 'lost') {
          for (const x of list(m.v5Cards)) x.status = 'lost'
          m.cardFrozen = true
        }
        m.replacement = true
        s.tickets.unshift(
          ticket(k, op === 'lost' ? 'Lost or stolen card' : 'Card replacement', 'Replacement requested.'),
        )
      }
      notify(m, 'Card status · ' + op, 'Card')
      break
    }
    case 'ticket': {
      own()
      let reference = ''
      if (p.transaction) reference = find(m.transactions, p.transaction).id
      const t = ticket(k, reference ? 'Transaction dispute' : label(p.title), label(p.message, 600))
      if (reference) t.transaction = reference
      receipt.ticket = t.id
      s.tickets.unshift(t)
      break
    }
    case 'reply':
    case 'claim':
    case 'resolve': {
      const t = find(s.tickets, p.ticket)
      if (role === 'member') requireThat(t.member === k && op === 'reply')
      else grant('support')
      valid(t.status !== 'Closed', 'Ticket closed.')
      if (op === 'reply')
        t.messages.push({
          from: role === 'member' ? 'Member' : 'Support',
          message: label(p.message, 600),
          date: stamp(),
        })
      else if (op === 'claim') t.assigned = actor
      t.status = op === 'resolve' ? 'Closed' : role === 'member' ? 'Open' : 'In progress'
      if (role !== 'member') notify(d.members[t.member], 'Support updated ticket ' + t.id, 'Support')
      break
    }
    case 'order': {
      own('marketplace')
      feature(d, c, k, 'store')
      valid(Array.isArray(p.cart) && p.cart.length > 0 && p.cart.length <= 50)
      const seen = new Set()
      const items = p.cart.map((line) => {
        const product = find(s.products, line.id),
          qty = integer(line.qty, 99)
        valid(
          product.active && product.stock >= qty && !seen.has(line.id),
          'Check item availability and quantity.',
        )
        seen.add(line.id)
        product.stock -= qty
        return { id: line.id, title: product.title, price: product.price, qty }
      })
      let total = items.reduce((sum, x) => sum + x.price * x.qty, 0)
      const code = clean(p.code).toUpperCase()
      if (code) {
        const coupon = s.discounts.find((x) => x.code === code && x.active)
        valid(coupon, 'Discount code unavailable.')
        total = Math.round((total * (100 - coupon.percent)) / 100)
      }
      valid(total > 0 && total === p.total, 'Price changed. Review your order.')
      checkCard(m, total)
      s.orders.unshift({ id, date: stamp(), member: k, items, total, status: 'Ordered' })
      post(m, 'checking', -total, items.map((x) => x.title).join(', '), 'Card purchase', id, 'Shopping')
      receipt.total = amount(total)
      break
    }
    case 'quote': {
      own('marketplace')
      const coupon = s.discounts.find((x) => x.active && x.code === clean(p.code).toUpperCase())
      valid(coupon, 'Discount code unavailable.')
      receipt.percent = coupon.percent
      break
    }
    case 'refund':
    case 'fulfill':
    case 'approveRefund': {
      const order = find(s.orders, p.order)
      if (op === 'refund') {
        own()
        requireThat(order.member === k)
        valid(['Ordered', 'Fulfilled'].includes(order.status))
        order.status = 'Refund requested'
      } else {
        grant('sell')
        if (op === 'fulfill') {
          valid(order.status === 'Ordered')
          order.status = 'Fulfilled'
        } else {
          valid(order.status === 'Refund requested')
          const key = targets(d, c, [order.member])[0]
          post(d.members[key], 'checking', order.total, 'Store refund', 'Refund', id)
          for (const x of order.items) find(s.products, x.id).stock += x.qty
          order.status = 'Refunded'
        }
      }
      notify(d.members[order.member], 'Order · ' + order.status, 'Store')
      break
    }
    case 'product': {
      grant('sell')
      const a = {
        title: label(p.title),
        price: integer(cents(p.amount), 10000000),
        category: label(p.category),
        stock: integer(p.stock, 100000, 0),
        image: one(p.image, ['shirt', 'book', 'bottle', 'pencil']),
        active: p.active === true,
      }
      if (p.product) Object.assign(find(s.products, p.product), a)
      else s.products.unshift({ id: uuid(), ...a })
      break
    }
    case 'discount': {
      grant('sell')
      const code = label(p.code, 24).toUpperCase(),
        percent = integer(p.percent, 90)
      s.discounts = [
        { code, percent, active: p.active === true },
        ...s.discounts.filter((x) => x.code !== code),
      ]
      break
    }
    case 'open':
    case 'close': {
      grant('cash')
      const counted = cents(p.amount, true),
        a = drawer()
      if (op === 'open') {
        valid(!a, 'Drawer already open.')
        s.drawers.unshift({ id, actor, opened: stamp(), opening: counted, expected: counted })
      } else {
        valid(a, 'Open a drawer first.')
        a.closed = stamp()
        a.counted = counted
        a.variance = counted - a.expected
      }
      break
    }
    case 'verify': {
      grant('cash')
      const key = single(),
        a = d.members[key]
      const code = String(p.code || '')
        .trim()
        .toUpperCase()
      requireThat(/^AC5-[0-9A-F]{24}$/.test(code) && !a.cardFrozen, 'Card could not be verified.')
      const digest = await hash(code)
      requireThat(
        list(a.v5Cards).some((x) => x.status === 'active' && x.digest === digest),
        'Card could not be verified.',
      )
      receipt.verified = key
      break
    }
    case 'staffTransfer': {
      grant('cash')
      const key = single(),
        dest = memberKey(d, p.recipient),
        other = d.members[dest]
      valid(dest && dest !== key && !paused(d, campus(other), dest), 'Recipient unavailable.')
      feature(d, c, key, 'payments')
      feature(d, campus(other), dest, 'payments')
      const w = wallet(p.from),
        n = cents(p.amount),
        note = label(p.note)
      post(d.members[key], w, -n, 'To ' + dest + ' ' + note, 'Payment', id, 'Payments')
      post(other, 'checking', n, 'From ' + key + ' ' + note, 'Payment', id)
      log(key, -n, w, note)
      receipt.total = amount(n)
      break
    }
    case 'deposit':
    case 'cashOut':
    case 'reward':
    case 'bulk': {
      const reward = op === 'reward'
      grant(reward ? 'reward' : 'cash')
      const keys = targets(d, c, ['reward', 'bulk'].includes(op) ? p.members : [p.member])
      const n = cents(p.amount) * (op === 'cashOut' ? -1 : 1),
        w = wallet(p.from),
        note = label(p.note)
      if (!reward) {
        const a = drawer()
        valid(a, 'Open a drawer first.')
        valid(a.expected + n * keys.length >= 0, 'Insufficient drawer cash.')
        a.expected += n * keys.length
      }
      fund(receipt, keys, w, n, note)
      break
    }
    case 'reverse': {
      grant('cash')
      const entry = find(s.movements, p.entry)
      requireThat(entry.actor === actor && ['deposit', 'cashOut', 'bulk'].includes(entry.kind))
      valid(!s.requests.some((x) => x.entry === entry.id && x.status !== 'Declined'))
      s.requests.unshift({ id, entry: entry.id, actor, status: 'Pending', note: label(p.note) })
      break
    }
    case 'approve':
    case 'decline': {
      grant('approve')
      const req = find(s.requests, p.request)
      requireThat(req.actor !== actor && req.status === 'Pending')
      const a = find(s.movements, req.entry)
      if (op === 'approve') {
        const key = targets(d, c, [a.member])[0]
        post(d.members[key], a.w, -a.n, 'Reversal of ' + a.ref, 'Reversal', id)
        log(key, -a.n, a.w, req.note, 'Reversal')
        const till = s.drawers.find((x) => x.actor === req.actor && !x.closed)
        valid(till && till.expected >= a.n, 'The original teller needs an open drawer with enough cash.')
        till.expected -= a.n
      }
      req.approvedBy = actor
      req.status = op === 'approve' ? 'Approved' : 'Declined'
      break
    }
    case 'create': {
      grant('create')
      closed()
      let n = Number(d.nextAcc) || 1001
      while (memberKey(d, n)) n++
      valid(Number.isSafeInteger(n) && n > 0 && n < 1e15)
      const key = 'ACC' + n
      d.members[key] = {
        name: label(p.title),
        accountNumber: key,
        campus: c,
        pinHash: await db.pin(pin(p.pin)),
        checking: 0,
        savings: 0,
        transactions: [],
        notifications: [],
        createdAt: stamp(),
        points: 0,
        goals: [],
        v5Cards: [],
      }
      d.nextAcc = n + 1
      receipt.member = key
      break
    }
    case 'reset': {
      grant('reset')
      const key = single()
      d.members[key].pinHash = await db.pin(pin(p.pin))
      res.endActor = 'member:' + key
      notify(d.members[key], 'PIN reset by staff.', 'Security')
      break
    }
    case 'note': {
      grant('notes')
      const key = single()
      ;((s.notes ??= {})[key] ??= []).unshift({ actor, date: stamp(), note: label(p.note, 300) })
      break
    }
    case 'cardStatus': {
      requireThat(dev)
      const key = single()
      const a = d.members[key],
        card = find(a.v5Cards, p.card)
      valid(['active', 'paused'].includes(card.status), 'This card can no longer be changed.')
      card.status = p.revoke === true ? 'revoked' : card.status === 'active' ? 'paused' : 'active'
      notify(a, 'Card ending ' + (card.last4 || card.id.slice(-4)) + ' · ' + card.status, 'Card')
      break
    }
    case 'issue': {
      grant('issue')
      res.print = []
      for (const key of targets(d, c, p.members)) {
        feature(d, c, key, 'cards')
        const a = d.members[key]
        for (const card of list(a.v5Cards))
          if (['active', 'issued', 'paused'].includes(card.status)) card.status = 'replaced'
        const token =
          'AC5-' +
          Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, '0'))
            .join('')
            .toUpperCase()
        ;(a.v5Cards ??= []).unshift({
          id: uuid(),
          digest: await hash(token),
          last4: token.slice(-4),
          status: 'issued',
          issuedAt: stamp(),
        })
        a.cardFrozen = true
        a.replacement = false
        res.print.push({ name: a.name, token })
        notify(a, 'New card issued. Activate it in Cards.', 'Card')
      }
      break
    }
    case 'class': {
      grant('teach')
      s.classes.unshift({
        id,
        title: label(p.title),
        roster: targets(d, c, p.members),
        task: label(p.task, 300),
        target: cents(p.amount),
        attendance: [],
      })
      break
    }
    case 'attendance': {
      grant('teach')
      const group = find(s.classes, p.group),
        keys = targets(d, c, p.members)
      valid(keys.every((key) => group.roster.includes(key)))
      group.attendance.unshift({ date: stamp(), members: keys })
      break
    }
    case 'complete': {
      own()
      const group = find(s.classes, p.group)
      requireThat(group.roster.includes(k))
      ;(m.assignments ??= {})[group.id] = stamp()
      break
    }
    case 'announce': {
      grant('announce')
      const message = label(p.message, 300)
      s.announcements.unshift({ id, date: stamp(), message })
      for (const a of Object.values(d.members)) if (campus(a) === c) notify(a, message, 'Campus')
      break
    }
    case 'manage': {
      requireThat(dev)
      const key = memberKey(d, p.member),
        a = d.members[key]
      requireThat(a && campus(a) === c)
      if (p.mode === 'rename') a.name = label(p.title)
      else if (p.mode === 'card') {
        a.cardFrozen = !a.cardFrozen
        a.devCardFrozen = a.cardFrozen
        notify(a, 'Card lock updated by the office.', 'Security')
      } else {
        one(p.mode, ['lock', 'unlock', 'archive', 'restore'])
        a.archived = p.mode === 'archive' || (a.archived && p.mode !== 'restore')
        a.locked = !!a.archived || p.mode === 'lock'
        a.devLock = { locked: a.locked }
        res.endActor = 'member:' + key
      }
      break
    }
    case 'campus': {
      requireThat(dev)
      const code = label(p.code, 20)
      valid(/^[a-z][a-z0-9-]+$/.test(code) && !(code in campuses(d)))
      ;(d.v2.campuses ??= {})[code] = label(p.title)
      break
    }
    case 'staff': {
      requireThat(dev)
      const role = one(p.role, ['banker', 'store', 'admin']),
        user = label(p.user, 30).toLowerCase()
      valid(
        /^[a-z][a-z0-9_-]{1,29}$/.test(user) &&
          !['banker', 'store', 'dev', 'constructor', 'prototype'].includes(user),
      )
      const a = { user, role, campus: c, pinHash: await db.pin(pin(p.pin)), enabled: true }
      if (role === 'admin') {
        d.coachAccounts ??= {}
        valid(!Object.hasOwn(d.coachAccounts, user))
        if (!Object.keys(d.coachAccounts).length && !d.coachRosterInitialized && d.adminPinHash)
          d.coachAccounts.coach = { name: 'Coach', campus: 'all', enabled: true, pinHash: d.adminPinHash }
        valid(!Object.hasOwn(d.coachAccounts, user))
        d.coachAccounts[user] = { ...a, name: user }
        d.coachRosterInitialized = true
      } else {
        d.v2.staff ??= []
        valid(!d.v2.staff.some((x) => x.user === user))
        d.v2.staff.push(a)
      }
      break
    }
    case 'staffAccess': {
      requireThat(dev)
      const role = one(p.role, ['admin', 'banker', 'store']),
        user = label(p.user, 40)
      const a =
        role === 'admin' && Object.hasOwn(d.coachAccounts || {}, user)
          ? d.coachAccounts[user]
          : list(d.v2.staff).find((x) => x.user === user && x.role === role)
      valid(a && [c, 'all'].includes(a.campus), 'Named staff account required.')
      a.enabled = !a.enabled
      if (!a.enabled) res.endActor = role + ':' + user
      break
    }
    case 'permission': {
      requireThat(dev)
      const allowed = one(p.role, ['banker', 'store', 'admin']),
        who = allowed + ':' + label(p.user, 40)
      const grants = ((d.v2.grants ??= {})[c] ??= {})
      ;(grants[who] ??= {})[one(p.feature, access[allowed])] = p.enabled === true
      break
    }
    case 'control': {
      requireThat(dev)
      d.devControls ??= {}
      const locked = p.enabled === true
      if (p.feature === 'bank') d.devControls.bank = { ...d.devControls.bank, locked }
      else if (p.feature === 'campus') {
        const controls = (d.devControls.campuses ??= {})
        controls[c] = { ...controls[c], locked }
      } else if (p.feature === 'namedOnly') d.v2.namedOnly = locked
      else {
        const flags = (((d.v5Flags ??= {}).campus ??= {})[c] ??= {})
        flags[
          one(p.feature, [
            'transfers',
            'payments',
            'deposits',
            'withdrawals',
            'tellerWithdrawals',
            'payroll',
            'store',
            'cards',
            'bills',
            'marketplace',
          ])
        ] = !locked
      }
      break
    }
    case 'snapshot':
      requireThat(dev)
      break
    case 'revoke':
      requireThat(dev)
      res.endSession = label(p.session)
      break
    default:
      valid(false, 'Unknown request.')
  }
  return res
}
function ticket(member, title, message) {
  return {
    id: 'AC-' + uuid().slice(0, 10).toUpperCase(),
    member,
    title,
    status: 'Open',
    messages: [{ from: 'Member', date: stamp(), message }],
  }
}

export function createBank(db) {
  return async function request(p, token = '', ip = 'local') {
    valid(p && typeof p === 'object' && !Array.isArray(p))
    const { op } = p,
      digest = await hash(token)
    const rpc = (task, data = {}) => db.rpc(task, { digest, ...data })
    const event = (actor, event, scope) => rpc('event', { actor, event, scope })
    if (op === 'logout') return rpc('revoke')
    if (op === 'login') await db.rate('v2:ip:' + ip, 60, 60)
    else if (!token && op !== 'public') requireThat(false, 'Please sign in.', 401)
    const { data: d, identity: i, revision } = await rpc('read')
    if (op === 'public') return { campuses: campuses(d), locked: !!d.devControls?.bank?.locked }
    if (op === 'login') {
      const role = one(p.role, ['member', 'banker', 'store', 'admin', 'dev']),
        c = p.campus
      valid(Object.hasOwn(campuses(d), c))
      const user = clean(p.username, 40).toLowerCase() || role
      const account = role === 'member' ? memberKey(d, user) : undefined
      const actor = role + ':' + (account || user)
      const ident = {
        role,
        campus: c,
        actor,
        user,
        account,
        id: uuid(),
        staff: ['store', 'banker'].includes(role) && user !== role,
      }
      const v = credential(d, ident)
      await db.rate('v2:login:' + role + ':' + (account || user.replace(/^acc/, '')), 8, 600)
      const ok =
        role === 'dev'
          ? user === 'dev' && (await verifyDev(p.secret, d.devAuth))
          : typeof p.secret === 'string' &&
            /^\d{4,6}$/.test(p.secret) &&
            v &&
            (await db.check(p.secret, v))
      if (!ok || (role !== 'dev' && paused(d, c, account))) {
        await event('anonymous', 'Sign-in denied', c)
        requireThat(false, 'Check your campus and sign-in details, or contact your coach.', 401)
      }
      const secret = uuid() + uuid()
      ident.proof = await hash(v)
      const result = await rpc('start', { digest: await hash(secret), revision, identity: ident })
      requireThat(!result.conflict, 'Please sign in again.', 409)
      await event(actor, 'Sign-in', c)
      return { token: secret, ...profile(d, ident, revision) }
    }
    const v = i && credential(d, i)
    requireThat(
      v && (await hash(v)) === i.proof && (i.role === 'dev' || !paused(d, i.campus, i.account)),
      'Session ended. Sign in again.',
      401,
    )
    const { actor, campus: c } = i
    if (op === 'state') return profile(d, i, revision)
    if (op === 'history') {
      requireThat(i.role === 'member')
      const start = integer(p.start, 10000000, 0)
      const rows = list(d.members[i.account].transactions)
      requireThat(p.revision === revision, 'Records changed. Refresh and try again.', 409)
      return { rows: rows.slice(start, start + 96), count: rows.length }
    }
    if (op === 'search') {
      requireThat(i.role === 'dev')
      const term = label(p.term, 80).toLowerCase()
      valid(term.length > 1, 'Use at least two characters.')
      const matches = []
      function add(kind, scope, reference, title) {
        if (matches.length >= 60) return
        if ([reference, title, scope].join(' ').toLowerCase().includes(term))
          matches.push({ kind, scope, reference, title })
      }
      for (const [key, a] of Object.entries(d.members)) {
        add('Member', campus(a), key, a.name)
        for (const t of list(a.transactions))
          if (
            [t.id, t.ref].some((x) =>
              String(x || '')
                .toLowerCase()
                .includes(term),
            )
          )
            add('Transaction', campus(a), t.ref || t.id, t.type)
      }
      for (const [scope, space] of Object.entries(d.v2?.spaces || {})) {
        for (const x of list(space.tickets)) add('Ticket', scope, x.id, x.title)
        for (const x of list(space.orders)) add('Order', scope, x.id, x.status)
        for (const x of list(space.products)) add('Product', scope, x.id, x.title)
      }
      return { matches }
    }
    if (op === 'health') {
      requireThat(i.role === 'dev')
      return rpc('health')
    }
    await db.rate('v2:activity:' + digest, 90, 60)
    if (op === 'verify') await db.rate('v2:verify:' + actor, 12, 600)
    if (op === 'pin') await db.rate('v2:pin:' + actor, 5, 600)
    valid(typeof p.id === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(p.id))
    // Never fingerprint low-entropy secrets in a database record.
    const fp = await hash(
      JSON.stringify([actor, c, p], (key, value) =>
        ['pin', 'old', 'secret'].includes(key) ? undefined : value,
      ),
    )
    const prior = await rpc('lookup', { id: p.id, fp })
    requireThat(!prior?.expired, 'Sign in again.', 401)
    valid(!prior?.reuse, 'Request number already used.')
    if (prior) return { ...profile(d, i, revision), ...prior }
    let changes
    try {
      changes = await change(d, i, p, db)
    } catch (e) {
      await event(actor, e.status === 403 ? 'Permission denied' : 'Request rejected', c)
      throw e
    }
    const { receipt, endActor, endSession } = changes
    d.updatedAt = stamp()
    ;(d.auditLog ??= []).unshift({ id: p.id, date: d.updatedAt, actor, action: op, campus: c })
    const result = await rpc('commit', {
      revision,
      data: d,
      context: { id: p.id, op, actor, scope: c, fp, receipt },
      endActor,
      endSession,
    })
    requireThat(!result.expired, 'Session expired.', 401)
    requireThat(!result.conflict, 'Another update arrived. Refresh and check before trying again.', 409)
    valid(!result.reuse, 'Request number already used.')
    if (result.repeated) return { ...(await request({ op: 'state' }, token, ip)), ...result }
    return {
      ...profile(d, i, revision + 1),
      ...result,
      print: changes.print,
      reauth: endActor === actor || endSession === i.id,
    }
  }
}

// This entry point only processes server-owned, due bills. The caller cannot
// choose amounts, identities or destinations. Conflicts can safely wait a run.
export async function runBilling(db) {
  const { data } = await db.rpc('read', {})
  let processed = 0
  for (const c of Object.keys(campuses(data))) {
    const { data: d, revision } = await db.rpc('read', {})
    const id = uuid(),
      actor = 'system:billing',
      op = 'payDue'
    const { receipt } = await change(d, { actor, role: 'billing', campus: c }, { id, op }, db)
    if (!receipt.processed) continue
    d.updatedAt = stamp()
    ;(d.auditLog ??= []).unshift({ id, date: d.updatedAt, actor, action: op, campus: c })
    const r = await db.rpc('billing', {
      revision,
      data: d,
      context: { id, op, actor, scope: c, receipt, fp: await hash(id) },
    })
    requireThat(!r.conflict && r.receipt, 'Busy. Retry the billing job.', 409)
    processed += receipt.processed
  }
  return { processed }
}
export function handler(bank, origin, jobs) {
  return async (req) => {
    const headers = {
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'content-type, apikey, x-accu-session',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      Vary: 'Origin',
    }
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    try {
      requireThat(
        req.method === 'POST' && (!req.headers.has('origin') || req.headers.get('origin') === origin),
      )
      if (req.headers.has('x-accu-billing')) {
        requireThat(
          !req.headers.has('origin') &&
            jobs?.secret?.length >= 32 &&
            (await hash(req.headers.get('x-accu-billing'))) === (await hash(jobs.secret)),
        )
        return Response.json(await jobs.run(), { headers })
      }
      valid(req.headers.get('content-type')?.startsWith('application/json'))
      const raw = await req.text()
      valid(raw.length <= 30000)
      const result = await bank(
        JSON.parse(raw),
        req.headers.get('x-accu-session') || '',
        (req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for') || 'unknown').split(',')[0],
      )
      return Response.json(result, { headers })
    } catch (e) {
      return Response.json(
        { error: e.status ? e.message : 'Service unavailable. Check activity before retrying.' },
        { headers, status: e.status || 503 },
      )
    }
  }
}
