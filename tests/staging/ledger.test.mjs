import { sandbox } from './fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
test('V6 cutover, balanced legacy updates, rejected corruption, service boundary and reconciliation', async () => {
  const db = await sandbox(process.env.PGHOST)
  const c = await db.pool.connect()
  const query = async (sql) => (await c.query(sql)).rows[0]
  try {
    await query('begin')
    const initial = {
      securityVersion: 6,
      members: {
        ACC1: {
          pinHash: 'synthetic',
          checking: 50.03,
          savings: 25,
          campus: 'west',
          transactions: [{ id: 'preserved' }],
        },
      },
    }
    await c.query("insert into club_state values('main',$1,7,now())", [initial])
    const reject = async (sql, message) => {
      await query('savepoint before_attempt')
      await assert.rejects(query(sql), message)
      await query('rollback to before_attempt')
    }
    await reject("select renaissance.activate('{}')", /verification/)
    const { check } = await query('select renaissance.preflight() as check')
    assert.equal(check.checking, 5003)
    assert.equal(check.savings, 2500)
    await c.query('select renaissance.activate($1)', [check])
    assert.deepEqual((await query("select data from club_state where id='main'")).data, initial)
    await reject('select renaissance.activate(renaissance.preflight())', /duplicate/)
    await query('set local role anon')
    await reject("select public.renaissance_server('read','{}')", /permission denied/)
    await query('set local role authenticated')
    await reject('select * from renaissance.lines', /permission denied/)
    await query('set local role service_role')
    await reject(
      "update club_state set version=8,data=jsonb_set(data,'{members,ACC1,checking}','1.234')",
      /balance/,
    )
    await query("update club_state set version=8,data=jsonb_set(data,'{members,ACC1,checking}','12.01')")
    assert.equal((await query('select count(*)::int n from renaissance.lines')).n, 5)
    assert.deepEqual((await query('select renaissance.checks() h')).h, {
      imbalances: 0,
      mismatches: [],
      entries: 2,
      active: true,
    })
    await reject('delete from renaissance.journal', /permission denied/)
  } finally {
    await c.query('rollback')
    c.release()
    await db.close()
  }
})
