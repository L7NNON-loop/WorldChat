export type AccountType = 'personal' | 'professional'

export type VerificationPlan = {
  startedAt: number
  expiresAt: number
  priceMt: number
}

export type UserProfile = {
  uid: string
  name: string
  username: string
  email: string
  avatar?: string
  cover?: string
  avatarUpdatedAt?: number
  coverUpdatedAt?: number
  bio?: string
  links?: string[]
  country?: string
  city?: string
  category?: string
  verified?: boolean
  verifiedUntil?: number
  verifiedPlan?: VerificationPlan
  accountType?: AccountType
  bonusFollowers?: number
  medals?: Record<string, boolean>
  invitedBy?: string
  private?: boolean
  onboarded?: boolean
  onboardingStep?: number
  suspended?: boolean
  suspendedReason?: string
  suspendedAt?: number
  createdAt: number
  online?: boolean
  lastSeen?: number
}

export type IdentityCheckStatus = 'pending' | 'approved' | 'rejected'

export type IdentityCheckOutcome = 'activated' | 'unbanned' | 'rejected'

/** Document + portrait identity review submitted by an account owner. */
export type IdentityCheck = {
  id: string
  uid: string
  documentUrl: string
  portraitUrl: string
  status: IdentityCheckStatus
  createdAt: number
  reviewDueAt: number
  decidedAt?: number
  outcome?: IdentityCheckOutcome
  message?: string
  reviewedBy?: string
}

export type ProfilePhotoKind = 'avatar' | 'cover'

export type ProfilePhoto = {
  id: string
  url: string
  kind: ProfilePhotoKind
  createdAt: number
}

export type PostType = 'image' | 'video' | 'text' | 'balance' | 'stats'

export type PostBalance = {
  amount: number
  method?: string
  publishedAt: number
}

export type StatKey = 'views' | 'likes' | 'comments' | 'followers' | 'posts'

/** Snapshot of the creator statistics chosen to be shown on a stats card post. */
export type PostStats = Partial<Record<StatKey, number>>

export type TextFontStyle = 'display' | 'sans' | 'strong'
export type TextAlign = 'left' | 'center'
export type TextSize = 'sm' | 'md' | 'lg'

export type PostTextStyle = {
  bg: string
  font: TextFontStyle
  align: TextAlign
  size?: TextSize
}

export type ActiveAd = {
  sponsor: string
  location?: string
  advertiserUid: string
  budgetUsd: number
  amountMt: number
  startedAt: number
  expiresAt: number
}

export type Post = {
  id: string
  uid: string
  type: PostType
  mediaUrl?: string
  caption?: string
  category?: string
  location?: string
  music?: StoryMusic | null
  textStyle?: PostTextStyle
  mediaFilter?: string
  /** Snapshot of the author's wallet balance shared as a balance card post. */
  balance?: PostBalance
  /** Snapshot of the author's creator statistics shared as a stats card post. */
  stats?: PostStats
  /** Set by the push API once followers were alerted about this publication. */
  pushSentAt?: number
  ad?: ActiveAd | null
  createdAt: number
  viewCount?: number
  likeCount?: number
  commentCount?: number
  bonusViews?: number
}

export type Comment = {
  id: string
  uid: string
  text: string
  gif?: string
  createdAt: number
  replyTo?: string
  replyToUid?: string
}

export type NotificationType =
  | 'message'
  | 'mention'
  | 'comment'
  | 'comment_reply'
  | 'comment_like'
  | 'follow'
  | 'system'

export type AppNotification = {
  id: string
  type: NotificationType
  actorUid: string
  chatId?: string
  chatName?: string
  postId?: string
  commentId?: string
  text?: string
  createdAt: number
  read?: boolean
  /** Set by the push API once a device alert was dispatched for this entry. */
  pushedAt?: number
}

export type StoryMusic = {
  title: string
  artist: string
  preview: string
  artwork: string
}

export type Story = {
  id: string
  uid: string
  type: 'image' | 'video' | 'music'
  mediaUrl: string
  caption?: string
  music?: StoryMusic | null
  mediaFilter?: string
  createdAt: number
  expiresAt: number
}

export type Chat = {
  id: string
  type: 'dm' | 'group'
  name?: string
  photo?: string
  description?: string
  admins?: Record<string, boolean>
  members: Record<string, boolean>
  createdBy: string
  createdAt?: number
  lastMessage?: string
  lastMessageKind?: MessageKind
  lastSender?: string
  updatedAt: number
}

export type MessageKind = 'text' | 'image' | 'audio' | 'document' | 'poll' | 'system'

export type PollOption = { id: string; text: string }

export type MessagePoll = {
  question: string
  options: PollOption[]
}

export type MessageReply = {
  id: string
  uid: string
  text: string
  kind?: MessageKind
}

export type Message = {
  id: string
  uid: string
  text: string
  kind?: MessageKind
  mediaUrl?: string
  fileName?: string
  fileSize?: number
  mimeType?: string
  durationMs?: number
  poll?: MessagePoll
  replyTo?: MessageReply
  /** Set on kind: 'system' messages shown as centered group activity notices. */
  systemEvent?: 'join' | 'leave'
  /** Emoji key from REACTIONS, indexed by the reacting member's uid. */
  reactions?: Record<string, string>
  createdAt: number
}

export type MessageInput = {
  text?: string
  kind?: MessageKind
  mediaUrl?: string
  fileName?: string
  fileSize?: number
  mimeType?: string
  durationMs?: number
  poll?: MessagePoll
  replyTo?: MessageReply
}

export type WithdrawalStatus = 'pending' | 'paid' | 'rejected'

export type Withdrawal = {
  id: string
  uid: string
  method: 'mpesa' | 'emola'
  name: string
  phone: string
  amount: number
  status: WithdrawalStatus
  createdAt: number
  note?: string
}

export type TicketReply = {
  from: 'user' | 'admin'
  text: string
  createdAt: number
}

export type Ticket = {
  id: string
  uid: string
  subject: string
  category: string
  message: string
  status: 'open' | 'answered' | 'closed'
  createdAt: number
  replies?: Record<string, TicketReply>
}

export type PaymentMethod = 'wallet' | 'mpesa' | 'emola'
export type OrderStatus = 'pending' | 'active' | 'rejected'

export type VerificationOrder = {
  id: string
  uid: string
  method: PaymentMethod
  amountMt: number
  name?: string
  phone?: string
  paymentProof?: string
  rejectionReason?: string
  status: OrderStatus
  createdAt: number
  startedAt?: number
  expiresAt?: number
  processedAt?: number
}

export type AdOrder = {
  id: string
  uid: string
  postId: string
  sponsor: string
  location?: string
  budgetUsd: number
  amountMt: number
  days: number
  method: PaymentMethod
  name?: string
  phone?: string
  paymentProof?: string
  rejectionReason?: string
  status: OrderStatus
  createdAt: number
  startedAt?: number
  expiresAt?: number
  processedAt?: number
}

export type Spend = {
  id: string
  uid: string
  amount: number
  label: string
  createdAt: number
}

export type Commission = {
  uid: string
  amount: number
  createdAt: number
  label?: string
}

export type Announcement = {
  text: string
  updatedAt: number
}

export type ReportTarget = 'user' | 'message' | 'post'

export type Report = {
  id: string
  reporterUid: string
  targetType: ReportTarget
  targetId: string
  targetUid?: string
  reason: string
  note?: string
  status: 'open' | 'resolved'
  createdAt: number
}

export type CreatorRequest = {
  uid: string
  status: 'pending' | 'approved' | 'rejected'
  createdAt: number
  followers: number
  posts: number
  views: number
}

export type FriendRequest = {
  from: string
  createdAt: number
}
