import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_ROWS, limitOf, recentIds, projectList, showsRecent, folderName, compatibleView, findViewIndex } from '../src/model.js'

const history = (n) => {
  const ids = Array.from({ length: n }, (_, i) => `s${i}`)
  return { phase: 'ready', ids, byId: Object.fromEntries(ids.map((id, i) => [id, {
    id, updatedAt: 100 + i, cwd: i % 2 ? '/workspace/a' : '/workspace/b', blank: false,
  }])) }
}
const listView = (list) => ({ list, workspaces: [], workspaceReady: true,
  rowState: { archivedSessionIds: [], pinnedSessionIds: [], archivedFilter: 'default' } })

test('handles empty, loading and partially resolved lists', () => {
  assert.deepEqual(recentIds([], {}, [], 5), [])
  const list = history(1)
  assert.deepEqual(recentIds(['missing', 's0', 's0'], list.byId, [], 5), ['s0'])
  assert.equal(showsRecent(listView({ ...list, phase: 'loading' })), false)
})

test('uses last update across workspaces, not focus, pin position or input order', () => {
  const { ids, byId } = history(8)
  byId.s0.retainedBy = { mainView: 1 }
  byId.s1.pinned = true
  Object.freeze(ids)
  const result = recentIds(ids, byId, [], 3)
  assert.deepEqual(result, ['s7', 's6', 's5'])
  byId.s0.updatedAt = 200
  assert.deepEqual(recentIds(ids, byId, [], 3), ['s0', 's7', 's6'])
})

test('excludes archived, blank, side, subagent and invalid rows, but keeps forks', () => {
  const { ids, byId } = history(8)
  byId.s7.blank = true
  byId.s6.origin = 'subagent'
  byId.s5.origin = 'side'
  byId.s4.updatedAt = NaN
  byId.s2.parentId = 's0'
  assert.deepEqual(recentIds(ids, byId, ['s3'], 2), ['s2', 's1'])
  assert.deepEqual(recentIds(ids, byId, [], 1), ['s3'])
})

test('breaks ties by ascending id without duplicating entries', () => {
  const { byId } = history(3)
  byId.s1.updatedAt = byId.s0.updatedAt
  assert.deepEqual(recentIds(['s1', 's0', 's1', 's2'], byId, [], 2), ['s2', 's0'])
})

test('top-k matches full ordering for every selectable count, including ties', () => {
  const { ids, byId } = history(2048)
  ids.forEach((id, i) => { byId[id].updatedAt = i * 137 % 329 })
  const expected = ids.slice().sort((a, b) => byId[b].updatedAt - byId[a].updatedAt || (a < b ? -1 : 1))
  for (let n = 1; n <= MAX_ROWS; n++) assert.deepEqual(recentIds(ids, byId, [], n), expected.slice(0, n))
})

test('restores local display choices and handles corrupt preferences', () => {
  for (const n of [1, 5, 9, 20]) assert.equal(limitOf(String(n)), n)
  for (const invalid of [null, false, '', undefined, 0, -1, 1.3, 21, 'bad', Infinity]) {
    assert.equal(limitOf(invalid, 7), 7)
  }
  assert.equal(limitOf(null), 5)
})

test('resolves POSIX, Windows and root names without exposing a fake directory', () => {
  assert.equal(folderName('/work/example project/'), 'example project')
  assert.equal(folderName('C:\\work\\项目\\'), '项目')
  assert.equal(folderName('/'), '/')
  assert.equal(folderName('C:\\'), 'C:')
  assert.equal(folderName(undefined), '')
})

test('search, archived-only and incomplete snapshots do not show the extra group', () => {
  const view = listView(history(2))
  assert.equal(showsRecent(view), true)
  assert.equal(showsRecent({ ...view, workspaceReady: false }), false)
  assert.equal(showsRecent({ query: 'a', workspaces: [] }), false)
  assert.equal(showsRecent({ ...view, rowState: { archivedFilter: 'only' } }), false)
  assert.equal(showsRecent({ ...view, workspaces: undefined, sessionIds: [] }), true)
})

test('finds the native list in single-child and DSH 0.4 sibling layouts', () => {
  const view = { ...listView(history(2)), open() {}, usePanelInfo() {}, useSessionAccess() {} }
  assert.equal(compatibleView(view), true)
  assert.equal(findViewIndex(view, compatibleView), 0)
  assert.equal(findViewIndex([false, view], compatibleView), 1)
  assert.equal(findViewIndex([{ ...view, workspaceReady: false }, view], compatibleView), 1)
  assert.equal(findViewIndex([false, { ...view, open: undefined }], compatibleView), -1)
  assert.equal(compatibleView({ ...view, rowState: { ...view.rowState, archivedFilter: 'only' } }), false)
})

test('projects more than five rows without overriding real workspace state or menu actions', () => {
  const list = history(25)
  const ids = recentIds(list.ids, list.byId, [], 20)
  const writes = []
  const actions = []
  const view = { ...listView(list), workspaces: [{ workspaceId: 'a', sessionIds: list.ids }],
    open: id => actions.push(id), onSessionRenameRequest: id => actions.push(id),
    onSessionRevealed: id => writes.push(id), setGroupExpanded: id => writes.push(id),
    setSessionOrder: id => writes.push(id) }
  view.rowState.pinnedSessionIds = [ids.at(-1)]
  const slice = projectList(view, ids)
  assert.deepEqual(slice.list.ids, ids)
  assert.equal(slice.revealSessionId, ids.at(-2))
  slice.onSessionRevealed(ids[0]); slice.setGroupExpanded('a'); slice.setSessionOrder('a')
  assert.deepEqual(writes, [])
  slice.open(ids[0]); slice.onSessionRenameRequest(ids[2])
  assert.deepEqual(actions, ['s24', 's22'])
  assert.equal(view.workspaces[0].sessionIds.length, 25)
  assert.equal(view.list.ids.length, 25)
})

test('flat list limits native members and drops reveal behavior', () => {
  const list = history(10)
  const view = { ...listView(list), workspaces: undefined, sessionIds: list.ids, revealSessionId: 's1' }
  const flat = projectList(view, ['s9'])
  assert.deepEqual(flat.sessionIds, ['s9'])
  assert.equal(flat.revealSessionId, undefined)
  assert.equal(view.revealSessionId, 's1')
})
