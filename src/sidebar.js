// Loaded inside DSH's client factory. This module uses only the supplied React.
export function sidebar(React, css, model) {
  const { createElement: h, cloneElement, isValidElement, Children } = React
  const { MAX_ROWS, limitOf, recentIds, projectList, showsRecent, directoryLabels,
    foregroundPair, hasRows, keptRows, compatibleView, findViewIndex } = model
  const slot = 'sidebar.workspaces'
  const trailing = 'sidebar.session.row.trailing'
  const ns = 'dsh-recent-sessions'
  // Shared by independent client factories during hot replacement. Never stamp
  // the native component or slot entry with plugin metadata.
  const owner = Symbol.for(`${ns}.workspace`)
  const rendererIds = new WeakMap()
  let rendererId = 0
  const callable = component => typeof component === 'function' && !component.prototype?.isReactComponent
  const Directory = React.createContext(null)
  const messages = {
    zh: { heading: '最近会话', short: '最近会话', limit: '最近会话展示条数', count: '{n} 条', order: '按最后更新时间排序',
      back: '返回上个会话', untitled: '未命名会话', unavailable: '当前范围内没有可打开的会话' },
    en: { heading: 'Recent sessions', short: 'Recent', limit: 'Number of recent sessions', count: '{n}', order: 'Sorted by last update',
      back: 'Back to previous session', untitled: 'Untitled session', unavailable: 'No accessible sessions in this range' },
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
    const { path, name, distinct } = React.useContext(Directory) ?? {}
    if (!name) return null
    return h('span', { className: distinct ? 'drs-folder drs-distinct' : 'drs-folder', title: path, 'aria-label': path },
      h('svg', { viewBox: '0 0 16 16', width: 12, height: 12, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.25, 'aria-hidden': true },
      h('path', { d: 'M1.5 4a1 1 0 0 1 1-1H6l1.6 1.7h5.9a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1Z' })),
      h('bdi', null, name))
  }

  // This version of DSH exposes the browser, not a public row factory. The
  // native tree's React elements (not DOM nodes) already carry all row props.
  // Keep their type, refs, action slots, opener and hover group intact.
  function collectRows(children, map, open) {
    let valid = true
    Children.forEach(children, child => {
      if (!valid || !isValidElement(child)) return
      const { node, onOpen } = child.props
      if (node && typeof onOpen === 'function') {
        if (map.has(node.id) || onOpen !== open) valid = false
        else map.set(node.id, child)
      } else if (child.props.children) valid = collectRows(child.props.children, map, open)
    })
    return valid
  }

  function CheckedRow({ row, directory, useSessionAccess }) {
    if (!useSessionAccess(row.props.node.id, 'session/follow') || row.props.node.archived) return null
    // Keep the native click, context menu, rename and drag-to-copy. No synthetic
    // reorder or scroll side effects reach the real workspace.
    return h(Directory.Provider, { value: directory }, cloneElement(row, { drag: undefined, onReveal: undefined }))
  }

  function NativeRows({ view, ids, heading, unavailable }) {
    const slice = React.useMemo(() => projectList(view.props, ids), [view.props, ids])
    // The grouped and flat render functions have different hooks. The caller
    // keys this component per mode, so their hook state is never shared.
    const useNativeList = view.type
    const group = useNativeList(slice)
    if (!isValidElement(group)) return null
    const rows = new Map()
    // A partial projection can be transient. Hide it, not the real workspace;
    // do not permanently trip the error boundary on an incomplete snapshot.
    if (!collectRows(group.props.children, rows, slice.open) ||
        rows.size !== ids.length || ids.some(id => !rows.has(id))) return null
    const paths = ids.map(id => rows.get(id).props.node.cwd)
    const names = directoryLabels(paths)
    const items = ids.map((id, i) => {
      const directory = { path: paths[i], name: names[i], distinct: names[i].length > 1 && names[i].includes('/') }
      return h(CheckedRow, { key: id, row: rows.get(id), directory, useSessionAccess: slice.useSessionAccess })
    })
    return cloneElement(group, { className: 'drs-body' },
      h('div', { role: 'tree', className: 'drs-list', 'aria-label': heading }, items),
      h('p', { className: 'drs-unavailable' }, unavailable))
  }

  // Access is evaluated by the host hook, not inferred from reachability or row time.
  // This component always has a real id, including on the very first visit.
  function Previous({ props, pair, history, suspended, t, toggle, invalidate }) {
    const { list, rowState, open, useSessionAccess } = props
    const [current, previous] = pair
    const activeAllowed = useSessionAccess(current, 'session/follow')
    const targetAllowed = useSessionAccess(previous ?? current, 'session/follow')
    const target = previous && list.byId[previous]
    const available = activeAllowed && targetAllowed && target && !suspended &&
      list.byId[current]?.retainedBy?.mainView > 0 && !(target.retainedBy?.mainView > 0)
    const button = React.useRef(null)
    const enter = React.useRef('idle')
    React.useLayoutEffect(() => {
      const hadHistory = history.current.length > 0
      history.current = !activeAllowed ? [] : targetAllowed ? pair : [current]
      // Permissions can change independently of the list. Forget rejected ids
      // in the memoized selection too, so reauthorization never revives a target.
      if (hadHistory && (!activeAllowed || (previous && !targetAllowed))) invalidate()
    }, [activeAllowed, targetAllowed, current, previous, pair, history, invalidate])
    const attach = React.useCallback(node => {
      const old = button.current
      if (!node && old && old.ownerDocument.activeElement === old) toggle.current?.focus({ preventScroll: true })
      button.current = node
    }, [toggle])
    if (!available) return null
    const label = `${t('back')}: ${target.title?.trim() || t('untitled')}`
    return h('button', { ref: attach, className: 'drs-back', type: 'button', title: label, 'aria-label': label,
      // Repeated keypress events can otherwise bounce back and forth before
      // a single Enter key is released. Do not debounce mouse or AT clicks.
      onKeyDown: e => { if (e.key === 'Enter' && !e.repeat) enter.current = 'down' },
      onKeyUp: e => { if (e.key === 'Enter') enter.current = 'idle' },
      onBlur: () => { enter.current = 'idle' },
      onClick: e => {
        if (e.detail === 0 && enter.current !== 'idle') {
          if (enter.current === 'used') { e.preventDefault(); e.stopPropagation(); return }
          enter.current = 'used'
        }
        if (history.current[1] !== previous || !list.byId[current]?.retainedBy?.mainView ||
            list.byId[previous]?.retainedBy?.mainView > 0 ||
            keptRows(list, rowState.archivedSessionIds, pair, 2).length !== 2) return
        open(previous)
      } },
    h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor',
      strokeWidth: 1.45, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
    h('path', { d: 'M6.25 2.75 2.5 6.5l3.75 3.75M3 6.5h6.5a3.5 3.5 0 0 1 0 7H8' })))
  }

  function Recent({ view, t, defaultLimit, history }) {
    const [folded, setFolded] = React.useState(() => read('folded') === '1')
    const [choice, setChoice] = React.useState(() => read('rows'))
    const limit = limitOf(choice, defaultLimit)
    const { list, rowState, usePanelInfo } = view.props
    const suspended = usePanelInfo(info => info.activePanelId !== null)
    const archived = rowState.archivedSessionIds
    const toggle = React.useRef(null)
    const [hold, setHold] = React.useState(null)
    const [epoch, invalidate] = React.useReducer(value => value + 1, 0)
    const pair = React.useMemo(() => foregroundPair(list, archived, history.current, suspended),
      [list.ids, list.byId, archived, suspended, history, epoch])
    React.useLayoutEffect(() => { if (!pair.length) history.current = [] }, [pair, history])
    const ids = React.useMemo(() => {
      if (folded) return null
      if (hold) return keptRows(list, archived, hold.ids, limit)
      return recentIds(list.ids, list.byId, archived, limit)
    }, [list.ids, list.byId, archived, limit, folded, hold])
    const visible = React.useMemo(() => folded ? hasRows(list, archived) : !!ids.length,
      [folded, list.ids, list.byId, archived, ids])
    // Only freeze ordinary ranking. Disappearing rows, permissions and native
    // statuses stay live. A pointer leaving must not cancel a keyboard selection.
    const freeze = (key, value) => setHold(old => {
      if (!value && !old) return null
      if (old?.[key] === value) return old
      const next = { ids, ...old, [key]: value }
      return next.pointer || next.keyboard ? next : null
    })
    const releasePointer = e => {
      if (e.pointerType !== 'touch' && hold?.pointer === e.pointerId + 1) freeze('pointer', false)
    }
    React.useLayoutEffect(() => {
      if (hold && (!visible || !ids?.length)) setHold(null)
    }, [hold, visible, ids])
    const target = React.useId()
    if (!visible) return null
    const heading = t('heading')
    return h('section', { className: 'drs-group', 'aria-label': heading },
      h('style', null, css),
      h('div', { className: 'drs-heading' },
        h('button', { ref: toggle, className: 'drs-toggle', type: 'button', title: t('order'),
          'aria-label': heading, 'aria-expanded': !folded, 'aria-controls': target,
          onClick: () => {
            remember('folded', folded ? null : '1')
            setHold(null)
            setFolded(!folded)
          } },
        h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none',
          stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'm4.25 6.25 3.75 3.6 3.75-3.6' })),
        h('span', { className: 'drs-title' }, heading), h('span', { className: 'drs-short' }, t('short'))),
        pair.length > 0 && h(Previous, { props: view.props, pair, history, suspended, t, toggle, invalidate }),
        h('select', { className: 'drs-count', 'aria-label': t('limit'), title: t('limit'), value: limit,
          onChange: e => {
            const n = limitOf(e.target.value, defaultLimit)
            const next = n === defaultLimit ? null : n
            remember('rows', next)
            setHold(null)
            setChoice(next)
          } },
        Array.from({ length: MAX_ROWS }, (_, i) => h('option', { key: i + 1, value: i + 1 }, t('count', { n: i + 1 }))))),
      h('div', { className: 'drs-content', id: target, hidden: folded,
        onPointerOver: e => { if (e.pointerType !== 'touch') freeze('pointer', e.pointerId + 1) },
        onPointerLeave: releasePointer, onPointerCancel: releasePointer,
        onFocus: e => { if (e.target.matches(':focus-visible')) freeze('keyboard', true) },
        onKeyDownCapture: () => freeze('keyboard', true),
        onBlur: e => { if (!e.currentTarget.contains(e.relatedTarget)) freeze('keyboard', false) },
      }, !folded && h(NativeRows, {
        key: Array.isArray(view.props.sessionIds) ? 'flat' : 'grouped', view, ids, heading, unavailable: t('unavailable'),
      })))
  }

  class Guard extends React.Component {
    state = { failed: false }
    static getDerivedStateFromError() { return { failed: true } }
    componentDidCatch() { console.warn('[dsh-recent-sessions] Using the original workspace list.') }
    render() { return this.state.failed ? this.props.fallback : this.props.children }
  }

  function extend(browser, t, config) {
    // The workspace slot is single and is the sole owner allowed to render the
    // row slots. Decorate its existing render in place, never claim another
    // slot's children, re-register the shell, or touch the application DOM.
    const useBrowser = browser.component[owner]?.original ?? browser.component
    const defaults = config?.defaultLimit
    let live = true
    // A later extension may retain our component after we release the slot.
    // Retire already mounted consumers as well as future renders of that copy.
    const mounts = new Set()
    const subscribe = fn => {
      if (!live) return () => {}
      const stop = defaults?.subscribe?.(fn)
      const detach = () => { if (mounts.delete(retire)) stop?.() }
      const retire = () => { detach(); fn() }
      mounts.add(retire)
      return detach
    }
    const snapshot = () => live ? limitOf(defaults?.get?.()) : 0
    // Version-specific adapter. Isolate inspection from all model and action logic.
    function projectBrowser(result, defaultLimit, history) {
      const children = result.props.children
      if (!Array.isArray(children)) return result
      const area = children.find(child => isValidElement(child) && child.props['data-sidebar-list-area'] !== undefined)
      const areaChildren = Array.isArray(area?.props.children) ? area.props.children : [area?.props.children]
      const viewIndex = findViewIndex(areaChildren, child =>
        isValidElement(child) && callable(child.type) && compatibleView(child.props))
      if (!area || viewIndex < 0) return result
      const view = areaChildren[viewIndex]
      if (!rendererIds.has(view.type)) rendererIds.set(view.type, ++rendererId)
      const section = h(Guard, { key: `recent:${rendererIds.get(view.type)}`, fallback: null },
        h(Recent, { view, t, defaultLimit, history }))
      const next = cloneElement(area, {}, ...areaChildren.flatMap((child, index) =>
        index === viewIndex ? [section, view] : [child]))
      return cloneElement(result, {}, ...children.map(child => child === area ? next : child))
    }
    function WithRecent(props) {
      const history = React.useRef([])
      const defaultLimit = React.useSyncExternalStore(subscribe, snapshot, snapshot)
      const result = useBrowser(props)
      React.useLayoutEffect(() => { if (!live) history.current = [] }, [defaultLimit])
      if (!live || !props.wide || !isValidElement(result)) return result
      return projectBrowser(result, defaultLimit, history)
    }
    function Workspace(props) {
      return h(Guard, { fallback: h(useBrowser, props) }, h(WithRecent, props))
    }
    const waiting = new Set()
    Object.defineProperty(Workspace, owner, { value: { original: useBrowser, waiting, active: () => live } })
    browser.component = Workspace
    return () => {
      if (!live) return
      live = false
      if (browser.component === Workspace) Reflect.set(browser, 'component', useBrowser)
      for (const retire of mounts) retire()
      // Let the old locale and trailing entry finish disposal before a still
      // active replacement can claim them. Never supersede an unrelated owner.
      if (browser.component === useBrowser) for (const resume of waiting) queueMicrotask(resume)
      waiting.clear()
    }
  }

  return {
    inject: ['slots', 'locale'],
    apply(ctx, config) {
      // The child declaration and its browser are created and disposed together.
      // Locale registration also refreshes mounted slot consumers on hot load.
      ctx.slots.inject(trailing, function* () {
        const browser = ctx.slots.entries(slot).find(entry => entry.children?.[trailing] && entry.locale === 'workspace')
        const original = browser?.component?.[owner]?.original ?? browser?.component
        let disposed = false
        let release
        const start = () => {
          if (disposed) return
          const field = browser && Object.getOwnPropertyDescriptor(browser, 'component')
          if (!field?.writable || !callable(field.value)) {
            console.warn('[dsh-recent-sessions] No compatible workspace browser registered.')
            return
          }
          const current = field.value[owner]
          if ((current?.original ?? field.value) !== original) return
          if (current?.active()) {
            current.waiting.add(start)
            release = () => current.waiting.delete(start)
            return
          }
          const undo = []
          release = () => { for (const stop of undo.splice(0).reverse()) stop() }
          try {
            undo.push(ctx.locale.register(ns, messages))
            undo.push(ctx.slots.register({ name: trailing, id: ns, order: -10 }, Folder))
            undo.push(extend(browser, ctx.locale.bind(ns), config))
          } catch {
            release()
            console.warn('[dsh-recent-sessions] Could not attach; keeping the original workspace list.')
          }
        }
        start()
        yield () => { disposed = true; release?.() }
      })
    },
  }
}
