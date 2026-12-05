// Texturas suaves da Cidade dos Começos, nas cores exatas da paleta do guia de estilo.
// As texturas do pacote medieval são ótimas, mas não têm a pedra clara (#D9CFBF) nem a pedra
// polida do Portal; estas cobrem esse buraco. Saem em public/models/cidade/texturas/.
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import sharp from "sharp"

const LADO = 1024

function sorteio(semente) {
  let a = semente >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

// Ruído suave e repetível (borda com borda), somando algumas ondas de cada frequência
function ruido(semente, oitavas = 4) {
  const r = sorteio(semente)
  const ondas = []
  for (let o = 0; o < oitavas; o++) {
    for (let k = 0; k < 3; k++) {
      ondas.push({ fx: Math.ceil(r() * 3 * 2 ** o), fy: Math.ceil(r() * 3 * 2 ** o), fase: r() * 6.28, peso: 1 / 2 ** o })
    }
  }
  const total = ondas.reduce((s, w) => s + w.peso, 0)
  return (u, v) => ondas.reduce((s, w) => s + w.peso * Math.sin(2 * Math.PI * (w.fx * u + w.fy * v) + w.fase), 0) / total
}

/** Blocos de pedra em fiadas desencontradas, com juntas finas e leve variação de tom. */
async function blocos(arquivo, { cor, junta, linhas, colunas, variacao, semente }) {
  const base = hex(cor)
  const cj = hex(junta)
  const r = sorteio(semente)
  const tons = Array.from({ length: linhas * colunas * 2 }, () => 1 + (r() - 0.5) * variacao)
  const n = ruido(semente + 1)
  const px = Buffer.alloc(LADO * LADO * 3)
  const alt = LADO / linhas
  const larg = LADO / colunas
  const JUNTA = 3
  for (let y = 0; y < LADO; y++) {
    const linha = Math.floor(y / alt)
    const desloc = linha % 2 ? larg / 2 : 0
    for (let x = 0; x < LADO; x++) {
      const xx = (x + desloc) % LADO
      const coluna = Math.floor(xx / larg)
      const naJunta = y % alt < JUNTA || xx % larg < JUNTA
      const tom = tons[linha * colunas + coluna] * (1 + 0.035 * n(x / LADO, y / LADO))
      const c = naJunta ? cj : base.map((v) => v * tom)
      const i = (y * LADO + x) * 3
      px[i] = Math.max(0, Math.min(255, c[0]))
      px[i + 1] = Math.max(0, Math.min(255, c[1]))
      px[i + 2] = Math.max(0, Math.min(255, c[2]))
    }
  }
  await sharp(px, { raw: { width: LADO, height: LADO, channels: 3 } }).png().toFile(arquivo)
}

/** Pedra polida: tom uniforme com veios muito leves (o Portal, "mais liso e mais perfeito"). */
async function polida(arquivo, { cor, semente }) {
  const base = hex(cor)
  const n = ruido(semente, 5)
  const m = ruido(semente + 7, 3)
  const px = Buffer.alloc(LADO * LADO * 3)
  for (let y = 0; y < LADO; y++) {
    for (let x = 0; x < LADO; x++) {
      const u = x / LADO
      const v = y / LADO
      const veio = Math.pow(1 - Math.abs(Math.sin(6 * (u + 0.6 * m(u, v)) * Math.PI)), 12) // linhas finas
      const tom = 1 + 0.02 * n(u, v) - 0.05 * veio
      const i = (y * LADO + x) * 3
      for (let k = 0; k < 3; k++) px[i + k] = Math.max(0, Math.min(255, base[k] * tom))
    }
  }
  await sharp(px, { raw: { width: LADO, height: LADO, channels: 3 } }).png().toFile(arquivo)
}

export async function gerarTexturas(pasta) {
  mkdirSync(pasta, { recursive: true })
  await blocos(join(pasta, "PedraClara.png"), {
    cor: "#D9CFBF",
    junta: "#B8AC99",
    linhas: 4,
    colunas: 2,
    variacao: 0.08,
    semente: 11,
  })
  await blocos(join(pasta, "PedraEscura.png"), {
    cor: "#5E5A57",
    junta: "#45423F",
    linhas: 4,
    colunas: 2,
    variacao: 0.1,
    semente: 23,
  })
  await polida(join(pasta, "PedraPolida.png"), { cor: "#ECE8E1", semente: 5 })
}
