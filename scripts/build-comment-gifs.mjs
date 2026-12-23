/**
 * Generates the bundled reaction GIFs used by the comment GIF library.
 * Run with: node scripts/build-comment-gifs.mjs
 *
 * Each GIF is assembled from SVG/PNG frames rendered with sharp and encoded
 * with ffmpeg, so the library ships with the app and needs no third-party API.
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const OUT_DIR = path.join(process.cwd(), 'public', 'gifs')
const WORK_DIR = '/tmp/ecochat-gifs'
const EMOJI_CACHE = '/tmp/ecochat-emoji-cache'
const SIZE = 128
const FRAMES = 18
const FPS = 12
const EMOJI_SRC = (code) =>
  `https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64/${code}.png`

const GIFS = [
  { slug: 'rir', code: '1f602', from: '#0f766e', to: '#2dd4bf', anim: 'bounce', fx: 'sparkle' },
  { slug: 'amor', code: '1f60d', from: '#be123c', to: '#fb7185', anim: 'pulse', fx: 'hearts' },
  { slug: 'fogo', code: '1f525', from: '#c2410c', to: '#fb923c', anim: 'flicker', fx: 'sparkle' },
  { slug: 'aplausos', code: '1f44f', from: '#b45309', to: '#fbbf24', anim: 'clap', fx: 'rays' },
  { slug: 'festa', code: '1f973', from: '#0b3f3b', to: '#14b8a6', anim: 'bounce', fx: 'confetti' },
  { slug: 'choque', code: '1f62e', from: '#155e75', to: '#22d3ee', anim: 'pop', fx: 'rays' },
  { slug: 'triste', code: '1f622', from: '#1e3a5f', to: '#38bdf8', anim: 'sway', fx: 'drops' },
  { slug: 'forca', code: '1f4aa', from: '#9a3412', to: '#f97316', anim: 'pop', fx: 'sparkle' },
  { slug: 'coracao', code: '2764-fe0f', from: '#9f1239', to: '#fb7185', anim: 'heartbeat', fx: 'hearts' },
  { slug: 'ideia', code: '1f4a1', from: '#115e59', to: '#facc15', anim: 'glow', fx: 'rays' },
  { slug: 'ok', code: '1f44c', from: '#0d9488', to: '#5eead4', anim: 'wobble', fx: 'sparkle' },
  { slug: 'danca', code: '1f483', from: '#c2410c', to: '#f97316', anim: 'swing', fx: 'confetti' },
  { slug: 'abraco', code: '1f917', from: '#7c2d12', to: '#fdba74', anim: 'sway', fx: 'hearts' },
  { slug: 'gargalhada', code: '1f605', from: '#0f766e', to: '#a7f3d0', anim: 'shake', fx: 'sparkle' },
]

const rand = (seed) => {
  const x = Math.sin(seed * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

function decor(fx, t, seed) {
  const parts = []
  if (fx === 'sparkle') {
    for (let i = 0; i < 6; i++) {
      const a = rand(seed + i) * Math.PI * 2 + t * Math.PI * 2
      const r = 34 + rand(seed + i + 9) * 18
      const x = SIZE / 2 + Math.cos(a) * r
      const y = SIZE / 2 + Math.sin(a) * r
      const s = 2 + Math.abs(Math.sin(t * Math.PI * 2 + i)) * 3.5
      parts.push(
        `<path d="M${x} ${y - s} L${x + s * 0.35} ${y} L${x} ${y + s} L${x - s * 0.35} ${y} Z" fill="#ffffff" opacity="${0.35 + 0.35 * Math.abs(Math.sin(t * Math.PI * 2 + i))}"/>`,
      )
    }
  } else if (fx === 'hearts') {
    for (let i = 0; i < 4; i++) {
      const phase = (t + i / 4) % 1
      const x = 18 + rand(seed + i) * 92
      const y = SIZE - 8 - phase * 96
      const s = 5 + rand(seed + i + 5) * 4
      const o = 0.9 * (1 - phase)
      parts.push(
        `<path transform="translate(${x} ${y}) scale(${s / 10})" d="M0 6 C-2 1 -10 0 -10 -5 C-10 -10 -5 -12 0 -8 C5 -12 10 -10 10 -5 C10 0 2 1 0 6 Z" fill="#ffffff" opacity="${o.toFixed(2)}"/>`,
      )
    }
  } else if (fx === 'confetti') {
    const colors = ['#fde047', '#fb7185', '#5eead4', '#ffffff', '#fdba74']
    for (let i = 0; i < 14; i++) {
      const phase = (t + rand(seed + i)) % 1
      const x = 8 + rand(seed + i + 3) * (SIZE - 16) + Math.sin((t + i) * Math.PI * 2) * 4
      const y = 4 + phase * (SIZE - 8)
      const rot = phase * 360 + i * 40
      const color = colors[i % colors.length]
      const o = Math.min(1, 3 * (1 - phase))
      parts.push(
        `<rect x="${x}" y="${y}" width="5" height="3" rx="1" fill="${color}" opacity="${o.toFixed(2)}" transform="rotate(${rot} ${x} ${y})"/>`,
      )
    }
  } else if (fx === 'rays') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + t * 0.25
      const pulse = 0.45 + 0.35 * Math.abs(Math.sin(t * Math.PI * 2 + i))
      const x1 = SIZE / 2 + Math.cos(a) * 38
      const y1 = SIZE / 2 + Math.sin(a) * 38
      const x2 = SIZE / 2 + Math.cos(a) * 62
      const y2 = SIZE / 2 + Math.sin(a) * 62
      parts.push(
        `<line x1="${x1}`.concat(`" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="${pulse.toFixed(2)}"/>`),
      )
    }
  } else if (fx === 'drops') {
    for (let i = 0; i < 5; i++) {
      const phase = (t * 1.4 + i / 5) % 1
      const x = 26 + i * 19 + Math.sin(i * 2.1) * 4
      const y = 26 + phase * 82
      const s = 4 + (i % 2) * 1.5
      parts.push(
        `<path d="M${x} ${y} C${x - s} ${y + s} ${x - s} ${y + s * 1.8} ${x} ${y + s * 1.9} C${x + s} ${y + s * 1.8} ${x + s} ${y + s} ${x} ${y} Z" fill="#ffffff" opacity="${(0.7 * (1 - phase)).toFixed(2)}"/>`,
      )
    }
  }
  return parts.join('')
}

function backgroundSvg({ from, to, fx, t, seed }) {
  const angle = 35 + Math.sin(t * Math.PI * 2) * 6
  const halo = 0.16 + 0.06 * Math.sin(t * Math.PI * 4)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <defs>
    <linearGradient id="bg" gradientTransform="rotate(${angle} 0.5 0.5)">
      <stop offset="0" stop-color="${from}"/>
      <stop offset="1" stop-color="${to}"/>
    </linearGradient>
  </defs>
  <rect width="${SIZE}" height="${SIZE}" fill="url(#bg)"/>
  <circle cx="${SIZE / 2}" cy="${SIZE / 2}" r="48" fill="#ffffff" opacity="${halo}"/>
  <rect width="${SIZE}" height="${SIZE}" fill="url(#bg)" opacity="0" />
  ${decor(fx, t, seed)}
</svg>`
}

function emojiTransform(anim, t, index) {
  const tau = Math.PI * 2
  const p = t * tau
  switch (anim) {
    case 'bounce':
      return {
        x: Math.sin(p) * 5,
        y: -Math.abs(Math.sin(p)) * 14,
        rot: Math.sin(p) * 9,
        scale: 1 + Math.abs(Math.sin(p)) * 0.08,
      }
    case 'pulse':
      return { x: 0, y: Math.sin(p) * 3, rot: Math.sin(p) * 4, scale: 0.96 + 0.14 * Math.pow(Math.sin(p / 2), 2) }
    case 'flicker':
      return { x: Math.sin(p * 2) * 3, y: -Math.abs(Math.sin(p)) * 10, rot: Math.sin(p * 2) * 3, scale: 1 + Math.sin(p * 3) * 0.07 }
    case 'clap':
      return { x: 0, y: -Math.abs(Math.sin(p)) * 9, rot: Math.sin(p * 2) * 10, scale: 1 + Math.abs(Math.sin(p)) * 0.1 }
    case 'pop':
      return { x: Math.sin(p * 3) * 2.5, y: 0, rot: Math.sin(p * 3) * 5, scale: 0.84 + 0.24 * (0.5 - 0.5 * Math.cos(p)) }
    case 'sway':
      return { x: Math.sin(p) * 6, y: Math.sin(p * 2) * 3, rot: Math.sin(p) * 12, scale: 1.02 }
    case 'heartbeat':
      return { x: 0, y: 0, rot: Math.sin(p) * 2, scale: 0.94 + 0.16 * Math.pow(Math.abs(Math.sin(p)), 3) }
    case 'glow':
      return { x: 0, y: Math.sin(p) * 4, rot: Math.sin(p) * 4, scale: 1 + 0.08 * Math.sin(p) }
    case 'wobble':
      return { x: 0, y: Math.sin(p) * 4, rot: Math.sin(p * 2) * 16, scale: 1 + 0.04 * Math.sin(p) }
    case 'swing':
      return { x: Math.sin(p) * 12, y: -Math.abs(Math.sin(p)) * 6, rot: Math.sin(p) * 16, scale: 1.02 }
    case 'shake':
      return { x: Math.sin(p * 4) * 6, y: Math.sin(p * 2) * 5, rot: Math.sin(p * 4) * 8, scale: 1 + 0.05 * Math.sin(p * 2) }
    default:
      return { x: 0, y: 0, rot: 0, scale: 1 }
  }
}

async function fetchEmoji(code) {
  if (!existsSync(EMOJI_CACHE)) await mkdir(EMOJI_CACHE, { recursive: true })
  const file = path.join(EMOJI_CACHE, `${code}.png`)
  if (!existsSync(file)) {
    const res = await fetch(EMOJI_SRC(code))
    if (!res.ok) throw new Error(`Emoji ${code} falhou: ${res.status}`)
    await writeFile(file, Buffer.from(await res.arrayBuffer()))
  }
  return file
}

function encodeGif(framePattern, outFile) {
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-framerate',
      String(FPS),
      '-i',
      framePattern,
      '-vf',
      'split[s0][s1];[s0]palettegen=max_colors=96:stats_mode=full[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4',
      '-loop',
      '0',
      outFile,
    ],
    { stdio: 'inherit' },
  )
}

async function buildGif(spec, index) {
  const emojiFile = await fetchEmoji(spec.code)
  const dir = path.join(WORK_DIR, spec.slug)
  await rm(dir, { recursive: true, force: true })
  await mkdir(dir, { recursive: true })
  const baseSize = 72

  for (let i = 0; i < FRAMES; i++) {
    const t = i / FRAMES
    const svg = backgroundSvg({ ...spec, t, seed: index * 7 + 1 })
    const bg = await sharp(Buffer.from(svg)).png().toBuffer()
    const tf = emojiTransform(spec.anim, t, i)
    const emoji = await sharp(emojiFile)
      .resize({ width: baseSize, height: baseSize, fit: 'contain' })
      .rotate(tf.rot, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer()
    const meta = await sharp(emoji).metadata()
    const w = meta.width ?? baseSize
    const h = meta.height ?? baseSize
    const scaledW = Math.round(w * tf.scale)
    const scaledH = Math.round(h * tf.scale)
    const emojiScaled = await sharp(emoji).resize(scaledW, scaledH).png().toBuffer()
    const left = Math.round(SIZE / 2 - scaledW / 2 + tf.x)
    const top = Math.round(SIZE / 2 - scaledH / 2 + tf.y)
    const frame = await sharp(bg).composite([{ input: emojiScaled, left, top }]).png().toBuffer()
    await writeFile(path.join(dir, `frame_${String(i).padStart(3, '0')}.png`), frame)
  }

  await mkdir(OUT_DIR, { recursive: true })
  encodeGif(path.join(dir, 'frame_%03d.png'), path.join(OUT_DIR, `${spec.slug}.gif`))
  console.log(`gif pronto: ${spec.slug}.gif`)
}

for (let i = 0; i < GIFS.length; i++) await buildGif(GIFS[i], i)
console.log(`Concluído: ${GIFS.length} GIFs em ${OUT_DIR}`)
