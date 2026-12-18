import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './fixture.mjs'
const f = await fixture(process.env.PGHOST)
const { bank, login } = f
const invoke = (who, op, data = {}) => bank({ op, id: crypto.randomUUID(), ...data }, who.token)
const state = (who) => invoke(who, 'state')
const m = await login(),
  t = await login('banker'),
  coach = await login('admin'),
  store = await login('store'),
  dev = await login('dev')
test.after(() => f.close())
test('auth, brute-force control, permissions and redaction', async () => {
  await assert.rejects(bank({ op: 'state' }), /sign in/)
  for (let i = 0; i < 8; i++)
    await assert.rejects(
      bank({ op: 'login', role: 'member', username: '000', campus: 'main', secret: '' }),
      /Check/,
    )
  await assert.rejects(
    bank({ op: 'login', role: 'member', username: '000', campus: 'main', secret: '' }),
    /Too many/,
  )
  assert(!/pinHash|devAuth|digest|ACC1043/.test(JSON.stringify(m)))
  assert(!store.members)
  for (const user of [m, t, coach, store])
    await assert.rejects(invoke(user, 'control', { feature: 'bank', enabled: true }), /Access/)
  await assert.rejects(invoke(m, 'deposit'), /Access/)
  await assert.rejects(invoke(t, 'health'), /Access/)
  await assert.rejects(login('member', 'west', '1042'), /Check/)
})
test('campus isolation, deposits, cash, bulk, independent reversal approval', async () => {
  await invoke(t, 'open', { amount: '200' })
  const p = { member: '1042', amount: '30', from: 'checking', note: 'Test' }
  await assert.rejects(invoke(t, 'deposit', { ...p, member: '2011' }), /unavailable/)
  await assert.rejects(invoke(t, 'bulk', { ...p, members: ['1042', '1042'] }), /Duplicate/)
  await invoke(t, 'bulk', { ...p, members: ['1043', '1044'] })
  const tx = await invoke(t, 'deposit', p)
  assert.equal((await state(m)).member.checking, 1278.5)
  const req = await invoke(t, 'reverse', { entry: tx.movements[0].id, note: 'Duplicate' })
  const request = req.requests[0].id
  await assert.rejects(invoke(t, 'approve', { request }), /Access/)
  await invoke(coach, 'approve', { request })
  await assert.rejects(invoke(coach, 'approve', { request }))
  await invoke(t, 'cashOut', { ...p, member: '1043' })
  assert.equal((await state(m)).member.checking, 1248.5)
  assert.equal((await invoke(t, 'close', { amount: 230 })).drawers[0].variance, 0)
})
test('atomic transfers, cents, replay, cross-campus, overdraft and races', async () => {
  const p = { amount: '0.01', from: 'checking', id: crypto.randomUUID() }
  await invoke(m, 'transfer', p)
  assert((await invoke(m, 'transfer', p)).repeated)
  assert.equal((await state(m)).member.savings, 1600.01)
  await assert.rejects(invoke(m, 'transfer', { ...p, amount: '20' }), /already/)
  await assert.rejects(invoke(m, 'transfer', { amount: '0.001', from: 'checking' }))
  await assert.rejects(invoke(m, 'withdraw', { amount: 50000, from: 'checking' }), /Insufficient/)
  await invoke(m, 'send', { member: '2011', amount: '1.05', from: 'checking' })
  assert.equal((await login('member', 'west')).member.checking, 251.05)
  const results = await Promise.allSettled(
    [1, 2].map(() => invoke(m, 'withdraw', { from: 'checking', amount: 1000 })),
  )
  assert.equal(results.filter((x) => x.status === 'fulfilled').length, 1)
  assert.equal((await state(m)).member.checking, 247.44)
})
test('card lock, inventory, checkout, idempotency, spending limits, refund', async () => {
  const product = m.products[0],
    cart = [{ id: product.id, qty: 1 }],
    order = { cart, total: product.price, id: crypto.randomUUID() }
  await invoke(m, 'lock')
  await assert.rejects(invoke(m, 'order', order), /unlock/)
  await invoke(m, 'lock')
  await assert.rejects(invoke(m, 'order', { ...order, cart: [...cart, ...cart] }), /availability/)
  await assert.rejects(
    invoke(m, 'order', { ...order, cart: [{ id: product.id, qty: 60 }] }),
    /availability/,
  )
  await invoke(m, 'limits', { amount: 10, count: 2 })
  await assert.rejects(invoke(m, 'order', order), /limit/)
  await invoke(m, 'limits', { amount: 200, count: 10 })
  await invoke(m, 'order', order)
  assert((await invoke(m, 'order', order)).repeated)
  assert.equal((await state(m)).products[0].stock, 15)
  await invoke(store, 'fulfill', { order: order.id })
  await invoke(m, 'refund', { order: order.id })
  await invoke(store, 'approveRefund', { order: order.id })
  await assert.rejects(invoke(store, 'approveRefund', { order: order.id }))
  assert.equal((await state(m)).products[0].stock, 16)
  assert.equal((await state(m)).member.checking, 247.44)
})
test('goals, scheduled payment, education, support privacy and card issuance', async () => {
  const goal = (await invoke(m, 'goal', { title: 'Bike', amount: 20 })).member.goals.at(-1)
  await invoke(m, 'save', { goal: goal.id, amount: 10 })
  await invoke(m, 'bill', {
    date: new Date().toISOString().slice(0, 10),
    title: 'Bus',
    amount: 3,
    from: 'checking',
  })
  const group = (
    await invoke(coach, 'class', { title: 'Class', task: 'Save', members: ['1042'], amount: 500 })
  ).classes[0]
  await invoke(m, 'complete', { group: group.id })
  const ticket = (await invoke(m, 'ticket', { title: 'Help', message: 'Question' })).receipt.ticket
  await assert.rejects(
    invoke(await login('member', 'main', '1043'), 'reply', { ticket, message: 'Hello' }),
    /Access/,
  )
  await invoke(coach, 'reply', { ticket, message: 'Response' })
  const issue = await invoke(t, 'issue', { members: ['1042'] })
  assert.match(issue.print[0].token, /^AC5-[A-F0-9]{24}$/)
  assert(!JSON.stringify(await state(dev)).includes(issue.print[0].token))
  assert.equal((await invoke(m, 'activate')).member.cardFrozen, false)
})
test('dev grants, locks, expiry and final reconciliation', async () => {
  await invoke(dev, 'permission', { role: 'banker', user: 'banker', feature: 'issue', enabled: false })
  await assert.rejects(invoke(t, 'issue', { members: ['1042'] }), /Access/)
  await invoke(dev, 'manage', { member: '1042', mode: 'lock' })
  await assert.rejects(state(m), /Session/)
  const h = await invoke(dev, 'health')
  assert.equal(h.imbalances, 0)
  assert.deepEqual(h.mismatches, [])
  await f.query('update renaissance.sessions set expires=now()')
  await assert.rejects(state(t), /Session/)
})
test('private staff notes, snapshots, named grants and V6 compatibility', async () => {
  const staff = await login('banker'),
    owner = await login('dev')
  await invoke(staff, 'note', { member: '1044', note: 'Verification complete' })
  assert.equal((await state(staff)).members.find((x) => x.id === 'ACC1044').notes.length, 1)
  assert.equal(
    (
      await f.query(
        "select data ? 'v2' or (data->'members'->'ACC1044') ? 'v2notes' as leaked from club_state",
      )
    ).leaked,
    false,
  )
  await assert.rejects(invoke(staff, 'snapshot'))
  await invoke(owner, 'snapshot')
  assert.equal((await invoke(owner, 'health')).snapshots.length, 2)
  await f.query("update club_state set version=version+1 where id='main'")
  assert.equal((await state(staff)).members.find((x) => x.id === 'ACC1044').notes.length, 1)
  await invoke(staff, 'staffTransfer', {
    member: '1044',
    recipient: '2011',
    from: 'checking',
    amount: '10.00',
    note: 'Club dues',
  })
  assert.deepEqual((await invoke(owner, 'health')).mismatches, [])
})
test('job authorization, due payment, duplicate run and reconciliation', async () => {
  const { handler, runBilling } = await import('../../supabase/functions/renaissance/bank.mjs')
  const alex = await login('member', 'main', '1043')
  const before = alex.member.checking
  await invoke(alex, 'bill', {
    title: 'School lunch',
    amount: 12.34,
    date: '2099-01-01',
    from: 'checking',
  })
  assert.deepEqual(await runBilling(f.db), { processed: 0 })
  // Advance a synthetic bill to a past due date.
  await f.query(
    "update club_state set data=jsonb_set(data,'{members,ACC1043,bills,0,date}','\"2020-01-01\"'),version=version+1",
  )
  const secret = crypto.randomUUID()
  const app = handler(bank, 'https://school.invalid', { secret, run: () => runBilling(f.db) })
  const run = (key) =>
    app(new Request('https://school.invalid/job', { method: 'POST', headers: { 'x-accu-billing': key } }))
  assert.equal((await run('wrong')).status, 403)
  assert.deepEqual(await (await run(secret)).json(), { processed: 1 })
  assert.deepEqual(await (await run(secret)).json(), { processed: 0 })
  assert.equal((await state(alex)).member.checking, Number((before - 12.34).toFixed(2)))
  assert.deepEqual((await invoke(await login('dev'), 'health')).mismatches, [])
})
test('named desk, role revocation and scanned card verification', async () => {
  const owner = await login('dev')
  const pin = String((crypto.getRandomValues(new Uint32Array(1))[0] % 900000) + 100000)
  await invoke(owner, 'staff', { user: 'localdesk', role: 'banker', pin })
  const loginData = { op: 'login', username: 'localdesk', secret: pin, role: 'banker' }
  await assert.rejects(bank({ ...loginData, campus: 'west' }), /Check/)
  const desk = await bank({ ...loginData, campus: 'main' })
  const student = await login('member', 'main', '1044')
  const result = await invoke(desk, 'issue', { members: ['1044'] })
  await invoke(student, 'activate')
  const code = result.print[0].token
  assert.equal((await invoke(desk, 'verify', { member: '1044', code })).receipt.verified, 'ACC1044')
  await assert.rejects(invoke(desk, 'verify', { member: '1043', code }), /verified/)
  await invoke(owner, 'staffAccess', { user: 'localdesk', role: 'banker' })
  await assert.rejects(state(desk), /Session/)
})
test('owner search, individual card state and revision-bound history pages', async () => {
  const owner = await login('dev')
  const member = await login('member', 'main', '1044')
  const card = member.cards[0].id
  await assert.rejects(invoke(member, 'search', { term: 'Jules' }), /Access/)
  const found = await invoke(owner, 'search', { term: 'Jules' })
  assert.equal(found.matches[0].scope, 'west')
  await invoke(owner, 'cardStatus', { member: '1044', card })
  assert.equal((await state(member)).cards[0].status, 'paused')
  await invoke(owner, 'cardStatus', { member: '1044', card })
  assert.equal((await state(member)).cards[0].status, 'active')
  await f.query(
    `update club_state set version=version+1,data=jsonb_set(data,'{members,ACC1044,transactions}',(select jsonb_agg(jsonb_build_object('id',n,'date',now(),'type','Deposit','amount',1)) from generate_series(1,123)n))`,
  )
  const updated = await state(member)
  assert.equal(updated.member.historyCount, 123)
  assert.equal(updated.member.transactions.length, 24)
  const extra = await invoke(member, 'history', { revision: updated.revision, start: 24 })
  assert.equal(extra.rows.length, 96)
  assert.equal(extra.rows[0].id, 25)
  await assert.rejects(
    invoke(member, 'history', { revision: member.revision, start: 0 }),
    /Records changed/,
  )
})
