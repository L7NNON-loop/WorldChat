export type QueryConstraint = { type: 'limitToLast'; count: number }

/** Keeps the call sites readable while the data layer maps it to a Supabase query limit. */
export const limitToLast = (count: number): QueryConstraint => ({ type: 'limitToLast', count })
