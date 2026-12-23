'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Camera,
  Check,
  Copy,
  Crown,
  Link2,
  LogOut,
  Pencil,
  Share2,
  Trash2,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import { deleteGroup, leaveGroup, updateGroupInfo } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { GROUP_LINK_HOST, groupInvitePath, groupInviteUrl } from '@/lib/group-link'
import { useAllUsers, useRtdb } from '@/lib/hooks'
import { inactivityLabel, isUserOnline, usePresenceNow } from '@/lib/presence'
import type { Chat } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Avatar, UserName } from '../avatar'
import { GroupAvatar } from '../group-invite'
import { Modal, Processing } from '../modal'

export function GroupInfoView({ chatId }: { chatId: string }) {
  const router = useRouter()
  const { user } = useAuth()
  const { data: chat, loading } = useRtdb<Chat>(`chats/${chatId}`)
  const { users } = useAllUsers()
  const [origin, setOrigin] = useState('')
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState<'leave' | 'delete' | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)
  const now = usePresenceNow()

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview)
    }
  }, [photoPreview])

  useEffect(() => {
    if (!editing && chat) {
      setName(chat.name ?? '')
      setDescription(chat.description ?? '')
    }
  }, [chat, editing])

  if (loading) return <Processing label="A carregar informações do grupo..." />
  if (!chat || !user || !chat.members?.[user.uid] || chat.type !== 'group') {
    return (
      <p className="mx-auto max-w-md p-10 text-center text-sm text-muted-foreground">
        {chat?.type === 'group' && !chat.members?.[user?.uid ?? ''] ? (
          <>
            Não pertence a este grupo.{' '}
            <Link href={groupInvitePath(chatId)} className="font-semibold text-primary hover:underline">
              Ver convite
            </Link>
          </>
        ) : (
          'Grupo não encontrado.'
        )}
      </p>
    )
  }

  const isAdmin = chat.createdBy === user.uid
  const memberIds = Object.keys(chat.members).sort((a, b) => {
    if (a === chat.createdBy) return -1
    if (b === chat.createdBy) return 1
    return Number(isUserOnline(users[b], now)) - Number(isUserOnline(users[a], now))
  })
  const admin = users[chat.createdBy]
  const inviteUrl = groupInviteUrl(chatId, origin)

  function pickPhoto(file?: File) {
    if (!file) return
    if (!file.type.startsWith('image/')) return toast.error('Escolha uma imagem (JPG, PNG ou WebP).')
    if (file.size > 15 * 1024 * 1024) return toast.error('A imagem deve ter no máximo 15 MB.')
    if (photoPreview) URL.revokeObjectURL(photoPreview)
    setPhotoFile(file)
    setPhotoPreview(URL.createObjectURL(file))
  }

  async function saveInfo(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const cleanName = name.trim()
    if (!cleanName) return toast.error('O grupo precisa de um nome.')
    setSaving(true)
    try {
      let photo: string | undefined
      if (photoFile) {
        const { uploadMedia } = await import('@/lib/upload')
        photo = await uploadMedia(photoFile, 'group-photos', user!.uid, { maxSize: 800 })
      }
      await updateGroupInfo(chatId, user!.uid, {
        name: cleanName,
        description,
        ...(photo ? { photo } : {}),
      })
      toast.success('Informações do grupo atualizadas.')
      setPhotoFile(null)
      if (photoPreview) URL.revokeObjectURL(photoPreview)
      setPhotoPreview(null)
      setEditing(false)
    } catch (err) {
      toast.error((err as Error).message || 'Não foi possível guardar as alterações.')
    } finally {
      setSaving(false)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
      toast.success('Link do grupo copiado!')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Não foi possível copiar o link.')
    }
  }

  async function shareLink() {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: chat!.name ?? 'Grupo na WorldChat', text: `Entra no meu grupo «${chat!.name}» na WorldChat`, url: inviteUrl })
        return
      } catch {
        return
      }
    }
    void copyLink()
  }

  async function confirmAction() {
    if (!confirm || busy) return
    setBusy(true)
    try {
      if (confirm === 'leave') {
        await leaveGroup(chatId, user!.uid)
        toast.success('Saiu do grupo.')
      } else {
        await deleteGroup(chatId, user!.uid)
        toast.success('Grupo eliminado.')
      }
      setConfirm(null)
      router.replace('/mensagens')
    } catch (err) {
      toast.error((err as Error).message || 'Não foi possível concluir a ação.')
    } finally {
      setBusy(false)
    }
  }

  const shownPhoto = photoPreview ?? chat.photo

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col pb-10">
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b bg-background/95 px-2.5 py-2 backdrop-blur">
        <Link href={`/mensagens/${chatId}`} className="rounded-full p-1.5 hover:bg-muted" aria-label="Voltar à conversa">
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="font-display text-base font-bold">Informações do grupo</h1>
      </header>

      <section className="flex flex-col items-center gap-3 border-b px-5 py-7 text-center">
        <div className="relative">
          <GroupAvatar chat={{ photo: shownPhoto, name: chat.name }} size={96} className="shadow-md" />
          {editing && (
            <>
              <button
                type="button"
                onClick={() => photoInput.current?.click()}
                className="absolute -bottom-1 -right-1 flex size-9 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground shadow-lg transition active:scale-95"
                aria-label="Escolher foto do grupo"
              >
                <Camera className="size-4" />
              </button>
              <input
                ref={photoInput}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  pickPhoto(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </>
          )}
        </div>

        {editing ? (
          <form onSubmit={saveInfo} className="mt-1 flex w-full max-w-md flex-col gap-3 text-left">
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
              Nome do grupo
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
                required
                placeholder="Nome do grupo"
                className="h-11 rounded-xl border bg-muted/40 px-3 text-sm font-normal text-foreground outline-none focus:border-primary focus:bg-background"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
              Descrição
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={300}
                rows={3}
                placeholder="Sobre o que é este grupo?"
                className="resize-none rounded-xl border bg-muted/40 px-3 py-2.5 text-sm font-normal text-foreground outline-none focus:border-primary focus:bg-background"
              />
              <span className="self-end text-[10px] font-normal tabular-nums text-muted-foreground">{description.length}/300</span>
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditing(false)
                  setPhotoFile(null)
                  if (photoPreview) URL.revokeObjectURL(photoPreview)
                  setPhotoPreview(null)
                }}
                disabled={saving}
                className="h-11 flex-1 rounded-full border text-sm font-semibold transition hover:bg-muted disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-11 flex-1 rounded-full bg-primary text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
              >
                {saving ? 'A guardar…' : 'Guardar'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <h2 className="text-balance font-display text-2xl font-bold leading-tight">{chat.name}</h2>
              <p className="text-xs font-medium text-muted-foreground">Grupo · {memberIds.length === 1 ? '1 membro' : `${memberIds.length} membros`}</p>
            </div>
            {chat.description ? (
              <p className="max-w-md text-pretty text-sm leading-relaxed text-muted-foreground">{chat.description}</p>
            ) : (
              <p className="max-w-md text-sm italic text-muted-foreground/80">Sem descrição.</p>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="mt-1 inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-[13px] font-semibold transition hover:bg-muted"
              >
                <Pencil className="size-3.5" /> Editar grupo
              </button>
            )}
          </>
        )}
      </section>

      <section className="flex flex-col gap-2 border-b px-4 py-4" aria-labelledby="group-link-title">
        <h3 id="group-link-title" className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
          <Link2 className="size-3.5" /> Link do grupo
        </h3>
        <div className="flex items-center gap-2 rounded-2xl border bg-muted/40 py-2 pl-3 pr-2">
          <p className="min-w-0 flex-1 truncate font-mono text-[12px] text-foreground/90" title={inviteUrl}>
            {origin ? inviteUrl.replace(/^https?:\/\//, '') : `${GROUP_LINK_HOST}/${chatId}`}
          </p>
          <button
            type="button"
            onClick={copyLink}
            className={cn(
              'flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition active:scale-95',
              copied ? 'bg-primary text-primary-foreground' : 'bg-foreground text-background hover:bg-foreground/90',
            )}
          >
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
          <button
            type="button"
            onClick={shareLink}
            className="flex size-8 shrink-0 items-center justify-center rounded-full border bg-background transition hover:bg-muted"
            aria-label="Partilhar link do grupo"
          >
            <Share2 className="size-3.5" />
          </button>
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Qualquer pessoa com este link pode ver o nome e a descrição do grupo e tocar em «Aderir» para entrar. Ao partilhar o
          link dentro da WorldChat, aparece uma pré-visualização com o botão Aderir.
        </p>
      </section>

      <section className="border-b px-4 py-4" aria-labelledby="group-admin-title">
        <h3 id="group-admin-title" className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
          <Crown className="size-3.5" /> Administrador
        </h3>
        <div className="flex items-center gap-3 rounded-2xl border bg-card p-3">
          <Link href={admin?.username ? `/u/${admin.username}` : '#'} className="shrink-0">
            <Avatar user={admin} size={46} online={isUserOnline(admin, now)} />
          </Link>
          <div className="min-w-0 flex-1">
            {admin?.username ? (
              <Link href={`/u/${admin.username}`}>
                <UserName user={admin} className="text-sm" />
              </Link>
            ) : (
              <p className="text-sm font-semibold">Administrador</p>
            )}
            <p className="truncate text-xs text-muted-foreground">{admin?.name || 'Criou este grupo'}</p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary">
            <Crown className="size-3" aria-hidden /> Admin
          </span>
        </div>
      </section>

      <section className="px-4 py-4" aria-labelledby="group-members-title">
        <h3 id="group-members-title" className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
          <Users className="size-3.5" /> Membros <span className="tabular-nums">({memberIds.length})</span>
        </h3>
        <ul className="flex flex-col divide-y rounded-2xl border bg-card">
          {memberIds.map((uid) => {
            const u = users[uid]
            const memberIsAdmin = uid === chat.createdBy
            return (
              <li key={uid} className="flex items-center gap-3 px-3.5 py-3">
                {u?.username ? (
                  <Link href={`/u/${u.username}`} className="shrink-0">
                    <Avatar user={u} size={42} online={isUserOnline(u, now)} />
                  </Link>
                ) : (
                  <Avatar user={u} size={42} />
                )}
                <div className="min-w-0 flex-1">
                  {u?.username ? (
                    <Link href={`/u/${u.username}`}>
                      <UserName user={u} className="text-sm" />
                    </Link>
                  ) : (
                    <p className="text-sm font-semibold">Membro</p>
                  )}
                  <p className="truncate text-xs text-muted-foreground">
                    {uid === user.uid ? 'Você' : u?.name || (u ? inactivityLabel(u, now) : 'Membro do grupo')}
                  </p>
                </div>
                {memberIsAdmin && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2 py-1 text-[10.5px] font-bold text-primary">
                    <Crown className="size-3" aria-hidden /> Administrador
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <section className="flex flex-col gap-2 px-4 pt-1">
        {isAdmin ? (
          <button
            type="button"
            onClick={() => setConfirm('delete')}
            className="flex h-11 items-center justify-center gap-2 rounded-full border border-destructive/30 bg-destructive/5 text-sm font-semibold text-destructive transition hover:bg-destructive/10"
          >
            <Trash2 className="size-4" /> Eliminar grupo
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setConfirm('leave')}
            className="flex h-11 items-center justify-center gap-2 rounded-full border border-destructive/30 bg-destructive/5 text-sm font-semibold text-destructive transition hover:bg-destructive/10"
          >
            <LogOut className="size-4" /> Sair do grupo
          </button>
        )}
      </section>

      <Modal
        open={confirm !== null}
        onClose={() => (busy ? undefined : setConfirm(null))}
        title={confirm === 'delete' ? 'Eliminar grupo' : 'Sair do grupo'}
      >
        <div className="flex flex-col gap-4 p-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {confirm === 'delete'
              ? `Isto elimina «${chat.name}» e todas as mensagens para todos os membros. Não pode ser desfeito.`
              : `Tem a certeza de que quer sair de «${chat.name}»? Deixará de receber mensagens deste grupo.`}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirm(null)}
              disabled={busy}
              className="h-11 flex-1 rounded-full border text-sm font-semibold transition hover:bg-muted disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={confirmAction}
              disabled={busy}
              className="h-11 flex-1 rounded-full bg-destructive text-sm font-semibold text-background transition hover:bg-destructive/90 disabled:opacity-50"
            >
              {busy ? 'A processar…' : confirm === 'delete' ? 'Eliminar' : 'Sair'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
