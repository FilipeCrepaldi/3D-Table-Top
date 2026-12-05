// Gera os modelos próprios da Cidade dos Começos em public/models/cidade/*.glb.
//
//   node scripts/cidade/modelos.mjs
//
// São peças que os pacotes do Quaternius não têm (Portal, painel de missões, arcos...).
// Tudo é low poly e em cores chapadas, seguindo a paleta do guia de estilo do RPG.
// Medidas em metros. Cada modelo tem a frente voltada para +Z e a origem no chão.
import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { material, parte, salvarModelo, THREE } from "./gltf.mjs"
import { gerarTexturas } from "./texturas.mjs"

const SAIDA = "public/models/cidade"
// começa do zero (as casas são refeitas logo depois por casas.mjs)
rmSync(SAIDA, { recursive: true, force: true })
mkdirSync(SAIDA, { recursive: true })
await gerarTexturas(join(SAIDA, "texturas"))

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

// Pedra com textura do pacote medieval, para as peças combinarem com as casas.
// "Brick" (blocos de pedra) já tem a cor da pedra comum; "Plaster" é a pedra clara e lisa.
const M = {
  pedraClara: material("PedraClara", "#FFFFFF", { textura: "cidade:PedraClara", metrosPorTextura: 2.4 }),
  pedraComum: material("PedraComum", "#FFFFFF", { textura: "Brick", metrosPorTextura: 2.5 }),
  pedraEscura: material("PedraEscura", "#FFFFFF", { textura: "cidade:PedraEscura", metrosPorTextura: 2.4 }),
  // O Portal é do "sistema": pedra polida, mais lisa e precisa que a arquitetura da cidade
  portalPedra: material("PortalPedra", "#FFFFFF", { textura: "cidade:PedraPolida", metrosPorTextura: 6, rugosidade: 0.45, liso: true }),
  portalDegrau: material("PortalDegrau", "#FFFFFF", { textura: "cidade:PedraClara", metrosPorTextura: 3 }),
  // metal claro e frio; sem mapa de reflexo na cena, metal "de verdade" sairia quase preto
  portalMetal: material("PortalMetal", "#B4C3D0", { rugosidade: 0.4, metal: 0.25, liso: true }),
  // opaco: enquanto o Labirinto não for vencido, nada aparece através do Portal (regra aprovada)
  portalBrilho: material("PortalBrilho", "#FFFFFF", { semLuz: true, duasFaces: true }),
  painelFundo: material("PainelFundo", "#2E2A28", { rugosidade: 0.8 }),
  painelTexto: material("PainelTexto", "#E8E2D0", { emissiva: "#E8E2D0", forca: 0.55 }),
}

const modelos = [] // { arquivo, nome, tipo } para o catálogo

async function gerar(arquivo, nome, tipo, partes) {
  const ext = await salvarModelo(join(SAIDA, arquivo), arquivo, partes)
  modelos.push({ arquivo, nome, tipo, ext })
  console.log(`  ${arquivo}${ext}`)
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
    partes.push(parte(new THREE.CylinderGeometry(raio, raio, 0.3, SEG), M.portalDegrau, { pos: [0, base + 0.15, 0] }))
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
  // oito luvas de metal embutidas no anel, cada uma com dois filetes finos nas bordas
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8
    const ARCO = 0.11 // largura da luva, em radianos
    const luva = new THREE.TorusGeometry(R, TUBO + 0.025, 16, 6, ARCO)
    partes.push(parte(luva, M.portalMetal, { pos: [0, CY, 0], rot: [0, 0, a - ARCO / 2] }))
    for (const borda of [-ARCO / 2 - 0.02, ARCO / 2 + 0.005]) {
      const filete = new THREE.TorusGeometry(R, TUBO + 0.012, 16, 2, 0.015)
      partes.push(parte(filete, M.portalMetal, { pos: [0, CY, 0], rot: [0, 0, a + borda] }))
    }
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
const ARCO_TOPO = 7.3 // igual a medidas.mjs

async function arco() {
  const partes = []
  const ABERTURA = 6
  const PILAR = 1.1
  const ALTURA = 7
  const PROF = 1.4
  const RAIO = ABERTURA / 2
  const NASCENCA = ALTURA - 0.8 - RAIO // onde a curva começa (topo da abertura a 6,2 m)

  // Contorno em "U invertido" (um polígono só, sem furo): assim não sobra face no chão do vão
  const meia = ABERTURA / 2 + PILAR
  const contorno = new THREE.Shape()
  contorno.moveTo(-meia, 0)
  contorno.lineTo(-RAIO, 0)
  contorno.lineTo(-RAIO, NASCENCA)
  for (let i = 1; i < 24; i++) {
    const a = Math.PI - (i / 24) * Math.PI
    contorno.lineTo(Math.cos(a) * RAIO, NASCENCA + Math.sin(a) * RAIO)
  }
  contorno.lineTo(RAIO, NASCENCA)
  contorno.lineTo(RAIO, 0)
  contorno.lineTo(meia, 0)
  contorno.lineTo(meia, ALTURA)
  contorno.lineTo(-meia, ALTURA)
  contorno.closePath()

  const corpo = new THREE.ExtrudeGeometry(contorno, { depth: PROF, bevelEnabled: false })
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

// ---------------------------------------------------------------------------
// Materiais dos objetos pequenos (cores chapadas da paleta)
// ---------------------------------------------------------------------------
const P = {
  ferro: material("Ferro", "#33302D", { rugosidade: 0.6, metal: 0.3 }),
  vidroQuente: material("VidroQuente", "#FFD58A", { emissiva: "#FFC46A", forca: 0.7, rugosidade: 0.3 }),
  madeiraClara: material("MadeiraClara", COR.madeiraClara),
  madeiraEscura: material("MadeiraEscura", COR.madeiraEscura),
  vime: material("Vime", "#B58B55"),
  pao: material("Pao", "#C98B4B"),
  paoClaro: material("PaoClaro", "#E2B67A"),
  corda: material("Corda", "#CDB892"),
  palha: material("Palha", "#D9B85E"),
  serapilheira: material("Serapilheira", "#BFA77E"),
  ardosia: material("Ardosia", "#262B2A", { rugosidade: 0.95 }),
  giz: material("Giz", "#EEEDE6", { emissiva: "#EEEDE6", forca: 0.15 }),
  terra: material("Terra", "#5A4330"),
  folha: material("Folha", "#5F9A4A"),
  relevo: material("Relevo", "#8E857A", { rugosidade: 0.95 }),
  // tecidos (as cores de destaque do guia: usar pouco, só onde o documento pede)
  panoVermelho: material("PanoVermelho", "#C8553D"),
  panoAmarelo: material("PanoAmarelo", "#E9B949"),
  panoAzul: material("PanoAzul", "#3E7CB1"),
  panoVerde: material("PanoVerde", "#6A9F58"),
  panoBranco: material("PanoBranco", "#F2EEE6"),
  panoRosa: material("PanoRosa", "#D98BA0"),
}

/** Forma 2D a partir de uma lista de pontos [x, y]. */
function forma(pontos) {
  const f = new THREE.Shape()
  pontos.forEach(([x, y], i) => (i ? f.lineTo(x, y) : f.moveTo(x, y)))
  f.closePath()
  return f
}
function furo(pontos) {
  const f = new THREE.Path()
  pontos.forEach(([x, y], i) => (i ? f.lineTo(x, y) : f.moveTo(x, y)))
  f.closePath()
  return f
}
function elipse(cx, cy, rx, ry, rot = 0, n = 28) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    const x = Math.cos(a) * rx
    const y = Math.sin(a) * ry
    return [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]
  })
}
function retangulo(cx, cy, l, a, rot = 0) {
  return [
    [-l / 2, -a / 2],
    [l / 2, -a / 2],
    [l / 2, a / 2],
    [-l / 2, a / 2],
  ].map(([x, y]) => [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)])
}
const extrudar = (f, profundidade) => new THREE.ExtrudeGeometry(f, { depth: profundidade, bevelEnabled: false })

// ---------------------------------------------------------------------------
// Símbolos dos arcos (seção 1.6): medalhão de pedra com o símbolo em relevo, nas duas faces
// ---------------------------------------------------------------------------
// Origem: no topo da cornija do arco (y = ARCO_TOPO na cena). Medalhão de 1,8 m.
const SIMBOLOS = {
  // lanterna: argola, telhado, corpo com janela e chama, base
  Lanterna: () => {
    const corpo = forma(retangulo(0, -0.02, 0.5, 0.62))
    corpo.holes.push(furo(retangulo(-0.105, -0.02, 0.17, 0.46)), furo(retangulo(0.105, -0.02, 0.17, 0.46)))
    const argola = forma(elipse(0, 0.6, 0.11, 0.11))
    argola.holes.push(furo(elipse(0, 0.6, 0.06, 0.06)))
    return [
      { f: corpo, d: 0.07 },
      { f: forma([[-0.34, 0.3], [0.34, 0.3], [0.12, 0.5], [-0.12, 0.5]]), d: 0.07 },
      { f: argola, d: 0.07 },
      { f: forma(retangulo(0, -0.38, 0.6, 0.1)), d: 0.07 },
      { f: forma([[0, 0.16], [0.07, -0.02], [0.05, -0.12], [-0.05, -0.12], [-0.07, -0.02]]), d: 0.04 },
    ]
  },
  // pão: filão oval com três cortes diagonais
  Pao: () => {
    const filao = forma(elipse(0, 0, 0.62, 0.3))
    for (const x of [-0.28, 0, 0.28]) filao.holes.push(furo(retangulo(x, 0.04, 0.05, 0.3, -0.5)))
    return [{ f: filao, d: 0.08 }]
  },
  // fita: laço com duas alças, nó e duas pontas
  Fita: () => {
    const alcaE = forma(elipse(-0.3, 0.12, 0.3, 0.17, 0.25))
    alcaE.holes.push(furo(elipse(-0.3, 0.12, 0.17, 0.07, 0.25)))
    const alcaD = forma(elipse(0.3, 0.12, 0.3, 0.17, -0.25))
    alcaD.holes.push(furo(elipse(0.3, 0.12, 0.17, 0.07, -0.25)))
    return [
      { f: alcaE, d: 0.07 },
      { f: alcaD, d: 0.07 },
      { f: forma([[-0.06, 0.06], [-0.18, -0.25], [-0.42, -0.58], [-0.3, -0.5], [-0.24, -0.62], [0.0, 0.0]]), d: 0.06 },
      { f: forma([[0.06, 0.06], [0.18, -0.25], [0.42, -0.58], [0.3, -0.5], [0.24, -0.62], [0.0, 0.0]]), d: 0.06 },
      { f: forma(elipse(0, 0.08, 0.11, 0.1)), d: 0.1 },
    ]
  },
  // espada cruzada com escudo: a espada atravessa na diagonal, o escudo vai na frente
  EspadaEscudo: () => {
    const a = Math.PI / 4
    const ponto = (d) => [Math.cos(a) * d, Math.sin(a) * d]
    const escudo = []
    for (let i = 0; i <= 12; i++) {
      const t = i / 12
      escudo.push([0.34 - t * 0.34, -0.04 - Math.sin((t * Math.PI) / 2) * 0.46])
    }
    for (let i = 1; i <= 12; i++) {
      const t = i / 12
      escudo.push([-t * 0.34, -0.5 + Math.cos((t * Math.PI) / 2) * 0.46])
    }
    escudo.push([-0.34, 0.32], [0.34, 0.32])
    return [
      { f: forma(retangulo(...ponto(0.18), 1.05, 0.09, a)), d: 0.05 }, // lâmina
      { f: forma(retangulo(...ponto(0.18 + 0.56), 0.09, 0.09, a)), d: 0.05 }, // ponta
      { f: forma(retangulo(...ponto(-0.38), 0.07, 0.36, a)), d: 0.06 }, // guarda
      { f: forma(retangulo(...ponto(-0.5), 0.2, 0.06, a)), d: 0.06 }, // cabo
      { f: forma(elipse(...ponto(-0.64), 0.06, 0.06)), d: 0.06 }, // pomo
      { f: forma(escudo.map(([x, y]) => [x, y + 0.05])), d: 0.1, z: 0.05 }, // escudo, à frente
    ]
  },
}

async function simbolo(nome, rotulo) {
  const partes = []
  const R = 0.9
  const ESP = 0.36
  const CY = 0.3 + R // o medalhão fica sobre um pedestal de 0,3 m
  partes.push(parte(new THREE.BoxGeometry(1.3, 0.3, 0.7), M.pedraClara, { pos: [0, 0.15, 0] }))
  partes.push(parte(new THREE.CylinderGeometry(R, R, ESP, 40), M.pedraClara, { pos: [0, CY, 0], rot: [Math.PI / 2, 0, 0] }))
  partes.push(parte(new THREE.TorusGeometry(R - 0.06, 0.05, 6, 40), M.pedraComum, { pos: [0, CY, ESP / 2] }))
  partes.push(parte(new THREE.TorusGeometry(R - 0.06, 0.05, 6, 40), M.pedraComum, { pos: [0, CY, -ESP / 2] }))
  for (const lado of [1, -1]) {
    for (const p of SIMBOLOS[nome]()) {
      const g = extrudar(p.f, p.d)
      // na face de trás o símbolo é espelhado para ler igual dos dois lados
      partes.push(
        parte(g, P.relevo, {
          pos: [0, CY, lado * (ESP / 2 + (p.z ?? 0))],
          rot: lado > 0 ? [0, 0, 0] : [0, Math.PI, 0],
        }),
      )
    }
  }
  await gerar(`Simbolo_${nome}`, `Símbolo do arco: ${rotulo}`, "Símbolo", partes)
}

// ---------------------------------------------------------------------------
// Objetos de rua (seções 1.6 a 1.8)
// ---------------------------------------------------------------------------

// Lanterna de ferro com vidro quente. Origem no topo do suporte; pendurada 0,55 m à frente.
function partesLanterna(x, y, z) {
  return [
    parte(new THREE.BoxGeometry(0.26, 0.34, 0.26), P.vidroQuente, { pos: [x, y - 0.42, z] }),
    parte(new THREE.ConeGeometry(0.24, 0.18, 4), P.ferro, { pos: [x, y - 0.16, z], rot: [0, Math.PI / 4, 0] }),
    parte(new THREE.BoxGeometry(0.3, 0.04, 0.3), P.ferro, { pos: [x, y - 0.61, z] }),
    ...[-1, 1].flatMap((a) =>
      [-1, 1].map((b) => parte(new THREE.BoxGeometry(0.03, 0.38, 0.03), P.ferro, { pos: [x + a * 0.13, y - 0.42, z + b * 0.13] })),
    ),
    parte(new THREE.TorusGeometry(0.05, 0.012, 6, 12), P.ferro, { pos: [x, y - 0.04, z] }),
  ]
}

async function lanternaParede() {
  const partes = [
    parte(new THREE.BoxGeometry(0.16, 0.22, 0.04), P.ferro, { pos: [0, 0, 0.02] }), // placa na parede
    parte(new THREE.BoxGeometry(0.04, 0.04, 0.6), P.ferro, { pos: [0, 0, 0.3] }), // braço
    parte(new THREE.BoxGeometry(0.03, 0.03, 0.5), P.ferro, { pos: [0, -0.18, 0.2], rot: [-0.62, 0, 0] }), // mão-francesa
    ...partesLanterna(0, 0, 0.55),
  ]
  await gerar("Lanterna_Parede", "Lanterna de parede", "Luz", partes)
}

async function posteLanterna() {
  const partes = [
    parte(new THREE.BoxGeometry(0.5, 0.4, 0.5), M.pedraComum, { pos: [0, 0.2, 0] }),
    parte(new THREE.CylinderGeometry(0.08, 0.1, 3.3, 8), P.ferro, { pos: [0, 0.4 + 1.65, 0] }),
    parte(new THREE.BoxGeometry(0.04, 0.04, 0.6), P.ferro, { pos: [0, 3.55, 0.27] }),
    parte(new THREE.BoxGeometry(0.03, 0.03, 0.42), P.ferro, { pos: [0, 3.4, 0.16], rot: [-0.7, 0, 0] }),
    ...partesLanterna(0, 3.55, 0.55),
  ]
  await gerar("Poste_Lanterna", "Poste com lanterna", "Luz", partes)
}

// Banco com cestos de pão (indício do Distrito Gastronômico)
async function cestosDePao() {
  const partes = [
    parte(new THREE.BoxGeometry(1.3, 0.08, 0.45), P.madeiraClara, { pos: [0, 0.45, 0] }),
    ...[-0.55, 0.55].map((x) => parte(new THREE.BoxGeometry(0.08, 0.45, 0.4), P.madeiraClara, { pos: [x, 0.225, 0] })),
  ]
  const cesto = (x, z, s) => {
    partes.push(parte(new THREE.CylinderGeometry(0.3 * s, 0.24 * s, 0.22 * s, 12), P.vime, { pos: [x, 0.49 + 0.11 * s, z] }))
    partes.push(parte(new THREE.TorusGeometry(0.3 * s, 0.03, 6, 16), P.vime, { pos: [x, 0.49 + 0.22 * s, z], rot: [Math.PI / 2, 0, 0] }))
    const paes = [
      [-0.1, 0.05, 0.3],
      [0.1, -0.06, -0.4],
      [0.0, 0.1, 1.2],
    ]
    for (const [dx, dz, r] of paes) {
      partes.push(
        parte(new THREE.SphereGeometry(0.13 * s, 10, 6), P.pao, {
          pos: [x + dx * s, 0.49 + 0.24 * s, z + dz * s],
          rot: [0, r, 0],
          escala: [1.5, 0.7, 1],
        }),
      )
    }
  }
  cesto(-0.32, 0, 1)
  cesto(0.34, 0.02, 0.85)
  // um cesto no chão, com bisnagas em pé
  partes.push(parte(new THREE.CylinderGeometry(0.24, 0.2, 0.4, 12), P.vime, { pos: [0.95, 0.2, 0.15] }))
  for (const [dx, dz, inc] of [
    [-0.06, 0, 0.15],
    [0.06, 0.04, -0.2],
    [0, -0.07, 0.05],
  ]) {
    partes.push(parte(new THREE.CapsuleGeometry(0.045, 0.45, 4, 8), P.paoClaro, { pos: [0.95 + dx, 0.55, 0.15 + dz], rot: [inc, 0, inc] }))
  }
  await gerar("Cestos_Pao", "Banco com cestos de pão", "Comércio", partes)
}

// Varal com roupas coloridas: corda de 10 m no eixo X (origem no meio da corda), com barriga.
async function varal() {
  const partes = []
  const L = 10
  const BARRIGA = 0.35
  const altura = (x) => -BARRIGA * (1 - (2 * x / L) ** 2)
  const N = 10
  for (let i = 0; i < N; i++) {
    const x0 = -L / 2 + (i * L) / N
    const x1 = x0 + L / N
    const y0 = altura(x0)
    const y1 = altura(x1)
    const comp = Math.hypot(x1 - x0, y1 - y0)
    partes.push(
      parte(new THREE.CylinderGeometry(0.012, 0.012, comp, 5), P.corda, {
        pos: [(x0 + x1) / 2, (y0 + y1) / 2, 0],
        rot: [0, 0, Math.PI / 2 + Math.atan2(y1 - y0, x1 - x0)],
      }),
    )
  }
  const panos = [P.panoVermelho, P.panoAmarelo, P.panoAzul, P.panoBranco, P.panoVerde, P.panoRosa, P.panoAzul]
  let x = -L / 2 + 1.1
  let i = 0
  while (x < L / 2 - 1) {
    const pano = panos[i % panos.length]
    const y = altura(x)
    const tipo = i % 3
    if (tipo === 0) {
      // camisa: corpo e mangas
      partes.push(parte(new THREE.BoxGeometry(0.5, 0.6, 0.02), pano, { pos: [x, y - 0.32, 0] }))
      partes.push(parte(new THREE.BoxGeometry(0.85, 0.16, 0.02), pano, { pos: [x, y - 0.1, 0] }))
      x += 0.95
    } else if (tipo === 1) {
      // calça
      partes.push(parte(new THREE.BoxGeometry(0.42, 0.18, 0.02), pano, { pos: [x, y - 0.1, 0] }))
      for (const d of [-0.12, 0.12]) partes.push(parte(new THREE.BoxGeometry(0.17, 0.62, 0.02), pano, { pos: [x + d, y - 0.48, 0] }))
      x += 0.7
    } else {
      // toalha / lençol
      partes.push(parte(new THREE.BoxGeometry(0.7, 0.75, 0.02), pano, { pos: [x, y - 0.38, 0] }))
      x += 0.9
    }
    // pregadores
    partes.push(parte(new THREE.BoxGeometry(0.03, 0.07, 0.03), P.madeiraClara, { pos: [x - 0.5, altura(x - 0.5) - 0.02, 0] }))
    i++
  }
  // ganchos nas pontas
  for (const lado of [-1, 1]) partes.push(parte(new THREE.TorusGeometry(0.06, 0.015, 6, 10), P.ferro, { pos: [lado * L / 2, 0, 0] }))
  await gerar("Varal", "Varal com roupas (10 m)", "Varal", partes)
}

// Lousa preta de parede, com moldura de madeira e anotações de giz. Origem na parede.
async function lousa() {
  const partes = [
    parte(new THREE.BoxGeometry(1.3, 0.95, 0.05), P.ardosia, { pos: [0, 0, 0.04] }),
    parte(new THREE.BoxGeometry(1.42, 0.07, 0.08), P.madeiraClara, { pos: [0, 0.5, 0.05] }),
    parte(new THREE.BoxGeometry(1.42, 0.07, 0.08), P.madeiraClara, { pos: [0, -0.5, 0.05] }),
    parte(new THREE.BoxGeometry(0.07, 1.07, 0.08), P.madeiraClara, { pos: [0.68, 0, 0.05] }),
    parte(new THREE.BoxGeometry(0.07, 1.07, 0.08), P.madeiraClara, { pos: [-0.68, 0, 0.05] }),
    parte(new THREE.BoxGeometry(1.2, 0.04, 0.1), P.madeiraClara, { pos: [0, -0.56, 0.1] }), // aparador do giz
  ]
  const linhas = [0.55, 0.8, 0.7, 0.45, 0.75]
  linhas.forEach((l, i) => partes.push(parte(new THREE.BoxGeometry(l, 0.025, 0.01), P.giz, { pos: [-0.55 + l / 2, 0.32 - i * 0.14, 0.07] })))
  // uma flecha desenhada (aula de rumo)
  partes.push(parte(new THREE.BoxGeometry(0.3, 0.025, 0.01), P.giz, { pos: [0.38, -0.3, 0.07] }))
  partes.push(parte(new THREE.BoxGeometry(0.1, 0.025, 0.01), P.giz, { pos: [0.5, -0.27, 0.07], rot: [0, 0, 0.7] }))
  partes.push(parte(new THREE.BoxGeometry(0.1, 0.025, 0.01), P.giz, { pos: [0.5, -0.33, 0.07], rot: [0, 0, -0.7] }))
  await gerar("Lousa", "Lousa preta de parede", "Educação", partes)
}

// Boneco de treino: poste, braços, corpo de palha amarrado e cabeça de saco
async function bonecoTreino() {
  const partes = [
    parte(new THREE.BoxGeometry(0.9, 0.12, 0.14), P.madeiraEscura, { pos: [0, 0.06, 0] }),
    parte(new THREE.BoxGeometry(0.14, 0.12, 0.9), P.madeiraEscura, { pos: [0, 0.06, 0] }),
    parte(new THREE.CylinderGeometry(0.07, 0.08, 1.95, 8), P.madeiraEscura, { pos: [0, 1.0, 0] }),
    parte(new THREE.CylinderGeometry(0.24, 0.22, 0.75, 10), P.palha, { pos: [0, 1.2, 0] }),
    parte(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 6), P.madeiraEscura, { pos: [0, 1.42, 0], rot: [0, 0, Math.PI / 2] }),
    parte(new THREE.SphereGeometry(0.18, 10, 8), P.serapilheira, { pos: [0, 1.82, 0] }),
  ]
  for (const y of [0.95, 1.2, 1.45]) partes.push(parte(new THREE.TorusGeometry(0.235, 0.02, 5, 14), P.corda, { pos: [0, y, 0], rot: [Math.PI / 2, 0, 0] }))
  for (const x of [-0.55, 0.55]) partes.push(parte(new THREE.CylinderGeometry(0.09, 0.08, 0.3, 8), P.palha, { pos: [x, 1.42, 0], rot: [0, 0, Math.PI / 2] }))
  await gerar("Boneco_Treino", "Boneco de treino", "Treino", partes)
}

async function barril() {
  const perfil = []
  for (let i = 0; i <= 10; i++) {
    const t = i / 10
    perfil.push(new THREE.Vector2(0.3 + Math.sin(t * Math.PI) * 0.06, t * 0.9))
  }
  const partes = [
    parte(new THREE.LatheGeometry(perfil, 14), P.madeiraClara),
    parte(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 14), P.madeiraEscura, { pos: [0, 0.9, 0] }),
  ]
  for (const t of [0.12, 0.5, 0.88]) {
    const r = 0.3 + Math.sin(t * Math.PI) * 0.06 + 0.01
    partes.push(parte(new THREE.TorusGeometry(r, 0.018, 5, 18), P.ferro, { pos: [0, t * 0.9, 0], rot: [Math.PI / 2, 0, 0] }))
  }
  await gerar("Barril", "Barril", "Barril", partes)
}

async function saco() {
  const partes = [
    parte(new THREE.SphereGeometry(0.3, 10, 8), P.serapilheira, { pos: [0, 0.32, 0], escala: [1.05, 1.1, 0.85] }),
    parte(new THREE.ConeGeometry(0.14, 0.22, 8), P.serapilheira, { pos: [0, 0.72, 0] }),
    parte(new THREE.TorusGeometry(0.08, 0.02, 5, 10), P.corda, { pos: [0, 0.64, 0], rot: [Math.PI / 2, 0, 0] }),
  ]
  await gerar("Saco", "Saco de grãos", "Saco", partes)
}

// Floreira de madeira com flores; para encostar nas fachadas
async function floreira() {
  const partes = [
    parte(new THREE.BoxGeometry(1.2, 0.4, 0.42), P.madeiraEscura, { pos: [0, 0.2, 0] }),
    parte(new THREE.BoxGeometry(1.1, 0.04, 0.34), P.terra, { pos: [0, 0.39, 0] }),
  ]
  const cores = [P.panoVermelho, P.panoAmarelo, P.panoRosa, P.panoBranco, P.panoAmarelo, P.panoRosa, P.panoVermelho]
  for (let i = 0; i < 7; i++) {
    const x = -0.45 + i * 0.15
    const z = (i % 2 ? 0.07 : -0.07)
    partes.push(parte(new THREE.SphereGeometry(0.13, 6, 5), P.folha, { pos: [x, 0.47, z], escala: [1, 0.7, 1] }))
    partes.push(parte(new THREE.IcosahedronGeometry(0.06, 0), cores[i], { pos: [x + 0.02, 0.58, z - 0.02] }))
  }
  await gerar("Floreira", "Floreira com flores", "Flor", partes)
}

await portal()
await painel()
await arco()
await simbolo("Lanterna", "lanterna (Arco das Lanternas)")
await simbolo("Pao", "pão (Arco do Pão)")
await simbolo("Fita", "fita (Arco das Fitas)")
await simbolo("EspadaEscudo", "espada com escudo (Arco da Primeira Guarda)")
await lanternaParede()
await posteLanterna()
await cestosDePao()
await varal()
await lousa()
await bonecoTreino()
await barril()
await saco()
await floreira()

writeFileSync(join(SAIDA, "modelos.json"), JSON.stringify(modelos, null, 1))
console.log(`${modelos.length} modelos em ${SAIDA}`)
