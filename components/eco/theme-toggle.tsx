'use client'

import { Check, Monitor, Moon, Palette, Sun } from 'lucide-react'
import { useTheme, type DesignChoice, type ThemeChoice } from '@/lib/theme'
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

const DESIGNS: { id: DesignChoice; label: string; caption: string; swatches: string[] }[] = [
  {
    id: 'classic',
    label: 'Clássico WorldChat',
    caption: 'Verde-azulado com apontamentos laranja, o visual original da WorldChat.',
    swatches: ['#0f766e', '#14b8a6', '#f97316'],
  },
  {
    id: 'mono',
    label: 'Grok',
    caption: 'Preto e branco minimalista, inspirado no grok.com.',
    swatches: ['#0a0a0a', '#52525b', '#a1a1a1'],
  },
]

/** Lets each person pick the app's visual identity, independent from light/dark mode. */
export function DesignSettings() {
  const { design, setDesign } = useTheme()
  return (
    <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Estilo visual da aplicação">
      {DESIGNS.map(({ id, label, caption, swatches }) => {
        const active = design === id
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setDesign(id)}
            className={cn(
              'flex flex-col gap-3 rounded-2xl border-2 p-3 text-left transition',
              active ? 'border-primary bg-primary/5' : 'border-border hover:border-foreground/30',
            )}
          >
            <span
              aria-hidden
              className="flex h-16 w-full items-end gap-1.5 overflow-hidden rounded-xl border p-2"
              style={{ background: id === 'classic' ? '#f4f8f7' : '#f4f4f5' }}
            >
              <span className="h-9 flex-1 rounded-lg" style={{ background: swatches[0] }} />
              <span className="flex h-full flex-1 flex-col justify-between">
                <span className="h-4 w-full rounded-md" style={{ background: swatches[1] }} />
                <span className="h-3 w-2/3 rounded-md" style={{ background: swatches[2] }} />
              </span>
              <span className="h-6 flex-1 rounded-lg" style={{ background: swatches[2] }} />
            </span>
            <span className="flex items-start justify-between gap-2">
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-bold">
                  <Palette className="size-4 text-primary" aria-hidden /> {label}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{caption}</span>
              </span>
              <span
                className={cn(
                  'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2',
                  active ? 'border-primary bg-primary text-primary-foreground' : 'border-border',
                )}
                aria-hidden
              >
                {active && <Check className="size-3" strokeWidth={3} />}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
