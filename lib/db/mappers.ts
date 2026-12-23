import type {
  AdOrder,
  AppNotification,
  Chat,
  Comment,
  Commission,
  CreatorRequest,
  IdentityCheck,
  Message,
  Post,
  ProfilePhoto,
  Report,
  Spend,
  Story,
  Ticket,
  UserProfile,
  VerificationOrder,
  Withdrawal,
} from '@/lib/types'
import { decodeStatsToken } from '@/lib/stats-share'

/** Shape returned by PostgREST rows. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>

const num = (value: unknown): number | undefined => (value === null || value === undefined ? undefined : Number(value))

export function profileFromRow(r: Row): UserProfile {
  return {
    uid: r.id,
    name: r.name ?? '',
    username: r.username ?? '',
    email: r.email ?? '',
    ...(r.avatar ? { avatar: r.avatar } : {}),
    ...(r.cover ? { cover: r.cover } : {}),
    ...(num(r.avatar_updated_at) !== undefined ? { avatarUpdatedAt: num(r.avatar_updated_at) } : {}),
    ...(num(r.cover_updated_at) !== undefined ? { coverUpdatedAt: num(r.cover_updated_at) } : {}),
    bio: r.bio ?? '',
    ...(Array.isArray(r.links) ? { links: r.links } : {}),
    ...(r.country ? { country: r.country } : {}),
    ...(r.city ? { city: r.city } : {}),
    ...(r.category ? { category: r.category } : {}),
    ...(r.account_type ? { accountType: r.account_type } : {}),
    verified: Boolean(r.verified),
    ...(num(r.verified_until) !== undefined ? { verifiedUntil: num(r.verified_until) } : {}),
    ...(r.verified_plan ? { verifiedPlan: r.verified_plan } : {}),
    bonusFollowers: Number(r.bonus_followers ?? 0),
    ...(r.medals ? { medals: r.medals } : {}),
    ...(r.invited_by ? { invitedBy: r.invited_by } : {}),
    ...(r.private ? { private: true } : {}),
    onboarded: Boolean(r.onboarded),
    onboardingStep: Number(r.onboarding_step ?? 0),
    ...(r.suspended ? { suspended: true, suspendedReason: r.suspended_reason ?? undefined, suspendedAt: num(r.suspended_at) } : {}),
    createdAt: Number(r.created_at ?? 0),
    online: Boolean(r.online),
    ...(num(r.last_seen) !== undefined ? { lastSeen: num(r.last_seen) } : {}),
  }
}

export function postFromRow(r: Row): Post {
  return {
    id: r.id,
    uid: r.uid,
    type: r.type ?? 'image',
    ...(r.media_url ? { mediaUrl: r.media_url } : {}),
    caption: r.caption ?? '',
    category: r.category ?? '',
    ...(r.location ? { location: r.location } : {}),
    music: r.music ?? null,
    ...(r.text_style ? { textStyle: r.text_style } : {}),
    ...(r.media_filter ? { mediaFilter: r.media_filter } : {}),
    ...(r.balance ? { balance: r.balance } : {}),
    ...(r.stats ? { stats: r.stats } : {}),
    ...(num(r.push_sent_at) !== undefined ? { pushSentAt: num(r.push_sent_at) } : {}),
    ad: r.ad ?? null,
    createdAt: Number(r.created_at ?? 0),
    viewCount: Number(r.view_count ?? 0),
    likeCount: Number(r.like_count ?? 0),
    commentCount: Number(r.comment_count ?? 0),
    ...(num(r.bonus_views) !== undefined ? { bonusViews: num(r.bonus_views) } : {}),
  }
}

export function commentFromRow(r: Row): Comment {
  return {
    id: r.id,
    uid: r.uid,
    text: r.text ?? '',
    ...(r.gif ? { gif: r.gif } : {}),
    createdAt: Number(r.created_at ?? 0),
    ...(r.reply_to ? { replyTo: r.reply_to } : {}),
    ...(r.reply_to_uid ? { replyToUid: r.reply_to_uid } : {}),
  }
}

export function storyFromRow(r: Row): Story {
  return {
    id: r.id,
    uid: r.uid,
    type: r.type ?? 'image',
    mediaUrl: r.media_url ?? '',
    ...(r.caption ? { caption: r.caption } : {}),
    music: r.music ?? null,
    ...(r.media_filter ? { mediaFilter: r.media_filter } : {}),
    createdAt: Number(r.created_at ?? 0),
    expiresAt: Number(r.expires_at ?? 0),
  }
}

export function chatFromRow(r: Row, members: Row[] = []): Chat {
  const memberMap: Record<string, boolean> = {}
  const adminMap: Record<string, boolean> = {}
  for (const m of members) {
    memberMap[m.user_id] = true
    if (m.is_admin) adminMap[m.user_id] = true
  }
  return {
    id: r.id,
    type: r.type ?? 'dm',
    ...(r.name ? { name: r.name } : {}),
    ...(r.photo ? { photo: r.photo } : {}),
    ...(r.description ? { description: r.description } : {}),
    ...(Object.keys(adminMap).length ? { admins: adminMap } : {}),
    members: memberMap,
    createdBy: r.created_by,
    ...(num(r.created_at) !== undefined ? { createdAt: num(r.created_at) } : {}),
    lastMessage: decodeStatsToken(r.last_message)
      ? 'Estatísticas partilhadas'
      : (r.last_message ?? ''),
    ...(r.last_message_kind ? { lastMessageKind: r.last_message_kind } : {}),
    ...(r.last_sender ? { lastSender: r.last_sender } : {}),
    updatedAt: Number(r.updated_at ?? 0),
  }
}

export function messageFromRow(r: Row): Message {
  return {
    id: r.id,
    uid: r.uid,
    text: r.text ?? '',
    ...(r.kind && r.kind !== 'text' ? { kind: r.kind } : {}),
    ...(r.media_url ? { mediaUrl: r.media_url } : {}),
    ...(r.file_name ? { fileName: r.file_name } : {}),
    ...(num(r.file_size) !== undefined ? { fileSize: num(r.file_size) } : {}),
    ...(r.mime_type ? { mimeType: r.mime_type } : {}),
    ...(num(r.duration_ms) !== undefined ? { durationMs: num(r.duration_ms) } : {}),
    ...(r.poll ? { poll: r.poll } : {}),
    ...(r.reply_to ? { replyTo: r.reply_to } : {}),
    ...(r.system_event ? { systemEvent: r.system_event } : {}),
    ...(r.reactions && Object.keys(r.reactions).length ? { reactions: r.reactions } : {}),
    createdAt: Number(r.created_at ?? 0),
  }
}

export function notificationFromRow(r: Row): AppNotification {
  return {
    id: r.id,
    type: r.type,
    actorUid: r.actor_uid ?? '',
    ...(r.chat_id ? { chatId: r.chat_id } : {}),
    ...(r.chat_name ? { chatName: r.chat_name } : {}),
    ...(r.post_id ? { postId: r.post_id } : {}),
    ...(r.comment_id ? { commentId: r.comment_id } : {}),
    ...(r.text ? { text: r.text } : {}),
    createdAt: Number(r.created_at ?? 0),
    ...(r.read ? { read: true } : {}),
    ...(num(r.pushed_at) !== undefined ? { pushedAt: num(r.pushed_at) } : {}),
  }
}

export function withdrawalFromRow(r: Row): Withdrawal {
  return {
    id: r.id,
    uid: r.uid,
    method: r.method,
    name: r.name,
    phone: r.phone,
    amount: Number(r.amount ?? 0),
    status: r.status ?? 'pending',
    createdAt: Number(r.created_at ?? 0),
    ...(r.note !== null && r.note !== undefined ? { note: r.note } : {}),
  }
}

export function verificationOrderFromRow(r: Row): VerificationOrder {
  return {
    id: r.id,
    uid: r.uid,
    method: r.method,
    amountMt: Number(r.amount_mt ?? 0),
    ...(r.name ? { name: r.name } : {}),
    ...(r.phone ? { phone: r.phone } : {}),
    ...(r.payment_proof ? { paymentProof: r.payment_proof } : {}),
    ...(r.rejection_reason ? { rejectionReason: r.rejection_reason } : {}),
    status: r.status ?? 'pending',
    createdAt: Number(r.created_at ?? 0),
    ...(num(r.started_at) !== undefined ? { startedAt: num(r.started_at) } : {}),
    ...(num(r.expires_at) !== undefined ? { expiresAt: num(r.expires_at) } : {}),
    ...(num(r.processed_at) !== undefined ? { processedAt: num(r.processed_at) } : {}),
  }
}

export function adOrderFromRow(r: Row): AdOrder {
  return {
    id: r.id,
    uid: r.uid,
    postId: r.post_id ?? '',
    sponsor: r.sponsor ?? '',
    ...(r.location ? { location: r.location } : {}),
    budgetUsd: Number(r.budget_usd ?? 0),
    amountMt: Number(r.amount_mt ?? 0),
    days: Number(r.days ?? 1),
    method: r.method ?? 'wallet',
    ...(r.name ? { name: r.name } : {}),
    ...(r.phone ? { phone: r.phone } : {}),
    ...(r.payment_proof ? { paymentProof: r.payment_proof } : {}),
    ...(r.rejection_reason ? { rejectionReason: r.rejection_reason } : {}),
    status: r.status ?? 'pending',
    createdAt: Number(r.created_at ?? 0),
    ...(num(r.started_at) !== undefined ? { startedAt: num(r.started_at) } : {}),
    ...(num(r.expires_at) !== undefined ? { expiresAt: num(r.expires_at) } : {}),
    ...(num(r.processed_at) !== undefined ? { processedAt: num(r.processed_at) } : {}),
  }
}

export function commissionFromRow(r: Row): Commission {
  return {
    uid: r.uid,
    amount: Number(r.amount ?? 0),
    createdAt: Number(r.created_at ?? 0),
    ...(r.label ? { label: r.label } : {}),
  }
}

export function spendFromRow(r: Row): Spend {
  return { id: r.id, uid: r.uid, amount: Number(r.amount ?? 0), label: r.label ?? '', createdAt: Number(r.created_at ?? 0) }
}

export function identityCheckFromRow(r: Row, urls?: { documentUrl: string; portraitUrl: string }): IdentityCheck {
  return {
    id: r.user_id,
    uid: r.user_id,
    documentUrl: urls?.documentUrl ?? r.document_url,
    portraitUrl: urls?.portraitUrl ?? r.portrait_url,
    status: r.status ?? 'pending',
    createdAt: Number(r.created_at ?? 0),
    reviewDueAt: Number(r.review_due_at ?? 0),
    ...(num(r.decided_at) !== undefined ? { decidedAt: num(r.decided_at) } : {}),
    ...(r.outcome ? { outcome: r.outcome } : {}),
    ...(r.message ? { message: r.message } : {}),
    ...(r.reviewed_by ? { reviewedBy: r.reviewed_by } : {}),
  }
}

export function ticketFromRow(r: Row, replies: Row[] = []): Ticket {
  const map: Ticket['replies'] = {}
  for (const reply of replies) map[reply.id] = { from: reply.from_role, text: reply.text, createdAt: Number(reply.created_at ?? 0) }
  return {
    id: r.id,
    uid: r.uid,
    subject: r.subject ?? '',
    category: r.category ?? '',
    message: r.message ?? '',
    status: r.status ?? 'open',
    createdAt: Number(r.created_at ?? 0),
    ...(Object.keys(map).length ? { replies: map } : {}),
  }
}

export function reportFromRow(r: Row): Report {
  return {
    id: r.id,
    reporterUid: r.reporter_uid,
    targetType: r.target_type,
    targetId: r.target_id,
    ...(r.target_uid ? { targetUid: r.target_uid } : {}),
    reason: r.reason,
    ...(r.note ? { note: r.note } : {}),
    status: r.status ?? 'open',
    createdAt: Number(r.created_at ?? 0),
  }
}

export function creatorRequestFromRow(r: Row): CreatorRequest {
  return {
    uid: r.user_id,
    status: r.status ?? 'pending',
    createdAt: Number(r.created_at ?? 0),
    followers: Number(r.followers ?? 0),
    posts: Number(r.posts ?? 0),
    views: Number(r.views ?? 0),
  }
}

export function profilePhotoFromRow(r: Row): Omit<ProfilePhoto, 'id'> {
  return { url: r.url, kind: r.kind ?? 'avatar', createdAt: Number(r.created_at ?? 0) }
}
