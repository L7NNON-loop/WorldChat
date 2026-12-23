'use client'

import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme, type ThemeChoice } from '@/lib/theme'
import { cn } from '@/lib/utils'

/** Compact button that flips between light and dark; used on the sign-in screen and headers. */
export function ThemeQuickToggle({ className }: { className?: string }) {
  const { resolved, setTheme } = useTheme()
  const next = resolved === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={next === 'dark' ? 'Ativar modo escuro' : 'Ativar modo claro'}
      title={next === 'dark' ? 'Modo escuro' : 'Modo claro'}
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-full border bg-card text-foreground transition hover:bg-muted active:scale-95',
        className,
      )}
    >
      {resolved === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  )
}

const OPTIONS: { id: ThemeChoice; label: string; caption: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Claro', caption: 'Fundo claro em todas as telas', icon: Sun },
  { id: 'dark', label: 'Escuro', caption: 'Menos brilho, ideal à noite', icon: Moon },
  { id: 'system', label: 'Sistema', caption: 'Segue a definição do dispositivo', icon: Monitor },
]

export function ThemeSettings() {
  const { theme, setTheme } = useTheme()
  return (
    <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Tema da aplicação">
      {OPTIONS.map(({ id, label, caption, icon: Icon }) => {
        const active = theme === id
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(id)}
            className={cn(
              'flex flex-col items-start gap-1.5 rounded-2xl border-2 p-3 text-left transition',
              active ? 'border-primary bg-primary/5' : 'border-border hover:border-foreground/30',
            )}
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <Icon className="size-4 text-primary" /> {label}
            </span>
            <span className="text-xs leading-snug text-muted-foreground">{caption}</span>
          </button>
        )
      })}
    </div>
  )
}
