export const MAX_ROWS = 20

export function limitOf(value, fallback = 5) {
  const n = typeof value === 'string' ? Number(value) : value
  return Number.isInteger(n) && n >= 1 && n <= MAX_ROWS ? n : fallback
}

export function eligible(row, id) {
  return !!row && (!row.id || row.id === id) && !row.blank && !row.archived &&
    row.origin !== 'subagent' && row.origin !== 'side' && Number.isFinite(row.updatedAt)
}

// Match DSH's updated sort, not visit order or the per-workspace pin order.
// The candidates are bounded: never sort the whole session history on an update.
export function recentIds(ids, byId, archived, count) {
  const limit = limitOf(count)
  const excluded = archived.length ? new Set(archived) : null
  const top = []
  for (const id of ids) {
    const row = byId[id]
    if (!eligible(row, id) || excluded?.has(id)) continue
    // Most updates do not cross the cutoff. Avoid all binary-search lookups in that case.
    if (top.length === limit) {
      const last = top[limit - 1]
      const cutoff = byId[last].updatedAt
      if (row.updatedAt < cutoff || (row.updatedAt === cutoff && id >= last)) continue
    }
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

// A folded header needs no order or complete candidate list.
export function hasRows(list, archived) {
  const excluded = archived.length > 32 ? new Set(archived) : null
  return list.ids.some(id => eligible(list.byId[id], id) && !(excluded ? excluded.has(id) : archived.includes(id)))
}

export function keptRows(list, archived, ids, limit) {
  // Freeze only IDs, never the underlying data or membership. At most 20 probes,
  // without building a second full index on every snapshot.
  const valid = ids.filter(id => eligible(list.byId[id], id) && !archived.includes(id))
  return valid.filter(id => list.ids.includes(id)).slice(0, limit)
}

// Only two ids in a mounted workspace. A mainView handoff can transiently retain
// two sessions. Stay on the old one until there is a single confirmed successor.
export function foregroundPair(list, archived, previous, suspended = false) {
  const kept = keptRows(list, archived, previous, 2)
  if (suspended || (kept[0] && list.byId[kept[0]].retainedBy?.mainView > 0)) return kept
  let current
  for (const id of list.ids) {
    const row = list.byId[id]
    if (!(row?.retainedBy?.mainView > 0)) continue
    if (current && id !== current) return kept
    current = id
  }
  if (!current || !eligible(list.byId[current], current) || archived.includes(current)) return kept
  return kept[0] ? [current, kept[0]] : [current]
}

export function folderName(path) {
  if (typeof path !== 'string' || !path) return ''
  return path.split(/[\\/]+/).filter(Boolean).at(-1) ?? path
}

// Compare only the native rows shown together. Equal paths share one label, and
// siblings that collide grow just far enough to disambiguate their parent.
export function directoryLabels(paths) {
  const parts = paths.map(path => typeof path === 'string' ? path.split(/[\\/]+/).filter(Boolean) : [])
  return parts.map((own, index) => {
    if (!own.length) return folderName(paths[index])
    let depth = 1
    for (const other of parts) {
      if (own === other) continue
      let common = 0
      while (common < own.length && common < other.length && own.at(-1-common) === other.at(-1-common)) common++
      if (common !== own.length || common !== other.length) depth = Math.max(depth, common + 1)
    }
    return own.slice(-depth).join('/')
  })
}

// A tree and a flat list have a common set of row props. Search results do not.
export function showsRecent(view) {
  return !!view?.workspaceReady && view.list?.phase === 'ready' &&
    Array.isArray(view.list.ids) && !!view.list.byId && typeof view.list.byId === 'object' &&
    Array.isArray(view.rowState?.archivedSessionIds) && Array.isArray(view.rowState.pinnedSessionIds) &&
    view.rowState.archivedFilter !== 'only' &&
    (Array.isArray(view.workspaces) || Array.isArray(view.sessionIds))
}

// The native list view is the only child that owns both the row hooks and a
// ready Session catalogue. DSH 0.4 can place it beside a search-results slot.
export function compatibleView(props) {
  return typeof props?.open === 'function' && typeof props?.usePanelInfo === 'function' &&
    typeof props?.useSessionAccess === 'function' && showsRecent(props)
}

// Older DSH releases pass one view element; 0.4 passes an array of siblings
// (including a false placeholder when the search box is idle). Accept both.
export function findViewIndex(children, valid) {
  const items = Array.isArray(children) ? children : [children]
  return items.findIndex(valid)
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
