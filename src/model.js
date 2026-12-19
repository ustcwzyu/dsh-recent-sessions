export const MAX_ROWS = 20

export function limitOf(value, fallback = 5) {
  const n = typeof value === 'string' ? Number(value) : value
  return Number.isInteger(n) && n >= 1 && n <= MAX_ROWS ? n : fallback
}

// Match DSH's updated sort, not visit order or the per-workspace pin order.
// The candidates are bounded: never sort the whole session history on an update.
export function recentIds(ids, byId, archived, count) {
  const limit = limitOf(count)
  const excluded = new Set(archived)
  const top = []
  for (const id of ids) {
    const row = byId[id]
    if (!row || row.blank || row.origin === 'subagent' || row.origin === 'side' ||
        !Number.isFinite(row.updatedAt) || excluded.has(id)) continue
    let lo = 0
    let hi = top.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      const other = top[mid]
      const delta = byId[other].updatedAt - row.updatedAt
      if (delta > 0 || (delta === 0 && other < id)) lo = mid + 1
      else hi = mid
    }
    if (lo === limit || top[lo] === id) continue
    top.splice(lo, 0, id)
    if (top.length > limit) top.pop()
  }
  return top
}

export function folderName(path) {
  if (typeof path !== 'string' || !path) return ''
  return path.split(/[\\/]+/).filter(Boolean).at(-1) ?? path
}

// A tree and a flat list have a common set of row props. Search results do not.
export function showsRecent(view) {
  return !!view?.workspaceReady && view.list?.phase === 'ready' &&
    Array.isArray(view.list.ids) && !!view.rowState && view.rowState.archivedFilter !== 'only' &&
    (Array.isArray(view.workspaces) || Array.isArray(view.sessionIds))
}

const ignore = () => {}

// Feed a read-only slice to the native list. It owns activity, child status,
// unread state, permissions, menu wiring and worktree path resolution. Never
// send the synthetic grouping or the reveal watermark to the host store.
export function projectList(view, ids) {
  const pinned = new Set(view.rowState.pinnedSessionIds)
  const last = ids.findLast(id => !pinned.has(id)) ?? ids.at(-1)
  const slice = {
    ...view,
    list: { ...view.list, ids },
    setSessionOrder: ignore,
    onSessionRevealed: ignore,
    revealSessionId: undefined,
  }
  if (Array.isArray(view.sessionIds)) return { ...slice, sessionIds: ids }
  return {
    ...slice,
    workspaces: [], ungroupedSessionIds: ids, nestWorkspaces: false,
    groupExpansion: { '': true }, setGroupExpanded: ignore,
    // The native tree initially creates only five rows. Raise its local
    // watermark through the last non-pinned item, then drop onReveal on rows.
    revealSessionId: last,
  }
}
