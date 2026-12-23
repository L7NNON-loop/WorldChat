import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const pub = path.join(process.cwd(), 'public')
const brandDir = path.join(pub, 'brand')

/** Gradients, mask and shadow shared by every WorldChat mark on a 512×512 canvas. */
const defs = (ids) => `
  <defs>
    <linearGradient id="${ids}-tile" x1="64" y1="20" x2="452" y2="492" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#04352E"/>
      <stop offset=".48" stop-color="#0A5A4F"/>
      <stop offset="1" stop-color="#108577"/>
    </linearGradient>
    <radialGradient id="${ids}-aurora" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(132 88) rotate(46) scale(330 290)">
      <stop offset="0" stop-color="#7FF3DF" stop-opacity=".4"/>
      <stop offset=".58" stop-color="#5EEAD4" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${ids}-warm" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(438 436) rotate(-45) scale(196)">
      <stop offset="0" stop-color="#FB923C" stop-opacity=".34"/>
      <stop offset="1" stop-color="#FB923C" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${ids}-globe" x1="136" y1="112" x2="376" y2="404" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#FFFFFF"/>
      <stop offset=".4" stop-color="#DCFFF4"/>
      <stop offset=".78" stop-color="#8DF2D9"/>
      <stop offset="1" stop-color="#43DCC4"/>
    </linearGradient>
    <linearGradient id="${ids}-dot" x1="396" y1="78" x2="440" y2="134" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#FED7AA"/>
      <stop offset=".5" stop-color="#FB923C"/>
      <stop offset="1" stop-color="#F97316"/>
    </linearGradient>
    <linearGradient id="${ids}-rim" x1="256" y1="24" x2="256" y2="488" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity=".38"/>
      <stop offset=".42" stop-color="#FFFFFF" stop-opacity=".05"/>
      <stop offset="1" stop-color="#00110E" stop-opacity=".2"/>
    </linearGradient>
    <filter id="${ids}-shadow" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="16" stdDeviation="14" flood-color="#011512" flood-opacity=".38"/>
    </filter>
    <mask id="${ids}-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">
      <g fill="#fff">
        <circle cx="252" cy="248" r="132"/>
        <path d="M 148 324 Q 116 382 96 436 Q 162 410 228 378 Z"/>
      </g>
      <g fill="none" stroke="#000" stroke-linecap="round">
        <ellipse cx="252" cy="248" rx="62" ry="132" stroke-width="15"/>
        <path d="M 122 248 H 382" stroke-width="15"/>
        <path d="M 133 194 Q 252 156 371 194" stroke-width="13"/>
        <path d="M 133 302 Q 252 340 371 302" stroke-width="13"/>
      </g>
    </mask>
  </defs>
`

/** Speech-bubble planet with cut-out meridians and an orange activity spark. */
const mark = (ids) => `
  <g transform="translate(-14 -12)">
    <g filter="url(#${ids}-shadow)">
      <rect x="60" y="64" width="384" height="384" fill="url(#${ids}-globe)" mask="url(#${ids}-cut)"/>
    </g>
    <path d="M 160 300 A 132 132 0 0 1 252 116" fill="none" stroke="#FFFFFF" stroke-opacity=".55" stroke-width="10" stroke-linecap="round"/>
    <g filter="url(#${ids}-shadow)">
      <circle cx="418" cy="102" r="35" fill="#063B33"/>
      <circle cx="418" cy="102" r="28" fill="url(#${ids}-dot)"/>
      <ellipse cx="410" cy="93" rx="9" ry="6" fill="#fff" opacity=".55" transform="rotate(-34 410 93)"/>
    </g>
  </g>
`

const roundedSvg = (ids) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="WorldChat">
${defs(ids)}
  <defs>
    <clipPath id="${ids}-clip"><rect x="24" y="24" width="464" height="464" rx="124"/></clipPath>
  </defs>
  <g clip-path="url(#${ids}-clip)">
    <rect x="24" y="24" width="464" height="464" fill="url(#${ids}-tile)"/>
    <rect x="24" y="24" width="464" height="464" fill="url(#${ids}-aurora)"/>
    <rect x="24" y="24" width="464" height="464" fill="url(#${ids}-warm)"/>
    <g transform="translate(256 260) scale(.94) translate(-256 -258)">
      ${mark(ids)}
    </g>
  </g>
  <rect x="26" y="26" width="460" height="460" rx="122" fill="none" stroke="url(#${ids}-rim)" stroke-width="4"/>
</svg>
`

const maskableSvg = (ids, scale = 0.82) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="WorldChat">
${defs(ids)}
  <rect width="512" height="512" fill="url(#${ids}-tile)"/>
  <rect width="512" height="512" fill="url(#${ids}-aurora)"/>
  <rect width="512" height="512" fill="url(#${ids}-warm)"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    ${mark(ids)}
  </g>
</svg>
`

async function render(svg, size) {
  return sharp(Buffer.from(svg), { density: 384 })
    .resize(size, size, { kernel: sharp.kernel.lanczos3 })
    .png({ compressionLevel: 9, palette: false })
    .toBuffer()
}

async function main() {
  await mkdir(brandDir, { recursive: true })

  const icon = roundedSvg('w')
  const maskable = maskableSvg('k', 0.82)
  const apple = maskableSvg('a', 0.86)

  await writeFile(path.join(pub, 'logo.svg'), icon)
  await writeFile(path.join(brandDir, 'worldchat-mark.svg'), icon)
  await writeFile(path.join(brandDir, 'worldchat-maskable.svg'), maskable)
  await Promise.all(
    ['ecochat-mark.svg', 'ecochat-maskable.svg'].map((file) => rm(path.join(brandDir, file), { force: true })),
  )

  const png = async (svg, size, file) => {
    await writeFile(path.join(pub, file), await render(svg, size))
  }

  await png(icon, 512, 'icon-512.png')
  await png(icon, 192, 'icon-192.png')
  await png(icon, 32, 'icon-light-32x32.png')
  await png(icon, 32, 'icon-dark-32x32.png')
  await png(maskable, 512, 'icon-maskable-512.png')
  await png(maskable, 192, 'icon-maskable-192.png')
  await png(apple, 180, 'apple-icon.png')

  const logo512 = await render(icon, 512)
  await writeFile(
    path.join(pub, 'logo.webp'),
    await sharp(logo512).resize(256, 256).webp({ quality: 96, nearLossless: true, effort: 6 }).toBuffer(),
  )

  console.log('WorldChat brand assets generated.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
