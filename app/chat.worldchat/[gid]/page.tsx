'use client'

import { use, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Crown, Link2, Loader2, MessageCircle, ShieldAlert, Users } from 'lucide-react'
import { toast } from 'sonner'
import { AuthScreen } from '@/components/eco/auth-screen'
import { Avatar, UserName } from '@/components/eco/avatar'
import { GroupAvatar } from '@/components/eco/group-invite'
import { Logo, LogoMark } from '@/components/eco/logo'
import { Onboarding } from '@/components/eco/onboarding'
import { joinGroup } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { isGroupId } from '@/lib/group-link'
import { useRtdb, useUser } from '@/lib/hooks'
import { inactivityLabel, isUserOnline, usePresenceNow } from '@/lib/presence'
import type { Chat } from '@/lib/types'

export default function GroupInvitePage({ params }: { params: Promise<{ gid: string }> }) {
  const { gid } = use(params)
  const router = useRouter()
  const { user, profile, loading: authLoading } = useAuth()
  const valid = isGroupId(gid)
  const { data: chat, loading: chatLoading } = useRtdb<Chat>(valid ? `chats/${gid}` : null)
  const { user: admin } = useUser(chat?.type === 'group' ? chat.createdBy : null)
  const [showAuth, setShowAuth] = useState(false)
  const [joining, setJoining] = useState(false)

  if (authLoading || (valid && chatLoading)) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3" role="status" aria-label="A carregar convite">
        <LogoMark className="size-12 animate-pulse" />
        <Loader2 className="size-4 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!valid || !chat || (chat.type !== 'group' && !chatLoading)) {
    return (
      <InviteShell>
        <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <ShieldAlert className="size-8" strokeWidth={1.6} />
          </span>
          <h1 className="font-display text-xl font-bold">Convite inválido</h1>
          <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
            {chat && chat.type !== 'group'
              ? 'Este link não pertence a nenhum grupo da WorldChat.'
              : 'Este link de grupo não existe ou o grupo foi eliminado.'}
          </p>
          <Link href="/" className="mt-2 rounded-full bg-foreground px-5 py-2.5 text-sm font-semibold text-background">
            Ir para a WorldChat
          </Link>
        </div>
      </InviteShell>
    )
  }

  const isMember = Boolean(user && chat.members?.[user.uid])
  const memberCount = Object.keys(chat.members).length
  const needsOnboarding = Boolean(user && profile && (profile.onboarded === false || !profile.username))

  if (!user || !profile) {
    if (showAuth) return <AuthScreen invitedBy={null} />
    return (
      <InviteShell>
        <InvitePreview
          chat={chat}
          admin={admin}
          memberCount={memberCount}
          cta={
            <button
              type="button"
              onClick={() => setShowAuth(true)}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground shadow-lg shadow-primary/25 transition hover:bg-primary/90 active:scale-[0.99]"
            >
              Aderir ao grupo <ArrowRight className="size-4" />
            </button>
          }
          note="Entre ou crie a sua conta WorldChat para aderir."
        />
      </InviteShell>
    )
  }

  if (needsOnboarding) return <Onboarding profile={profile!} />

  async function join() {
    if (!user || joining) return
    setJoining(true)
    try {
      const joined = await joinGroup(gid, user.uid)
      toast.success(joined ? `Entrou no grupo «${chat!.name}».` : `Bem-vindo de volta a «${chat!.name}».`)
      router.replace(`/mensagens/${gid}`)
    } catch (err) {
      toast.error((err as Error).message || 'Não foi possível aderir ao grupo.')
      setJoining(false)
    }
  }

  return (
    <InviteShell>
      <InvitePreview
        chat={chat}
        admin={admin}
        memberCount={memberCount}
        cta={
          isMember ? (
            <Link
              href={`/mensagens/${gid}`}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground shadow-lg shadow-primary/25 transition hover:bg-primary/90"
            >
              <MessageCircle className="size-[18px]" /> Abrir conversa
            </Link>
          ) : (
            <button
              type="button"
              onClick={join}
              disabled={joining}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground shadow-lg shadow-primary/25 transition hover:bg-primary/90 active:scale-[0.99] disabled:opacity-60"
            >
              {joining ? <Loader2 className="size-4 animate-spin" /> : <Users className="size-[18px]" />}
              {joining ? 'A aderir…' : 'Aderir ao grupo'}
            </button>
          )
        }
        note={
          isMember
            ? 'Já faz parte deste grupo.'
            : 'Ao aderir, entra imediatamente e começa a receber as mensagens do grupo.'
        }
      />
    </InviteShell>
  )
}

function InviteShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col bg-muted/40">
      <header className="flex items-center justify-between px-5 py-4">
        <Link href="/" aria-label="WorldChat início">
          <Logo />
        </Link>
        <span className="flex items-center gap-1.5 rounded-full border bg-background px-3 py-1.5 text-[11px] font-semibold text-muted-foreground">
          <Link2 className="size-3.5" aria-hidden /> chat.worldchat
        </span>
      </header>
      <div className="flex flex-1 items-center justify-center px-4 pb-10">
        <div className="w-full max-w-md overflow-hidden rounded-[28px] border bg-card shadow-[0_24px_60px_-28px_rgba(11,26,26,0.35)]">
          {children}
        </div>
      </div>
    </main>
  )
}

function InvitePreview({
  chat,
  admin,
  memberCount,
  cta,
  note,
}: {
  chat: Chat
  admin: ReturnType<typeof useUser>['user']
  memberCount: number
  cta: React.ReactNode
  note: string
}) {
  const now = usePresenceNow()
  return (
    <div className="flex flex-col">
      <div className="relative flex flex-col items-center gap-3 bg-gradient-to-b from-primary/10 via-primary/[0.04] to-transparent px-6 pb-6 pt-8 text-center">
        <span className="rounded-full border border-primary/25 bg-background px-3 py-1 text-[10.5px] font-bold uppercase tracking-widest text-primary">
          Convite de grupo
        </span>
        <GroupAvatar chat={chat} size={104} className="mt-1 shadow-lg shadow-primary/10 ring-4 ring-background" />
        <div className="flex flex-col gap-1">
          <h1 className="text-balance font-display text-[26px] font-bold leading-tight">{chat.name ?? 'Grupo'}</h1>
          <p className="flex items-center justify-center gap-1.5 text-[13px] font-medium text-muted-foreground">
            <Users className="size-4" aria-hidden />
            {memberCount === 1 ? '1 membro' : `${memberCount} membros`}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-4 px-6 pb-6">
        {chat.description ? (
          <p className="text-pretty text-center text-sm leading-relaxed text-muted-foreground">{chat.description}</p>
        ) : (
          <p className="text-center text-sm italic text-muted-foreground/80">Este grupo ainda não tem descrição.</p>
        )}

        {admin?.username && (
          <div className="flex items-center gap-3 rounded-2xl border bg-muted/40 p-3 text-left">
            <Avatar user={admin} size={42} online={isUserOnline(admin, now)} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-muted-foreground">
                <Crown className="size-3" aria-hidden /> Administrador
              </p>
              <UserName user={admin} className="text-sm" />
              <p className="truncate text-[11px] text-muted-foreground">{inactivityLabel(admin, now)}</p>
            </div>
            <Link href={`/u/${admin.username}`} className="shrink-0 text-xs font-semibold text-primary hover:underline">
              Ver perfil
            </Link>
          </div>
        )}

        {cta}
        <p className="text-center text-[11px] leading-relaxed text-muted-foreground">{note}</p>
      </div>
    </div>
  )
}
