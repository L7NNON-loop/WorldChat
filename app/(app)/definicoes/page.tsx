'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  BadgeCheck,
  Briefcase,
  Camera,
  Check,
  Download,
  FileText,
  KeyRound,
  LifeBuoy,
  LogOut,
  MailCheck,
  Megaphone,
  Share2,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react'
import { AccountSwitcher } from '@/components/eco/account-switcher'
import { Avatar } from '@/components/eco/avatar'
import { DevCredit } from '@/components/eco/dev-credit'
import { Modal, Spinner } from '@/components/eco/modal'
import { NotificationToggle } from '@/components/eco/notifications-toggle'
import { BlockedAccountsSettings } from '@/components/eco/privacy-settings'
import { QuickAccessCode } from '@/components/eco/quick-access-code'
import { DesignSettings, ThemeSettings } from '@/components/eco/theme-toggle'
import { useInstallPrompt } from '@/components/eco/pwa-register'
import { logout, saveProfile, sendPasswordChangeEmail, sendVerificationEmail, setAccountType } from '@/lib/api'
import { authErrorMessage } from '@/lib/auth-errors'
import { useAuth } from '@/lib/auth-context'
import { ACCOUNT_TYPES, CATEGORIES, COUNTRIES, accountTypeOf } from '@/lib/constants'
import type { AccountType } from '@/lib/types'
import { uploadMedia } from '@/lib/upload'

const input = 'h-11 w-full rounded-xl border bg-muted/50 px-3 text-sm outline-none focus:border-primary focus:bg-background'

export default function SettingsPage() {
  const { user, profile } = useAuth()
  const { installed, openDialog: openInstallDialog } = useInstallPrompt()
  const [form, setForm] = useState(() => ({
    name: profile?.name ?? '',
    username: profile?.username ?? '',
    bio: profile?.bio ?? '',
    link1: profile?.links?.[0] ?? '',
    link2: profile?.links?.[1] ?? '',
    country: profile?.country ?? 'Moçambique',
    city: profile?.city ?? '',
    category: profile?.category ?? '',
    private: profile?.private ?? false,
  }))
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState<'avatar' | 'cover' | null>(null)
  const [securityOpen, setSecurityOpen] = useState(false)
  const [sendingCode, setSendingCode] = useState(false)
  const [codeSent, setCodeSent] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const avatarRef = useRef<HTMLInputElement>(null)
  const coverRef = useRef<HTMLInputElement>(null)
  const activeUid = profile?.uid

  useEffect(() => {
    if (!profile) return
    setForm({
      name: profile.name ?? '',
      username: profile.username ?? '',
      bio: profile.bio ?? '',
      link1: profile.links?.[0] ?? '',
      link2: profile.links?.[1] ?? '',
      country: profile.country ?? 'Moçambique',
      city: profile.city ?? '',
      category: profile.category ?? '',
      private: profile.private ?? false,
    })
    setSecurityOpen(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeUid])

  if (!user || !profile) return null
  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }))

  function openSecurity() {
    setCodeSent(false)
    setSendingCode(false)
    setSecurityOpen(true)
  }

  function closeSecurity() {
    setSecurityOpen(false)
    setCodeSent(false)
    setSendingCode(false)
  }

  async function sendPasswordCode() {
    if (!profile || sendingCode) return
    const email = profile.email || user?.email || ''
    if (!email) return toast.error('A sua conta não tem um email associado.')
    setSendingCode(true)
    try {
      await sendPasswordChangeEmail(email)
      setCodeSent(true)
      toast.success('Código de verificação enviado para o seu email.')
    } catch (e) {
      toast.error(authErrorMessage(e))
    } finally {
      setSendingCode(false)
    }
  }

  async function verifyEmail() {
    if (verifying) return
    setVerifying(true)
    try {
      await sendVerificationEmail()
      toast.success('Enviámos uma ligação de verificação. Abra o email para confirmar a sua conta.')
    } catch (e) {
      toast.error(authErrorMessage(e))
    } finally {
      setVerifying(false)
    }
  }

  async function upload(kind: 'avatar' | 'cover', file?: File) {
    if (!file || !user || !profile) return
    if (!file.type.startsWith('image/')) return toast.error('Escolha uma imagem.')
    setUploading(kind)
    try {
      const url = await uploadMedia(file, kind === 'avatar' ? 'avatars' : 'covers', user.uid, {
        maxSize: kind === 'avatar' ? 720 : 1600,
      })
      await saveProfile(user.uid, profile, { [kind]: url })
      toast.success(kind === 'avatar' ? 'Foto de perfil atualizada.' : 'Capa atualizada.')
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setUploading(null)
    }
  }

  async function changeAccountType(next: AccountType) {
    if (!user || accountTypeOf(profile) === next) return
    try {
      await setAccountType(user.uid, next)
      toast.success(next === 'personal' ? 'Conta pessoal ativada.' : 'Conta profissional ativada.')
    } catch {
      toast.error('Não foi possível alterar o tipo de conta.')
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!user || !profile) return
    setBusy(true)
    try {
      await saveProfile(user.uid, profile, {
        name: form.name.trim().slice(0, 60),
        username: form.username,
        bio: form.bio.slice(0, 150),
        links: [form.link1.trim(), form.link2.trim()].filter(Boolean).slice(0, 2),
        country: form.country,
        city: form.city.trim().slice(0, 60),
        category: form.category,
        private: form.private,
      })
      toast.success('Perfil guardado.')
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-8 px-4 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-bold">Definições</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Gerir o perfil, a aparência, a segurança e a conta.
        </p>
      </header>

      <AccountSwitcher />

      <section className="overflow-hidden rounded-3xl border">
        <button onClick={() => coverRef.current?.click()} className="relative block h-28 w-full bg-muted" aria-label="Alterar capa">
          {profile.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.cover} alt="" className="size-full object-cover" />
          ) : (
            <div className="size-full brand-gradient" />
          )}
          <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-foreground/60 px-3 py-1 text-xs font-semibold text-background">
            {uploading === 'cover' ? <Spinner className="size-3" /> : <Camera className="size-3.5" />} Capa
          </span>
        </button>
        <div className="flex items-center gap-4 p-4">
          <button onClick={() => avatarRef.current?.click()} className="relative -mt-10 rounded-full bg-background p-1" aria-label="Alterar foto de perfil">
            <Avatar user={profile} size={72} />
            <span className="absolute bottom-1 right-1 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
              {uploading === 'avatar' ? <Spinner className="size-3" /> : <Camera className="size-3.5" />}
            </span>
          </button>
          <div className="min-w-0">
            <p className="truncate font-semibold">{profile.username}</p>
            <p className="truncate text-sm text-muted-foreground">{profile.email}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">As fotos anteriores ficam guardadas no perfil.</p>
          </div>
        </div>
        <input ref={avatarRef} type="file" accept="image/*" hidden onChange={(e) => upload('avatar', e.target.files?.[0])} />
        <input ref={coverRef} type="file" accept="image/*" hidden onChange={(e) => upload('cover', e.target.files?.[0])} />
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Aspeto</h2>
          <p className="text-sm text-muted-foreground">Escolha entre o modo claro, o modo escuro ou o do dispositivo.</p>
        </div>
        <ThemeSettings />
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Estilo visual</h2>
          <p className="text-sm text-muted-foreground">
            Escolha o design da WorldChat: o clássico verde-azulado ou o monocromático preto e branco.
          </p>
        </div>
        <DesignSettings />
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Notificações</h2>
          <p className="text-sm text-muted-foreground">Avisos de novas histórias e mensagens, mesmo em segundo plano.</p>
        </div>
        <NotificationToggle />
      </section>

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Tipo de conta</h2>
          <p className="text-sm text-muted-foreground">Escolha como as pessoas se ligam a você. Pode mudar quando quiser.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Tipo de conta">
          {(Object.keys(ACCOUNT_TYPES) as AccountType[]).map((type) => {
            const active = accountTypeOf(profile) === type
            const Icon = type === 'personal' ? User : Briefcase
            return (
              <button
                key={type}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => changeAccountType(type)}
                className={`flex flex-col gap-2 rounded-2xl border-2 p-4 text-left transition ${
                  active ? 'border-primary bg-primary/5' : 'border-border hover:border-foreground/30'
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-display text-sm font-bold">
                    <Icon className="size-4 text-primary" /> {ACCOUNT_TYPES[type].label}
                  </span>
                  <span
                    className={`flex size-5 items-center justify-center rounded-full border-2 ${
                      active ? 'border-primary bg-primary' : 'border-border'
                    }`}
                    aria-hidden
                  >
                    {active && <span className="size-2 rounded-full bg-primary-foreground" />}
                  </span>
                </span>
                <span className="text-xs leading-relaxed text-muted-foreground">{ACCOUNT_TYPES[type].description}</span>
                <span className="text-[11px] font-semibold text-primary">
                  {type === 'personal' ? 'Pedidos de amizade · lista de amigos' : 'Seguidores · anúncios e estatísticas'}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      <BlockedAccountsSettings />

      <section className="flex flex-col gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">Segurança</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Alterações importantes, como a palavra-passe, são confirmadas com uma ligação de uso único enviada para o seu email.
            Reforça o acesso com um código de acesso rápido.
          </p>
        </div>
        <div className="flex flex-col divide-y rounded-2xl border">
          <div className="flex items-center gap-3 p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted">
              <ShieldCheck className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Email de acesso</p>
              <p className="truncate text-xs text-muted-foreground">{profile.email || user?.email}</p>
            </div>
            {user?.emailVerified ? (
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-bold text-primary">
                <BadgeCheck className="size-3.5" /> Verificado
              </span>
            ) : (
              <button
                type="button"
                onClick={verifyEmail}
                disabled={verifying}
                className="shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition hover:bg-muted disabled:opacity-60"
              >
                {verifying ? 'A enviar...' : 'Verificar'}
              </button>
            )}
          </div>
          <div className="flex items-center gap-3 p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted">
              <KeyRound className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Palavra-passe</p>
              <p className="text-xs leading-relaxed text-muted-foreground">Alterar exige um código de verificação enviado para o seu email.</p>
            </div>
            <button
              type="button"
              onClick={openSecurity}
              className="shrink-0 rounded-full bg-foreground px-3.5 py-1.5 text-xs font-semibold text-background transition hover:bg-foreground/90"
            >
              Alterar
            </button>
          </div>
        </div>
        <QuickAccessCode />
      </section>

      <form onSubmit={submit} className="flex flex-col gap-4">
        <h2 className="font-display text-lg font-semibold">Editar perfil</h2>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">Nome<input className={input} value={form.name} onChange={(e) => set('name', e.target.value)} /></label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">Nome de utilizador<input className={input} value={form.username} onChange={(e) => set('username', e.target.value)} /></label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Biografia
          <textarea rows={3} maxLength={150} className="resize-none rounded-xl border bg-muted/50 p-3 text-sm font-normal leading-relaxed outline-none focus:border-primary" value={form.bio} onChange={(e) => set('bio', e.target.value)} />
          <span className="text-right text-xs font-normal text-muted-foreground">{form.bio.length}/150</span>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">Link 1<input className={input} value={form.link1} onChange={(e) => set('link1', e.target.value)} placeholder="site.co.mz" /></label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">Link 2<input className={input} value={form.link2} onChange={(e) => set('link2', e.target.value)} /></label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            País
            <select className={input} value={form.country} onChange={(e) => set('country', e.target.value)}>
              {COUNTRIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">Cidade<input className={input} value={form.city} onChange={(e) => set('city', e.target.value)} placeholder="Maputo" /></label>
        </div>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Categoria
          <select className={input} value={form.category} onChange={(e) => set('category', e.target.value)}>
            <option value="">Nenhuma</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="flex items-center justify-between rounded-xl border p-4 text-sm">
          <span>
            <strong className="block">Conta privada</strong>
            <span className="text-muted-foreground">Só seguidores veem as suas publicações</span>
          </span>
          <input type="checkbox" checked={form.private} onChange={(e) => set('private', e.target.checked)} className="size-5 accent-[var(--primary)]" />
        </label>
        <button disabled={busy} className="flex h-11 items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-60">
          {busy ? <Spinner className="size-4" /> : 'Guardar alterações'}
        </button>
      </form>

      <section className="flex flex-col divide-y rounded-2xl border text-sm font-medium">
        <Link href="/amigos" className="flex items-center gap-3 p-4 hover:bg-muted"><Users className="size-5" /> Amigos e sugestões</Link>
        <Link href="/anuncios" className="flex items-center gap-3 p-4 hover:bg-muted"><Megaphone className="size-5" /> Anúncios e destaques</Link>
        <Link href="/verificado" className="flex items-center gap-3 p-4 hover:bg-muted"><BadgeCheck className="size-5" /> Verificação de conta</Link>
        {installed ? (
          <span className="flex items-center gap-3 p-4 text-primary">
            <Check className="size-5" /> Aplicação instalada
          </span>
        ) : (
          <button onClick={openInstallDialog} className="flex items-center gap-3 p-4 text-left hover:bg-muted">
            <Download className="size-5" /> Instalar aplicação
            <span className="ml-auto rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">
              Recomendado
            </span>
          </button>
        )}
        <button
          onClick={() => {
            navigator.clipboard?.writeText(`${location.origin}/r/${user.uid}`)
            toast.success('Link de convite copiado!')
          }}
          className="flex items-center gap-3 p-4 text-left hover:bg-muted"
        >
          <Share2 className="size-5" /> Convidar amigos
        </button>
        <Link href="/suporte" className="flex items-center gap-3 p-4 hover:bg-muted"><LifeBuoy className="size-5" /> Suporte</Link>
        <Link href="/termos" className="flex items-center gap-3 p-4 hover:bg-muted"><FileText className="size-5" /> Termos e Condições</Link>
        <button onClick={() => logout()} className="flex items-center gap-3 p-4 text-left text-destructive hover:bg-muted"><LogOut className="size-5" /> Terminar sessão</button>
      </section>

      <DevCredit className="pt-1" />

      <Modal open={securityOpen} onClose={closeSecurity} title="Alterar palavra-passe">
        {codeSent ? (
          <div className="flex flex-col items-center gap-4 px-6 py-8 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
              <MailCheck className="size-7" />
            </span>
            <h3 className="font-display text-lg font-bold">Verifique o seu email</h3>
            <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
              Enviámos uma ligação de recuperação de uso único para{' '}
              <strong className="break-all text-foreground">{profile.email || user?.email}</strong>. Abra o email e siga a
              ligação para definir a nova palavra-passe, ou copie a ligação e cole-a na página de confirmação.
            </p>
            <Link
              href="/redefinir"
              className="flex h-11 w-full items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
            >
              Introduzir código de verificação
            </Link>
            <button
              type="button"
              onClick={sendPasswordCode}
              disabled={sendingCode}
              className="text-xs font-semibold text-primary hover:underline disabled:opacity-60"
            >
              {sendingCode ? 'A reenviar...' : 'Reenviar email de verificação'}
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendPasswordCode()
            }}
            className="flex flex-col gap-4 p-5"
          >
            <div className="flex items-start gap-3 rounded-2xl bg-muted/60 p-3.5">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" />
              <p className="text-xs leading-relaxed text-muted-foreground">
                Para proteger a sua conta, vamos enviar um código de verificação de uso único para{' '}
                <strong className="break-all text-foreground">{profile.email || user?.email}</strong>. Só depois de o
                confirmar poderá escolher a nova palavra-passe.
              </p>
            </div>
            <button
              type="submit"
              disabled={sendingCode}
              className="flex h-12 items-center justify-center gap-2 rounded-full bg-foreground text-sm font-bold text-background transition hover:bg-foreground/90 disabled:opacity-60"
            >
              {sendingCode ? <Spinner className="size-4" /> : <KeyRound className="size-4" />}
              {sendingCode ? 'A enviar código...' : 'Enviar código de verificação'}
            </button>
            <Link href="/redefinir" className="text-center text-xs font-semibold text-primary hover:underline">
              Já tenho um código de verificação
            </Link>
          </form>
        )}
      </Modal>
    </div>
  )
}
