// Building blocks for sketching screens. A `screen` is a frame drawn as a device (phone, tablet or
// desktop browser) that stacks its content in a column; the controls (button, input, toggle,
// checkbox, pill, divider) are boxes drawn as what they are. This file holds their sizes and
// defaults; render.ts draws them.

import type { Color, Fill, Shape, Size } from './model.ts'

export type Device = 'phone' | 'tablet' | 'desktop'
export type Control = 'button' | 'input' | 'toggle' | 'checkbox' | 'pill' | 'divider'

export const DEVICE_NAMES: Device[] = ['phone', 'tablet', 'desktop']
export const CONTROL_NAMES: Control[] = ['button', 'input', 'toggle', 'checkbox', 'pill', 'divider']

/** Width, minimum height, the chrome at the top (status bar, browser bar), corner radius, padding. */
export const DEVICES: Record<Device, { w: number; minH: number; chrome: number; radius: number; pad: number }> = {
  phone: { w: 390, minH: 640, chrome: 44, radius: 36, pad: 20 },
  tablet: { w: 820, minH: 600, chrome: 36, radius: 24, pad: 28 },
  desktop: { w: 1100, minH: 600, chrome: 48, radius: 12, pad: 28 },
}

export interface ControlSpec {
  /** What a bare `button "Pay"` looks like. A toggle's or checkbox's color is its "on" color. */
  color?: Color
  fill?: Fill
  size?: Size
  /** Text padding, minimum size, and the widest a line grows before wrapping (in font sizes). */
  pad: number
  minW: number
  minH: number
  maxLine: number
  /** Room on the left for a toggle's track or a checkbox's square. */
  lead: number
  align: 'center' | 'left'
  /** Whether it fills the width of a screen (or of the column it's in). */
  stretch: boolean
}

export const CONTROLS: Record<Control, ControlSpec> = {
  button: { color: 'blue', fill: 'solid', pad: 10, minW: 90, minH: 44, maxLine: 14, lead: 0, align: 'center', stretch: false },
  input: { color: 'grey', pad: 12, minW: 240, minH: 44, maxLine: 20, lead: 0, align: 'left', stretch: true },
  toggle: { color: 'blue', pad: 6, minW: 60, minH: 36, maxLine: 16, lead: 56, align: 'left', stretch: false },
  checkbox: { color: 'blue', pad: 6, minW: 40, minH: 32, maxLine: 16, lead: 32, align: 'left', stretch: false },
  pill: { fill: 'light', size: 's', pad: 6, minW: 50, minH: 30, maxLine: 14, lead: 0, align: 'center', stretch: false },
  divider: { color: 'grey', size: 's', pad: 0, minW: 300, minH: 20, maxLine: 12, lead: 0, align: 'center', stretch: true },
}

/** Whether a frame's child fills the frame's width: dividers and inputs anywhere, plain boxes in a screen. */
export function stretches(child: Shape, frame: Shape): boolean {
  if (child.kind !== 'box' || child.auto !== 'size') return false
  return child.ui ? CONTROLS[child.ui].stretch : !!frame.device
}
