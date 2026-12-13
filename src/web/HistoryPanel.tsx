// Who did what, newest first. Hover a change to see what it touched; click it to see the board
// as it was then; drag the slider (or press play) to watch the board being built.

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { HistoryEntry } from '../core/history.ts'
import { CloseIcon, PauseIcon, PlayIcon } from './icons.tsx'
import type { State } from './store.ts'
import { agentCssVars, agentStyle, restoreRev, showRev, toggleHistory } from './store.ts'
import type { Theme } from './theme.ts'

const ago = (ms: number) => {
  const s = Math.round((Date.now() - ms) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return new Date(ms).toLocaleDateString()
}

function counts(e: HistoryEntry): string {
  const { added, edited, removed } = e.counts
  return [added && `+${added}`, edited && `~${edited}`, removed && `−${removed}`].filter(Boolean).join(' ')
}

interface Props {
  state: State
  theme: Theme
  /** Highlights shapes on the canvas (empty to clear). */
  onHover: (ids: string[]) => void
}

export function HistoryPanel({ state, theme, onHover }: Props) {
  const [playing, setPlaying] = useState(false)
  const timer = useRef<ReturnType<typeof setInterval>>(undefined)
  const history = state.history
  const now = state.board?.rev ?? 0
  const shown = state.preview?.rev ?? now

  useEffect(() => {
    if (!playing || !history) return
    let rev = shown >= now ? history.oldest : shown
    showRev(rev)
    timer.current = setInterval(() => {
      rev++
      showRev(rev)
      if (rev >= now) setPlaying(false)
    }, 650)
    return () => clearInterval(timer.current)
  }, [playing])

  if (!history) {
    return (
      <aside className="history">
        <div className="history-head">
          <strong>History</strong>
          <span className="spacer" />
          <button className="icon-btn" onClick={toggleHistory} title="Close" aria-label="Close history">
            <CloseIcon size={15} />
          </button>
        </div>
        <div className="history-empty">Loading history…</div>
      </aside>
    )
  }

  const entries = [...history.entries].reverse()

  return (
    <aside className="history">
      <div className="history-head">
        <strong>History</strong>
        <span className="muted num">rev {shown}</span>
        <span className="spacer" />
        <button className="icon-btn" onClick={toggleHistory} title="Close" aria-label="Close history">
          <CloseIcon size={15} />
        </button>
      </div>
      {now > history.oldest && (
        <div className="replay">
          <button
            className="icon-btn"
            onClick={() => setPlaying(!playing)}
            title={playing ? 'Pause replay' : 'Replay changes'}
            aria-label={playing ? 'Pause replay' : 'Replay changes'}
          >
            {playing ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
          </button>
          <input
            type="range"
            aria-label="Revision"
            min={history.oldest}
            max={now}
            value={shown}
            onChange={(e) => {
              setPlaying(false)
              showRev(Number(e.target.value))
            }}
          />
        </div>
      )}
      {state.preview && !playing && (
        <div className="preview-actions">
          <span className="num">Rev {state.preview.rev}</span>
          <span className="spacer" />
          <button onClick={() => showRev(undefined)}>Live</button>
          <button className="primary" onClick={() => restoreRev(state.preview!.rev)}>
            Restore
          </button>
        </div>
      )}
      <ol>
        {entries.map((e) => {
          const isAgent = e.by === 'agent'
          const style = isAgent ? agentStyle(e.agent) : undefined
          const actorName = isAgent ? style!.label : 'You'
          return (
            <li
              key={e.rev}
              className={`${e.by} ${e.rev === shown ? 'current' : ''}`}
              style={isAgent ? (agentCssVars(e.agent, theme) as CSSProperties) : undefined}
              onMouseEnter={() => onHover(e.ids)}
              onMouseLeave={() => onHover([])}
              onClick={() => showRev(e.rev)}
            >
              <span className="actor-badge" title={actorName}>
                {isAgent ? style!.short : 'You'}
              </span>
              <div className="entry-body">
                <div className="title">{e.title}</div>
                <div className="meta num">
                  {actorName} · {ago(e.at)} {counts(e) && `· ${counts(e)}`} · r{e.rev}
                </div>
              </div>
            </li>
          )
        })}
        {!entries.length && <li className="muted older">No changes recorded yet.</li>}
        {history.oldest > 0 && <li className="muted older">Older changes aren't kept (before rev {history.oldest}).</li>}
        {history.oldest === 0 && entries.length > 0 && (
          <li className={`muted older clickable ${shown === 0 ? 'current' : ''}`} onClick={() => showRev(0)}>
            rev 0 · empty board
          </li>
        )}
      </ol>
    </aside>
  )
}
