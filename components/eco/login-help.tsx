'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { Eye, EyeOff, KeyRound, LifeBuoy, Lock, Mail, MailCheck, ShieldCheck, Smartphone } from 'lucide-react'
import { Modal, Spinner } from './modal'

type Step = 'email' | 'password' | 'sent'

const input =
  'h-12 w-full rounded-xl border bg-muted/50 px-4 text-[15px] outline-none transition placeholder:text-muted-foreground focus:border-primary focus:bg-background'

export function LoginHelp({
  open,
  onClose,
  initialIdentifier = '',
}: {
  open: boolean
  onClose: () => void
  initialIdentifier?: string
}) {
  const [step, setStep] = useState<Step>('email')
  const [identifier, setIdentifier] = useState(initialIdentifier)
  const [maskedEmail, setMaskedEmail] = useState('')
  const [channel, setChannel] = useState<'email' | 'push'>('email')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setStep('email')
      setIdentifier((current) => current || initialIdentifier)
      setPassword('')
      setConfirm('')
      setError('')
      setShow(false)
      setChannel('email')
    }
  }, [open, initialIdentifier])

  function next(e: FormEvent) {
    e.preventDefault()
    if (!identifier.trim()) return setError('Escreva o email ou nome de utilizador da sua conta.')
    setError('')
    setStep('password')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (password.length < 6) return setError('A nova palavra-passe deve ter pelo menos 6 caracteres.')
    if (password !== confirm) return setError('As palavras-passe não coincidem.')
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/auth/help-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      })
      const data = (await res.json().catch(() => ({}))) as { email?: string; channel?: 'email' | 'push'; message?: string }
      if (!res.ok) throw new Error(data.message || 'Não foi possível enviar a confirmação. Tente novamente.')
      setMaskedEmail(data.email || identifier.trim())
      setChannel(data.channel === 'push' ? 'push' : 'email')
      setPassword('')
      setConfirm('')
      setStep('sent')
    } catch (err) {
      setError((err as Error)?.message || 'Não foi possível enviar a confirmação. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Ajuda para entrar">
      <div className="flex flex-col gap-4 p-5">
        {step === 'email' && (
          <form onSubmit={next} className="flex flex-col gap-3.5">
            <div className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary/[0.06] p-3.5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <LifeBuoy className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-snug">Não está a conseguir entrar?</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Escreva o email da conta, escolha uma nova palavra-passe e confirme pelo email. Funciona em qualquer
                  dispositivo — não precisa do telemóvel antigo.
                </p>
              </div>
            </div>
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              Email ou nome de utilizador
              <div className="relative">
                <Mail className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="exemplo@email.com"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className={`${input} pl-11`}
                />
              </div>
            </label>
            {error && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {error}
              </p>
            )}
            <button
              type="submit"
              className="flex h-12 items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-[0.99]"
            >
              Continuar <KeyRound className="size-4" aria-hidden />
            </button>
          </form>
        )}

        {step === 'password' && (
          <form onSubmit={submit} className="flex flex-col gap-3.5">
            <div className="flex items-start gap-3 rounded-2xl border bg-muted/50 p-3.5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <ShieldCheck className="size-5" aria-hidden />
              </span>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Conta: <strong className="break-all text-foreground">{identifier}</strong>. Escolha a nova palavra-passe e
                confirme pelo email da conta. Ao abrir a ligação, a palavra-passe fica ativa e a sessão inicia-se nesse
                dispositivo.
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="help-new-password" className="text-sm font-semibold">
                Nova palavra-passe
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input
                  id="help-new-password"
                  type={show ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Pelo menos 6 caracteres"
                  autoComplete="new-password"
                  className={`${input} pl-11 pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground"
                  aria-label={show ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'}
                >
                  {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                </button>
              </div>
            </div>

            <label htmlFor="help-confirm-password" className="flex flex-col gap-1.5 text-sm font-semibold">
              Confirmar nova palavra-passe
              <input
                id="help-confirm-password"
                type={show ? 'text' : 'password'}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Repita a nova palavra-passe"
                autoComplete="new-password"
                className={input}
              />
            </label>
            {confirm.length > 0 && confirm !== password && (
              <p role="alert" className="text-xs font-medium text-destructive">
                As palavras-passe não coincidem.
              </p>
            )}

            <p className="flex items-start gap-2 rounded-xl bg-muted/60 p-3 text-[11.5px] leading-relaxed text-muted-foreground">
              <Smartphone className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              Vamos enviar uma ligação de confirmação para o email da conta. Pode abri-la neste ou noutro dispositivo. A
              ligação expira em pouco tempo.
            </p>

            {error && (
              <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium leading-relaxed text-destructive">
                {error}
              </p>
            )}

            <div className="flex flex-col gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex h-12 items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-[0.99] disabled:opacity-60"
              >
                {busy ? <Spinner className="size-4" /> : 'Guardar e enviar confirmação'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep('email')
                  setError('')
                }}
                disabled={busy}
                className="text-xs font-semibold text-muted-foreground transition hover:text-foreground disabled:opacity-60"
              >
                Usar outro email
              </button>
            </div>
          </form>
        )}

        {step === 'sent' && (
          <div className="flex flex-col items-center gap-3 py-2 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
              <MailCheck className="size-7" aria-hidden />
            </span>
            <h3 className="font-display text-lg font-bold leading-tight">
              {channel === 'push' ? 'Verifique o seu dispositivo' : 'Confirme no seu email'}
            </h3>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              {channel === 'push' ? (
                <>
                  Enviámos um aviso para os dispositivos ligados a{' '}
                  <strong className="break-all text-foreground">{maskedEmail}</strong>. Toque em{' '}
                  <strong className="text-foreground">Aprovar</strong> para ativar a nova palavra-passe.
                </>
              ) : (
                <>
                  Enviámos uma ligação de confirmação para{' '}
                  <strong className="break-all text-foreground">{maskedEmail}</strong>. Abra-a neste ou noutro dispositivo:
                  a palavra-passe que escolheu fica ativa e a sessão inicia-se automaticamente. Se não chegar em alguns
                  minutos, verifique o lixo ou peça novamente.
                </>
              )}
            </p>
            <div className="mt-1 flex w-full flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setStep('password')
                  setError('')
                }}
                className="flex h-11 items-center justify-center rounded-full border text-sm font-semibold transition hover:bg-muted"
              >
                Pedir novamente
              </button>
              <Link
                href="/suporte"
                onClick={onClose}
                className="flex h-11 items-center justify-center rounded-full border text-sm font-semibold transition hover:bg-muted"
              >
                Falar com o suporte
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="flex h-11 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground transition hover:bg-primary/90"
              >
                Voltar a iniciar sessão
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
