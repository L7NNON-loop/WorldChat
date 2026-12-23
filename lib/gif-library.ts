export type LibraryGif = {
  id: string
  src: string
  label: string
  tags: string[]
}

/** Bundled animated reactions served from /public/gifs (built by scripts/build-comment-gifs.mjs). */
export const COMMENT_GIFS: LibraryGif[] = [
  { id: 'rir', src: '/gifs/rir.gif', label: 'A rir', tags: ['rir', 'riso', 'haha', 'engracado', 'lol'] },
  { id: 'gargalhada', src: '/gifs/gargalhada.gif', label: 'Gargalhada', tags: ['rir', 'gargalhada', 'haha', 'engracado'] },
  { id: 'amor', src: '/gifs/amor.gif', label: 'Apaixonado', tags: ['amor', 'apaixonado', 'coração', 'lindo'] },
  { id: 'coracao', src: '/gifs/coracao.gif', label: 'Coração', tags: ['amor', 'coração', 'amei', 'gosto'] },
  { id: 'fogo', src: '/gifs/fogo.gif', label: 'Fogo', tags: ['fogo', 'top', 'quente', 'demais'] },
  { id: 'aplausos', src: '/gifs/aplausos.gif', label: 'Aplausos', tags: ['aplausos', 'palmas', 'bravo', 'parabens'] },
  { id: 'festa', src: '/gifs/festa.gif', label: 'Festa', tags: ['festa', 'parabens', 'celebrar', 'viva'] },
  { id: 'choque', src: '/gifs/choque.gif', label: 'Chocado', tags: ['choque', 'uau', 'surpresa', 'serio'] },
  { id: 'triste', src: '/gifs/triste.gif', label: 'Triste', tags: ['triste', 'chorar', 'pena', 'lamento'] },
  { id: 'forca', src: '/gifs/forca.gif', label: 'Força', tags: ['forca', 'coragem', 'animo', 'lutar'] },
  { id: 'ideia', src: '/gifs/ideia.gif', label: 'Ideia', tags: ['ideia', 'lampada', 'genio', 'boa'] },
  { id: 'ok', src: '/gifs/ok.gif', label: 'OK', tags: ['ok', 'certo', 'combinado', 'sim'] },
  { id: 'danca', src: '/gifs/danca.gif', label: 'A dançar', tags: ['danca', 'dancar', 'festa', 'musica'] },
  { id: 'abraco', src: '/gifs/abraco.gif', label: 'Abraço', tags: ['abraco', 'carinho', 'amigo', 'consolo'] },
]

const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

export function searchCommentGifs(query: string): LibraryGif[] {
  const q = normalize(query.trim())
  if (!q) return COMMENT_GIFS
  return COMMENT_GIFS.filter((g) => normalize(`${g.label} ${g.tags.join(' ')}`).includes(q))
}

export function gifSrcById(src: string) {
  return COMMENT_GIFS.find((g) => g.src === src)?.src ?? ''
}
