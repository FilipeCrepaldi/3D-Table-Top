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
import { ARCO_TOPO } from "./medidas.mjs"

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
  { nome: "Arco das Lanternas (norte)", pos: [0, 0, -ARCO_DIST], simbolo: "Lanterna", rotulo: "lanterna" },
  { nome: "Arco do Pão (sul)", pos: [0, 0, ARCO_DIST], simbolo: "Pao", rotulo: "pão" },
  { nome: "Arco das Fitas (leste)", pos: [ARCO_DIST, 0, 0], simbolo: "Fita", rotulo: "fita" },
  { nome: "Arco da Primeira Guarda (oeste)", pos: [-ARCO_DIST, 0, 0], simbolo: "EspadaEscudo", rotulo: "espada com escudo" },
]
for (const a of ARCOS) {
  const rot = olharPara(a.pos[0], a.pos[2])
  objeto("cidade/Arco", a.nome, a.pos, rot, { grupoId: gArcos })
  // símbolo esculpido no topo (passada 5)
  objeto(`cidade/Simbolo_${a.simbolo}`, `Símbolo: ${a.rotulo}`, [a.pos[0], ARCO_TOPO, a.pos[2]], rot, { grupoId: gArcos })
}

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
    colocadas.push({ tipo, x, z, rot, quadrante: q.nome, de: centro - meiaLargura, ate: centro + meiaLargura, raio })
    angulo = centro + meiaLargura + (1.2 + sorte() * 1.8) / raio // vão de 1,2 a 3 m entre casas
  }
}

function round(n) {
  return Math.round(n * 1000) / 1000
}
const r3 = (v) => v.map(round)

// ---------------------------------------------------------------------------
// Paredes das casas que dão para cada rua (para os indícios dos distritos, seção 1.6)
// ---------------------------------------------------------------------------
// Eixo X local de uma casa no mundo (a fachada é +Z local)
const eixoX = (rot) => [Math.cos(rot), -Math.sin(rot)]
const eixoZ = (rot) => [Math.sin(rot), Math.cos(rot)]
const larguraParede = (tipo) => CASAS[tipo].largura * 2 // parede a parede, sem o beiral
const fundoParede = (tipo) => CASAS[tipo].fundo * 2

/**
 * A parede lateral de uma casa voltada para a rua. Devolve um ponto na parede (a `ao` metros
 * do meio, no sentido da fachada) e a rotação para um objeto "olhar" para a rua.
 */
function paredeParaRua(casa, eixoRua, afastamento = 0.1, ao = 0) {
  const [ex, ez] = eixoX(casa.rot)
  const [fx, fz] = eixoZ(casa.rot)
  // para que lado fica a rua
  const paraRua = eixoRua === "z" ? [-Math.sign(casa.x), 0] : [0, -Math.sign(casa.z)]
  const lado = ex * paraRua[0] + ez * paraRua[1] > 0 ? 1 : -1
  const d = larguraParede(casa.tipo) / 2 + afastamento
  return {
    x: casa.x + lado * ex * d + fx * ao,
    z: casa.z + lado * ez * d + fz * ao,
    rot: Math.atan2(lado * ex, lado * ez),
  }
}

/** As duas casas que ladeiam uma rua (a mais próxima do eixo de cada lado). */
function casasDaRua(direcao) {
  const filtro = {
    norte: (c) => c.z < -20,
    sul: (c) => c.z > 20,
    leste: (c) => c.x > 20,
    oeste: (c) => c.x < -20,
  }[direcao]
  const eixo = direcao === "norte" || direcao === "sul" ? "z" : "x"
  const dist = (c) => (eixo === "z" ? Math.abs(c.x) : Math.abs(c.z))
  const lado = (c) => (eixo === "z" ? Math.sign(c.x) : Math.sign(c.z))
  const candidatas = colocadas.filter(filtro)
  const melhor = (sinal) => candidatas.filter((c) => lado(c) === sinal).sort((a, b) => dist(a) - dist(b))[0]
  return { eixo, casas: [melhor(-1), melhor(1)].filter(Boolean) }
}

const luzesNoturnas = [] // luzes que só acendem à noite (lanternas e postes)
const gIndicios = grupo("Indícios dos distritos")

// Logo depois do anel, cada rua ganha uma fachada de cada lado (de 47 a 55 m), virada para a rua.
// É nelas que ficam os indícios: assim eles aparecem para quem olha da praça através do arco.
const gRuas = grupo("Começo das ruas (fachadas dos indícios)")
const RUA_CASA = { norte: "Casa_B", sul: "Casa_A", leste: "Casa_C", oeste: "Casa_F" }
const fachadasDaRua = {}
for (const [direcao, tipo] of Object.entries(RUA_CASA)) {
  const m = CASAS[tipo]
  const meiaRua = LARGURA_RUA[direcao] / 2
  const dist = meiaRua + 0.8 + m.z / 2 // calçada de 0,8 m até o beiral
  const ao = 51 // meio do trecho entre 47 e 55 m
  fachadasDaRua[direcao] = [-1, 1].map((lado) => {
    let x, z
    if (direcao === "norte" || direcao === "sul") [x, z] = [lado * dist, direcao === "norte" ? -ao : ao]
    else [x, z] = [direcao === "leste" ? ao : -ao, lado * dist]
    const rot = direcao === "norte" || direcao === "sul" ? olharPara(x, z, 0, z) : olharPara(x, z, x, 0)
    const nome = { norte: "Loja da Alameda", sul: "Padaria da Travessa", leste: "Casa da Rua dos Varais", oeste: "Casa da Rua da Lousa" }[direcao]
    objeto(`cidade/${tipo}`, nome, [round(x), 0, round(z)], round(rot), { grupoId: gRuas })
    const W = m.largura * 2
    const D = m.fundo * 2
    const porta = -W / 2 + 1 + Math.floor((m.largura - 1) / 2) * 2 // x local da porta
    // ponto na fachada (lx ao longo da fachada, afastado `af` da parede)
    const naFachada = (lx, af = 0.1) => {
      const [ex, ez] = eixoX(rot)
      const [fx, fz] = eixoZ(rot)
      return [x + ex * lx + fx * (D / 2 + af), z + ez * lx + fz * (D / 2 + af)]
    }
    return { x, z, rot, W, D, porta, naFachada }
  })
}

// Norte [CANÔNICO]: lanternas penduradas nas fachadas da Alameda, uma por loja
for (const f of fachadasDaRua.norte) {
  const [x, z] = f.naFachada(f.porta + 1.05)
  objeto("cidade/Lanterna_Parede", "Lanterna da Alameda", [round(x), 2.75, round(z)], round(f.rot), { grupoId: gIndicios })
  luzesNoturnas.push({
    nome: "Lanterna da Alameda",
    posicao: r3([x + Math.sin(f.rot) * 0.55, 2.3, z + Math.cos(f.rot) * 0.55]),
    intensidade: 10,
    alcance: 10,
  })
}
// as casas do anel que ladeiam a Alameda também são lojas: uma lanterna na parede da rua
{
  const { eixo, casas } = casasDaRua("norte")
  for (const c of casas) {
    const p = paredeParaRua(c, eixo, 0.1, -0.6)
    objeto("cidade/Lanterna_Parede", "Lanterna da Alameda", [round(p.x), 2.7, round(p.z)], round(p.rot), { grupoId: gIndicios })
    luzesNoturnas.push({
      nome: "Lanterna da Alameda",
      posicao: r3([p.x + Math.sin(p.rot) * 0.55, 2.25, p.z + Math.cos(p.rot) * 0.55]),
      intensidade: 10,
      alcance: 10,
    })
  }
}

// Sul [CANÔNICO]: cestos de pão nas portas (e o cheiro chegando à praça: vapor leve)
const vaporPao = []
for (const f of fachadasDaRua.sul) {
  const [x, z] = f.naFachada(f.porta + 1.35, 0.45)
  objeto("cidade/Cestos_Pao", "Cestos de pão", [round(x), 0, round(z)], round(f.rot), { grupoId: gIndicios })
  vaporPao.push([round(x), 0.75, round(z)])
}

// Leste [CANÔNICO]: varais com roupas coloridas cruzando a rua, de parede a parede
{
  const [a0, b0] = fachadasDaRua.leste
  for (const lx of [-1.4, 1.6]) {
    const a = a0.naFachada(lx, 0)
    const b = b0.naFachada(-lx, 0)
    const comprimento = Math.hypot(b[0] - a[0], b[1] - a[1])
    const rot = Math.atan2(-(b[1] - a[1]), b[0] - a[0]) // eixo X do varal vai de A para B
    objeto("cidade/Varal", "Varal da Rua dos Varais", [round((a[0] + b[0]) / 2), lx < 0 ? 3.0 : 2.85, round((a[1] + b[1]) / 2)], round(rot), {
      grupoId: gIndicios,
      escala: [round(comprimento / 10), 1, 1],
    })
  }
  // e um entre as casas do anel, logo depois do arco
  const { eixo, casas } = casasDaRua("leste")
  if (casas.length === 2) {
    const a = paredeParaRua(casas[0], eixo, 0, 0)
    const b = paredeParaRua(casas[1], eixo, 0, 0)
    const comprimento = Math.hypot(b.x - a.x, b.z - a.z)
    const rot = Math.atan2(-(b.z - a.z), b.x - a.x)
    objeto("cidade/Varal", "Varal da Rua dos Varais", [round((a.x + b.x) / 2), 2.9, round((a.z + b.z) / 2)], round(rot), {
      grupoId: gIndicios,
      escala: [round(comprimento / 10), 1, 1],
    })
  }
}

// Oeste [CANÔNICO]: uma lousa preta numa parede e um boneco de treino visível ao fundo
{
  const f = fachadasDaRua.oeste[0]
  const [x, z] = f.naFachada(f.porta + 1.1, 0.12)
  objeto("cidade/Lousa", "Lousa da Rua da Lousa", [round(x), 1.65, round(z)], round(f.rot), { grupoId: gIndicios })
  objeto("cidade/Boneco_Treino", "Boneco de treino (ao fundo)", [-58, 0, 1.2], PI / 2 - 0.3, { grupoId: gIndicios })
  objeto("cidade/Boneco_Treino", "Boneco de treino (ao fundo)", [-60.5, 0, -1.6], PI / 2 + 0.2, { grupoId: gIndicios })
}

// ---------------------------------------------------------------------------
// Decoração livre (seções 1.7 e 1.8): sempre fora do círculo da praça
// ---------------------------------------------------------------------------
const gDecoracao = grupo("[LIVRE] Decoração")
for (const c of colocadas) {
  const W = larguraParede(c.tipo)
  const D = fundoParede(c.tipo)
  const [ex, ez] = eixoX(c.rot)
  const [fx, fz] = eixoZ(c.rot)
  const local = (lx, lz) => [round(c.x + ex * lx + fx * lz), 0, round(c.z + ez * lx + fz * lz)]
  const frente = D / 2 + 0.35
  const escolha = sorte()
  if (escolha < 0.4) {
    // floreira sob uma janela da fachada
    const lx = (sorte() < 0.5 ? -1 : 1) * (W / 2 - 1)
    objeto("cidade/Floreira", "[LIVRE] Floreira", local(lx, frente), round(c.rot), { grupoId: gDecoracao })
  } else if (escolha < 0.75) {
    // barris e um caixote num canto da fachada
    const lado = sorte() < 0.5 ? -1 : 1
    objeto("cidade/Barril", "[LIVRE] Barril", local(lado * (W / 2 - 0.5), frente + 0.1), round(sorte() * 6), { grupoId: gDecoracao })
    objeto("cidade/Barril", "[LIVRE] Barril", local(lado * (W / 2 - 1.25), frente + 0.05), round(sorte() * 6), { grupoId: gDecoracao })
    objeto("medieval/Prop_Crate", "[LIVRE] Caixote", local(lado * (W / 2 - 0.55), frente + 1.1), round(c.rot + sorte() * 0.4), {
      grupoId: gDecoracao,
      escala: [0.75, 0.75, 0.75],
    })
  } else {
    // sacos encostados
    const lado = sorte() < 0.5 ? -1 : 1
    objeto("cidade/Saco", "[LIVRE] Saco", local(lado * (W / 2 - 0.6), frente), round(sorte() * 6), { grupoId: gDecoracao })
    objeto("cidade/Saco", "[LIVRE] Saco", local(lado * (W / 2 - 1.2), frente + 0.1), round(sorte() * 6), {
      grupoId: gDecoracao,
      escala: [0.85, 0.85, 0.85],
    })
  }
}

// Postes de luz na borda da praça (raio 28), longe dos arcos e do painel
const gPostes = grupo("[LIVRE] Postes de luz")
for (let k = 0; k < 8; k++) {
  const a = (k / 8) * 2 * PI + PI / 8 // 22,5°, 67,5°...: entre os arcos
  const x = 28 * Math.cos(a)
  const z = 28 * Math.sin(a)
  const rot = olharPara(x, z) // o braço da lanterna aponta para o centro
  objeto("cidade/Poste_Lanterna", "[LIVRE] Poste de luz", [round(x), 0, round(z)], round(rot), { grupoId: gPostes })
  luzesNoturnas.push({
    nome: "Poste de luz",
    posicao: r3([x + Math.sin(rot) * 0.55, 3.1, z + Math.cos(rot) * 0.55]),
    intensidade: 14,
    alcance: 13,
  })
}

// Duas árvores entre as casas (nunca dentro do círculo): nos maiores vãos entre casas vizinhas
{
  const vaos = []
  for (const q of QUADRANTES) {
    const doQuadrante = colocadas.filter((c) => c.quadrante === q.nome).sort((a, b) => a.de - b.de)
    for (let i = 1; i < doQuadrante.length; i++) {
      const a = doQuadrante[i - 1]
      const b = doQuadrante[i]
      vaos.push({ meio: (a.ate + b.de) / 2, tamanho: (b.de - a.ate) * 42 })
    }
  }
  vaos.sort((a, b) => b.tamanho - a.tamanho)
  const gArvores = grupo("[LIVRE] Árvores")
  vaos.slice(0, 2).forEach((v, i) => {
    objeto(`natureza-lowpoly/CommonTree_${i + 2}`, "[LIVRE] Árvore", [round(43.5 * Math.cos(v.meio)), 0, round(43.5 * Math.sin(v.meio))], round(sorte() * 6), {
      grupoId: gArvores,
      escala: [2.2, 2.2, 2.2],
    })
  })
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
// Estados da cena (seção 1.10) com a iluminação do guia de estilo (seção 0.1)
// ---------------------------------------------------------------------------
const id = () => randomUUID()
const CENTRO_PORTAL = [0, 3.9, 0]

function luzDoPortal(intensidade, alcance) {
  return { id: id(), nome: "Luz do Portal", posicao: CENTRO_PORTAL, cor: "#CFE8FF", intensidade, alcance }
}
const luzesDaNoite = () =>
  luzesNoturnas.map((l) => ({ id: id(), nome: l.nome, posicao: l.posicao, cor: "#FFC46A", intensidade: l.intensidade, alcance: l.alcance }))

// Partículas: Portal discreto, pássaros ao longe e o vapor dos pães no começo da Travessa
function brilhoDoPortal(quantidade, opacidade) {
  return {
    id: id(),
    nome: "Partículas do Portal",
    tipo: "brilho",
    posicao: [0, 2.6, 0],
    area: [1.45, 1.4, 0.08],
    altura: 2.2,
    quantidade,
    tamanho: 0.09,
    cor: "#CFE8FF",
    opacidade,
  }
}
const passaros = () => ({
  id: id(),
  nome: "[LIVRE] Pássaros ao longe",
  tipo: "passaros",
  posicao: [0, 32, 0],
  area: [75, 6, 75],
  altura: 0,
  quantidade: 9,
  tamanho: 1.1,
  cor: "#3d3d46",
  opacidade: 0.85,
})
const vaporDosPaes = (opacidade) =>
  vaporPao.map((posicao) => ({
    id: id(),
    nome: "Vapor dos pães",
    tipo: "vapor",
    posicao,
    area: [0.45, 0, 0.2],
    altura: 1.4,
    quantidade: 10,
    tamanho: 0.45,
    cor: "#f7f3ee",
    opacidade,
  }))

function ambiente({ topo, horizonte, base, nevoa, densidade, estrelas = false, emissores }) {
  return {
    nevoaAtiva: Boolean(nevoa),
    nevoaCor: nevoa ?? "#dcebf5",
    nevoaDensidade: densidade ?? 0.003,
    particulas: "nenhuma",
    particulasQuantidade: 0,
    ceuTopo: topo,
    ceuHorizonte: horizonte,
    ceuBase: base,
    estrelas,
    emissores,
  }
}

const SOMBRA = 58 // a sombra do sol cobre a praça, as casas e o começo das ruas

const ESTADOS = {
  // Sol baixo vindo do leste, luz quente, sombras longas e suaves; névoa só no horizonte
  chegada: {
    nome: "Chegada (manhã)",
    luz: {
      ambienteCor: "#d6e4f2",
      ambienteIntensidade: 0.75,
      solCor: "#FFE2B8",
      solIntensidade: 2.6,
      solPosicao: [105, 38, 22],
      sombraArea: SOMBRA,
      pontuais: [luzDoPortal(6, 8)],
    },
    ambiente: ambiente({
      topo: "#6cb2e8",
      horizonte: "#cfe6f3",
      base: "#a9bfa4",
      nevoa: "#e3eef5",
      densidade: 0.0032,
      emissores: [brilhoDoPortal(30, 0.7), passaros(), ...vaporDosPaes(0.3)],
    }),
  },
  // Sol alto, luz clara e neutra, sem névoa
  meioDia: {
    nome: "Meio-dia",
    luz: {
      ambienteCor: "#e6eef5",
      ambienteIntensidade: 0.8,
      solCor: "#FFF6E8",
      solIntensidade: 2.9,
      solPosicao: [25, 115, 18],
      sombraArea: SOMBRA,
      pontuais: [luzDoPortal(6, 8)],
    },
    ambiente: ambiente({
      topo: "#4f9fe0",
      horizonte: "#9ED0F0",
      base: "#a2b8a0",
      emissores: [brilhoDoPortal(30, 0.6), passaros(), ...vaporDosPaes(0.2)],
    }),
  },
  // Luz laranja-dourada vinda do oeste, sombras longas; o Portal um pouco mais visível
  entardecer: {
    nome: "Entardecer (pregão)",
    luz: {
      ambienteCor: "#e8c6b8",
      ambienteIntensidade: 0.6,
      solCor: "#FFB870",
      solIntensidade: 2.3,
      solPosicao: [-105, 30, -16],
      sombraArea: SOMBRA,
      pontuais: [luzDoPortal(12, 10)],
    },
    ambiente: ambiente({
      topo: "#6b78c0",
      horizonte: "#ffb48a",
      base: "#8a7480",
      nevoa: "#f1c7aa",
      densidade: 0.004,
      emissores: [brilhoDoPortal(45, 0.85), passaros(), ...vaporDosPaes(0.25)],
    }),
  },
  // Lua fraca e azulada; postes acesos; o Portal vira a principal fonte de luz. Tranquila.
  noite: {
    nome: "Noite",
    luz: {
      ambienteCor: "#7f95c8",
      ambienteIntensidade: 0.42,
      solCor: "#7F95C8",
      solIntensidade: 0.55,
      solPosicao: [-40, 90, 60],
      sombraArea: SOMBRA,
      pontuais: [luzDoPortal(60, 22), ...luzesDaNoite()],
    },
    ambiente: ambiente({
      topo: "#0b1430",
      horizonte: "#2a3767",
      base: "#141a2c",
      nevoa: "#1f2a4f",
      densidade: 0.004,
      estrelas: true,
      emissores: [brilhoDoPortal(70, 1)],
    }),
  },
}

const estados = Object.values(ESTADOS).map((e) => ({ id: id(), nome: e.nome, luz: e.luz, ambiente: e.ambiente, trilhas: [] }))

// ---------------------------------------------------------------------------
// Câmeras salvas (seção 1.11)
// ---------------------------------------------------------------------------
const ponto = (nome, modo, posicao, alvo, zoom = 1) => ({ id: id(), nome, vista: { modo, posicao, alvo, zoom } })
const OLHO = 1.7
const pontosCamera = [
  ponto("Visão geral", "isometrica", [55, 45, 55], [0, 0, 0], 10),
  // A ficha pede "logo ao sul do Portal, olhando para o norte", mas a narração aprovada diz que
  // o Portal fica ATRÁS dos jogadores, e (0, 1,7, 4) cai em cima dos degraus. Esta versão põe
  // a câmera logo ao norte dos degraus, com o Portal às costas e o Arco das Lanternas à frente.
  ponto("Chegada", "perspectiva", [0, OLHO, -7], [0, 3, -32]),
  ponto("Chegada (como na ficha)", "perspectiva", [0, OLHO, 4], [0, 3, -32]),
  ponto("O Portal", "perspectiva", [0, 1.2, 10], [0, 3, 0]),
  ponto("O painel", "perspectiva", [12, OLHO, 2], [20, 2, 0]),
  // 10 m para dentro da praça a partir de cada arco, olhando o arco e a rua além dele
  ponto("Arco norte (Lanternas)", "perspectiva", [0, OLHO, -22], [0, 3.5, -45]),
  ponto("Arco sul (Pão)", "perspectiva", [0, OLHO, 22], [0, 3.5, 45]),
  ponto("Arco leste (Fitas)", "perspectiva", [22, OLHO, 0], [45, 3.5, 0]),
  ponto("Arco oeste (Primeira Guarda)", "perspectiva", [-22, OLHO, 0], [-45, 3.5, 0]),
]
const vista = pontosCamera[0].vista

const cena = {
  versao: 1,
  id: randomUUID(),
  nome: "Cidade dos Começos — Praça Central",
  salvoEm: new Date().toISOString(),
  objetos,
  grupos,
  pontosCamera,
  cartoes: [],
  trilhas: [],
  modoCamera: "isometrica",
  vista,
  // a cena abre no estado "Chegada (manhã)"
  luz: structuredClone(ESTADOS.chegada.luz),
  ambiente: structuredClone(ESTADOS.chegada.ambiente),
  terreno: { corBase: COR.grama, pintura: await pinturaDoChao(), tamanho: TAMANHO_TERRENO },
  estados,
}

writeFileSync(SAIDA, JSON.stringify(cena, null, 1))
const porQuadrante = grupos.map((g) => `${g.nome}: ${objetos.filter((o) => o.grupoId === g.id).length}`)
console.log(`${objetos.length} objetos (${colocadas.length} casas) em ${SAIDA}`)
console.log(porQuadrante.join("\n"))
