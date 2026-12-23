'use client'

import {
  ArrowUpRight,
  BadgeCheck,
  Bell,
  Clapperboard,
  Compass,
  House,
  LifeBuoy,
  Megaphone,
  MessageCircle,
  Settings2,
  UserRound,
  Users,
  Video,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { WorldAiScreen, WorldAiScreenId } from '@/lib/worldai'
import { cn } from '@/lib/utils'
import { AssistantMark } from './assistant-icon'
import { VerifiedBadge } from './avatar'

const PREVIEWS: Record<WorldAiScreenId, { icon: LucideIcon; lines: [string, string] }> = {
  wallet: { icon: Wallet, lines: ['Saldo disponível', 'Levantamentos'] },
  settings: { icon: Settings2, lines: ['Privacidade', 'Notificações'] },
  profile: { icon: UserRound, lines: ['Publicações', 'Seguidores'] },
  reels: { icon: Clapperboard, lines: ['Para ti', 'Reels premiados'] },
  messages: { icon: MessageCircle, lines: ['Conversas', 'Grupos'] },
  explore: { icon: Compass, lines: ['Tendências', 'Pessoas'] },
  notifications: { icon: Bell, lines: ['Atividade', 'Novos seguidores'] },
  friends: { icon: Users, lines: ['Pedidos', 'Amigos'] },
  ads: { icon: Megaphone, lines: ['Destaques', 'Turbinar publicação'] },
  support: { icon: LifeBuoy, lines: ['Pedidos', 'Contactos'] },
  verification: { icon: BadgeCheck, lines: ['Selo azul', 'Estado do pedido'] },
  'create-reel': { icon: Video, lines: ['Escolher vídeo', 'Legenda e música'] },
  home: { icon: House, lines: ['Feed', 'Histórias'] },
}

/**
 * Small in-chat preview of a WorldChat screen. Tapping the card opens the real
 * screen the assistant suggested.
 */
export function WorldAiScreenPreview({
  screen,
  onOpen,
  className,
}: {
  screen: WorldAiScreen
  onOpen: () => void
  className?: string
}) {
  const preview = PREVIEWS[screen.id]
  const Icon = preview.icon

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Abrir ${screen.label} na WorldChat`}
      className={cn(
        'group animate-rise w-[270px] max-w-full overflow-hidden rounded-[20px] border border-primary/20 bg-card text-left shadow-[0_14px_34px_-22px_rgba(11,26,26,0.55)] transition hover:border-primary/50 hover:shadow-[0_18px_38px_-20px_rgba(15,118,110,0.45)] active:scale-[0.985]',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-2">
        <span className="flex shrink-0 items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
          <AssistantMark className="size-4 rounded-full" iconClassName="size-2.5" />
          WorldAI
          <VerifiedBadge className="size-3" />
        </span>
        <span className="flex shrink-0 items-center gap-1.5 text-[10px] font-semibold text-muted-foreground">
          <span className="size-1.5 rounded-full bg-online" aria-hidden /> Prévia
        </span>
      </div>

      <div className="relative overflow-hidden px-3 pb-3 pt-2.5">
        <div aria-hidden className="pointer-events-none absolute -right-6 -top-8 size-24 rounded-full bg-primary/10 blur-2xl" />
        <div className="relative overflow-hidden rounded-xl border border-border/70 bg-background">
          <div className="flex items-center justify-between border-b border-border/60 bg-muted/30 px-2.5 py-1.5">
            <span className="font-display text-[9px] font-bold tracking-tight text-foreground/80">WorldChat</span>
            <span className="flex items-center gap-1" aria-hidden>
              <span className="size-1 rounded-full bg-muted-foreground/40" />
              <span className="size-1 rounded-full bg-muted-foreground/40" />
              <span className="size-1 rounded-full bg-primary/60" />
            </span>
          </div>
          <div className="flex gap-2.5 p-2.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/25">
              <Icon className="size-[18px]" strokeWidth={2} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[9px] font-bold uppercase tracking-[0.14em] text-primary">{screen.eyebrow}</span>
              <span className="mt-0.5 block truncate font-display text-[15px] font-bold leading-tight">{screen.label}</span>
              <span className="mt-1.5 flex gap-1.5">
                {preview.lines.map((line) => (
                  <span
                    key={line}
                    className="truncate rounded-md border border-border/70 bg-muted/50 px-1.5 py-0.5 text-[8.5px] font-semibold text-muted-foreground"
                  >
                    {line}
                  </span>
                ))}
              </span>
            </span>
          </div>
        </div>

        <p className="mt-2.5 text-pretty text-[12px] leading-relaxed text-muted-foreground">{screen.description}</p>
      </div>

      <div className="flex items-center justify-between gap-2 bg-primary/[0.07] px-3 py-2.5 text-xs font-bold text-primary transition group-hover:bg-primary group-hover:text-primary-foreground">
        <span>Abrir {screen.label}</span>
        <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 transition group-hover:bg-primary-foreground/15">
          <ArrowUpRight className="size-3.5" aria-hidden />
        </span>
      </div>
    </button>
  )
}
