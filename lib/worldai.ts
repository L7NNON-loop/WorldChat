/** Shared identity and screen catalogue for the verified WorldAI assistant. */

export const WORLDAI_UID = 'a11ce000-0000-4000-8000-000000000001'
export const WORLDAI_USERNAME = 'WorldAI'
export const WORLDAI_KEY = 'worldai'
export const WORLDAI_NAME = 'WorldAI'
export const WORLDAI_BIO = 'Assistente oficial verificada da WorldChat. Pergunte o que quiser — eu respondo.'

const MENTION_RE = /(^|[^\p{L}\p{N}_.])@worldai(?![\p{L}\p{N}_])/iu

export function mentionsWorldAi(text: string | null | undefined): boolean {
  return MENTION_RE.test(text ?? '')
}

export function isWorldAiUid(uid: string | null | undefined): boolean {
  return uid === WORLDAI_UID
}

export type WorldAiScreenId =
  | 'wallet'
  | 'settings'
  | 'profile'
  | 'reels'
  | 'messages'
  | 'explore'
  | 'notifications'
  | 'friends'
  | 'ads'
  | 'support'
  | 'verification'
  | 'create-reel'
  | 'home'

export type WorldAiScreen = {
  id: WorldAiScreenId
  href: string
  label: string
  eyebrow: string
  description: string
  /** Words the assistant uses to recognise that the person wants this screen. */
  aliases: string[]
}

/**
 * Every destination the assistant may suggest. The model only ever returns one of these ids,
 * so reply text can never send a person to an arbitrary URL.
 */
export const WORLDAI_SCREENS: WorldAiScreen[] = [
  {
    id: 'wallet',
    href: '/carteira',
    label: 'Carteira',
    eyebrow: 'Os teus ganhos',
    description: 'Saldo, ganhos de reels, convites e levantamentos.',
    aliases: ['carteira', 'saldo', 'dinheiro', 'ganhos', 'levantar', 'levantamento', 'm-pesa', 'emola'],
  },
  {
    id: 'settings',
    href: '/definicoes',
    label: 'Painel de controlo',
    eyebrow: 'Definições',
    description: 'Conta, privacidade, notificações, segurança e aparência.',
    aliases: ['painel de controlo', 'painel de controle', 'definicoes', 'configuracoes', 'settings', 'conta', 'privacidade', 'seguranca'],
  },
  {
    id: 'profile',
    href: '/perfil',
    label: 'O teu perfil',
    eyebrow: 'Perfil',
    description: 'Publicações, seguidores, emblemas e estatísticas.',
    aliases: ['perfil', 'profile', 'publicacoes', 'seguidores'],
  },
  {
    id: 'reels',
    href: '/reels',
    label: 'Reels',
    eyebrow: 'Vídeos curtos',
    description: 'Assiste, ganha MT e descobre novos criadores.',
    aliases: ['reels', 'reel', 'videos'],
  },
  {
    id: 'messages',
    href: '/mensagens',
    label: 'Mensagens',
    eyebrow: 'Conversas',
    description: 'Amigos, grupos e o teu histórico de mensagens.',
    aliases: ['mensagens', 'conversas', 'chats', 'mensagem'],
  },
  {
    id: 'explore',
    href: '/explorar',
    label: 'Explorar',
    eyebrow: 'Descobrir',
    description: 'Encontra publicações, pessoas e assuntos do momento.',
    aliases: ['explorar', 'explorar', 'descobrir', 'pesquisar'],
  },
  {
    id: 'notifications',
    href: '/notificacoes',
    label: 'Notificações',
    eyebrow: 'Atividade',
    description: 'Gostos, comentários, seguidores e avisos.',
    aliases: ['notificacoes', 'avisos', 'atividade'],
  },
  {
    id: 'friends',
    href: '/amigos',
    label: 'Amigos',
    eyebrow: 'A tua rede',
    description: 'Pedidos de amizade e pessoas que conheces.',
    aliases: ['amigos', 'amizade', 'pedidos de amizade'],
  },
  {
    id: 'ads',
    href: '/anuncios',
    label: 'Anúncios',
    eyebrow: 'Destaques',
    description: 'Dá mais visibilidade às tuas publicações.',
    aliases: ['anuncios', 'anuncio', 'turbinar', 'destacar', 'publicidade'],
  },
  {
    id: 'support',
    href: '/suporte',
    label: 'Suporte',
    eyebrow: 'Ajuda',
    description: 'Pedidos, contactos e ajuda da equipa WorldChat.',
    aliases: ['suporte', 'ajuda', 'pedidos', 'contactos'],
  },
  {
    id: 'verification',
    href: '/verificado',
    label: 'Verificação',
    eyebrow: 'Selo azul',
    description: 'Pede e acompanha a verificação da tua conta.',
    aliases: ['verificacao', 'verificado', 'selo', 'selo azul'],
  },
  {
    id: 'create-reel',
    href: '/criar?tipo=reel',
    label: 'Publicar reel',
    eyebrow: 'Novo reel',
    description: 'Escolhe o vídeo, escreve a legenda e publica.',
    aliases: ['publicar reel', 'novo reel', 'criar reel', 'gravar reel'],
  },
  {
    id: 'home',
    href: '/',
    label: 'Início',
    eyebrow: 'Feed',
    description: 'As novidades de quem segues, histórias e reels.',
    aliases: ['inicio', 'feed', 'pagina inicial', 'home'],
  },
]

export function getWorldAiScreen(id: string | null | undefined): WorldAiScreen | undefined {
  if (!id) return undefined
  return WORLDAI_SCREENS.find((screen) => screen.id === id)
}
