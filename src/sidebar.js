// Loaded inside DSH's client factory. This module uses only the supplied React.
export function sidebar(React, css, model) {
  const { createElement: h, cloneElement, isValidElement, Children } = React
  const { MAX_ROWS, limitOf, recentIds, projectList, showsRecent, folderName } = model
  const slot = 'sidebar.workspaces'
  const trailing = 'sidebar.session.row.trailing'
  const ns = 'dsh-recent-sessions'
  const Directory = React.createContext(null)
  const messages = {
    zh: { heading: '最近会话', limit: '最近会话展示条数', count: '{n} 条', order: '按最后更新时间排序' },
    en: { heading: 'Recent sessions', limit: 'Number of recent sessions', count: '{n}', order: 'Sorted by last update' },
  }

  function read(key) {
    try { return window.localStorage.getItem(`${ns}.${key}`) } catch { return null }
  }

  function remember(key, value) {
    try {
      if (value === null) window.localStorage.removeItem(`${ns}.${key}`)
      else window.localStorage.setItem(`${ns}.${key}`, String(value))
    } catch { /* A restricted browser can still use the controls in memory. */ }
  }

  // Only the rows inside our provider get the small folder label. DSH already
  // renders the full working directory and title in the native hover card.
  function Folder() {
    const path = React.useContext(Directory)
    const name = folderName(path)
    if (!name) return null
    return h('span', { className: 'drs-folder', title: path, 'aria-label': path },
      h('svg', { viewBox: '0 0 16 16', width: 12, height: 12, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.25, 'aria-hidden': true },
      h('path', { d: 'M1.5 4a1 1 0 0 1 1-1H6l1.6 1.7h5.9a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1Z' })),
      h('bdi', null, name))
  }

  // This version of DSH exposes the browser, not a public row factory. The
  // native tree's React elements (not DOM nodes) already carry all row props.
  // Keep their type, refs, action slots, opener and hover group intact.
  function collectRows(children, map) {
    Children.forEach(children, child => {
      if (!isValidElement(child)) return
      const { node, onOpen } = child.props
      if (node && typeof onOpen === 'function') map.set(node.id, child)
      else if (child.props.children) collectRows(child.props.children, map)
    })
  }

  function NativeRows({ view, ids, heading }) {
    const slice = React.useMemo(() => projectList(view.props, ids), [view.props, ids])
    // The grouped and flat render functions have different hooks. The caller
    // keys this component per mode, so their hook state is never shared.
    const useNativeList = view.type
    const group = useNativeList(slice)
    const rows = new Map()
    collectRows(group.props.children, rows)
    if (rows.size !== ids.length) throw new Error('Unsupported workspace row structure')
    const items = ids.map(id => {
      const row = rows.get(id)
      if (!row) throw new Error('Incomplete workspace row projection')
      // Retain DSH's drag-to-copy. A chronological list must not issue manual
      // reorders or scroll the real workspace when the extra rows mount.
      return h(Directory.Provider, { key: id, value: row.props.node.cwd },
        cloneElement(row, { drag: undefined, onReveal: undefined }))
    })
    return cloneElement(group, { className: 'drs-body' },
      h('div', { role: 'tree', className: 'drs-list', 'aria-label': heading }, items))
  }

  function Recent({ view, t, defaultLimit }) {
    const [folded, setFolded] = React.useState(() => read('folded') === '1')
    const [choice, setChoice] = React.useState(() => read('rows'))
    const limit = limitOf(choice, defaultLimit)
    const { list, rowState } = view.props
    const ids = React.useMemo(() => recentIds(list.ids, list.byId, rowState.archivedSessionIds, limit),
      [list.ids, list.byId, rowState.archivedSessionIds, limit])
    const target = React.useId()
    if (!ids.length) return null
    const heading = t('heading')
    return h('section', { className: 'drs-group', 'aria-label': heading },
      h('style', null, css),
      h('div', { className: 'drs-heading' },
        h('button', { className: 'drs-toggle', type: 'button', title: t('order'),
          'aria-expanded': !folded, 'aria-controls': target,
          onClick: () => {
            remember('folded', folded ? null : '1')
            setFolded(!folded)
          } },
        h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none',
          stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'm4.25 6.25 3.75 3.6 3.75-3.6' })), heading),
        h('select', { className: 'drs-count', 'aria-label': t('limit'), title: t('limit'), value: limit,
          onChange: e => {
            const n = limitOf(e.target.value, defaultLimit)
            const next = n === defaultLimit ? null : n
            remember('rows', next)
            setChoice(next)
          } },
        Array.from({ length: MAX_ROWS }, (_, i) => h('option', { key: i + 1, value: i + 1 }, t('count', { n: i + 1 }))))),
      h('div', { id: target, hidden: folded }, !folded && h(NativeRows, {
        key: Array.isArray(view.props.sessionIds) ? 'flat' : 'grouped', view, ids, heading,
      })))
  }

  class Guard extends React.Component {
    state = { failed: false }
    static getDerivedStateFromError() { return { failed: true } }
    componentDidCatch(error) { console.warn('[dsh-recent-sessions] Using the original workspace list.', error) }
    render() { return this.state.failed ? this.props.fallback : this.props.children }
  }

  function extend(browser, t, config) {
    // The workspace slot is single and is the sole owner allowed to render the
    // row slots. Decorate its existing render in place, never claim another
    // slot's children, re-register the shell, or touch the application DOM.
    const useBrowser = browser.component
    const defaults = config?.defaultLimit
    const subscribe = fn => defaults?.subscribe?.(fn) ?? (() => {})
    const snapshot = () => limitOf(defaults?.get?.())
    let live = true
    function WithRecent(props) {
      const defaultLimit = React.useSyncExternalStore(subscribe, snapshot, snapshot)
      const result = useBrowser(props)
      if (!live || !props.wide || !isValidElement(result)) return result
      const children = result.props.children
      if (!Array.isArray(children)) return result
      const area = children.find(child => isValidElement(child) && child.props['data-sidebar-list-area'] !== undefined)
      const view = area?.props.children
      if (!isValidElement(view) || typeof view.type !== 'function' || !showsRecent(view.props)) return result
      const section = h(Guard, { key: 'recent', fallback: null }, h(Recent, { view, t, defaultLimit }))
      const next = cloneElement(area, {}, section, view)
      return cloneElement(result, {}, ...children.map(child => child === area ? next : child))
    }
    function Workspace(props) {
      return h(Guard, { fallback: h(useBrowser, props) }, h(WithRecent, props))
    }
    browser.component = Workspace
    return () => {
      live = false
      if (browser.component === Workspace) browser.component = useBrowser
    }
  }

  return {
    inject: ['slots', 'locale'],
    apply(ctx, config) {
      // The child declaration and its browser are created and disposed together.
      // Locale registration also refreshes mounted slot consumers on hot load.
      ctx.slots.inject(trailing, function* () {
        const browser = ctx.slots.entries(slot).find(entry => entry.children?.[trailing] && entry.locale === 'workspace')
        if (!browser || typeof browser.component !== 'function' || Object.isFrozen(browser)) {
          console.warn('[dsh-recent-sessions] No compatible workspace browser registered.')
          return
        }
        yield ctx.locale.register(ns, messages)
        yield ctx.slots.register({ name: trailing, id: ns, order: -10 }, Folder)
        yield extend(browser, ctx.locale.bind(ns), config)
      })
    },
  }
}
