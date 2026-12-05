// Gera os modelos próprios da Cidade dos Começos em public/models/cidade/*.glb.
//
//   node scripts/cidade/modelos.mjs
//
// São peças que os pacotes do Quaternius não têm (Portal, painel de missões, arcos...).
// Tudo é low poly e em cores chapadas, seguindo a paleta do guia de estilo do RPG.
// Medidas em metros. Cada modelo tem a frente voltada para +Z e a origem no chão.
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { material, parte, salvarGlb, THREE } from "./gltf.mjs"

const SAIDA = "public/models/cidade"
mkdirSync(SAIDA, { recursive: true })

// ---------------------------------------------------------------------------
// Paleta (guia de estilo, seção 0.1)
// ---------------------------------------------------------------------------
const COR = {
  pedraClara: "#D9CFBF",
  pedraComum: "#A89F94",
  pedraEscura: "#5E5A57",
  madeiraClara: "#C9A27A",
  madeiraEscura: "#5B4030",
  reboco: "#EDE3CF",
  sistema: "#CFE8FF",
}

const M = {
  pedraClara: material("PedraClara", COR.pedraClara),
  pedraComum: material("PedraComum", COR.pedraComum),
  pedraEscura: material("PedraEscura", COR.pedraEscura),
  // O Portal é do "sistema": mais liso e preciso que a arquitetura da cidade
  portalPedra: material("PortalPedra", "#E6E0D6", { rugosidade: 0.55, liso: true }),
  // metal claro e frio; sem mapa de reflexo na cena, metal "de verdade" sairia quase preto
  portalMetal: material("PortalMetal", "#B4C3D0", { rugosidade: 0.4, metal: 0.25, liso: true }),
  // opaco: enquanto o Labirinto não for vencido, nada aparece através do Portal (regra aprovada)
  portalBrilho: material("PortalBrilho", "#FFFFFF", { semLuz: true, duasFaces: true }),
  painelFundo: material("PainelFundo", "#2E2A28", { rugosidade: 0.8 }),
  painelTexto: material("PainelTexto", "#E8E2D0", { emissiva: "#E8E2D0", forca: 0.55 }),
}

const modelos = [] // { arquivo, nome, tipo } para o catálogo

async function gerar(arquivo, nome, tipo, partes) {
  await salvarGlb(join(SAIDA, `${arquivo}.glb`), arquivo, partes)
  modelos.push({ arquivo, nome, tipo })
  console.log(`  ${arquivo}.glb`)
}

// ---------------------------------------------------------------------------
// Portal de teletransporte (seção 1.4)
// ---------------------------------------------------------------------------
// Três degraus circulares (raios 6, 5 e 4 m; topos a 0,3, 0,6 e 0,9 m), anel vertical
// de 6 m de diâmetro sobre o degrau de cima, com a abertura para norte e sul (o anel
// fica no plano XY, então quem passa por ele anda no eixo Z), e o disco de brilho dentro.
async function portal() {
  const partes = []
  const SEG = 64 // bem redondo: o Portal é mais "perfeito" que o resto da cidade

  // Degraus
  ;[
    [6, 0.0],
    [5, 0.3],
    [4, 0.6],
  ].forEach(([raio, base]) => {
    partes.push(parte(new THREE.CylinderGeometry(raio, raio, 0.3, SEG), M.portalPedra, { pos: [0, base + 0.15, 0] }))
    // friso fino de metal na borda de cada degrau
    partes.push(
      parte(new THREE.TorusGeometry(raio, 0.025, 6, SEG), M.portalMetal, { pos: [0, base + 0.3, 0], rot: [Math.PI / 2, 0, 0] }),
    )
  })

  // Anel: diâmetro externo de 6 m, apoiado no topo do degrau 3 (y = 0,9)
  const TUBO = 0.38
  const R = 3 - TUBO // raio da linha central do anel
  const CY = 0.9 + 3 // centro do anel
  partes.push(parte(new THREE.TorusGeometry(R, TUBO, 20, 96), M.portalPedra, { pos: [0, CY, 0] }))

  // Detalhes em metal: dois frisos finos (frente e trás) e oito braçadeiras em volta do anel
  for (const z of [-TUBO * 0.92, TUBO * 0.92]) {
    partes.push(parte(new THREE.TorusGeometry(R, 0.05, 8, 96), M.portalMetal, { pos: [0, CY, z * 0.42] }))
  }
  partes.push(parte(new THREE.TorusGeometry(R - TUBO + 0.04, 0.06, 8, 96), M.portalMetal, { pos: [0, CY, 0] }))
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8
    const braca = new THREE.TorusGeometry(TUBO + 0.04, 0.07, 8, 24)
    // o eixo da braçadeira acompanha a tangente do anel naquele ponto
    partes.push(
      parte(braca, M.portalMetal, {
        pos: [Math.cos(a) * R, CY + Math.sin(a) * R, 0],
        rot: [-Math.PI / 2, 0, a, "ZYX"],
      }),
    )
  }

  // Berço onde o anel encosta no degrau
  partes.push(parte(new THREE.BoxGeometry(1.6, 0.35, 1.1), M.portalPedra, { pos: [0, 0.9 + 0.175, 0] }))
  partes.push(parte(new THREE.BoxGeometry(1.7, 0.05, 1.2), M.portalMetal, { pos: [0, 0.9 + 0.36, 0] }))

  // Disco de brilho: "superfície de um lago iluminado de baixo". Mais claro no centro,
  // azul-claro na borda, com ondas concêntricas bem suaves.
  const ondas = new THREE.RingGeometry(0.01, R - TUBO + 0.02, 96, 12)
  const pos = ondas.attributes.position
  const cores = new Float32Array(pos.count * 3)
  const centro = new THREE.Color("#FFFFFF")
  const meio = new THREE.Color(COR.sistema)
  const borda = new THREE.Color("#A9CFF2")
  const raioMax = R - TUBO
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getY(i)) / raioMax
    const onda = 0.035 * Math.sin(r * Math.PI * 7) // leve variação, como água
    const c = r < 0.55 ? centro.clone().lerp(meio, r / 0.55) : meio.clone().lerp(borda, (r - 0.55) / 0.45)
    c.offsetHSL(0, 0, onda)
    cores.set([c.r, c.g, c.b], i * 3)
  }
  ondas.setAttribute("color", new THREE.Float32BufferAttribute(cores, 3))
  partes.push(parte(ondas, M.portalBrilho, { pos: [0, CY, 0] }))

  await gerar("Portal", "Portal de teletransporte", "Portal", partes)
}

// ---------------------------------------------------------------------------
// Painel de missões (seção 1.5)
// ---------------------------------------------------------------------------
// Moldura de pedra de 4 x 3 m sobre base de pedra de 0,5 m; superfície escura e lisa com
// linhas claras sugerindo texto. Frente para +Z.
async function painel() {
  const partes = []
  const BASE = 0.5
  // base
  partes.push(parte(new THREE.BoxGeometry(4.4, BASE, 1.0), M.pedraComum, { pos: [0, BASE / 2, 0] }))
  // moldura: 4 m de largura por 3 m de altura
  const L = 4
  const A = 3
  const E = 0.32 // espessura da moldura
  partes.push(parte(new THREE.BoxGeometry(E, A, 0.5), M.pedraClara, { pos: [-L / 2 + E / 2, BASE + A / 2, 0] }))
  partes.push(parte(new THREE.BoxGeometry(E, A, 0.5), M.pedraClara, { pos: [L / 2 - E / 2, BASE + A / 2, 0] }))
  partes.push(parte(new THREE.BoxGeometry(L, E, 0.5), M.pedraClara, { pos: [0, BASE + A - E / 2, 0] }))
  partes.push(parte(new THREE.BoxGeometry(L, E, 0.5), M.pedraClara, { pos: [0, BASE + E / 2, 0] }))
  // capitel simples em cima
  partes.push(parte(new THREE.BoxGeometry(L + 0.3, 0.16, 0.62), M.pedraComum, { pos: [0, BASE + A + 0.08, 0] }))
  // superfície
  const SL = L - 2 * E
  const SA = A - 2 * E
  partes.push(parte(new THREE.BoxGeometry(SL, SA, 0.12), M.painelFundo, { pos: [0, BASE + E + SA / 2, 0] }))

  // "texto": blocos de linhas, como avisos lado a lado
  const colunas = 3
  const larguraBloco = (SL - 0.5) / colunas
  let sorte = 7
  const aleatorio = () => ((sorte = (sorte * 16807) % 2147483647) / 2147483647)
  for (let c = 0; c < colunas; c++) {
    const x0 = -SL / 2 + 0.25 + c * larguraBloco + 0.1
    const linhas = 6 + (c % 2)
    for (let l = 0; l < linhas; l++) {
      const comprimento = (larguraBloco - 0.3) * (l === 0 ? 0.6 : 0.65 + aleatorio() * 0.35)
      const y = BASE + E + SA - 0.3 - l * 0.24
      const espessura = l === 0 ? 0.07 : 0.04 // o título de cada aviso é mais grosso
      for (const z of [0.065, -0.065]) {
        partes.push(
          parte(new THREE.BoxGeometry(comprimento, espessura, 0.01), M.painelTexto, {
            pos: [x0 + comprimento / 2, y, z],
          }),
        )
      }
    }
  }
  await gerar("Painel_Missoes", "Painel de missões", "Painel", partes)
}

// ---------------------------------------------------------------------------
// Arco de entrada de distrito (seção 1.6)
// ---------------------------------------------------------------------------
// Abertura de 6 m de largura, 7 m de altura total, em pedra. Frente para +Z.
// O símbolo de cada arco é um modelo à parte, que vai em cima (y = ARCO_TOPO).
export const ARCO_TOPO = 7.3

async function arco() {
  const partes = []
  const ABERTURA = 6
  const PILAR = 1.1
  const ALTURA = 7
  const PROF = 1.4
  const RAIO = ABERTURA / 2
  const NASCENCA = ALTURA - 0.8 - RAIO // onde a curva começa (topo da abertura a 6,2 m)

  const contorno = new THREE.Shape()
  const meia = ABERTURA / 2 + PILAR
  contorno.moveTo(-meia, 0)
  contorno.lineTo(meia, 0)
  contorno.lineTo(meia, ALTURA)
  contorno.lineTo(-meia, ALTURA)
  contorno.closePath()

  const vao = new THREE.Path()
  vao.moveTo(RAIO, 0)
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI
    vao.lineTo(Math.cos(a) * RAIO, NASCENCA + Math.sin(a) * RAIO)
  }
  vao.lineTo(-RAIO, 0)
  contorno.holes.push(vao)

  const corpo = new THREE.ExtrudeGeometry(contorno, { depth: PROF, bevelEnabled: false, curveSegments: 16 })
  partes.push(parte(corpo, M.pedraComum, { pos: [0, 0, -PROF / 2] }))

  // aduelas: anel de pedra clara contornando a curva, um pouco saliente nas duas faces.
  // Montado ponto a ponto (arco de fora e arco de dentro) para a triangulação sair limpa.
  const aduelas = new THREE.Shape()
  const PASSOS = 24
  for (let i = 0; i <= PASSOS; i++) {
    const a = (i / PASSOS) * Math.PI
    const px = Math.cos(a) * (RAIO + 0.55)
    const py = NASCENCA + Math.sin(a) * (RAIO + 0.55)
    if (i === 0) aduelas.moveTo(px, py)
    else aduelas.lineTo(px, py)
  }
  for (let i = PASSOS; i >= 0; i--) {
    const a = (i / PASSOS) * Math.PI
    // 3 cm para dentro do vão: assim a face interna não briga com a do corpo do arco
    aduelas.lineTo(Math.cos(a) * (RAIO - 0.03), NASCENCA + Math.sin(a) * (RAIO - 0.03))
  }
  const anel = new THREE.ExtrudeGeometry(aduelas, { depth: PROF + 0.16, bevelEnabled: false })
  partes.push(parte(anel, M.pedraClara, { pos: [0, 0, -(PROF + 0.16) / 2] }))
  // pedra-chave
  partes.push(parte(new THREE.BoxGeometry(0.7, 0.9, PROF + 0.3), M.pedraClara, { pos: [0, NASCENCA + RAIO + 0.25, 0] }))

  // bases e capitéis dos pilares
  for (const lado of [-1, 1]) {
    const x = lado * (RAIO + PILAR / 2)
    partes.push(parte(new THREE.BoxGeometry(PILAR + 0.3, 0.7, PROF + 0.3), M.pedraClara, { pos: [x, 0.35, 0] }))
    partes.push(parte(new THREE.BoxGeometry(PILAR + 0.2, 0.25, PROF + 0.2), M.pedraClara, { pos: [x, NASCENCA, 0] }))
  }
  // cornija no topo
  partes.push(parte(new THREE.BoxGeometry(2 * meia + 0.4, 0.3, PROF + 0.3), M.pedraClara, { pos: [0, ALTURA + 0.15, 0] }))

  await gerar("Arco", "Arco de entrada", "Arco", partes)
}

await portal()
await painel()
await arco()

writeFileSync(join(SAIDA, "modelos.json"), JSON.stringify(modelos, null, 1))
console.log(`${modelos.length} modelos em ${SAIDA}`)
