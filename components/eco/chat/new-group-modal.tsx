'use client'

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { ArrowLeft, Camera, Check, Search, Users, X } from 'lucide-react'
import { createGroup } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { useAllUsers } from '@/lib/hooks'
import { inactivityLabel, isUserOnline, usePresenceNow } from '@/lib/presence'
import { uploadMedia } from '@/lib/upload'
import { cn } from '@/lib/utils'
import { Avatar, UserName } from '../avatar'
import { GroupAvatar } from '../group-invite'
import { Modal } from '../modal'

/**
 * Two-step group creator: pick members, then give the group a name, photo and
 * description before it is created.
 */
export function NewGroupModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: (chatId: string) => void
}) {
  const { user } = useAuth()
  const { users } = useAllUsers()
  const [step, setStep] = useState<'members' | 'details'>('members')
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)
  const now = usePresenceNow()

  useEffect(() => {
    if (!open) return
    setStep('members')
    setQ('')
    setSelected([])
    setName('')
    setDescription('')
    setPhotoFile(null)
    if (photoPreview) URL.revokeObjectURL(photoPreview)
    setPhotoPreview(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview)
    }
  }, [photoPreview])

  const people = useMemo(() => {
    const term = q.trim().toLowerCase().replace(/^@/, '')
    return Object.values(users)
      .filter((u) => u.uid !== user?.uid && Boolean(u.username))
      .filter((u) => !term || u.username.toLowerCase().includes(term) || u.name?.toLowerCase().includes(term))
      .sort((a, b) => Number(isUserOnline(b, now)) - Number(isUserOnline(a, now)) || a.username.localeCompare(b.username))
  }, [users, user?.uid, q, now])

  const selectedUsers = selected.map((uid) => users[uid]).filter(Boolean)

  function pickPhoto(file?: File) {
    if (!file) return
    if (!file.type.startsWith('image/')) return toast.error('Escolha uma imagem (JPG, PNG ou WebP).')
    if (file.size > 15 * 1024 * 1024) return toast.error('A imagem deve ter no máximo 15 MB.')
    if (photoPreview) URL.revokeObjectURL(photoPreview)
    setPhotoFile(file)
    setPhotoPreview(URL.createObjectURL(file))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!user || busy) return
    const cleanName = name.trim()
    if (!cleanName) return toast.error('Dê um nome ao grupo.')
    if (!selected.length) return
    setBusy(true)
    try {
      let photo: string | undefined
      if (photoFile) photo = await uploadMedia(photoFile, 'group-photos', user.uid, { maxSize: 800 })
      const id = await createGroup(user.uid, { name: cleanName, description, photo }, selected)
      toast.success(`Grupo «${cleanName}» criado.`)
      onCreated(id)
    } catch (err) {
      toast.error((err as Error).message || 'Não foi possível criar o grupo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={() => (busy ? undefined : onClose())} title={step === 'members' ? 'Novo grupo' : 'Detalhes do grupo'}>
      {step === 'members' ? (
        <div className="flex flex-col gap-3 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <label className="sr-only" htmlFor="group-q">
              Pesquisar pessoas
            </label>
            <input
              id="group-q"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Pesquisar pessoas para adicionar..."
              className="h-10 w-full rounded-xl bg-muted pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          {selectedUsers.length > 0 && (
            <ul className="no-scrollbar flex gap-2 overflow-x-auto pb-1" aria-label="Membros selecionados">
              {selectedUsers.map((u) => (
                <li key={u.uid} className="flex w-16 shrink-0 flex-col items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSelected((s) => s.filter((x) => x !== u.uid))}
                    className="relative rounded-full transition active:scale-95"
                    aria-label={`Remover ${u.username} do grupo`}
                  >
                    <Avatar user={u} size={48} />
                    <span className="absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background">
                      <X className="size-3" strokeWidth={3} />
                    </span>
                  </button>
                  <span className="w-full truncate text-center text-[11px] font-medium">{u.username}</span>
                </li>
              ))}
            </ul>
          )}

          <ul className="flex max-h-[46dvh] flex-col overflow-y-auto">
            {people.length === 0 && (
              <li className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
                <Users className="size-7" strokeWidth={1.5} />
                {q ? 'Ninguém encontrado.' : 'Ainda não há outras pessoas na WorldChat.'}
              </li>
            )}
            {people.map((u) => {
              const on = selected.includes(u.uid)
              return (
                <li key={u.uid}>
                  <button
                    type="button"
                    onClick={() => setSelected((s) => (on ? s.filter((x) => x !== u.uid) : [...s, u.uid]))}
                    className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-muted"
                    aria-pressed={on}
                  >
                    <Avatar user={u} size={42} online={isUserOnline(u, now)} />
                    <span className="min-w-0 flex-1">
                      <UserName user={u} className="text-sm" />
                      <span className="block truncate text-[11px] text-muted-foreground">{inactivityLabel(u, now) || u.name}</span>
                    </span>
                    <span
                      className={cn(
                        'flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition',
                        on ? 'border-primary bg-primary text-primary-foreground' : 'border-border',
                      )}
                      aria-hidden
                    >
                      {on && <Check className="size-3" strokeWidth={3} />}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>

          <button
            type="button"
            disabled={!selected.length}
            onClick={() => setStep('details')}
            className="h-11 rounded-full bg-primary text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-40"
          >
            {selected.length === 0
              ? 'Escolha pelo menos uma pessoa'
              : `Seguinte · ${selected.length} ${selected.length === 1 ? 'membro' : 'membros'}`}
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4 p-4 sm:p-5">
          <div className="flex flex-col items-center gap-2">
            <div className="relative">
              <GroupAvatar chat={{ photo: photoPreview ?? '', name }} size={88} className="shadow-sm" />
              <button
                type="button"
                onClick={() => photoInput.current?.click()}
                className="absolute -bottom-1 -right-1 flex size-9 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground shadow-md transition active:scale-95"
                aria-label="Escolher imagem do grupo"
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
            </div>
            <button type="button" onClick={() => photoInput.current?.click()} className="text-xs font-semibold text-primary">
              {photoPreview ? 'Mudar imagem' : 'Adicionar imagem (opcional)'}
            </button>
          </div>

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
            Nome do grupo
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              required
              autoFocus
              placeholder="Ex: Amigos de Maputo"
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
              placeholder="Diga às pessoas sobre o que é este grupo"
              className="resize-none rounded-xl border bg-muted/40 px-3 py-2.5 text-sm font-normal text-foreground outline-none focus:border-primary focus:bg-background"
            />
            <span className="self-end text-[10px] font-normal tabular-nums text-muted-foreground">{description.length}/300</span>
          </label>

          <p className="rounded-xl bg-muted/50 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            Será o administrador do grupo. Poderá ver o link do grupo e o total de membros nas definições do grupo.
          </p>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStep('members')}
              disabled={busy}
              className="flex h-11 items-center justify-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition hover:bg-muted disabled:opacity-50"
            >
              <ArrowLeft className="size-4" /> Voltar
            </button>
            <button
              type="submit"
              disabled={busy || !name.trim()}
              className="h-11 flex-1 rounded-full bg-primary text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
            >
              {busy ? 'A criar grupo…' : `Criar grupo · ${selected.length + 1} membros`}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}
