'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type ThemeChoice = 'light' | 'dark' | 'system'
export type DesignChoice = 'classic' | 'mono'
type ResolvedTheme = 'light' | 'dark'

type ThemeValue = {
  theme: ThemeChoice
  resolved: ResolvedTheme
  setTheme: (theme: ThemeChoice) => void
  design: DesignChoice
  setDesign: (design: DesignChoice) => void
}

const STORAGE_KEY = 'eco-theme'
const DESIGN_KEY = 'eco-design'
const ThemeContext = createContext<ThemeValue>({
  theme: 'system',
  resolved: 'light',
  setTheme: () => {},
  design: 'classic',
  setDesign: () => {},
})

/** Runs before first paint so a saved dark theme or design never flashes while hydrating. */
export const themeInitScript = `(function(){try{var t=localStorage.getItem('${STORAGE_KEY}')||'system';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.classList.toggle('dark',d);r.style.colorScheme=d?'dark':'light';var g=localStorage.getItem('${DESIGN_KEY}')==='mono'?'mono':'classic';r.setAttribute('data-design',g);}catch(e){}})()`

function systemPrefersDark() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeChoice>('system')
  const [design, setDesignState] = useState<DesignChoice>('classic')
  const [systemDark, setSystemDark] = useState(false)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved === 'light' || saved === 'dark' || saved === 'system') setThemeState(saved)
      if (localStorage.getItem(DESIGN_KEY) === 'mono') setDesignState('mono')
    } catch {
      /* storage can be blocked in private mode */
    }
    setSystemDark(systemPrefersDark())
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const resolved: ResolvedTheme = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', resolved === 'dark')
    root.style.colorScheme = resolved
  }, [resolved])

  useEffect(() => {
    document.documentElement.setAttribute('data-design', design)
  }, [design])

  const setTheme = useCallback((next: ThemeChoice) => {
    setThemeState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* ignore */
    }
  }, [])

  const setDesign = useCallback((next: DesignChoice) => {
    setDesignState(next)
    try {
      localStorage.setItem(DESIGN_KEY, next)
    } catch {
      /* ignore */
    }
  }, [])

  const value = useMemo(
    () => ({ theme, resolved, setTheme, design, setDesign }),
    [theme, resolved, setTheme, design, setDesign],
  )
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)
