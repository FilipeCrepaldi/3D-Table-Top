// Gera a cena "Cidade dos Começos — Praça Central" (Cena 1 do documento de montagem)
// em exemplos/Cidade_dos_Comecos_Praca_Central.tabletop.json, pronta para importar no app.
//
//   node scripts/cidade/praca-central.mjs
//
// Convenções do documento: 1 unidade = 1 m; origem no centro da praça; norte = -Z,
// sul = +Z, leste = +X, oeste = -X. Itens [CANÔNICO] seguem o documento à risca;
// itens [LIVRE] estão marcados no nome do objeto.
import { randomUUID } from "node:crypto"
import { writeFileSync } from "node:fs"
import sharp from "sharp"
import { CASAS } from "./casas-medidas.mjs"

const PI = Math.PI
const SAIDA = "exemplos/Cidade_dos_Comecos_Praca_Central.tabletop.json"

// ---------------------------------------------------------------------------
// Medidas (seções 1.2 a 1.7)
// ---------------------------------------------------------------------------
const RAIO_PRACA = 30
const RAIO_ANEL = 34 // [LIVRE] faixa de 30 a 34 m
const RUA_FIM = 55
const LARGURA_RUA = { norte: 10, sul: 7, leste: 7, oeste: 7 }
const ARCO_DIST = 32
const CASAS_DE = 36
const CASAS_ATE = 46
const TAMANHO_TERRENO = 130 // a pintura do chão cobre de -65 a 65

const COR = {
  pedraClara: "#D9CFBF",
  anel: "#C4B8A6", // um tom mais escuro que a pedra clara
  rua: "#A89F94", // pedra comum
  grama: "#7FB069",
}

// ---------------------------------------------------------------------------
// Objetos
// ---------------------------------------------------------------------------
const objetos = []
const grupos = []

function grupo(nome) {
  const g = { id: randomUUID(), nome, travado: false, posicao: [0, 0, 0], rotacao: [0, 0, 0], escala: [1, 1, 1] }
  grupos.push(g)
  return g.id
}

function objeto(assetId, nome, [x, y, z], rotY = 0, { grupoId, escala = [1, 1, 1] } = {}) {
  const o = { id: randomUUID(), nome, assetId, posicao: [x, y, z], rotacao: [0, rotY, 0], escala }
  if (grupoId) o.grupoId = grupoId
  objetos.push(o)
  return o
}

/** Rotação (em Y) para a frente do modelo (+Z) olhar para o ponto (alvoX, alvoZ). */
const olharPara = (x, z, alvoX = 0, alvoZ = 0) => Math.atan2(alvoX - x, alvoZ - z)

// --- Portal (1.4) [CANÔNICO]: centro exato, abertura para norte e sul ---
objeto("cidade/Portal", "Portal de teletransporte", [0, 0, 0], 0)

// --- Painel de missões (1.5) [CANÔNICO]: (20, 0, 0), de frente para o centro ---
objeto("cidade/Painel_Missoes", "Painel de missões", [20, 0, 0], olharPara(20, 0))

// --- Os quatro arcos (1.6) [CANÔNICO]: de frente para o centro ---
const gArcos = grupo("Arcos")
const ARCOS = [
  { nome: "Arco das Lanternas (norte)", pos: [0, 0, -ARCO_DIST] },
  { nome: "Arco do Pão (sul)", pos: [0, 0, ARCO_DIST] },
  { nome: "Arco das Fitas (leste)", pos: [ARCO_DIST, 0, 0] },
  { nome: "Arco da Primeira Guarda (oeste)", pos: [-ARCO_DIST, 0, 0] },
]
for (const a of ARCOS) objeto("cidade/Arco", a.nome, a.pos, olharPara(a.pos[0], a.pos[2]), { grupoId: gArcos })

// --- Anel de casas (1.7) [CANÔNICO]: entre 36 e 46 m, fachada para a praça, ruas livres ---
// Sorteio com semente: a cena sai igual toda vez que o script roda.
let semente = 20261204
const sorte = () => ((semente = (semente * 16807) % 2147483647) / 2147483647)

// Cada rua é um corredor livre (meia largura + 1,5 m de folga para a calçada).
const FOLGA = 1.5
function invadeRua(x, z) {
  const fora = Math.hypot(x, z) > RAIO_PRACA
  if (!fora) return false
  if (z < 0 && Math.abs(x) < LARGURA_RUA.norte / 2 + FOLGA) return true
  if (z > 0 && Math.abs(x) < LARGURA_RUA.sul / 2 + FOLGA) return true
  if (x > 0 && Math.abs(z) < LARGURA_RUA.leste / 2 + FOLGA) return true
  if (x < 0 && Math.abs(z) < LARGURA_RUA.oeste / 2 + FOLGA) return true
  return false
}

/** Cantos (no chão) de uma casa com a medida m, no ponto (x, z), girada em rot. */
function cantos(m, x, z, rot) {
  const c = Math.cos(rot)
  const s = Math.sin(rot)
  const pontos = []
  for (const [lx, lz] of [
    [-m.x / 2, -m.z / 2],
    [m.x / 2, -m.z / 2],
    [m.x / 2, m.z / 2],
    [-m.x / 2, m.z / 2],
  ]) {
    // rotação em Y: x' = x cos + z sin ; z' = -x sin + z cos
    pontos.push([x + lx * c + lz * s, z - lx * s + lz * c])
  }
  return pontos
}

const QUADRANTES = [
  { nome: "nordeste", de: -PI / 2, ate: 0 },
  { nome: "sudeste", de: 0, ate: PI / 2 },
  { nome: "sudoeste", de: PI / 2, ate: PI },
  { nome: "noroeste", de: PI, ate: (3 * PI) / 2 },
]
const tipos = Object.keys(CASAS)
const colocadas = []

for (const q of QUADRANTES) {
  const gq = grupo(`Casas — quadrante ${q.nome}`)
  let angulo = q.de + 0.02
  let n = 0
  let tentativa = 0
  while (angulo < q.ate && tentativa < 200) {
    tentativa++
    const tipo = tipos[Math.floor(sorte() * tipos.length)]
    const m = CASAS[tipo]
    // a fachada fica entre 36 e 37,5 m; o fundo não passa de 46 m
    const frente = CASAS_DE + 0.4 + sorte() * 1.1
    const raio = frente + m.z / 2
    if (raio + m.z / 2 > CASAS_ATE) {
      angulo += 0.01
      continue
    }
    const meiaLargura = m.x / 2 / raio // meia largura da casa, em ângulo
    const centro = angulo + meiaLargura
    if (centro + meiaLargura > q.ate) break
    const x = raio * Math.cos(centro)
    const z = raio * Math.sin(centro)
    const rot = olharPara(x, z) + (sorte() - 0.5) * 0.1 // leve variação de rotação
    const pontos = cantos(m, x, z, rot)
    const invade = pontos.some(([px, pz]) => invadeRua(px, pz)) || invadeRua(x, z)
    const dentro = pontos.some(([px, pz]) => Math.hypot(px, pz) < CASAS_DE - 0.2)
    if (invade || dentro) {
      angulo += 0.008
      continue
    }
    n++
    objeto(`cidade/${tipo}`, `Casa ${q.nome} ${n}`, [round(x), 0, round(z)], round(rot), { grupoId: gq })
    colocadas.push({ tipo, x, z })
    angulo = centro + meiaLargura + (1.2 + sorte() * 1.8) / raio // vão de 1,2 a 3 m entre casas
  }
}

function round(n) {
  return Math.round(n * 1000) / 1000
}

// ---------------------------------------------------------------------------
// Chão: pintura do terreno (1.3)
// ---------------------------------------------------------------------------
// A pintura cobre um quadrado de TAMANHO_TERRENO metros centrado na origem. Desenhamos em SVG
// (1 px = 1 cm/… escala abaixo) e convertemos em imagem.
async function pinturaDoChao() {
  const PX = 2048
  const k = PX / TAMANHO_TERRENO // pixels por metro
  const p = (m) => (m + TAMANHO_TERRENO / 2) * k // metro -> pixel
  const r = (m) => m * k

  const juntas = []
  // Praça: juntas em anéis a cada 1,5 m e em raios (pedras de ~1,5 m)
  for (let raio = 1.5; raio < RAIO_PRACA; raio += 1.5) {
    juntas.push(`<circle cx="${p(0)}" cy="${p(0)}" r="${r(raio)}" />`)
    const pedras = Math.max(8, Math.round((2 * PI * raio) / 1.6))
    const desloc = (raio / 1.5) % 2 ? 0.5 : 0 // fiadas desencontradas
    for (let i = 0; i < pedras; i++) {
      const a = ((i + desloc) / pedras) * 2 * PI
      const r1 = raio
      const r2 = Math.min(raio + 1.5, RAIO_PRACA)
      juntas.push(
        `<line x1="${p(r1 * Math.cos(a))}" y1="${p(r1 * Math.sin(a))}" x2="${p(r2 * Math.cos(a))}" y2="${p(r2 * Math.sin(a))}" />`,
      )
    }
  }

  // Ruas: retângulos de 34 a 55 m, com pedras de 0,8 m em fiadas
  const ruas = []
  const juntasRua = []
  const ruaRet = (dir, largura) => {
    const meia = largura / 2
    if (dir === "norte") return { x: -meia, z: -RUA_FIM, w: largura, h: RUA_FIM - RAIO_PRACA, eixo: "z" }
    if (dir === "sul") return { x: -meia, z: RAIO_PRACA, w: largura, h: RUA_FIM - RAIO_PRACA, eixo: "z" }
    if (dir === "leste") return { x: RAIO_PRACA, z: -meia, w: RUA_FIM - RAIO_PRACA, h: largura, eixo: "x" }
    return { x: -RUA_FIM, z: -meia, w: RUA_FIM - RAIO_PRACA, h: largura, eixo: "x" }
  }
  for (const [dir, largura] of Object.entries(LARGURA_RUA)) {
    const q = ruaRet(dir, largura)
    ruas.push(`<rect x="${p(q.x)}" y="${p(q.z)}" width="${r(q.w)}" height="${r(q.h)}" />`)
    const PEDRA = 0.8
    if (q.eixo === "z") {
      for (let z = q.z; z <= q.z + q.h; z += PEDRA) {
        juntasRua.push(`<line x1="${p(q.x)}" y1="${p(z)}" x2="${p(q.x + q.w)}" y2="${p(z)}" />`)
        const d = Math.round((z - q.z) / PEDRA) % 2 ? PEDRA / 2 : 0
        for (let x = q.x + d; x <= q.x + q.w; x += PEDRA * 1.4) {
          juntasRua.push(`<line x1="${p(x)}" y1="${p(z)}" x2="${p(x)}" y2="${p(Math.min(z + PEDRA, q.z + q.h))}" />`)
        }
      }
    } else {
      for (let x = q.x; x <= q.x + q.w; x += PEDRA) {
        juntasRua.push(`<line x1="${p(x)}" y1="${p(q.z)}" x2="${p(x)}" y2="${p(q.z + q.h)}" />`)
        const d = Math.round((x - q.x) / PEDRA) % 2 ? PEDRA / 2 : 0
        for (let z = q.z + d; z <= q.z + q.h; z += PEDRA * 1.4) {
          juntasRua.push(`<line x1="${p(x)}" y1="${p(z)}" x2="${p(Math.min(x + PEDRA, q.x + q.w))}" y2="${p(z)}" />`)
        }
      }
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${PX}" height="${PX}">
  <rect width="100%" height="100%" fill="${COR.grama}" />
  <g fill="${COR.rua}">${ruas.join("")}</g>
  <g stroke="#8E857A" stroke-width="1.6" fill="none">${juntasRua.join("")}</g>
  <circle cx="${p(0)}" cy="${p(0)}" r="${r(RAIO_ANEL)}" fill="${COR.anel}" />
  <g stroke="#ADA190" stroke-width="2" fill="none">
    ${[31, 32, 33].map((a) => `<circle cx="${p(0)}" cy="${p(0)}" r="${r(a)}" />`).join("")}
  </g>
  <circle cx="${p(0)}" cy="${p(0)}" r="${r(RAIO_PRACA)}" fill="${COR.pedraClara}" stroke="#B9AD9A" stroke-width="5" />
  <g stroke="#C6BAA7" stroke-width="1.8" fill="none">${juntas.join("")}</g>
</svg>`
  const webp = await sharp(Buffer.from(svg)).webp({ quality: 88 }).toBuffer()
  return `data:image/webp;base64,${webp.toString("base64")}`
}

// ---------------------------------------------------------------------------
// Luz, céu e câmera (provisórios: a luz da manhã é a passada 4)
// ---------------------------------------------------------------------------
const vista = { modo: "isometrica", posicao: [55, 45, 55], alvo: [0, 0, 0], zoom: 9 }

const cena = {
  versao: 1,
  id: randomUUID(),
  nome: "Cidade dos Começos — Praça Central",
  salvoEm: new Date().toISOString(),
  objetos,
  grupos,
  pontosCamera: [{ id: randomUUID(), nome: "Visão geral", vista }],
  cartoes: [],
  trilhas: [],
  modoCamera: "isometrica",
  vista,
  luz: { ambienteCor: "#ffffff", ambienteIntensidade: 0.6, solIntensidade: 1.6, solPosicao: [60, 40, 10], pontuais: [] },
  ambiente: {
    nevoaAtiva: false,
    nevoaCor: "#cfe0ea",
    nevoaDensidade: 0.004,
    particulas: "nenhuma",
    particulasQuantidade: 0,
    ceuTopo: "#5fa8e0",
    ceuHorizonte: "#9ED0F0",
    ceuBase: "#9fb3a0",
    estrelas: false,
  },
  terreno: { corBase: COR.grama, pintura: await pinturaDoChao(), tamanho: TAMANHO_TERRENO },
  estados: [],
}

writeFileSync(SAIDA, JSON.stringify(cena, null, 1))
const porQuadrante = grupos.map((g) => `${g.nome}: ${objetos.filter((o) => o.grupoId === g.id).length}`)
console.log(`${objetos.length} objetos (${colocadas.length} casas) em ${SAIDA}`)
console.log(porQuadrante.join("\n"))
