// Synthetic-only PG17 harness. No Supabase URL, remote or production fallback.
import pg from 'pg'
import { randomInt, randomBytes, randomUUID, pbkdf2Sync } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { createBank, hash } from '../../supabase/functions/renaissance/bank.mjs'
export async function sandbox(host) {
  if (!host.startsWith('/')) throw Error('Use a local test socket.')
  const config = { host, user: 'postgres', database: 'postgres' }
  const admin = new pg.Client(config)
  await admin.connect()
  const database = 'stage_' + randomBytes(8).toString('hex')
  await admin.query('create database ' + database)
  const pool = new pg.Pool({ ...config, database })
  const query = async (sql, params) => (await pool.query(sql, params)).rows[0]
  await query('create extension pgcrypto')
  const file = await readFile(new URL('baseline.sql', import.meta.url), 'utf8')
  await pool.query(file.slice(file.indexOf('create table')))
  const dir = new URL('../../supabase/migrations/', import.meta.url)
  for (const name of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort())
    await pool.query(await readFile(new URL(name, dir), 'utf8'))
  return {
    query,
    pool,
    async close() {
      await pool.end()
      await admin.query('drop database ' + database)
      await admin.end()
    },
  }
}
export async function fixture(host) {
  const { query, pool, close } = await sandbox(host)
  const limits = new Map()
  const db = {
    async pin(p) {
      return (await query("select crypt($1,gen_salt('bf',6)) as h", [p])).h
    },
    async check(p, h) {
      return (await query('select crypt($1,$2)=$2 ok', [p, h])).ok
    },
    async rpc(task, p) {
      const client = await pool.connect()
      try {
        await client.query('set role service_role')
        return (await client.query('select public.renaissance_server($1,$2) as r', [task, p])).rows[0].r
      } finally {
        await client.query('reset role')
        client.release()
      }
    },
    async rate(k, max, seconds) {
      const key = await hash(k),
        now = Date.now()
      const l = limits.get(key) || []
      const hits = l.filter((t) => t + seconds * 1000 > now)
      if (hits.length >= max) throw Object.assign(new Error('Too many attempts'), { status: 429 })
      limits.set(key, [...hits, now])
    },
  }
  const raw = () => String(randomInt(100000, 1000000))
  const secret = {
    member: raw(),
    admin: raw(),
    store: raw(),
    banker: raw(),
    dev: randomBytes(24).toString('hex'),
  }
  const pinHash = await db.pin(secret.member)
  const date = (days) => new Date(Date.now() - days * 86400000).toISOString()
  function member(key, name, campus, checking, savings) {
    return {
      name,
      accountNumber: key,
      campus,
      pinHash,
      checking,
      savings,
      transactions: [],
      notifications: [],
      points: 185,
      v5Cards: [
        { id: randomUUID(), status: 'active', last4: '4829', digest: randomBytes(32).toString('hex') },
      ],
      goals: [],
    }
  }
  const jordan = member('ACC1042', 'Jordan Lee', 'main', 1248.5, 1600)
  const tx = [
    ['Campus Café', -8.5, 'Food & drink', 'Card purchase', 0],
    ['Student Council stipend', 75, 'Other', 'Deposit', 1],
    ['Campus Bookstore', -32, 'Shopping', 'Card purchase', 2],
    ['Transfer to savings', -50, 'Other', 'Transfer', 3],
    ['Science Club', -15, 'Activities', 'Payment', 4],
    ['Art supplies', -28, 'Shopping', 'Card purchase', 5],
    ['Lunch plan', -90, 'Food & drink', 'Card purchase', 6],
    ['Field trip', -30, 'Activities', 'Payment', 8],
    ['Bus pass', -26.5, 'Other', 'Payment', 9],
    ['Lunch', -12, 'Food & drink', 'Card purchase', 33],
  ]
  jordan.transactions = tx.map(([note, amount, category, type, days]) => ({
    id: randomUUID(),
    note,
    amount,
    category,
    type,
    date: date(days),
    account: 'checking',
  }))
  jordan.transactions.splice(4, 0, {
    id: randomUUID(),
    note: 'Transfer from checking',
    amount: 50,
    account: 'savings',
    type: 'Transfer',
    date: date(3),
  })
  jordan.goals = [
    { id: randomUUID(), name: 'New laptop', target: 1000, saved: 650 },
    { id: randomUUID(), name: 'Class trip', target: 500, saved: 210 },
  ]
  jordan.notifications = [
    { message: 'Your Student Council stipend was deposited.', date: date(1), read: false },
    { message: 'Your debit card is active.', date: date(3), read: true },
  ]
  const products = ['Campus hoodie', 'Spiral notebook', 'Water bottle', 'Pencil set'].map((title, k) => ({
    id: randomUUID(),
    title,
    image: ['shirt', 'book', 'bottle', 'pencil'][k],
    price: [3200, 550, 1400, 300][k],
    category: ['Apparel', 'Supplies', 'Accessories', 'Supplies'][k],
    active: true,
    stock: 16,
  }))
  const salt = randomBytes(20)
  const d = {
    securityVersion: 6,
    nextAcc: 3000,
    members: {
      ACC1042: jordan,
      ACC1043: member('ACC1043', 'Alex Park', 'main', 150, 200),
      ACC1044: member('ACC1044', 'Sam Ortiz', 'main', 30, 50),
      ACC2011: member('ACC2011', 'Jules Chen', 'west', 250, 900),
    },
    coachAccounts: {
      coach: { name: 'Taylor', pinHash: await db.pin(secret.admin), enabled: true, campus: 'all' },
    },
    bankerPinHash: await db.pin(secret.banker),
    storePinHash: await db.pin(secret.store),
    devAuth: {
      salt: salt.toString('base64'),
      iterations: 210000,
      hash: pbkdf2Sync(secret.dev, salt, 210000, 32, 'sha256').toString('base64'),
    },
    v2: { spaces: { main: { products, discounts: [{ code: 'CLUB10', active: true, percent: 10 }] } } },
  }
  const services = d.v2
  delete d.v2
  await query("insert into club_state values('main',$1,1,now())", [d])
  await query('select renaissance.activate(renaissance.preflight())')
  await query('update renaissance.private_state set body=$1', [services])
  const bank = createBank(db)
  const demoBank = createBank({ ...db, rate: async () => {} })
  const login = (
    role = 'member',
    campus = 'main',
    username = { member: campus === 'west' ? '2011' : '1042', admin: 'coach' }[role] || role,
  ) => bank({ op: 'login', role, username, campus, secret: secret[role] })
  const demo = (role, campus) =>
    demoBank({
      op: 'login',
      role,
      campus,
      username: { member: campus === 'west' ? '2011' : '1042', admin: 'coach' }[role] || role,
      secret: secret[role],
    })
  return { query, db, bank, login, demo, close }
}
