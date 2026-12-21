import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { AgentPill } from './AgentPill.tsx'
import { MAX_ZOOM, MIN_ZOOM } from './canvas/camera.ts'
import { Canvas } from './canvas/Canvas.tsx'
import type { Editor } from './canvas/editor.ts'
import type { CanvasView } from './canvas/view.ts'
import { HistoryPanel } from './HistoryPanel.tsx'
import { CloseIcon, FitIcon, HelpIcon, HistoryIcon, MinusIcon, MoonIcon, PlusIcon, SidebarIcon, SunIcon, UndoIcon } from './icons.tsx'
import { Sidebar } from './Sidebar.tsx'
import { agentCssVars, agentLabel, clearErrors, connect, fromHash, openBoard, restoreRev, showRev, toggleHistory, undoAgent, useStore } from './store.ts'
import { useTheme } from './theme.ts'

const SIDEBAR_KEY = 'libreta.sidebar'
function initialSidebarOpen(): boolean {
  if (typeof window !== 'undefined' && window.innerWidth <= 768) return false
  try {
    return localStorage.getItem(SIDEBAR_KEY) !== 'closed'
  } catch {
    return true
  }
}

const SHORTCUT_LIST: [string, string][] = [
  ['V / H', 'Select / Pan'],
  ['R / O / D', 'Box / Ellipse / Diamond'],
  ['A / T / N', 'Arrow / Text / Sticky'],
  ['F / P', 'Frame / Pen'],
  ['Enter', 'Edit text'],
  ['⌘D', 'Duplicate'],
  ['⌘Z / ⇧⌘Z', 'Undo / Redo'],
  ['⌘+ / ⌘− / ⌘0', 'Zoom in / out / 100%'],
  ['⇧1', 'Fit to content'],
  ['Space + drag', 'Pan canvas'],
  ['⌘V / Drop', 'Add image'],
  ['⌘K / ⌘\\', 'Search / Toggle sidebar'],
]

export function App() {
  const state = useStore()
  const view = useRef<CanvasView>(undefined)
  const editor = useRef<Editor>(undefined)
  const [zoom, setZoom] = useState(1)
  const [theme, toggleTheme] = useTheme()
  const [sidebarOpen, setSidebarOpen] = useState(initialSidebarOpen)
  const [createSignal, setCreateSignal] = useState(0)
  const [helpOpen, setHelpOpen] = useState(false)

  const setSidebar = (next: boolean) => {
    setSidebarOpen(next)
    try {
      localStorage.setItem(SIDEBAR_KEY, next ? 'open' : 'closed')
    } catch {}
  }

  useEffect(() => {
    connect()
    const onHash = () => openBoard(fromHash(location.hash))
    onHash()
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault()
        setSidebar(!sidebarOpen)
      } else if (e.key === 'Escape' && helpOpen) {
        setHelpOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sidebarOpen, helpOpen])

  const folder = state.path?.includes('/') ? state.path.slice(0, state.path.lastIndexOf('/')) : undefined
  const activeAgentCss = state.agentName ? (agentCssVars(state.agentName, theme) as CSSProperties) : undefined

  return (
    <div className="app">
      <Sidebar library={state.library} current={state.path} open={sidebarOpen} onClose={() => setSidebar(false)} createSignal={createSignal} />
      <main>
        <header>
          {!sidebarOpen && (
            <button className="icon-btn" onClick={() => setSidebar(true)} title="Show sidebar (⌘\)" aria-label="Show sidebar">
              <SidebarIcon size={16} />
            </button>
          )}
          <div className="breadcrumb">
            {folder && <span className="crumb-folder">{folder} /</span>}
            <h1 className="title">{state.board?.name ?? 'Libreta'}</h1>
            {state.board && <span className="muted rev num">r{state.board.rev}</span>}
          </div>
          <span className="spacer" />
          {state.errors.length > 0 && (
            <div className="error-pill" role="alert">
              <span className="error-text" title={state.errors[0]}>
                {state.errors[0]}
              </span>
              <button className="icon-btn" onClick={clearErrors} aria-label="Dismiss error">
                <CloseIcon size={12} />
              </button>
            </div>
          )}
          {state.agentRev !== undefined && state.lastBy === 'agent' && (
            <button
              className="agent-undo"
              style={activeAgentCss}
              onClick={() => undoAgent(state.agentRev!)}
              title={`Undo ${agentLabel(state.agentName)}'s latest change`}
            >
              <span className="agent-dot" />
              <span className="agent-who">{agentLabel(state.agentName)}</span>
              <span className="agent-verb"> edited</span>
              <span className="sep" />
              <UndoIcon size={13} />
              <span>Undo</span>
            </button>
          )}
          {state.board && (
            <button className={`hdr-btn ${state.historyOpen ? 'on' : ''}`} onClick={toggleHistory} title="Change history" aria-pressed={state.historyOpen}>
              <HistoryIcon size={14} />
              <span className="hdr-label">History</span>
            </button>
          )}
          {state.board && (
            <div className="zoom-controls" role="group" aria-label="Zoom controls">
              <button
                onClick={() => view.current?.zoomOut()}
                disabled={zoom <= MIN_ZOOM + 1e-4}
                title="Zoom out (⌘−)"
                aria-label="Zoom out"
              >
                <MinusIcon size={13} />
              </button>
              <button
                className="zoom-pct num"
                onClick={() => view.current?.resetZoom()}
                title="Reset zoom to 100% (⌘0)"
                aria-label={`Zoom ${Math.round(zoom * 100)}%, reset to 100%`}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                onClick={() => view.current?.zoomIn()}
                disabled={zoom >= MAX_ZOOM - 1e-4}
                title="Zoom in (⌘+)"
                aria-label="Zoom in"
              >
                <PlusIcon size={13} />
              </button>
              <span className="zoom-sep" aria-hidden="true" />
              <button onClick={() => view.current?.fitToContent()} title="Fit to content (⇧1)" aria-label="Fit to content">
                <FitIcon size={13} />
              </button>
            </div>
          )}
          <button className="icon-btn" onClick={toggleTheme} title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} aria-label="Toggle theme">
            {theme === 'dark' ? <SunIcon size={15} /> : <MoonIcon size={15} />}
          </button>
          {!state.connected ? (
            <span className="conn-offline" role="status">
              Reconnecting…
            </span>
          ) : (
            <span className="dot on" title="Connected to local server" aria-label="Connected" />
          )}
        </header>
        <div className="workspace" style={activeAgentCss}>
          <div className="stage">
            {state.board && state.path ? (
              <Canvas
                board={state.preview?.board ?? state.board}
                path={state.path}
                lastBy={state.lastBy}
                readOnly={!!state.preview}
                onExitPreview={() => showRev(undefined)}
                onRestorePreview={state.preview ? () => restoreRev(state.preview!.rev) : undefined}
                view={view}
                editor={editor}
                onZoom={setZoom}
              />
            ) : (
              <div className="empty">
                {state.path ? (
                  <p className="muted">Loading board…</p>
                ) : (
                  <div className="empty-card">
                    <h2>No board open</h2>
                    <p className="muted">Pick a board from the library, create a new one, or ask an agent to open one.</p>
                    <button
                      className="primary-btn"
                      onClick={() => {
                        setSidebar(true)
                        setCreateSignal((n) => n + 1)
                      }}
                    >
                      <PlusIcon size={14} />
                      <span>New board</span>
                    </button>
                  </div>
                )}
              </div>
            )}
            {state.board && state.agents && <AgentPill agents={state.agents} theme={theme} />}
            {state.board && (
              <div className="help-corner">
                {helpOpen && (
                  <div className="shortcuts-popover" role="dialog" aria-label="Keyboard shortcuts">
                    <div className="shortcuts-head">
                      <strong>Shortcuts</strong>
                      <button className="icon-btn" onClick={() => setHelpOpen(false)} aria-label="Close shortcuts">
                        <CloseIcon size={13} />
                      </button>
                    </div>
                    <dl>
                      {SHORTCUT_LIST.map(([keys, desc]) => (
                        <div key={keys} className="shortcut-row">
                          <dt>{desc}</dt>
                          <dd>
                            <kbd>{keys}</kbd>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
                <button
                  className={`help-btn ${helpOpen ? 'active' : ''}`}
                  onClick={() => setHelpOpen((o) => !o)}
                  title="Keyboard shortcuts"
                  aria-label="Keyboard shortcuts"
                  aria-expanded={helpOpen}
                >
                  <HelpIcon size={16} />
                </button>
              </div>
            )}
          </div>
          {state.historyOpen && state.board && <HistoryPanel state={state} theme={theme} onHover={(ids) => view.current?.highlight(ids)} />}
        </div>
      </main>
    </div>
  )
}
