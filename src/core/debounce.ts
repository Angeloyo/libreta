// A quiet-period timer: it fires once nothing has poked it for `ms`, and every poke starts the wait
// again (a debounce, not a throttle). `libreta wait` and `libreta watch` use it to report a burst of
// the human's edits once they pause.

export interface Debounce {
  /** Something happened: fire `ms` from now, dropping any earlier pending fire. */
  poke(): void
  /** Fire right away, if something is pending. */
  flush(): void
  /** Drop what's pending without firing. */
  cancel(): void
  /** When it will fire (ms since the epoch), or undefined when nothing is pending. */
  readonly due: number | undefined
}

export function debounce(ms: number, fire: () => void): Debounce {
  let timer: ReturnType<typeof setTimeout> | undefined
  let due: number | undefined
  const cancel = () => {
    clearTimeout(timer)
    timer = due = undefined
  }
  const run = () => {
    cancel()
    fire()
  }
  return {
    poke() {
      clearTimeout(timer)
      due = Date.now() + ms
      timer = setTimeout(run, ms)
    },
    flush() {
      if (due !== undefined) run()
    },
    cancel,
    get due() {
      return due
    },
  }
}
