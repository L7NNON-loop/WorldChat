'use client'

import { useId, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { searchCommentGifs } from '@/lib/gif-library'
import { cn } from '@/lib/utils'

/** Compact searchable grid of the bundled reaction GIFs. */
export function GifPicker({
  onPick,
  className,
}: {
  onPick: (src: string) => void
  className?: string
}) {
  const [query, setQuery] = useState('')
  const inputId = useId()
  const results = useMemo(() => searchCommentGifs(query), [query])

  return (
    <div className={cn('flex flex-col gap-2 rounded-2xl border border-border/80 bg-muted/40 p-2', className)}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <label htmlFor={inputId} className="sr-only">
          Pesquisar GIFs
        </label>
        <input
          id={inputId}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Pesquisar GIFs..."
          className="h-9 w-full rounded-full border bg-background pl-8 pr-3 text-xs outline-none focus:border-foreground"
        />
      </div>
      <ul className="grid max-h-44 grid-cols-4 gap-1.5 overflow-y-auto pr-0.5">
        {results.map((gif) => (
          <li key={gif.id}>
            <button
              type="button"
              onClick={() => onPick(gif.src)}
              className="group relative block w-full overflow-hidden rounded-xl bg-muted ring-offset-2 ring-offset-background transition hover:ring-2 hover:ring-primary focus-visible:ring-2 focus-visible:ring-primary active:scale-95"
              aria-label={`Enviar GIF: ${gif.label}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={gif.src}
                alt=""
                loading="lazy"
                draggable={false}
                className="aspect-square w-full object-cover"
              />
              <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-foreground/65 px-1.5 py-0.5 text-[9px] font-semibold leading-tight text-background opacity-0 backdrop-blur-sm transition group-hover:opacity-100">
                {gif.label}
              </span>
            </button>
          </li>
        ))}
        {results.length === 0 && (
          <li className="col-span-4 py-6 text-center text-xs text-muted-foreground">
            Nenhum GIF encontrado para “{query}”.
          </li>
        )}
      </ul>
    </div>
  )
}
