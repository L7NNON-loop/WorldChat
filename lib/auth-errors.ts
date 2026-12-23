const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'Email, nome de utilizador ou palavra-passe incorretos.',
  'auth/invalid-login-credentials': 'Email, nome de utilizador ou palavra-passe incorretos.',
  'auth/wrong-password': 'Palavra-passe incorreta.',
  'auth/user-not-found': 'Não existe conta com esse email ou nome de utilizador.',
  'auth/email-already-in-use': 'Este email já está registado. Entre com a sua conta.',
  'auth/weak-password': 'A palavra-passe deve ter pelo menos 6 caracteres.',
  'auth/invalid-email': 'Email inválido.',
  'auth/missing-identifier': 'Escreva o seu email ou nome de utilizador.',
  'auth/invalid-action-code': 'Este código de verificação é inválido ou já expirou.',
  'auth/expired-action-code': 'Este código de verificação expirou. Peça um novo email.',
  'auth/too-many-requests': 'Muitas tentativas. Tente novamente mais tarde.',
  'auth/invalid-code': 'Código inválido ou expirado. Verifique o código e tente novamente.',
  'auth/no-current-user': 'A sessão expirou. Entre novamente.',
  'totp/invalid-code': 'Código inválido. Verifique a hora do dispositivo e tente novamente.',
  'auth/network-request-failed': 'Sem ligação à internet.',
}

export function authErrorMessage(e: unknown) {
  const code = (e as { code?: string }).code ?? ''
  return MESSAGES[code] ?? (e as Error)?.message ?? 'Ocorreu um erro.'
}
