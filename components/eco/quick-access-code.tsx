'use client'

import { useState, type FormEvent } from 'react'
import { CheckCircle2, Copy, KeyRound, ShieldCheck, ShieldOff } from 'lucide-react'
import { toast } from 'sonner'
import { disableTotp, enableTotp, getTotpStatus, setupTotp } from '@/lib/api'
import { authErrorMessage } from '@/lib/auth-errors'
import { Modal, Spinner } from './modal'

type SetupData = { account: string; secret: string; otpauthUri: string; qr: string }
type Phase = 'loading' | 'setup' | 'enabled' | 'manage' | 'disabled' | 'error'

const codeInput =
  'h-12 w-full rounded-xl border bg-muted/50 px-4 text-center font-mono text-xl tracking-[0.4em] outline-none transition focus:border-primary focus:bg-background'

const formatSecret = (secret: string) => secret.replace(/(.{4})/g, '$1 ').trim()

export function QuickAccessCode() {
  const [open, setOpen] = useState(false)
  const [phase, setPhase] = useState<Phase>('loading')
  const [setup, setSetup] = useState<SetupData | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function openModal() {
    setOpen(true)
    setPhase('loading')
    setError('')
    setCode('')
    setSetup(null)
    try {
      const status = await getTotpStatus()
      if (status.enabled) {
        setPhase('manage')
        return
      }
      setSetup(await setupTotp())
      setPhase('setup')
    } catch (err) {
      if ((err as { code?: string }).code === 'totp/already-enabled') {
        setPhase('manage')
        return
      }
      setError(authErrorMessage(err))
      setPhase('error')
    }
  }

  function close() {
    setOpen(false)
    setCode('')
    setError('')
    setBusy(false)
  }

  async function submitCode(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const clean = code.replace(/\D/g, '')
    if (clean.length !== 6) {
      setError('Introduza o código de 6 dígitos da aplicação de autenticação.')
      return
    }
    setBusy(true)
    setError('')
    try {
      if (phase === 'setup') {
        await enableTotp(clean)
        setPhase('enabled')
        setCode('')
        toast.success('Código de acesso rápido ativado.')
      } else if (phase === 'manage') {
        await disableTotp(clean)
        setPhase('disabled')
        setCode('')
        toast.success('Código de acesso rápido desativado.')
      }
    } catch (err) {
      setError(authErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function copySecret() {
    if (!setup) return
    try {
      await navigator.clipboard.writeText(setup.secret)
      toast.success('Chave copiada.')
    } catch {
      toast.error('Não foi possível copiar. Selecione e copie a chave manualmente.')
    }
  }

  return (
    <>
      <div className="flex items-center gap-3 rounded-2xl border p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <KeyRound className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Código de acesso rápido</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Configure uma aplicação de autenticação e entre com um código de 6 dígitos no lugar da palavra-passe.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void openModal()}
          className="shrink-0 rounded-full bg-foreground px-3.5 py-1.5 text-xs font-semibold text-background transition hover:bg-foreground/90"
        >
          Configurar
        </button>
      </div>

      <Modal open={open} onClose={close} title="Código de acesso rápido">
        {phase === 'loading' && (
          <div className="flex flex-col items-center gap-3 px-6 py-12 text-center" role="status">
            <Spinner className="size-6 text-primary" />
            <p className="text-sm text-muted-foreground">A preparar a configuração segura...</p>
          </div>
        )}

        {phase === 'error' && (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <ShieldOff className="size-7" aria-hidden />
            </span>
            <p role="alert" className="text-sm leading-relaxed text-muted-foreground">
              {error || 'Não foi possível abrir a configuração do código de acesso.'}
            </p>
            <button
              type="button"
              onClick={() => void openModal()}
              className="flex h-11 items-center justify-center rounded-full bg-foreground px-6 text-sm font-semibold text-background"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {phase === 'setup' && setup && (
          <form onSubmit={submitCode} className="flex flex-col gap-4 p-5">
            <div className="flex flex-col items-center gap-2 text-center">
              <h3 className="font-display text-lg font-bold">1. Leia o código QR</h3>
              <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
                Abra o Google Authenticator, Authy ou Microsoft Authenticator, toque em adicionar conta e leia este código.
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={setup.qr}
                alt="Código QR para adicionar a conta WorldChat na aplicação de autenticação"
                width={240}
                height={240}
                className="mt-1 size-56 rounded-2xl border bg-white p-2"
              />
            </div>

            <div className="rounded-2xl border bg-muted/50 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Não consegue ler o QR?</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Introduza esta chave manualmente na aplicação (conta: <strong className="break-all text-foreground">{setup.account}</strong>):
              </p>
              <div className="mt-2 flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all rounded-lg bg-background px-3 py-2 font-mono text-[13px] font-semibold tracking-wider">
                  {formatSecret(setup.secret)}
                </code>
                <button
                  type="button"
                  onClick={() => void copySecret()}
                  className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-background text-muted-foreground hover:text-foreground"
                  aria-label="Copiar chave manual"
                >
                  <Copy className="size-4" aria-hidden />
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <h3 className="font-display text-lg font-bold">2. Confirme o código</h3>
              <label htmlFor="totp-setup-code" className="text-xs font-medium text-muted-foreground">
                Introduza o código de 6 dígitos gerado pela aplicação
              </label>
              <input
                id="totp-setup-code"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={codeInput}
              />
              {error && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {error}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="flex h-12 items-center justify-center gap-2 rounded-full bg-foreground text-sm font-bold text-background transition hover:bg-foreground/90 disabled:opacity-60"
            >
              {busy ? <Spinner className="size-4" /> : <ShieldCheck className="size-4" aria-hidden />}
              {busy ? 'A ativar...' : 'Ativar código de acesso'}
            </button>
            <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
              Depois de ativado, pode entrar sem palavra-passe em Iniciar sessão → Entrar com código de acesso.
            </p>
          </form>
        )}

        {phase === 'enabled' && (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
              <CheckCircle2 className="size-7" aria-hidden />
            </span>
            <h3 className="font-display text-lg font-bold">Código de acesso rápido ativo</h3>
            <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
              Na próxima entrada, escolha <strong className="text-foreground">Entrar com código de acesso</strong> e introduza o código
              de 6 dígitos da sua aplicação de autenticação.
            </p>
            <button
              type="button"
              onClick={close}
              className="mt-1 flex h-11 w-full items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
            >
              Concluído
            </button>
          </div>
        )}

        {phase === 'manage' && (
          <form onSubmit={submitCode} className="flex flex-col gap-4 p-5">
            <div className="flex items-start gap-3 rounded-2xl bg-primary/10 p-3.5">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <div className="min-w-0 text-xs leading-relaxed text-muted-foreground">
                <p className="text-sm font-semibold text-foreground">Código de acesso rápido ativo</p>
                <p className="mt-0.5">
                  A sua conta já pode entrar com um código de 6 dígitos. Para desativar, introduza o código atual da aplicação de
                  autenticação.
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="totp-disable-code" className="text-xs font-medium text-muted-foreground">
                Código atual de 6 dígitos
              </label>
              <input
                id="totp-disable-code"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={codeInput}
              />
              {error && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {error}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={busy}
              className="flex h-12 items-center justify-center gap-2 rounded-full border border-destructive/40 bg-destructive/10 text-sm font-bold text-destructive transition hover:bg-destructive/15 disabled:opacity-60"
            >
              {busy ? <Spinner className="size-4" /> : <ShieldOff className="size-4" aria-hidden />}
              {busy ? 'A desativar...' : 'Desativar código de acesso'}
            </button>
            <button type="button" onClick={close} className="text-center text-xs font-semibold text-muted-foreground hover:text-foreground">
              Cancelar
            </button>
          </form>
        )}

        {phase === 'disabled' && (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <ShieldOff className="size-7" aria-hidden />
            </span>
            <h3 className="font-display text-lg font-bold">Código de acesso rápido desativado</h3>
            <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
              A partir de agora, entre apenas com a sua palavra-passe.
            </p>
            <button
              type="button"
              onClick={close}
              className="mt-1 flex h-11 w-full items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
            >
              Concluído
            </button>
          </div>
        )}
      </Modal>
    </>
  )
}
