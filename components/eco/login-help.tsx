'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Eye, EyeOff, KeyRound, LifeBuoy, Lock, Mail, MailCheck, ShieldCheck, Smartphone } from 'lucide-react'
import { resetPassword } from '@/lib/api'
import { authErrorMessage } from '@/lib/auth-errors'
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
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [linkBusy, setLinkBusy] = useState(false)
  const [error, setError] = useState('')
  const [blocked, setBlocked] = useState(false)
  const [emailNote, setEmailNote] = useState('')

  useEffect(() => {
    if (open) {
      setStep('email')
      setIdentifier((current) => current || initialIdentifier)
      setPassword('')
      setConfirm('')
      setError('')
      setBlocked(false)
      setEmailNote('')
      setShow(false)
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
    setBlocked(false)
    setEmailNote('')
    try {
      const res = await fetch('/api/auth/help-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      })
      const data = (await res.json().catch(() => ({}))) as { email?: string; code?: string; message?: string }
      if (!res.ok) {
        if (data.code === 'auth/no-approval-device') setBlocked(true)
        throw new Error(data.message || 'Não foi possível enviar o pedido de ajuda.')
      }
      setMaskedEmail(data.email || identifier.trim())
      setPassword('')
      setConfirm('')
      setStep('sent')
    } catch (err) {
      setError((err as Error)?.message || 'Não foi possível enviar o pedido de ajuda.')
    } finally {
      setBusy(false)
    }
  }

  async function sendEmailLink() {
    if (linkBusy) return
    setLinkBusy(true)
    setError('')
    try {
      const result = await resetPassword(identifier.trim())
      setEmailNote(
        result.channel === 'push'
          ? 'Enviámos um aviso para o seu dispositivo com a ligação de recuperação.'
          : `Enviámos uma ligação de recuperação para ${result.email}. Abra o email para definir a nova palavra-passe.`,
      )
      toast.success('Pedido de recuperação enviado.')
    } catch (err) {
      setError(authErrorMessage(err))
    } finally {
      setLinkBusy(false)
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
                <p className="text-sm font-bold leading-snug">Não está a conseguir entrar? Quer ajuda?</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Diga-nos o email da sua conta e ajudamos a definir uma nova palavra-passe com segurança.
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
                Conta: <strong className="break-all text-foreground">{identifier}</strong>. Escolha a nova palavra-passe.
                Para sua segurança, o pedido só é aplicado depois de o aprovar numa notificação do seu próprio dispositivo.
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
              Vamos enviar uma notificação para os dispositivos onde a sua conta WorldChat está ligada. Abra-a e toque
              em «Aprovar» para aplicar a nova palavra-passe. O pedido expira em 15 minutos.
            </p>

            {error && (
              <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium leading-relaxed text-destructive">
                {error}
              </p>
            )}
            {emailNote && (
              <p role="status" className="rounded-xl border border-primary/30 bg-primary/10 p-3 text-xs font-medium leading-relaxed text-primary">
                {emailNote}
              </p>
            )}
            {blocked && (
              <div className="flex flex-col gap-2 rounded-xl border bg-muted/40 p-3">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Alternativas: receber a ligação de recuperação por email (se disponível) ou falar com o suporte.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={sendEmailLink}
                    disabled={linkBusy}
                    className="flex h-9 items-center gap-1.5 rounded-full border bg-card px-3.5 text-xs font-semibold transition hover:bg-muted disabled:opacity-60"
                  >
                    {linkBusy ? <Spinner className="size-3.5" /> : <MailCheck className="size-4" aria-hidden />} Enviar link por email
                  </button>
                  <Link
                    href="/suporte"
                    className="flex h-9 items-center rounded-full border bg-card px-3.5 text-xs font-semibold transition hover:bg-muted"
                  >
                    Falar com o suporte
                  </Link>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex h-12 items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-primary-foreground transition hover:bg-primary/90 active:scale-[0.99] disabled:opacity-60"
              >
                {busy ? <Spinner className="size-4" /> : 'Enviar pedido de aprovação'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep('email')
                  setError('')
                  setBlocked(false)
                  setEmailNote('')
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
              <Smartphone className="size-7" aria-hidden />
            </span>
            <h3 className="font-display text-lg font-bold leading-tight">Verifique o seu dispositivo</h3>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              Enviámos uma notificação WorldChat para os dispositivos ligados a{' '}
              <strong className="break-all text-foreground">{maskedEmail}</strong>. Abra a notificação e toque em{' '}
              <strong className="text-foreground">Aprovar</strong> para definir a nova palavra-passe. Se não aparecer,
              confirme que as notificações da WorldChat estão ligadas e peça novamente.
            </p>
            <div className="mt-1 flex w-full flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setStep('password')
                  setError('')
                  setBlocked(false)
                  setEmailNote('')
                }}
                className="flex h-11 items-center justify-center rounded-full border text-sm font-semibold transition hover:bg-muted"
              >
                Enviar novamente
              </button>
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
