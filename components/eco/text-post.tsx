import { textBackgroundOf } from '@/lib/constants'
import type { Post, PostTextStyle } from '@/lib/types'
import { cn } from '@/lib/utils'

export function textFontClass(font?: PostTextStyle['font']) {
  if (font === 'sans') return 'font-sans font-semibold'
  if (font === 'strong') return 'font-display font-extrabold uppercase tracking-tight'
  return 'font-display font-semibold'
}

export function textAlignClass(align?: PostTextStyle['align']) {
  return align === 'left' ? 'text-left' : 'text-center text-balance'
}

/** Readable type scale for text posts; the feed stays at a normal body size, the detail view scales up. */
export function textSizeClass(size?: PostTextStyle['size'], scale: 'card' | 'detail' = 'card') {
  const key = size ?? 'md'
  if (scale === 'detail') {
    if (key === 'sm') return 'text-[19px] leading-snug md:text-[21px]'
    if (key === 'lg') return 'text-[25px] leading-snug md:text-[28px]'
    return 'text-[21px] leading-snug md:text-[24px]'
  }
  if (key === 'sm') return 'text-[16px] leading-relaxed'
  if (key === 'lg') return 'text-[19px] leading-relaxed'
  return 'text-[17px] leading-relaxed'
}

/** Renders a text post using its saved background, type style and alignment. */
export function TextPostSurface({
  post,
  className,
  textClassName,
  quoteClassName,
  showQuote = true,
}: {
  post: Post
  className?: string
  textClassName?: string
  quoteClassName?: string
  showQuote?: boolean
}) {
  const bg = textBackgroundOf(post)
  const align = post.textStyle?.align === 'left' ? 'left' : 'center'
  return (
    <div
      className={cn('relative flex items-center justify-center overflow-hidden', className)}
      style={{ backgroundImage: bg.background, color: bg.color }}
    >
      {showQuote && (
        <span
          aria-hidden
          className={cn('pointer-events-none absolute font-display leading-none', quoteClassName ?? 'left-4 top-2 text-[26px]')}
          style={{ color: bg.quote }}
        >
          &ldquo;
        </span>
      )}
      <p
        className={cn(
          'relative z-10 w-full whitespace-pre-line break-words',
          textFontClass(post.textStyle?.font),
          textAlignClass(align),
          textClassName,
        )}
      >
        {post.caption}
      </p>
    </div>
  )
}
