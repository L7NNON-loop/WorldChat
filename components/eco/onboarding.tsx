'use client'

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Camera,
  Check,
  Cpu,
  Dumbbell,
  GraduationCap,
  ImagePlus,
  Laugh,
  Music2,
  Palette,
  Plane,
  Shirt,
  Smartphone,
  Sparkles,
  Star,
  User,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react'
import {
  claimUsername,
  completeOnboarding,
  isUsernameAvailable,
  normalizeUsername,
  savePayoutMethod,
  saveProfile,
  setDisplayName,
  setOnboardingStep,
  suggestUsernames,
  usernameIssue,
  validateWithdrawal,
} from '@/lib/api'
import { CATEGORIES, MIN_WITHDRAW_MT } from '@/lib/constants'
import { useRtdb } from '@/lib/hooks'
import type { UserProfile } from '@/lib/types'
import { uploadMedia } from '@/lib/upload'
import { cn } from '@/lib/utils'
import { Logo } from './logo'
import { Spinner } from './modal'

const TOTAL_STEPS = 5

const inputCls =
  'h-12 w-full rounded-xl border bg-muted/40 px-4 text-[15px] outline-none transition placeholder:text-muted-foreground focus:border-foreground focus:bg-background'
const primaryBtn =
  'flex h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground text-sm font-semibold text-background shadow-lg shadow-foreground/10 transition hover:bg-foreground/90 active:scale-[0.99] disabled:opacity-40 disabled:shadow-none'
const skipBtn = 'mx-auto py-1 text-sm font-medium text-muted-foreground transition hover:text-foreground'

type Payout = { method: 'mpesa' | 'emola'; name: string; phone: string }

export function Onboarding({ profile }: { profile: UserProfile }) {
  const [step, setStep] = useState(() =>
    profile.username ? Math.min(Math.max(profile.onboardingStep ?? 0, 0), TOTAL_STEPS - 1) : 0,
  )

  function go(next: number) {
    setStep(next)
    setOnboardingStep(profile.uid, next).catch(() => {})
  }

  async function finish() {
    await completeOnboarding(profile.uid)
    toast.success('Tudo pronto. Bem-vindo à WorldChat!')
  }

  return (
    <main className="flex min-h-dvh flex-col bg-background">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-5 pb-10 pt-6 sm:pt-10">
        <header className="flex items-center justify-between">
          <Logo />
          <span className="rounded-full bg-muted px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Passo {step + 1} de {TOTAL_STEPS}
          </span>
        </header>
        <div className="mt-4 flex gap-1.5" aria-hidden>
          {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
            <span key={i} className={cn('h-1 flex-1 rounded-full transition-colors duration-300', i <= step ? 'bg-foreground' : 'bg-muted')} />
          ))}
        </div>
        {step > 0 && (
          <button
            onClick={() => go(step - 1)}
            className="mt-5 flex w-fit items-center gap-1 text-sm font-medium text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> Voltar
          </button>
        )}
        <section key={step} className="flex flex-1 flex-col justify-center py-8 animate-rise">
          {step === 0 && <NameStep profile={profile} onDone={() => go(1)} />}
          {step === 1 && <UsernameStep profile={profile} onDone={() => go(2)} />}
          {step === 2 && <WalletStep profile={profile} onDone={() => go(3)} />}
          {step === 3 && <CategoryStep profile={profile} onDone={() => go(4)} />}
          {step === 4 && <PhotosStep profile={profile} onFinish={finish} />}
        </section>
      </div>
    </main>
  )
}

function StepHeading({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{eyebrow}</span>
      <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-balance">{title}</h1>
      <p className="text-pretty text-[15px] leading-relaxed text-muted-foreground">{text}</p>
    </div>
  )
}

function nameFromEmail(email?: string) {
  const base = (email ?? '').split('@')[0] ?? ''
  if (!base) return ''
  return base
    .split(/[._\-+]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ')
    .slice(0, 60)
}

function NameStep({ profile, onDone }: { profile: UserProfile; onDone: () => void }) {
  const [name, setName] = useState(() => profile.name || nameFromEmail(profile.email))
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, 60)
    if (clean.length < 2) return toast.error('Escreva o nome pelo qual quer ser chamado.')
    setBusy(true)
    try {
      await saveProfile(profile.uid, profile, { name: clean })
      await setDisplayName(clean)
      onDone()
    } catch (err) {
      toast.error((err as Error).message || 'Não foi possível guardar o nome.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <StepHeading
        eyebrow="O seu perfil"
        title="Como quer ser chamado?"
        text="Este é o nome que aparece no seu perfil. Pode ser o seu nome real ou um apelido."
      />
      <div className="relative">
        <User className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <label className="sr-only" htmlFor="ob-name">Nome</label>
        <input
          id="ob-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault()
          }}
          maxLength={60}
          placeholder="Ex: Ana Paula"
          autoComplete="name"
          autoFocus
          className={cn(inputCls, 'pl-12')}
        />
      </div>
      <button disabled={busy || !name.trim()} className={primaryBtn}>
        {busy ? <Spinner className="size-4" /> : 'Continuar'}
        {!busy && <ArrowRight className="size-4" />}
      </button>
    </form>
  )
}

function UsernameStep({ profile, onDone }: { profile: UserProfile; onDone: () => void }) {
  const [value, setValue] = useState(() => {
    const fromProfile = normalizeUsername(profile.username)
    if (fromProfile.length >= 3) return fromProfile
    const base = normalizeUsername((profile.email.split('@')[0] ?? '').replace(/[^a-zA-Z0-9]/g, '.'))
    return base.length >= 3 ? base : `${base || 'user'}.mz`
  })
  const [status, setStatus] = useState<'checking' | 'available' | 'taken' | 'invalid' | 'error'>('checking')
  const [issue, setIssue] = useState<string | null>(null)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const username = normalizeUsername(value)

  useEffect(() => {
    const problem = usernameIssue(username)
    if (problem) {
      setStatus('invalid')
      setIssue(problem)
      setSuggestions([])
      return
    }
    setIssue(null)
    setStatus('checking')
    let alive = true
    const t = setTimeout(async () => {
      try {
        const ok = await isUsernameAvailable(username, profile.uid)
        if (!alive) return
        if (ok) {
          setStatus('available')
          setSuggestions([])
        } else {
          setStatus('taken')
          const list = await suggestUsernames(username, profile.uid)
          if (alive) setSuggestions(list)
        }
      } catch {
        if (alive) setStatus('error')
      }
    }, 350)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [username, profile.uid])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (status !== 'available' || busy) return
    setBusy(true)
    try {
      const claimed = await claimUsername(profile.uid, username)
      toast.success(`@${claimed} é o seu nome de utilizador.`)
      onDone()
    } catch (err) {
      const message = (err as Error).message || 'Não foi possível guardar o nome de utilizador.'
      toast.error(message)
      if (/em uso/i.test(message)) {
        setStatus('taken')
        suggestUsernames(username, profile.uid).then(setSuggestions).catch(() => {})
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <StepHeading
        eyebrow="Identidade"
        title="Crie o seu nome de utilizador"
        text="As pessoas vão encontrar o seu perfil por este nome. Use letras minúsculas, números e pontos. Ex: example.zin"
      />
      <div className="flex flex-col gap-2">
        <div
          className={cn(
            'flex h-14 items-center gap-1 rounded-xl border bg-muted/40 px-4 transition focus-within:bg-background',
            status === 'available' && 'border-primary/60 focus-within:border-primary',
            (status === 'taken' || status === 'invalid' || status === 'error') && 'border-destructive/50 focus-within:border-destructive',
            status === 'checking' && 'focus-within:border-foreground',
          )}
        >
          <span className="text-lg font-semibold text-muted-foreground">@</span>
          <label className="sr-only" htmlFor="ob-username">Nome de utilizador</label>
          <input
            id="ob-username"
            value={value}
            onChange={(e) => setValue(normalizeUsername(e.target.value.replace(/\s+/g, '.')))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault()
            }}
            maxLength={24}
            placeholder="onome"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="username"
            autoFocus
            className="h-full flex-1 bg-transparent text-lg font-semibold outline-none placeholder:text-muted-foreground/60"
          />
        </div>

        <div aria-live="polite" className="min-h-5 text-sm">
          {status === 'checking' && (
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Spinner className="size-3.5" /> A verificar disponibilidade...
            </span>
          )}
          {status === 'available' && (
            <span className="flex items-center gap-1.5 font-medium text-primary">
              <Check className="size-4" /> @{username} está disponível
            </span>
          )}
          {status === 'invalid' && <span className="text-destructive">{issue}</span>}
          {status === 'error' && <span className="text-destructive">Não foi possível verificar agora. Confirme a ligação à internet.</span>}
          {status === 'taken' && <span className="text-destructive">Já existe uma conta com @{username}.</span>}
        </div>

        {status === 'taken' && (
          <div className="flex flex-col gap-2 rounded-xl border bg-card p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Sugestões disponíveis</p>
            {suggestions.length === 0 ? (
              <span className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner className="size-3.5" /> A procurar nomes livres...
              </span>
            ) : (
              <div className="flex flex-wrap gap-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setValue(s)}
                    className="rounded-full border px-3 py-1.5 text-sm font-semibold transition hover:border-foreground hover:bg-muted"
                  >
                    @{s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <button disabled={status !== 'available' || busy} className={primaryBtn}>
        {busy ? <Spinner className="size-4" /> : 'Guardar e continuar'}
        {!busy && <ArrowRight className="size-4" />}
      </button>
    </form>
  )
}

const WALLET_METHODS = [
  { id: 'mpesa', label: 'M-Pesa', hint: 'Vodacom · 84 / 85' },
  { id: 'emola', label: 'e-Mola', hint: 'Movitel · 86 / 87 / 88' },
] as const

function WalletStep({ profile, onDone }: { profile: UserProfile; onDone: () => void }) {
  const { data: saved } = useRtdb<Payout>(`payoutMethods/${profile.uid}`)
  const [method, setMethod] = useState<'mpesa' | 'emola' | ''>('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!saved) return
    setMethod((m) => m || saved.method)
    setName((n) => n || saved.name)
    setPhone((p) => p || saved.phone)
  }, [saved])

  const errors = useMemo(
    () => validateWithdrawal({ method, name, phone, amount: MIN_WITHDRAW_MT, available: MIN_WITHDRAW_MT }),
    [method, name, phone],
  )

  async function submit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (Object.keys(errors).length) return
    setBusy(true)
    try {
      await savePayoutMethod(profile.uid, { method: method as 'mpesa' | 'emola', name, phone })
      toast.success('Carteira configurada.')
      onDone()
    } catch {
      toast.error('Não foi possível guardar. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <StepHeading
        eyebrow="Carteira"
        title="Onde quer receber os seus ganhos?"
        text="Configure o método de pagamento. Pode alterar ou saltar este passo agora e configurar mais tarde na carteira."
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Método de pagamento</legend>
        <div className="grid grid-cols-2 gap-2.5">
          {WALLET_METHODS.map((m) => {
            const selected = method === m.id
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setMethod(m.id)}
                className={cn(
                  'flex flex-col items-start gap-1 rounded-xl border-2 p-3 text-left transition',
                  selected ? 'border-foreground bg-muted' : 'border-border hover:border-foreground/40',
                )}
              >
                <Smartphone className={cn('size-5', selected ? 'text-foreground' : 'text-primary')} />
                <span className="text-sm font-bold">{m.label}</span>
                <span className="text-[11px] text-muted-foreground">{m.hint}</span>
              </button>
            )
          })}
        </div>
        {touched && errors.method && <p className="text-xs font-medium text-destructive">{errors.method}</p>}
      </fieldset>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Nome do beneficiário</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value.toUpperCase().replace(/[^A-ZÀ-Ý ]/g, ''))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault()
          }}
          placeholder="EX: ANA PAULA MACUÁCUA"
          autoComplete="name"
          maxLength={60}
          className={cn(inputCls, 'font-semibold uppercase tracking-wide placeholder:font-normal placeholder:tracking-normal')}
        />
        {touched && errors.name ? (
          <span className="text-xs font-medium text-destructive">{errors.name}</span>
        ) : (
          <span className="text-xs text-muted-foreground">Em letras MAIÚSCULAS, como no registo da conta.</span>
        )}
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Número de telefone</span>
        <div className="flex h-12 items-center rounded-xl border bg-muted/40 transition focus-within:border-foreground focus-within:bg-background">
          <span className="border-r px-3 text-sm font-semibold text-muted-foreground">+258</span>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 9))}
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder={method === 'emola' ? '86 123 4567' : '84 123 4567'}
            className="h-full flex-1 bg-transparent px-3 text-[15px] font-semibold tracking-wider outline-none"
          />
          <span className="px-3 text-xs text-muted-foreground">{phone.length}/9</span>
        </div>
        {touched && errors.phone ? (
          <span className="text-xs font-medium text-destructive">{errors.phone}</span>
        ) : (
          <span className="text-xs text-muted-foreground">9 dígitos, sem o indicativo +258.</span>
        )}
      </label>

      <div className="flex flex-col gap-1">
        <button disabled={busy} className={primaryBtn}>
          {busy ? <Spinner className="size-4" /> : 'Guardar e continuar'}
          {!busy && <ArrowRight className="size-4" />}
        </button>
        <button type="button" onClick={onDone} className={skipBtn}>
          Agora não
        </button>
      </div>
    </form>
  )
}

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  'Criador de conteúdo': Sparkles,
  Artista: Palette,
  Músico: Music2,
  Empreendedor: Briefcase,
  Estudante: GraduationCap,
  Fotógrafo: Camera,
  Desportista: Dumbbell,
  Influenciador: Star,
  Gastronomia: UtensilsCrossed,
  'Moda & Beleza': Shirt,
  Tecnologia: Cpu,
  Educação: GraduationCap,
  Comédia: Laugh,
  Viagens: Plane,
}

function CategoryStep({ profile, onDone }: { profile: UserProfile; onDone: () => void }) {
  const [category, setCategory] = useState(profile.category ?? '')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!category) return
    setBusy(true)
    try {
      await saveProfile(profile.uid, profile, { category })
      onDone()
    } catch (err) {
      toast.error((err as Error).message || 'Não foi possível guardar a categoria.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      <StepHeading
        eyebrow="Categoria"
        title="O que melhor descreve o seu conteúdo?"
        text="Escolha uma categoria. Ajuda as pessoas certas a encontrar o seu perfil."
      />
      <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Categoria do perfil">
        {CATEGORIES.map((c) => {
          const Icon = CATEGORY_ICONS[c] ?? Sparkles
          const selected = category === c
          return (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setCategory(c)}
              className={cn(
                'flex items-center gap-2 rounded-xl border-2 px-3 py-3 text-left text-sm font-semibold transition',
                selected
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border bg-card hover:border-foreground/40',
              )}
            >
              <Icon className="size-4 shrink-0" />
              <span className="flex-1 leading-tight">{c}</span>
              {selected && <Check className="size-4 shrink-0" />}
            </button>
          )
        })}
      </div>
      <div className="flex flex-col gap-1">
        <button disabled={!category || busy} className={primaryBtn}>
          {busy ? <Spinner className="size-4" /> : 'Continuar'}
          {!busy && <ArrowRight className="size-4" />}
        </button>
        <button type="button" onClick={onDone} className={skipBtn}>
          Saltar por agora
        </button>
      </div>
    </form>
  )
}

function PhotosStep({ profile, onFinish }: { profile: UserProfile; onFinish: () => Promise<void> }) {
  const [avatar, setAvatar] = useState(profile.avatar ?? '')
  const [cover, setCover] = useState(profile.cover ?? '')
  const [uploading, setUploading] = useState<'avatar' | 'cover' | null>(null)
  const [busy, setBusy] = useState(false)
  const avatarRef = useRef<HTMLInputElement>(null)
  const coverRef = useRef<HTMLInputElement>(null)

  async function pick(kind: 'avatar' | 'cover', file?: File) {
    if (!file) return
    if (!file.type.startsWith('image/')) return toast.error('Escolha uma imagem.')
    if (file.size > 15 * 1024 * 1024) return toast.error('A imagem deve ter no máximo 15 MB.')
    setUploading(kind)
    try {
      const url = await uploadMedia(file, kind === 'avatar' ? 'avatars' : 'covers', profile.uid, {
        maxSize: kind === 'avatar' ? 720 : 1600,
      })
      await saveProfile(profile.uid, profile, kind === 'avatar' ? { avatar: url } : { cover: url })
      if (kind === 'avatar') setAvatar(url)
      else setCover(url)
    } catch (err) {
      toast.error((err as Error).message || 'Não foi possível enviar a imagem.')
    } finally {
      setUploading(null)
    }
  }

  async function finish() {
    if (uploading || busy) return
    setBusy(true)
    try {
      await onFinish()
    } catch {
      toast.error('Não foi possível concluir. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <StepHeading
        eyebrow="Fotografias"
        title="Dê vida ao seu perfil"
        text="Adicione uma foto de perfil e uma capa. Pode trocar quando quiser — as fotos antigas ficam guardadas para recordar."
      />
      <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
        <button
          type="button"
          onClick={() => coverRef.current?.click()}
          className="relative block h-36 w-full bg-muted"
          aria-label="Escolher foto de capa"
        >
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="Pré-visualização da capa" className="size-full object-cover" />
          ) : (
            <span className="post-text-surface block size-full" />
          )}
          <span className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-foreground/70 px-3 py-1.5 text-xs font-semibold text-background backdrop-blur">
            {uploading === 'cover' ? <Spinner className="size-3" /> : <ImagePlus className="size-3.5" />} Capa
          </span>
        </button>
        <div className="flex items-end gap-4 px-4 pb-4">
          <button
            type="button"
            onClick={() => avatarRef.current?.click()}
            className="relative -mt-10 rounded-full bg-card p-1"
            aria-label="Escolher foto de perfil"
          >
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="Pré-visualização da foto de perfil" className="size-24 rounded-full object-cover" />
            ) : (
              <span className="flex size-24 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Camera className="size-8" strokeWidth={1.5} />
              </span>
            )}
            <span className="absolute bottom-1.5 right-1.5 flex size-8 items-center justify-center rounded-full border-2 border-card bg-foreground text-background">
              {uploading === 'avatar' ? <Spinner className="size-3.5" /> : <Camera className="size-4" />}
            </span>
          </button>
          <div className="min-w-0 pb-1.5">
            <p className="truncate font-display font-semibold">{profile.name || 'O seu perfil'}</p>
            <p className="truncate text-sm text-muted-foreground">@{profile.username || 'utilizador'}</p>
          </div>
        </div>
      </div>
      <input ref={avatarRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick('avatar', e.target.files?.[0])} />
      <input ref={coverRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick('cover', e.target.files?.[0])} />

      <div className="flex flex-col gap-1">
        <button type="button" onClick={finish} disabled={busy || uploading !== null} className={primaryBtn}>
          {busy ? <Spinner className="size-4" /> : 'Concluir e entrar'}
          {!busy && <ArrowRight className="size-4" />}
        </button>
        <button type="button" onClick={finish} disabled={busy || uploading !== null} className={skipBtn}>
          Saltar por agora
        </button>
      </div>
    </div>
  )
}
