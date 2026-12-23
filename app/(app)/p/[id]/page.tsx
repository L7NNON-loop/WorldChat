'use client'

import { use } from 'react'
import { PostDetail } from '@/components/eco/post-view'

export default function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  return <PostDetail postId={id} />
}
