import { test } from 'node:test'
import assert from 'node:assert/strict'
import { showsRecent, recentIds } from '../src/model.js'

const ready = { workspaceReady: true, workspaces: [], list: { ids: ['A'], phase: 'ready', byId: { A: { updatedAt: 1 } } },
  rowState: { archivedSessionIds: [], pinnedSessionIds: [], archivedFilter: 'default' } }

for (const key of ['archivedSessionIds', 'pinnedSessionIds']) {
  test(`do not project without the ${key} snapshot`, () => {
    for (const value of [undefined, null, false, 'A', {}]) {
      assert.equal(showsRecent({ ...ready, rowState: { ...ready.rowState, [key]: value } }), false)
    }
    assert.equal(showsRecent(ready), true)
  })
}
test('a missing byId snapshot is not a valid row source', () => {
  for (const byId of [null, undefined, 1, 'session']) {
    assert.equal(showsRecent({ ...ready, list: { ...ready.list, byId } }), false)
  }
})
test('real but partial catalogues and archives keep their normal filtering semantics', () => {
  const { list } = ready
  assert.equal(showsRecent({ ...ready, list: { ...list, byId: {} } }), true)
  assert.deepEqual(recentIds(list.ids, {}, [], 5), [])
  assert.deepEqual(recentIds(list.ids, list.byId, ['A'], 5), [])
  assert.deepEqual(recentIds(list.ids, list.byId, [], 5), ['A'])
})
