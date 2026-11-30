// Light or dark. Follows the system until you pick one with the header button; the pick is
// remembered in this browser. index.html applies it before the first paint, so there's no flash.

import { useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

const KEY = 'libreta-theme'
const system = matchMedia('(prefers-color-scheme: dark)')

function chosen(): Theme | undefined {
  try {
    const t = localStorage.getItem(KEY)
    return t === 'light' || t === 'dark' ? t : undefined
  } catch {
    return undefined
  }
}

const current = (): Theme => chosen() ?? (system.matches ? 'dark' : 'light')

/** The current theme, and a toggle that switches it and remembers the choice. */
export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState(current)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    const follow = () => setTheme(current())
    system.addEventListener('change', follow)
    return () => system.removeEventListener('change', follow)
  }, [])

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    try {
      localStorage.setItem(KEY, next)
    } catch {}
    setTheme(next)
  }
  return [theme, toggle]
}
