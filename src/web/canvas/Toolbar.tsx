import type { ComponentType } from 'react'
import { COLORS, type Color, type Fill, type Size, type Stroke } from '../../core/model.ts'
import {
  ArrowIcon,
  BoxIcon,
  CopyIcon,
  DiamondIcon,
  EllipseIcon,
  FrameIcon,
  HandIcon,
  PenIcon,
  SelectIcon,
  StickyIcon,
  TextIcon,
  TrashIcon,
} from '../icons.tsx'
import { SHORTCUTS, type Editor, type Tool } from './editor.ts'

interface ToolSpec {
  tool: Tool
  Icon: ComponentType<{ size?: number }>
  label: string
}

const NAV_TOOLS: ToolSpec[] = [
  { tool: 'select', Icon: SelectIcon, label: 'Select' },
  { tool: 'hand', Icon: HandIcon, label: 'Pan' },
]

const DRAW_TOOLS: ToolSpec[] = [
  { tool: 'box', Icon: BoxIcon, label: 'Box' },
  { tool: 'ellipse', Icon: EllipseIcon, label: 'Ellipse' },
  { tool: 'diamond', Icon: DiamondIcon, label: 'Diamond' },
  { tool: 'arrow', Icon: ArrowIcon, label: 'Arrow' },
  { tool: 'text', Icon: TextIcon, label: 'Text' },
  { tool: 'sticky', Icon: StickyIcon, label: 'Sticky note' },
  { tool: 'frame', Icon: FrameIcon, label: 'Frame' },
  { tool: 'pen', Icon: PenIcon, label: 'Pen' },
]

const KEY = Object.fromEntries(Object.entries(SHORTCUTS).map(([k, t]) => [t, k]))

export function Toolbar({ editor }: { editor: Editor }) {
  const button = ({ tool, Icon, label }: ToolSpec) => (
    <button
      key={tool}
      className={editor.tool === tool ? 'active' : ''}
      title={`${label} (${KEY[tool].toUpperCase()})`}
      aria-label={label}
      aria-pressed={editor.tool === tool}
      onClick={() => editor.setTool(tool)}
    >
      <Icon size={17} />
    </button>
  )
  return (
    <div className="toolbar" role="toolbar" aria-label="Drawing tools">
      {NAV_TOOLS.map(button)}
      <span className="tool-sep" aria-hidden="true" />
      {DRAW_TOOLS.map(button)}
    </div>
  )
}

const FILLS: Fill[] = ['none', 'light', 'solid']
const STROKES: Stroke[] = ['solid', 'dashed', 'dotted']
const SIZES: Size[] = ['s', 'm', 'l', 'xl']

/** Contextual style controls for the selected shapes. */
export function StylePanel({ editor }: { editor: Editor }) {
  const shapes = editor.selectedShapes()
  if (!shapes.length) return null
  const first = shapes[0]
  const onlyImages = shapes.every((s) => s.kind === 'image')
  const hasFill = shapes.some((s) => s.kind === 'box' || s.kind === 'ellipse' || s.kind === 'diamond')
  const hasStroke = shapes.some((s) => s.kind !== 'text' && s.kind !== 'sticky' && s.kind !== 'pen' && s.kind !== 'image')
  const hasBox = shapes.some((s) => s.kind === 'box')
  const hasText = shapes.some((s) => s.kind !== 'arrow' && s.kind !== 'pen' && s.kind !== 'frame' && s.kind !== 'image')

  return (
    <div className="style-panel" aria-label="Shape style">
      {!onlyImages && (
        <div className="row swatches">
          {(Object.keys(COLORS) as Color[]).map((c) => (
            <button
              key={c}
              title={c}
              aria-label={`Color ${c}`}
              className={`swatch ${first.color === c ? 'active' : ''}`}
              style={{ background: COLORS[c].stroke }}
              onClick={() => editor.style({ color: c })}
            />
          ))}
        </div>
      )}
      {hasFill && (
        <div className="row">
          <span className="style-label">Fill</span>
          <div className="seg">
            {FILLS.map((f) => (
              <button key={f} className={first.fill === f ? 'active' : ''} onClick={() => editor.style({ fill: f })}>
                {f}
              </button>
            ))}
          </div>
        </div>
      )}
      {hasStroke && (
        <div className="row">
          <span className="style-label">Line</span>
          <div className="seg">
            {STROKES.map((s) => (
              <button key={s} className={first.stroke === s ? 'active' : ''} onClick={() => editor.style({ stroke: s })}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
      {hasBox && (
        <div className="row">
          <span className="style-label">Edge</span>
          <div className="seg">
            <button className={!first.radius ? 'active' : ''} onClick={() => editor.style({ radius: 0 })}>
              sharp
            </button>
            <button className={first.radius ? 'active' : ''} onClick={() => editor.style({ radius: 12 })}>
              round
            </button>
          </div>
        </div>
      )}
      {hasText && (
        <div className="row">
          <span className="style-label">Font</span>
          <div className="seg">
            <button className={first.font !== 'mono' ? 'active' : ''} onClick={() => editor.style({ font: 'hand' })}>
              hand
            </button>
            <button className={first.font === 'mono' ? 'active' : ''} onClick={() => editor.style({ font: 'mono' })}>
              mono
            </button>
          </div>
        </div>
      )}
      <div className="row">
        {!onlyImages && (
          <div className="seg">
            {SIZES.map((s) => (
              <button key={s} className={first.size === s ? 'active' : ''} onClick={() => editor.style({ size: s })}>
                {s.toUpperCase()}
              </button>
            ))}
          </div>
        )}
        <span className="spacer" />
        <button className="icon-btn" title="Duplicate (⌘D)" aria-label="Duplicate selection" onClick={() => editor.duplicateSelection()}>
          <CopyIcon size={14} />
        </button>
        <button className="icon-btn danger" title="Delete (⌫)" aria-label="Delete selection" onClick={() => editor.deleteSelection()}>
          <TrashIcon size={14} />
        </button>
      </div>
    </div>
  )
}
