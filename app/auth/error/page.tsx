import Link from 'next/link'
import { Logo } from '@/components/eco/logo'

export default function AuthErrorPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-sm flex-col gap-4">
        <Logo />
        <section className="flex flex-col gap-3 rounded-3xl border bg-card p-6 text-center shadow-sm sm:p-8">
          <h1 className="font-display text-xl font-bold leading-tight text-balance">A ligação expirou</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            A ligação de confirmação já não é válida ou expirou. Peça um novo email e tente novamente.
          </p>
          <Link
            href="/redefinir"
            className="mx-auto mt-2 flex h-11 items-center justify-center rounded-full bg-foreground px-6 text-sm font-semibold text-background transition hover:bg-foreground/90"
          >
            Pedir novo email
          </Link>
        </section>
      </div>
    </main>
  )
}
