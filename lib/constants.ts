import type { AccountType, ActiveAd, Post, UserProfile } from './types'

export const ADMIN_EMAIL = 'reenoichikawa@gmail.com'
/** Emails and handles that always have administrator access and a verified badge. */
export const ADMIN_EMAILS = [
  ADMIN_EMAIL,
  'admin@worldchat.co.mz',
  'worldchat@worldchat.co.mz',
  'admin@ecochat.co.mz',
  'ecochat@ecochat.co.mz',
]
export const ADMIN_USERNAMES = ['worldchat.co.mz', 'worldchat', 'ecochat.co.mz', 'ecochat']
export const OFFICIAL_USERNAMES = [
  'worldchat',
  'worldchat.oficial',
  'worldchat_oficial',
  'worldchatofficial',
  'worldchat.co.mz',
  'ecochat',
  'ecochat.oficial',
  'ecochat_oficial',
  'ecochatofficial',
  'ecochat.co.mz',
]
export const OFFICIAL_NAMES = ['worldchat oficial', 'worldchat', 'ecochat oficial', 'ecochat']
export const DEV_CREDIT = 'Milionário Mods'

export const POST_REWARD_MT = 10
export const ELIGIBLE_VIEWS = 50
export const WATCH_REWARD_MT = 1
export const MIN_WITHDRAW_MT = 30
export const STORY_DURATION_MS = 30_000
export const STORY_TTL_MS = 24 * 60 * 60 * 1000

export const PAYMENT_ACCOUNTS = {
  mpesa: { label: 'M-Pesa', number: '853984699', holder: 'ARMANDO' },
  emola: { label: 'e-Mola', number: '867983175', holder: 'QUINO ALFREDO' },
} as const

export const MIN_PAYMENT_PROOF_LENGTH = 50
export const PAYMENT_PROOF_WARNING =
  'A adulteração da mensagem de confirmação pode resultar em advertência ao perfil, perda de ganhos e fim da monetização. Não adultere a mensagem.'

export const USD_TO_MT = 64
export const MIN_AD_USD = 1
export const MAX_AD_USD = 200
export const VERIFY_PRICE_MT = 109
export const VERIFY_DAYS = 30
export const REFERRAL_BONUS_MT = 5

export const AD_PACKAGES = [
  { id: 'mini', label: 'Mini', usd: 1, hint: '1 dia de destaque' },
  { id: 'impulso', label: 'Impulso', usd: 3, hint: '3 dias de destaque' },
  { id: 'destaque', label: 'Destaque', usd: 5, hint: '5 dias de destaque' },
  { id: 'campanha', label: 'Campanha', usd: 10, hint: '10 dias de destaque' },
] as const

export const REPORT_REASONS = [
  'Spam ou publicidade enganosa',
  'Assédio ou intimidação',
  'Conteúdo inadequado',
  'Fraude ou burla',
  'Outro motivo',
] as const

export const CREATOR_GOALS = [
  { key: 'followers', label: 'Seguidores', target: 100 },
  { key: 'posts', label: 'Publicações', target: 10 },
  { key: 'views', label: 'Visualizações', target: 5000 },
] as const

export const ACCOUNT_TYPES: Record<AccountType, { label: string; short: string; description: string }> = {
  personal: {
    label: 'Conta pessoal',
    short: 'Pessoal',
    description: 'Adiciona amigos com pedidos de amizade. As publicações são partilhadas com a sua rede.',
  },
  professional: {
    label: 'Conta profissional',
    short: 'Profissional',
    description: 'As pessoas seguem-no sem pedido. Ideal para criadores, marcas e quem quer fazer anúncios.',
  },
}

export const accountTypeOf = (user?: Pick<UserProfile, 'accountType'> | null): AccountType =>
  user?.accountType === 'personal' ? 'personal' : 'professional'

/** Administrator accounts: the configured admin emails and the verified @worldchat.co.mz identity. */
export const isAdminAccount = (
  user?: Partial<Pick<UserProfile, 'email' | 'username'>> | null,
): boolean => {
  if (!user) return false
  const email = user.email?.trim().toLowerCase()
  if (email && ADMIN_EMAILS.includes(email)) return true
  const username = user.username?.trim().toLowerCase()
  return Boolean(username && ADMIN_USERNAMES.includes(username))
}

/** The admin account and the official WorldChat accounts are always verified. */
export const isOfficialAccount = (user?: Partial<Pick<UserProfile, 'email' | 'username' | 'name'>> | null) => {
  if (!user) return false
  if (isAdminAccount(user)) return true
  const username = user.username?.trim().toLowerCase()
  if (username && OFFICIAL_USERNAMES.includes(username)) return true
  const name = user.name?.trim().toLowerCase()
  return Boolean(name && OFFICIAL_NAMES.includes(name))
}

/** A verification stays valid for the paid period; official accounts never expire. */
export const isVerified = (
  user?: Partial<Pick<UserProfile, 'verified' | 'verifiedUntil' | 'email' | 'username' | 'name'>> | null,
) =>
  isOfficialAccount(user) ||
  Boolean(user?.verified && (!user.verifiedUntil || user.verifiedUntil > Date.now()))

export const activeAd = (post: Post): ActiveAd | null => {
  const ad = post.ad
  if (!ad || ad.expiresAt <= Date.now()) return null
  return ad
}

export function adPricing(budgetUsd: number) {
  const usd = Math.min(MAX_AD_USD, Math.max(MIN_AD_USD, Number.isFinite(budgetUsd) ? budgetUsd : MIN_AD_USD))
  return {
    usd,
    amountMt: Math.round(usd * USD_TO_MT),
    days: Math.min(30, Math.max(1, Math.ceil(usd))),
    reach: Math.round(usd * 1500),
  }
}

export function formatUSD(n: number) {
  return `$${(Math.round(n * 100) / 100).toFixed(2)}`
}

export function formatFileSize(bytes?: number) {
  if (!bytes || bytes <= 0) return ''
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export function formatDuration(ms?: number) {
  const total = Math.max(0, Math.round((ms ?? 0) / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

export function inactivityLabel(user?: Pick<UserProfile, 'online' | 'lastSeen'> | null) {
  if (!user) return ''
  if (user.online) return 'Ativo agora'
  if (!user.lastSeen) return 'Inativo'
  return `Inativo há ${timeAgo(user.lastSeen)}`
}

export const CATEGORIES = [
  'Criador de conteúdo',
  'Artista',
  'Músico',
  'Empreendedor',
  'Estudante',
  'Fotógrafo',
  'Desportista',
  'Influenciador',
  'Gastronomia',
  'Moda & Beleza',
  'Tecnologia',
  'Educação',
  'Comédia',
  'Viagens',
] as const

export const COUNTRIES = [
  'Moçambique',
  'Angola',
  'Brasil',
  'Portugal',
  'África do Sul',
  'Cabo Verde',
  'Guiné-Bissau',
  'São Tomé e Príncipe',
  'Timor-Leste',
  'Outro',
] as const

export const PLACES = [
  'Maputo',
  'Matola',
  'Beira',
  'Nampula',
  'Chimoio',
  'Tete',
  'Quelimane',
  'Pemba',
  'Xai-Xai',
  'Inhambane',
  'Vilankulo',
  'Lichinga',
  'Nacala',
  'Ilha de Moçambique',
] as const

export const REACTIONS = [
  { key: 'love', emoji: '\u2764\uFE0F', code: '2764-fe0f', label: 'Amei' },
  { key: 'fire', emoji: '\uD83D\uDD25', code: '1f525', label: 'Fogo' },
  { key: 'laugh', emoji: '\uD83D\uDE02', code: '1f602', label: 'Haha' },
  { key: 'wow', emoji: '\uD83D\uDE2E', code: '1f62e', label: 'Uau' },
  { key: 'sad', emoji: '\uD83D\uDE22', code: '1f622', label: 'Triste' },
  { key: 'clap', emoji: '\uD83D\uDC4F', code: '1f44f', label: 'Palmas' },
] as const

export type ReactionKey = (typeof REACTIONS)[number]['key']

export const appleEmojiUrl = (code: string) =>
  `https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64/${code}.png`

export type TextBackground = { id: string; label: string; background: string; color: string; quote: string }

export const TEXT_BACKGROUNDS: TextBackground[] = [
  {
    id: 'sem-filtro',
    label: 'Sem filtro',
    background: 'linear-gradient(160deg, #ffffff 0%, #f1f1f3 100%)',
    color: '#0a0a0a',
    quote: 'rgba(10, 10, 10, 0.08)',
  },
  {
    id: 'esmeralda',
    label: 'Grafite',
    background:
      'radial-gradient(120% 120% at 0% 0%, rgba(255, 255, 255, 0.22) 0%, transparent 55%), linear-gradient(150deg, #27272a 0%, #111113 60%, #050505 100%)',
    color: '#ffffff',
    quote: 'rgba(255, 255, 255, 0.16)',
  },
  {
    id: 'meia-noite',
    label: 'Meia-noite',
    background: 'linear-gradient(160deg, #1c1c20 0%, #0a0a0c 70%, #030303 100%)',
    color: '#ffffff',
    quote: 'rgba(255, 255, 255, 0.14)',
  },
  {
    id: 'oceano',
    label: 'Oceano',
    background: 'linear-gradient(155deg, #0c4a6e 0%, #0b2440 100%)',
    color: '#ffffff',
    quote: 'rgba(255, 255, 255, 0.16)',
  },
  {
    id: 'floresta',
    label: 'Floresta',
    background: 'linear-gradient(160deg, #1f4d2b 0%, #0c2418 75%, #071510 100%)',
    color: '#ffffff',
    quote: 'rgba(255, 255, 255, 0.15)',
  },
  {
    id: 'ameixa',
    label: 'Ameixa',
    background: 'linear-gradient(160deg, #4a1839 0%, #1d0d24 100%)',
    color: '#ffffff',
    quote: 'rgba(255, 255, 255, 0.15)',
  },
  {
    id: 'terracota',
    label: 'Terracota',
    background: 'linear-gradient(160deg, #c2410c 0%, #7c2d12 100%)',
    color: '#ffffff',
    quote: 'rgba(255, 255, 255, 0.18)',
  },
  {
    id: 'papel',
    label: 'Papel',
    background: 'linear-gradient(160deg, #faf6ec 0%, #e7dcc4 100%)',
    color: '#0b1a1a',
    quote: 'rgba(11, 26, 26, 0.12)',
  },
  {
    id: 'menta',
    label: 'Névoa',
    background: 'linear-gradient(160deg, #ececef 0%, #c9c9cf 100%)',
    color: '#0a0a0a',
    quote: 'rgba(10, 10, 10, 0.1)',
  },
]

export const textBackgroundOf = (post: Post) =>
  TEXT_BACKGROUNDS.find((b) => b.id === post.textStyle?.bg) ?? TEXT_BACKGROUNDS[0]

export type PhotoFilter = {
  id: string
  label: string
  /** CSS filter chain used for live previews and for baking into the image before upload. */
  css: string
}

/** City-named filters in the style of WhatsApp / Instagram / Facebook photo filters. */
export const PHOTO_FILTERS: PhotoFilter[] = [
  { id: 'sem-filtro', label: 'Sem filtro', css: 'none' },
  { id: 'jakarta', label: 'Jakarta', css: 'contrast(1.08) saturate(1.25) brightness(1.03) sepia(0.08)' },
  { id: 'paris', label: 'Paris', css: 'grayscale(0.35) contrast(1.12) brightness(1.05) saturate(0.9)' },
  { id: 'maputo', label: 'Maputo', css: 'sepia(0.32) saturate(1.35) contrast(1.06) brightness(1.02)' },
  { id: 'rio', label: 'Rio', css: 'saturate(1.55) contrast(1.1) brightness(1.02) hue-rotate(-6deg)' },
  { id: 'toquio', label: 'Tóquio', css: 'contrast(1.15) saturate(0.88) brightness(1.05) hue-rotate(10deg)' },
  { id: 'havana', label: 'Havana', css: 'sepia(0.5) contrast(1.12) saturate(1.2) brightness(0.98)' },
  { id: 'lisboa', label: 'Lisboa', css: 'brightness(1.09) contrast(0.96) saturate(0.82) sepia(0.12)' },
  { id: 'lagos', label: 'Lagos', css: 'contrast(1.16) saturate(1.3) brightness(0.97) hue-rotate(8deg)' },
  { id: 'kingston', label: 'Kingston', css: 'contrast(1.12) saturate(1.4) sepia(0.18) brightness(0.99)' },
  { id: 'cairo', label: 'Cairo', css: 'sepia(0.55) contrast(0.95) brightness(1.06) saturate(0.9)' },
  { id: 'nordico', label: 'Nórdico', css: 'brightness(1.06) contrast(1.09) saturate(0.72) hue-rotate(-8deg)' },
]

export const DEFAULT_PHOTO_FILTER = PHOTO_FILTERS[0].id

export const photoFilterById = (id: string) => PHOTO_FILTERS.find((f) => f.id === id) ?? PHOTO_FILTERS[0]

export const photoFilterCss = (id: string) => {
  const css = photoFilterById(id).css
  return css === 'none' ? undefined : css
}

/** Stored CSS filters are re-validated before use in inline styles. */
export function safeMediaFilter(css?: string | null) {
  if (!css) return undefined
  const clean = css.trim()
  return /^[a-z0-9().,%\s-]+$/i.test(clean) && clean.length <= 160 ? clean : undefined
}

export function extractMentions(text: string): string[] {
  const out = new Set<string>()
  for (const m of text.matchAll(/(^|[^\w@])@([a-z0-9._]{3,24})/g)) {
    const handle = m[2].replace(/[._]+$/, '')
    if (handle.length >= 3) out.add(handle)
  }
  return [...out]
}

export const QUICK_EMOJIS = ['1f60d', '1f602', '1f525', '1f64c', '1f44f', '1f62e', '1f622', '2764-fe0f']
export const QUICK_EMOJI_CHARS: Record<string, string> = {
  '1f60d': '\uD83D\uDE0D',
  '1f602': '\uD83D\uDE02',
  '1f525': '\uD83D\uDD25',
  '1f64c': '\uD83D\uDE4C',
  '1f44f': '\uD83D\uDC4F',
  '1f62e': '\uD83D\uDE2E',
  '1f622': '\uD83D\uDE22',
  '2764-fe0f': '\u2764\uFE0F',
}

export type MedalId = 'ascensao' | 'viral' | 'estrela' | 'embaixador' | 'ouro' | 'pioneiro' | 'lenda'

export const MEDALS: Record<MedalId, { label: string; description: string; tone: string }> = {
  ascensao: { label: 'Ascensão', description: 'Publicou 5 ou mais conteúdos', tone: 'bg-primary text-primary-foreground' },
  viral: { label: 'Viral', description: 'Somou 1.000 visualizações', tone: 'bg-accent text-accent-foreground' },
  estrela: { label: 'Estrela', description: 'Alcançou 100 seguidores', tone: 'bg-foreground text-background' },
  embaixador: { label: 'Embaixador', description: 'Convidou 3 amigos', tone: 'bg-primary text-primary-foreground' },
  ouro: { label: 'Criador Ouro', description: 'Ganhou 100 MT ou mais', tone: 'bg-warning text-primary-foreground' },
  pioneiro: { label: 'Pioneiro', description: 'Atribuída pela equipa WorldChat', tone: 'bg-foreground text-background' },
  lenda: { label: 'Lenda', description: 'Atribuída pela equipa WorldChat', tone: 'bg-accent text-accent-foreground' },
}

/** Resolves how a post should render, including older posts saved without a type. */
export function postKind(p: Post): 'image' | 'video' | 'text' | 'balance' | 'stats' {
  if (p.type === 'stats' || p.stats) return 'stats'
  if (p.type === 'balance' || p.balance) return 'balance'
  if (!p.mediaUrl) return 'text'
  return p.type === 'video' ? 'video' : 'image'
}

export const totalViews = (p: Post) => (p.viewCount ?? 0) + (p.bonusViews ?? 0)
export const isEligible = (p: Post) => totalViews(p) >= ELIGIBLE_VIEWS
/** Every block of 50 views pays another 10 MT: 50 views = 10 MT, 100 views = 20 MT, and so on. */
export const postEarnings = (p: Post) => Math.floor(totalViews(p) / ELIGIBLE_VIEWS) * POST_REWARD_MT
export const viewsToNextReward = (views: number) => (Math.floor(views / ELIGIBLE_VIEWS) + 1) * ELIGIBLE_VIEWS - views
export const rewardProgress = (views: number) => {
  const remainder = views % ELIGIBLE_VIEWS
  return views >= ELIGIBLE_VIEWS && remainder === 0 ? 100 : Math.round((remainder / ELIGIBLE_VIEWS) * 100)
}

export function computeMedals(args: {
  user: UserProfile
  posts: Post[]
  followers: number
  invites: number
}): MedalId[] {
  const { user, posts, followers, invites } = args
  const views = posts.reduce((s, p) => s + totalViews(p), 0)
  const earned = posts.reduce((s, p) => s + postEarnings(p), 0)
  const set = new Set<MedalId>()
  if (posts.length >= 5) set.add('ascensao')
  if (views >= 1000) set.add('viral')
  if (followers >= 100) set.add('estrela')
  if (invites >= 3) set.add('embaixador')
  if (earned >= 100) set.add('ouro')
  for (const [k, v] of Object.entries(user.medals ?? {})) if (v && k in MEDALS) set.add(k as MedalId)
  return [...set]
}

export function formatCount(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.0', '')} M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace('.0', '')} mil`
  return String(n)
}

export function formatMT(n: number) {
  return `${n.toLocaleString('pt-MZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MT`
}

export function timeAgo(ts: number) {
  const s = Math.max(1, Math.floor((Date.now() - ts) / 1000))
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} h`
  const d = Math.floor(h / 24)
  if (d < 7) return `${d} d`
  return new Date(ts).toLocaleDateString('pt-PT', { day: '2-digit', month: 'short' })
}

export function formatDate(ts: number) {
  return new Date(ts).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' })
}

export const MPESA_PREFIXES = ['84', '85']
export const EMOLA_PREFIXES = ['86', '87', '88']
