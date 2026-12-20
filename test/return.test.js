import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as model from '../src/model.js'

function catalogue(ids = ['a', 'b', 'c', 'd']) {
  return { phase: 'ready', ids, byId: Object.fromEntries(ids.map((id, i) =>
    [id, { id, updatedAt: i + 1, title: 'Same', cwd: `/place/${id}/app`, retainedBy: {} }])) }
}

test('a background completion does not change the previous foreground target', () => {
  const list = catalogue()
  let visits = []
  function visit(id) {
    for (const row of Object.values(list.byId)) row.retainedBy = { mainView: Number(row.id === id) }
    visits = model.foregroundPair(list, [], visits)
    return visits
  }
  assert.deepEqual(visit('a'), ['a'])
  assert.deepEqual(visit('b'), ['b', 'a'])
  list.byId.c.updatedAt = 500
  assert.deepEqual(visit('b'), ['b', 'a'])
  assert.deepEqual(visit('c'), ['c', 'b'])
  assert.deepEqual(visit('b'), ['b', 'c'])
  assert.deepEqual(visit('a'), ['a', 'b'])
})

test('loss of membership wins over a retained summary; restoration cannot replay a target', () => {
  for (const mode of ['ids', 'summary', 'archive', 'blank', 'side', 'mismatch', 'nan']) {
    const list = catalogue()
    const archived = mode === 'archive' ? ['a'] : []
    list.byId.b.retainedBy.mainView = 1
    if (mode === 'ids') list.ids = ['b', 'c', 'd']
    if (mode === 'summary') list.byId.a = undefined
    if (mode === 'blank') list.byId.a.blank = true
    if (mode === 'side') list.byId.a.origin = 'side'
    if (mode === 'mismatch') list.byId.a.id = 'other'
    if (mode === 'nan') list.byId.a.updatedAt = NaN
    const pair = model.foregroundPair(list, archived, ['b', 'a'])
    assert.deepEqual(pair, ['b'], mode)
    assert.deepEqual(model.foregroundPair(list, [], pair), ['b'])
    assert.equal(model.recentIds(list.ids, list.byId, archived, 5).includes('a'), false)
  }
})

test('do not guess from timestamps, blank, side, subagent or ambiguous main views', () => {
  const list = catalogue()
  assert.deepEqual(model.foregroundPair(list, [], []), [])
  list.byId.c.retainedBy.mainView = 1
  for (const extra of [{ blank: true }, { origin: 'side' }, { origin: 'subagent' }]) {
    const row = list.byId.c
    list.byId.c = { ...row, ...extra }
    assert.deepEqual(model.foregroundPair(list, [], ['a']), ['a'])
    list.byId.c = row
  }
  list.byId.d.retainedBy.mainView = 1
  assert.deepEqual(model.foregroundPair(list, [], ['a']), ['a'])
})

test('frozen order ignores time changes, immediately evicts invalid rows, never fills from background', () => {
  const list = catalogue()
  const frozen = Object.freeze(['c', 'a', 'b'])
  list.byId.d.updatedAt = 9999
  assert.deepEqual(model.keptRows(list, [], frozen, 5), frozen)
  list.ids = ['a', 'b', 'd']
  assert.deepEqual(model.keptRows(list, ['a'], frozen, 5), ['b'])
  assert.deepEqual(model.keptRows(list, [], frozen, 1), ['a'])
})

test('folded groups need only the first eligible item, even in a 50k list', () => {
  const ids = Array.from({ length: 50000 }, (_, i) => `s${i}`)
  let reads = 0
  const byId = new Proxy({}, {get(_, id) { reads++;return { id, updatedAt: 10 } }})
  assert.equal(model.hasRows({ ids, byId }, ['s0']), true)
  assert.equal(reads, 2)
  assert.equal(model.hasRows(catalogue(), ['a','b','c','d']), false)
})

test('only ambiguous folder names grow to their shortest distinguishing suffix', () => {
  const paths = ['/alpha/web/app', '/beta/web/app', '/alpha/docs/app', '/other/lab', '/other/lab/', null]
  assert.deepEqual(model.directoryLabels(paths), ['alpha/web/app','beta/web/app','docs/app','lab','lab',''])
  assert.deepEqual(model.directoryLabels(['C:\\src\\app', 'D:\\src\\app', '/', '', undefined]),
    ['C:/src/app','D:/src/app','/','',''])
  assert.deepEqual(model.directoryLabels(['/tmp/app', '/app', '/tmp/app']), ['tmp/app','app','tmp/app'])
})

test('ranking remains identical to the stable oracle for 50k mixed rows and twenty limits', () => {
  const list = catalogue(Array.from({ length: 50000 }, (_, i) => `s${i}`))
  const excluded = []
  list.ids.forEach((id,i) => {
    const row = list.byId[id]
    row.updatedAt = (i * 277) % 913
    if (i % 9 === 0) row.blank = true
    if (i % 13 === 0) row.origin = 'side'
    if (i % 5 === 0) excluded.push(id)
  })
  const skip = new Set(excluded)
  const expected = list.ids.filter(id => !skip.has(id) && !list.byId[id].blank && !list.byId[id].origin)
    .sort((a,b) => list.byId[b].updatedAt-list.byId[a].updatedAt || (a<b?-1:1))
  const input = [...list.ids, ...list.ids.slice(0,500)]
  for (let count=1;count<=20;count++) {
    assert.deepEqual(model.recentIds(input,list.byId,excluded,count), expected.slice(0,count))
  }
})
