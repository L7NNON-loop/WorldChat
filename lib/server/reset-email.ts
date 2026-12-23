import nodemailer from 'nodemailer'

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char)
}

function resetTemplate(link: string) {
  const safeLink = escapeHtml(link)
  return `<!doctype html>
<html lang="pt">
  <body style="margin:0;padding:0;background:#f4f4f5;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0a0a0a">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 16px">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e4e4e7;border-radius:20px;padding:36px">
            <tr>
              <td>
                <p style="margin:0 0 6px;font-size:12px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#6b6b6b">WorldChat</p>
                <h1 style="margin:0 0 14px;font-size:24px;line-height:1.2;color:#0a0a0a">Redefina a sua palavra-passe</h1>
                <p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#3f3f46">
                  Recebemos um pedido para redefinir a palavra-passe da sua conta WorldChat. Toque no botão abaixo para escolher uma nova palavra-passe. O link funciona uma única vez e expira em pouco tempo.
                </p>
                <p style="margin:0 0 24px">
                  <a href="${safeLink}" style="display:inline-block;background:#0a0a0a;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 28px;border-radius:999px">Criar nova palavra-passe</a>
                </p>
                <p style="margin:0 0 8px;font-size:12px;line-height:1.6;color:#6b6b6b">
                  Se o botão não abrir, copie e cole esta ligação no navegador:
                </p>
                <p style="margin:0 0 24px;font-size:12px;line-height:1.6;word-break:break-all">
                  <a href="${safeLink}" style="color:#0a0a0a">${safeLink}</a>
                </p>
                <p style="margin:0;font-size:12px;line-height:1.6;color:#6b6b6b">
                  Se não pediste a alteração, ignora este email — a tua palavra-passe atual continua segura.
                </p>
                <div style="height:1px;background:#e4e4e7;margin:22px 0 18px"></div>
                <p style="margin:0 0 4px;font-size:13px;font-weight:700;color:#0a0a0a">Equipa WorldChat</p>
                <p style="margin:0;font-size:12px;line-height:1.6;color:#6b6b6b">
                  Partilha, conversa e ganha. Conecte-se com milhões de pessoas em Moçambique e no mundo.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
}

function gmailSettings() {
  const user = (process.env.GMAIL_USER ?? '').trim()
  const pass = (process.env.GMAIL_APP_PASSWORD ?? '').trim()
  if (!user || !pass) return null
  const port = Number((process.env.GMAIL_SMTP_PORT ?? '587').trim()) || 587
  return { user, pass, port }
}

/** True when at least one server-side email provider (Gmail SMTP or Resend) is configured. */
export function hasResetEmailProvider(): boolean {
  return Boolean(gmailSettings() || (process.env.RESEND_API_KEY ?? '').trim())
}

async function sendViaGmail(to: string, link: string): Promise<boolean> {
  const gmail = gmailSettings()
  if (!gmail) return false
  try {
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: gmail.port,
      secure: gmail.port === 465,
      requireTLS: gmail.port !== 465,
      auth: { user: gmail.user, pass: gmail.pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    })
    const info = await transporter.sendMail({
      from: { name: (process.env.RESET_EMAIL_FROM_NAME ?? 'WorldChatAI').trim(), address: gmail.user },
      to,
      subject: 'Redefina a sua palavra-passe da WorldChat',
      html: resetTemplate(link),
      text: `Redefina a sua palavra-passe da WorldChat: ${link}`,
    })
    return info.accepted.length > 0
  } catch (error) {
    console.error('[v0] Gmail reset email failed:', (error as Error)?.message)
    return false
  }
}

async function sendViaResend(to: string, link: string): Promise<boolean> {
  const key = (process.env.RESEND_API_KEY ?? '').trim()
  if (!key) return false
  const from = (process.env.RESET_EMAIL_FROM ?? process.env.EMAIL_FROM ?? 'WorldChat <onboarding@resend.dev>').trim()
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [to],
        subject: 'Redefina a sua palavra-passe da WorldChat',
        html: resetTemplate(link),
      }),
    })
    return response.ok
  } catch {
    return false
  }
}

/**
 * Sends the recovery email through the configured provider (Gmail SMTP first, then Resend).
 * Returns false when no provider is available or delivery fails so the caller can try another channel.
 */
export async function sendResetEmailViaProvider(to: string, link: string): Promise<boolean> {
  if (await sendViaGmail(to, link)) return true
  return sendViaResend(to, link)
}
