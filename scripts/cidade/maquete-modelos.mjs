// Modelos leves da maquete da Cidade dos Começos (Cena 2), em public/models/cidade/.
//
//   node scripts/cidade/maquete-modelos.mjs      (roda depois de modelos.mjs)
//
// A maquete precisa rodar em computadores sem placa de vídeo dedicada (seção 2.1). Por isso
// as casas daqui não usam as peças do Medieval Village (umas 25 mil faces cada): são caixas
// com telhado, porta e janelas, em cores chapadas da paleta, com algumas centenas de faces.
// As mesmas poucas casas se repetem pela cidade inteira; só os marcos têm modelo próprio.
//
// Convenção: frente (porta) para +Z, origem no centro da planta, no chão. Metros.
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { material, parte, salvarModelo, THREE } from "./gltf.mjs"
import { CHAMINE, COLINA, ESCADARIA, LARGO, TORRE_TOPO, VAPOR_TERMAS } from "./maquete-medidas.mjs"

const SAIDA = "public/models/cidade"
const PI = Math.PI

// ---------------------------------------------------------------------------
// Materiais (paleta do guia de estilo, seção 0.1)
// ---------------------------------------------------------------------------
const M = {
  reboco: material("Reboco", "#EDE3CF"),
  madeiraClara: material("MadeiraClara", "#C9A27A"),
  madeiraEscura: material("MadeiraEscura", "#5B4030"),
  pedraClara: material("PedraClara", "#D9CFBF"),
  pedraComum: material("PedraComum", "#A89F94"),
  pedraEscura: material("PedraEscura", "#5E5A57"),
  telha: material("Telha", "#A0523A"),
  ardosia: material("Ardosia", "#4A3B33"),
  janela: material("Janela", "#3A3431", { rugosidade: 0.5 }),
  vaoEscuro: material("VaoEscuro", "#241E1B", { rugosidade: 1 }),
  portaAzul: material("PortaAzul", "#1F5FBF", { rugosidade: 0.6 }),
  bronze: material("Bronze", "#B07B3E", { rugosidade: 0.45, metal: 0.35, liso: true }),
  ferro: material("Ferro", "#33302D", { rugosidade: 0.6, metal: 0.3 }),
  ferroLiso: material("FerroLiso", "#3A3633", { rugosidade: 0.55, metal: 0.3, liso: true }),
  ensopado: material("Ensopado", "#7A4E2C"),
  agua: material("Agua", "#6FA8B8", { rugosidade: 0.15 }),
  brasa: material("Brasa", "#B8461A", { emissiva: "#FF6A1A", forca: 0.9 }),
  terracota: material("Terracota", "#B5653E"),
  terra: material("Terra", "#8B6B4A"),
  terraEscura: material("TerraEscura", "#5A4330"),
  grama: material("Grama", "#7FB069"),
  folha: material("Folha", "#5F9A4A"),
  erva: material("Erva", "#7DBA5A"),
  giz: material("Giz", "#F2EEE6"),
  // cores de destaque: só onde o documento pede (toldos da feira, fitas, cercas da horta)
  vermelho: material("Vermelho", "#C8553D"),
  laranja: material("Laranja", "#E08A3C"),
  amarelo: material("Amarelo", "#E9B949"),
  verde: material("Verde", "#6A9F58"),
  azul: material("Azul", "#3E7CB1"),
  anil: material("Anil", "#4B4E9E"),
  violeta: material("Violeta", "#8A5A9E"),
  rosa: material("Rosa", "#D98BA0"),
  branco: material("Branco", "#F2EEE6"),
}

const modelos = []
async function gerar(arquivo, nome, tipo, partes) {
  const ext = await salvarModelo(join(SAIDA, arquivo), arquivo, partes)
  modelos.push({ arquivo, nome, tipo, ext })
  console.log(`  ${arquivo}${ext}`)
}

// ---------------------------------------------------------------------------
// Ajudantes de forma
// ---------------------------------------------------------------------------
const caixa = (l, a, p, mat, pos, rot) => parte(new THREE.BoxGeometry(l, a, p), mat, { pos, rot })

function forma(pontos) {
  const f = new THREE.Shape()
  pontos.forEach(([x, y], i) => (i ? f.lineTo(x, y) : f.moveTo(x, y)))
  f.closePath()
  return f
}

/** Prisma: perfil 2D (x, y) extrudado ao longo de Z, centrado em Z. */
function prisma(pontos, profundidade) {
  const g = new THREE.ExtrudeGeometry(forma(pontos), { depth: profundidade, bevelEnabled: false })
  g.translate(0, 0, -profundidade / 2)
  return g
}

/**
 * Telhado de duas águas. eixo "z": cumeeira de frente para trás (empena na fachada);
 * eixo "x": cumeeira de lado a lado (a água do telhado cai para a fachada).
 */
function telhado(W, D, h, mat, y, { eixo = "z", beiral = 0.4 } = {}) {
  if (eixo === "z") {
    const g = prisma([[-W / 2 - beiral, 0], [W / 2 + beiral, 0], [0, h]], D + 2 * beiral)
    return parte(g, mat, { pos: [0, y, 0] })
  }
  const g = prisma([[-D / 2 - beiral, 0], [D / 2 + beiral, 0], [0, h]], W + 2 * beiral)
  return parte(g, mat, { pos: [0, y, 0], rot: [0, PI / 2, 0] })
}

/**
 * Casa genérica: corpo, telhado, porta, janelas e, se pedido, faixa de madeira e chaminé.
 * Devolve a lista de partes.
 */
function casa({
  W,
  D,
  andares = 2,
  alturaAndar = 3.1,
  parede = M.reboco,
  terreo = null, // material do térreo, se diferente
  cobertura = M.telha,
  alturaTelhado = 3,
  eixo = "z",
  porta = M.madeiraEscura,
  portaL = 1.2,
  portaA = 2.3,
  faixa = false,
  chamine = null, // [x, y, z] da boca da chaminé
  janelasLaterais = true,
}) {
  const H = andares * alturaAndar
  const partes = []
  if (terreo) {
    partes.push(caixa(W, alturaAndar, D, terreo, [0, alturaAndar / 2, 0]))
    partes.push(caixa(W, H - alturaAndar, D, parede, [0, alturaAndar + (H - alturaAndar) / 2, 0]))
  } else {
    partes.push(caixa(W, H, D, parede, [0, H / 2, 0]))
  }
  partes.push(telhado(W, D, alturaTelhado, cobertura, H, { eixo }))
  // porta
  partes.push(caixa(portaL, portaA, 0.12, porta, [0, portaA / 2, D / 2 + 0.03]))
  partes.push(caixa(portaL + 0.3, 0.18, 0.16, M.madeiraEscura, [0, portaA + 0.09, D / 2 + 0.05]))
  // janelas: na frente (evitando a porta), atrás e nas laterais
  const passo = 2.4
  const posicoes = (largura) => {
    const n = Math.max(1, Math.floor(largura / passo))
    return [...Array(n).keys()].map((i) => -largura / 2 + (largura / n) * (i + 0.5))
  }
  for (let a = 0; a < andares; a++) {
    const y = a * alturaAndar + alturaAndar * 0.58
    for (const x of posicoes(W)) {
      if (!(a === 0 && Math.abs(x) < portaL)) partes.push(caixa(0.8, 1.05, 0.1, M.janela, [x, y, D / 2 + 0.02]))
      partes.push(caixa(0.8, 1.05, 0.1, M.janela, [x, y, -D / 2 - 0.02]))
    }
    if (janelasLaterais) {
      for (const z of posicoes(D)) {
        partes.push(caixa(0.1, 1.05, 0.8, M.janela, [W / 2 + 0.02, y, z]))
        partes.push(caixa(0.1, 1.05, 0.8, M.janela, [-W / 2 - 0.02, y, z]))
      }
    }
  }
  if (faixa && andares > 1) {
    partes.push(caixa(W + 0.12, 0.22, D + 0.12, M.madeiraEscura, [0, alturaAndar, 0]))
    // cantos de madeira no andar de cima (enxaimel simplificado)
    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      partes.push(caixa(0.22, H - alturaAndar, 0.22, M.madeiraEscura, [(x * W) / 2, alturaAndar + (H - alturaAndar) / 2, (z * D) / 2]))
    }
  }
  if (chamine) {
    const [x, yTopo, z] = chamine
    const base = H - 0.5
    partes.push(caixa(0.8, yTopo - base, 0.8, M.pedraComum, [x, base + (yTopo - base) / 2, z]))
    partes.push(caixa(0.95, 0.2, 0.95, M.pedraEscura, [x, yTopo - 0.1, z]))
  }
  return partes
}

// ---------------------------------------------------------------------------
// Casas genéricas (repetidas pela cidade)
// ---------------------------------------------------------------------------
await gerar("Casa_Simples_Reboco", "Casa simples de reboco (maquete)", "Casa", casa({ W: 7, D: 6, faixa: true }))
await gerar(
  "Casa_Simples_Madeira",
  "Casa simples de madeira clara (maquete)",
  "Casa",
  [
    ...casa({ W: 6, D: 6, parede: M.madeiraClara, terreo: M.pedraComum }),
    // plantas nas janelas de cima (Rua do Orvalho, Rua dos Varais)
    ...[-1.5, 1.5].map((x) => caixa(1.1, 0.35, 0.4, M.folha, [x, 3.1 + 1.0, 3.2])),
  ],
)
await gerar(
  "Casa_Simples_Baixa",
  "Casa térrea com chaminé (maquete)",
  "Casa",
  casa({ W: 6, D: 5, andares: 1, alturaAndar: 3.2, cobertura: M.ardosia, alturaTelhado: 2.4, chamine: CHAMINE.Casa_Simples_Baixa }),
)

// ---------------------------------------------------------------------------
// Norte — Distrito Comercial (seção 2.4)
// ---------------------------------------------------------------------------

// Oficina da Ladeira das Centelhas: pedra robusta, chaminé e brilho alaranjado na porta
await gerar("Oficina_Pedra", "Oficina de pedra com forno aceso", "Oficina", [
  ...casa({
    W: 8,
    D: 7,
    andares: 1,
    alturaAndar: 4.5,
    parede: M.pedraComum,
    cobertura: M.ardosia,
    alturaTelhado: 2.6,
    eixo: "x",
    porta: M.brasa,
    portaL: 2.2,
    portaA: 2.6,
    chamine: CHAMINE.Oficina_Pedra,
  }),
  caixa(2.6, 0.3, 0.3, M.madeiraEscura, [0, 2.75, 3.6]),
])

// Forja da Primeira Chama: pedra escura e madeira escura, entrada larga, chaminé alta
await gerar("Forja", "Forja da Primeira Chama", "Marco", [
  caixa(14, 5, 10, M.pedraEscura, [0, 2.5, 0]),
  telhado(14, 10, 3.2, M.ardosia, 5, { eixo: "x" }),
  // vigas de madeira escura na fachada
  caixa(14.2, 0.35, 10.2, M.madeiraEscura, [0, 5, 0]),
  ...[-6.9, -2.6, 2.6, 6.9].map((x) => caixa(0.4, 5, 0.3, M.madeiraEscura, [x, 2.5, 5.05])),
  // entrada larga com o fogo da forja lá dentro
  caixa(4.6, 3.6, 0.12, M.brasa, [0, 1.8, 5.03]),
  caixa(5.4, 0.45, 0.4, M.madeiraEscura, [0, 3.8, 5.15]),
  // chaminé alta de pedra
  caixa(1.6, 11.5 - 3, 1.6, M.pedraComum, [CHAMINE.Forja[0], 3 + (11.5 - 3) / 2, CHAMINE.Forja[2]]),
  caixa(1.9, 0.3, 1.9, M.pedraEscura, [CHAMINE.Forja[0], 11.35, CHAMINE.Forja[2]]),
  // bigorna na porta
  caixa(0.5, 0.6, 0.4, M.pedraEscura, [-3.5, 0.3, 6.4]),
  caixa(0.9, 0.25, 0.35, M.ferro, [-3.5, 0.72, 6.4]),
])

// Entreposto das Quatro Rotas: comercial e maior que as lojas vizinhas, porta grande
await gerar("Entreposto", "Entreposto das Quatro Rotas", "Marco", [
  ...casa({
    W: 16,
    D: 12,
    andares: 2,
    alturaAndar: 4,
    parede: M.reboco,
    terreo: M.pedraComum,
    alturaTelhado: 4.2,
    eixo: "x",
    portaL: 3.6,
    portaA: 3.4,
    faixa: true,
  }),
  // placa com quatro setas (as quatro rotas)
  caixa(3.6, 1.0, 0.12, M.madeiraClara, [0, 5.6, 6.12]),
  ...[0, 1, 2, 3].map((i) => caixa(0.6, 0.12, 0.05, M.madeiraEscura, [-1.2 + i * 0.8, 5.6, 6.2], [0, 0, (i * PI) / 2 + PI / 4])),
  // caixotes na porta
  caixa(1, 1, 1, M.madeiraClara, [3.4, 0.5, 7]),
  caixa(0.8, 0.8, 0.8, M.madeiraClara, [3.6, 1.4, 7]),
  caixa(1, 1, 1, M.madeiraClara, [-3.4, 0.5, 7]),
])

// Banca de feira com toldo listrado (Pátio do Sino)
async function banca(arquivo, cor) {
  const partes = [
    caixa(3, 1, 1.4, M.madeiraClara, [0, 0.5, 0.4]), // balcão
    caixa(3.1, 0.08, 1.5, M.madeiraEscura, [0, 1.04, 0.4]),
    ...[[-1.45, 1.05], [1.45, 1.05], [-1.45, -0.8], [1.45, -0.8]].map(([x, z]) =>
      caixa(0.12, z > 0 ? 2.3 : 2.8, 0.12, M.madeiraEscura, [x, (z > 0 ? 2.3 : 2.8) / 2, z]),
    ),
    // mercadoria no balcão
    caixa(0.6, 0.3, 0.5, M.amarelo, [-0.8, 1.23, 0.4]),
    caixa(0.6, 0.25, 0.5, M.verde, [0, 1.2, 0.4]),
    caixa(0.6, 0.3, 0.5, M.vermelho, [0.8, 1.23, 0.4]),
  ]
  // toldo inclinado em listras de cor e branco
  const N = 6
  for (let i = 0; i < N; i++) {
    const x = -1.6 + (3.2 / N) * (i + 0.5)
    partes.push(caixa(3.2 / N, 0.06, 2.4, i % 2 ? M.branco : cor, [x, 2.6, 0.15], [0.21, 0, 0]))
  }
  // franja na frente
  for (let i = 0; i < N; i++) partes.push(caixa(3.2 / N, 0.25, 0.04, i % 2 ? cor : M.branco, [-1.6 + (3.2 / N) * (i + 0.5), 2.24, 1.38]))
  await gerar(arquivo, `Banca com toldo (${cor.nome.toLowerCase()})`, "Comércio", partes)
}
await banca("Banca_Toldo_Vermelho", M.vermelho)
await banca("Banca_Toldo_Amarelo", M.amarelo)
await banca("Banca_Toldo_Azul", M.azul)
await banca("Banca_Toldo_Verde", M.verde)

// Sino de bronze em armação de madeira escura sobre base de pedra (Pátio do Sino)
{
  const perfil = [
    [0.98, 0],
    [0.95, 0.08],
    [0.78, 0.3],
    [0.66, 0.7],
    [0.6, 1.1],
    [0.5, 1.3],
    [0.28, 1.42],
    [0, 1.45],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const BASE = 0.9
  const VIGA = BASE + 4.6
  await gerar("Sino_Patio", "Sino de bronze do Pátio do Sino", "Marco", [
    caixa(3.6, 0.5, 2.4, M.pedraComum, [0, 0.25, 0]),
    caixa(3.2, 0.4, 2.0, M.pedraClara, [0, 0.7, 0]),
    ...[-1.35, 1.35].map((x) => caixa(0.32, 4.7, 0.32, M.madeiraEscura, [x, BASE + 2.35, 0])),
    ...[-1.35, 1.35].map((x) => caixa(0.18, 1.4, 0.18, M.madeiraEscura, [x * 0.8, BASE + 0.6, 0], [0, 0, x > 0 ? 0.5 : -0.5])),
    caixa(3.4, 0.36, 0.42, M.madeiraEscura, [0, VIGA, 0]),
    telhado(3.4, 0.9, 0.7, M.ardosia, VIGA + 0.18, { eixo: "x", beiral: 0.2 }),
    caixa(0.1, 0.35, 0.1, M.ferro, [0, VIGA - 0.35, 0]),
    parte(new THREE.LatheGeometry(perfil, 20), M.bronze, { pos: [0, VIGA - 0.5 - 1.45, 0] }),
    parte(new THREE.SphereGeometry(0.16, 10, 8), M.bronze, { pos: [0, VIGA - 0.5 - 1.45 - 0.05, 0] }), // badalo
  ])
}

// Caixote de ervas verdes (Rua do Orvalho)
await gerar("Caixote_Ervas", "Caixote de ervas", "Comércio", [
  caixa(1.1, 0.5, 0.7, M.madeiraClara, [0, 0.25, 0]),
  ...[-0.3, 0, 0.3].map((x, i) => parte(new THREE.IcosahedronGeometry(0.28, 0), M.erva, { pos: [x, 0.6, (i % 2) * 0.1 - 0.05], escala: [1, 0.8, 1] })),
])

// ---------------------------------------------------------------------------
// Sul — Distrito Gastronômico (seção 2.5)
// ---------------------------------------------------------------------------

// Forno da Aurora: padaria com o forno de barro redondo encostado na lateral
await gerar("Padaria_Forno", "Forno da Aurora (padaria)", "Marco", [
  ...casa({ W: 7, D: 7, andares: 2, terreo: M.pedraComum, faixa: true }),
  caixa(3.2, 1.2, 3.6, M.pedraComum, [5.1, 0.6, 0]),
  parte(new THREE.SphereGeometry(1.7, 12, 6, 0, PI * 2, 0, PI / 2), M.terracota, { pos: [5.1, 1.2, 0], escala: [1, 1.05, 1.1] }),
  caixa(0.9, 0.9, 0.12, M.brasa, [5.1, 1.65, 1.82]),
  parte(new THREE.CylinderGeometry(0.3, 0.35, CHAMINE.Padaria_Forno[1] - 2.6, 8), M.terracota, {
    pos: [CHAMINE.Padaria_Forno[0], 2.6 + (CHAMINE.Padaria_Forno[1] - 2.6) / 2, CHAMINE.Padaria_Forno[2]],
  }),
  // placa com um sol nascendo (Aurora)
  caixa(1.6, 0.8, 0.1, M.madeiraClara, [0, 3.9, 3.62]),
  parte(new THREE.CircleGeometry(0.3, 12, 0, PI), M.amarelo, { pos: [0, 3.7, 3.68] }),
])

// Mesa comprida com dois bancos (Rua dos Bancos Compridos)
await gerar("Mesa_Comprida", "Mesa comprida com bancos", "Mobília", [
  caixa(6, 0.12, 1.0, M.madeiraClara, [0, 0.8, 0]),
  ...[-2.6, 0, 2.6].map((x) => caixa(0.14, 0.74, 0.8, M.madeiraEscura, [x, 0.37, 0])),
  ...[-0.95, 0.95].flatMap((z) => [
    caixa(6, 0.1, 0.4, M.madeiraClara, [0, 0.46, z]),
    ...[-2.6, 0, 2.6].map((x) => caixa(0.12, 0.42, 0.34, M.madeiraEscura, [x, 0.21, z])),
  ]),
  // canecas e pão
  ...[-2, -0.6, 1.1, 2.3].map((x) => parte(new THREE.CylinderGeometry(0.08, 0.08, 0.18, 8), M.pedraClara, { pos: [x, 0.95, 0.2] })),
  parte(new THREE.SphereGeometry(0.2, 8, 5), M.terracota, { pos: [0.3, 0.92, -0.15], escala: [1.6, 0.6, 1] }),
])

// Taverna de dois andares com varanda larga
await gerar("Taverna", "Taverna com varanda larga", "Marco", [
  ...casa({
    W: 14,
    D: 9,
    andares: 2,
    alturaAndar: 3.5,
    parede: M.reboco,
    terreo: M.pedraComum,
    alturaTelhado: 3.6,
    eixo: "x",
    portaL: 1.8,
    portaA: 2.5,
    chamine: CHAMINE.Taverna,
  }),
  // varanda do andar de cima, de ponta a ponta
  caixa(14.4, 0.25, 2.2, M.madeiraClara, [0, 3.5, 5.6]),
  ...[-6.9, -2.3, 2.3, 6.9].map((x) => caixa(0.25, 3.5, 0.25, M.madeiraEscura, [x, 1.75, 6.55])),
  caixa(14.4, 0.12, 0.12, M.madeiraEscura, [0, 4.55, 6.62]),
  ...[...Array(29).keys()].map((i) => caixa(0.07, 0.9, 0.07, M.madeiraEscura, [-7 + i * 0.5, 4.1, 6.62])),
  ...[-6.9, 6.9].map((x) => caixa(0.12, 0.12, 2.2, M.madeiraEscura, [x, 4.55, 5.6])),
  // placa pendurada com uma caneca
  caixa(1.3, 0.9, 0.08, M.madeiraEscura, [3.6, 2.6, 6.75]),
  parte(new THREE.CylinderGeometry(0.22, 0.2, 0.5, 10), M.amarelo, { pos: [3.6, 2.6, 6.82], rot: [PI / 2, 0, 0], escala: [1, 0.3, 1] }),
])

// Largo do Caldeirão: plataforma de pedra elevada, com degraus para o norte (para a cidade)
{
  const { raio, altura } = LARGO
  const partes = [
    parte(new THREE.CylinderGeometry(raio, raio + 0.3, altura - 0.15, 32), M.pedraComum, { pos: [0, (altura - 0.15) / 2, 0] }),
    parte(new THREE.CylinderGeometry(raio + 0.2, raio + 0.2, 0.15, 32), M.pedraClara, { pos: [0, altura - 0.075, 0] }),
  ]
  // degraus para o norte (-Z): 8 degraus de 0,3 m
  const N = 8
  for (let i = 0; i < N; i++) {
    const topo = altura - (i + 1) * (altura / N)
    const z = -raio + 0.6 - i * 0.45
    partes.push(caixa(10, topo + altura / N, 0.45, M.pedraClara, [0, (topo + altura / N) / 2, z - 0.225]))
  }
  // mureta baixa nas bordas leste e oeste do largo
  for (let a = 0.25; a < PI - 0.2; a += PI / 12) {
    for (const lado of [1, -1]) {
      const ang = lado > 0 ? a : PI + a
      if (Math.abs(Math.sin(ang)) > 0.4) continue // deixa abertas a frente e o fundo
      partes.push(caixa(3.4, 0.6, 0.4, M.pedraComum, [Math.cos(ang) * (raio - 0.2), altura + 0.3, Math.sin(ang) * (raio - 0.2)], [0, -ang + PI / 2, 0]))
    }
  }
  await gerar("Largo_Elevado", "Largo do Caldeirão (plataforma de pedra)", "Marco", partes)
}

// Caldeirão de ferro gigante sobre base de pedra
{
  const perfil = [
    [0.01, 0.4],
    [1.2, 0.45],
    [1.9, 0.9],
    [2.2, 1.6],
    [2.15, 2.3],
    [1.95, 2.7],
    [2.15, 2.8],
    [2.15, 2.95],
    [1.95, 2.95],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  await gerar("Caldeirao", "Caldeirão de ferro gigante", "Marco", [
    parte(new THREE.CylinderGeometry(3.2, 3.4, 0.8, 16), M.pedraComum, { pos: [0, 0.4, 0] }),
    parte(new THREE.CylinderGeometry(2.6, 2.8, 0.25, 16), M.pedraClara, { pos: [0, 0.92, 0] }),
    ...[0, 1, 2].map((i) =>
      parte(new THREE.CylinderGeometry(0.22, 0.3, 1.0, 8), M.ferro, { pos: [Math.cos((i * 2 * PI) / 3) * 1.4, 1.3, Math.sin((i * 2 * PI) / 3) * 1.4] }),
    ),
    parte(new THREE.LatheGeometry(perfil, 24), M.ferroLiso, { pos: [0, 0.9, 0] }),
    parte(new THREE.CircleGeometry(1.98, 24), M.ensopado, { pos: [0, 0.9 + 2.6, 0], rot: [-PI / 2, 0, 0] }),
    // alças
    ...[1, -1].map((l) => parte(new THREE.TorusGeometry(0.35, 0.07, 6, 12, PI), M.ferro, { pos: [l * 2.3, 0.9 + 2.3, 0], rot: [0, l > 0 ? PI / 2 : -PI / 2, 0] })),
  ])
}

// Escadaria da Fumaça Doce: origem no topo (no largo), descendo para +Z até o chão
{
  const { comprimento, largura } = ESCADARIA
  const H = LARGO.altura
  const VOOS = 4
  const DEGRAUS = 3
  const espelho = H / (VOOS * DEGRAUS)
  const piso = 0.6
  const patamar = (comprimento - VOOS * DEGRAUS * piso) / VOOS
  const partes = []
  let z = 0
  let y = H
  for (let v = 0; v < VOOS; v++) {
    // patamar (bloco cheio até o chão)
    partes.push(caixa(largura, y, patamar, M.pedraClara, [0, y / 2, z + patamar / 2]))
    z += patamar
    for (let d = 0; d < DEGRAUS; d++) {
      y -= espelho
      if (y > 0.001) partes.push(caixa(largura, y, piso, M.pedraClara, [0, y / 2, z + piso / 2]))
      z += piso
    }
  }
  // muretas laterais, em degraus como a escada
  let zm = 0
  let ym = H
  for (let v = 0; v < VOOS; v++) {
    const trecho = patamar + DEGRAUS * piso
    for (const x of [-largura / 2 - 0.25, largura / 2 + 0.25]) partes.push(caixa(0.5, ym + 0.7, trecho, M.pedraComum, [x, (ym + 0.7) / 2, zm + trecho / 2]))
    zm += trecho
    ym -= DEGRAUS * espelho
  }
  await gerar("Escadaria", "Escadaria da Fumaça Doce", "Marco", partes)
}

// Adega: porta em arco no pé da escadaria, com a encosta gramada por cima
{
  const arco = new THREE.Shape()
  arco.moveTo(-1.1, 0)
  arco.lineTo(1.1, 0)
  arco.lineTo(1.1, 1.8)
  arco.absarc(0, 1.8, 1.1, 0, PI, false)
  arco.closePath()
  const porta = new THREE.ExtrudeGeometry(arco, { depth: 0.15, bevelEnabled: false })
  await gerar("Adega", "Porta da adega", "Marco", [
    caixa(8, 3.8, 1.2, M.pedraComum, [0, 1.9, 0]),
    parte(porta, M.madeiraEscura, { pos: [0, 0, 0.6] }),
    ...[-0.5, 0.5].map((x) => caixa(0.06, 2.6, 0.04, M.ferro, [x, 1.4, 0.77])),
    parte(new THREE.SphereGeometry(1, 12, 6, 0, PI * 2, 0, PI / 2), M.grama, { pos: [0, 0, -3.5], escala: [6, 4.2, 4.2] }),
    caixa(8.6, 0.3, 1.4, M.pedraClara, [0, 3.95, 0]),
  ])
}

// ---------------------------------------------------------------------------
// Leste — Distrito Residencial e de Lazer (seção 2.6)
// ---------------------------------------------------------------------------

// Pousada da Porta Azul: três andares, porta azul forte
await gerar("Pousada_Porta_Azul", "Pousada da Porta Azul", "Marco", [
  ...casa({ W: 9, D: 8, andares: 3, parede: M.reboco, terreo: M.pedraComum, alturaTelhado: 3.6, porta: M.portaAzul, portaL: 1.5, portaA: 2.5, faixa: true }),
  caixa(2.1, 0.25, 0.3, M.pedraClara, [0, 2.65, 4.1]),
  ...[-0.9, 0.9].map((x) => caixa(0.25, 2.6, 0.3, M.pedraClara, [x, 1.3, 4.1])),
  caixa(1.6, 0.7, 0.1, M.madeiraClara, [2.6, 3.2, 4.1]), // placa
])

// Canal Manso: 10 m de água calma ao longo de X, com meio-fio de pedra (esticar em X)
await gerar("Canal", "Canal (trecho de 10 m)", "Água", [
  caixa(10, 0.08, 5, M.agua, [0, 0.03, 0]),
  ...[-2.75, 2.75].map((z) => caixa(10, 0.3, 0.5, M.pedraComum, [0, 0.15, z])),
])

// Ponte dos Recados: ponte baixa de pedra sobre o canal (atravessa em Z), corrimão de fitas
{
  const LARG = 4
  const perfil = [
    [-6.5, 0],
    ...[...Array(13).keys()].map((i) => {
      const a = PI - (i / 12) * PI
      return [Math.cos(a) * 3.2, Math.sin(a) * 0.85]
    }),
    [6.5, 0],
    [3.5, 1.3],
    [-3.5, 1.3],
  ]
  const tabuleiro = prisma(perfil, LARG)
  const partes = [parte(tabuleiro, M.pedraComum, { rot: [0, PI / 2, 0] })]
  // muretas (corrimão) seguindo o perfil de cima
  const topo = [[-6.5, 0], [-3.5, 1.3], [3.5, 1.3], [6.5, 0]]
  const mureta = prisma([...topo, ...topo.slice().reverse().map(([x, y]) => [x, y + 0.75])], 0.3)
  for (const x of [-LARG / 2 + 0.15, LARG / 2 - 0.15]) partes.push(parte(mureta, M.pedraClara, { pos: [x, 0, 0], rot: [0, PI / 2, 0] }))
  // fitas coloridas amarradas no corrimão (dos dois lados)
  const cores = [M.vermelho, M.amarelo, M.azul, M.verde, M.rosa, M.branco, M.laranja, M.violeta]
  let k = 0
  for (const x of [-LARG / 2 - 0.02, LARG / 2 + 0.02]) {
    for (let z = -5.8; z <= 5.8; z += 0.55) {
      const y = Math.abs(z) < 3.5 ? 1.3 : 1.3 * (6.5 - Math.abs(z)) / 3
      const comp = 0.5 + ((k * 37) % 5) * 0.08
      partes.push(caixa(0.03, comp, 0.13, cores[k % cores.length], [x, y + 0.75 - comp / 2 + 0.05, z], [((k % 3) - 1) * 0.15, 0, 0]))
      k++
    }
  }
  await gerar("Ponte_Recados", "Ponte dos Recados (fitas no corrimão)", "Marco", partes)
}

// Palco da Lua Cheia: palco de madeira (origem) com degraus de pedra em semicírculo para +Z
{
  const partes = [
    caixa(9, 1, 5, M.madeiraClara, [0, 0.5, 0]),
    caixa(9.2, 0.12, 5.2, M.madeiraEscura, [0, 1.02, 0]),
    ...[-1, 0, 1].map((i) => caixa(1.4, 0.5, 0.6, M.madeiraClara, [i * 3, 0.25, 2.8])), // degraus de subir
    // dois mastros com bandeirolas
    ...[-4.3, 4.3].map((x) => caixa(0.15, 4, 0.15, M.madeiraEscura, [x, 2.5, -2.3])),
    caixa(8.6, 0.03, 0.03, M.madeiraEscura, [0, 4.3, -2.3]),
    ...[...Array(10).keys()].map((i) => parte(new THREE.ConeGeometry(0.22, 0.5, 3), [M.amarelo, M.azul, M.vermelho, M.branco][i % 4], {
      pos: [-3.8 + i * 0.85, 4.0, -2.3],
      rot: [PI, 0, 0],
    })),
  ]
  for (let i = 0; i < 4; i++) {
    const r0 = 7 + i * 1.6
    const f = new THREE.Shape()
    f.absarc(0, 0, r0 + 1.6, PI + 0.15, 2 * PI - 0.15, false)
    f.absarc(0, 0, r0, 2 * PI - 0.15, PI + 0.15, true)
    const g = new THREE.ExtrudeGeometry(f, { depth: 0.45 * (i + 1), bevelEnabled: false, curveSegments: 24 })
    partes.push(parte(g, M.pedraComum, { rot: [-PI / 2, 0, 0] }))
  }
  await gerar("Palco_Lua_Cheia", "Palco da Lua Cheia", "Marco", partes)
}

// Termas da Pedra Morna: baixa, larga, pedra cinzenta, saídas de vapor no telhado
await gerar("Termas", "Termas da Pedra Morna", "Marco", [
  caixa(11, 4, 18, M.pedraComum, [0, 2, 0]),
  telhado(11, 18, 2.2, M.ardosia, 4, { eixo: "z" }),
  ...VAPOR_TERMAS.flatMap(([x, y, z]) => [
    caixa(1.6, y - 5.4, 1.6, M.pedraClara, [x, 5.4 + (y - 5.4) / 2, z]),
    caixa(1.2, 0.3, 1.2, M.vaoEscuro, [x, y - 0.1, z]),
  ]),
  // arcos baixos na frente (a entrada fica do lado da rua)
  ...[-3, 0, 3].map((x) => caixa(1.8, 2.4, 0.12, M.vaoEscuro, [x, 1.2, 9.03])),
  caixa(10, 0.35, 0.3, M.pedraClara, [0, 2.6, 9.1]),
])

// Relógio de sol: disco de pedra baixo com uma haste inclinada
await gerar("Relogio_Sol", "Relógio de sol", "Marco", [
  parte(new THREE.CylinderGeometry(2.2, 2.4, 0.4, 24), M.pedraComum, { pos: [0, 0.2, 0] }),
  parte(new THREE.CylinderGeometry(1.7, 1.8, 0.5, 24), M.pedraClara, { pos: [0, 0.65, 0] }),
  // marcas das horas
  ...[...Array(13).keys()].map((i) => {
    const a = PI + (i / 12) * PI
    return caixa(0.06, 0.02, 0.45, M.pedraEscura, [Math.cos(a) * 1.35, 0.91, Math.sin(a) * 1.35], [0, -a + PI / 2, 0])
  }),
  // gnômon: triângulo apontando para o norte (-Z)
  parte(prisma([[0, 0], [1.4, 0], [0, 1.1]], 0.08), M.ferro, { pos: [0, 0.9, 0.5], rot: [0, PI / 2, 0] }),
])

// Horta das Sete Cercas: sete canteiros lado a lado, cada um com uma cerca baixa de uma cor
{
  const cores = [M.vermelho, M.laranja, M.amarelo, M.verde, M.azul, M.anil, M.violeta]
  const L = 4
  const P = 6
  const VAO = 0.8
  const partes = []
  cores.forEach((cor, i) => {
    const x = -((cores.length - 1) * (L + VAO)) / 2 + i * (L + VAO)
    partes.push(caixa(L - 0.2, 0.12, P - 0.2, M.terraEscura, [x, 0.06, 0]))
    for (let f = 0; f < 3; f++) partes.push(caixa(L - 1, 0.3, 0.45, M.erva, [x, 0.25, -P / 2 + 1.2 + f * 1.8]))
    // cerca: postes nos cantos e no meio, duas travessas
    for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
      partes.push(caixa(0.12, 0.8, 0.12, cor, [x + (cx * L) / 2, 0.4, (cz * P) / 2]))
    }
    for (const y of [0.35, 0.65]) {
      partes.push(caixa(L, 0.07, 0.06, cor, [x, y, P / 2]))
      partes.push(caixa(L, 0.07, 0.06, cor, [x, y, -P / 2]))
      partes.push(caixa(0.06, 0.07, P, cor, [x - L / 2, y, 0]))
      partes.push(caixa(0.06, 0.07, P, cor, [x + L / 2, y, 0]))
    }
  })
  await gerar("Horta_Sete_Cercas", "Horta das Sete Cercas", "Marco", partes)
}

// Colina baixa (o ponto mais alto do distrito leste, sob a torre)
await gerar("Colina", "Colina gramada", "Natureza", [
  parte(new THREE.SphereGeometry(1, 14, 5, 0, PI * 2, 0, PI / 2), M.grama, { escala: [COLINA.raio, COLINA.altura, COLINA.raio] }),
])

// Torre dos Pombos: estreita, de pedra, quatro andares, pombal no alto
{
  const L = 4.2
  const ANDAR = 3.4
  const partes = [caixa(L, ANDAR * 4, L, M.pedraComum, [0, ANDAR * 2, 0])]
  for (let a = 1; a <= 4; a++) {
    partes.push(caixa(L + 0.2, 0.22, L + 0.2, M.pedraClara, [0, a * ANDAR, 0]))
    for (const r of [0, PI / 2, PI, -PI / 2]) {
      const [s, c] = [Math.sin(r), Math.cos(r)]
      const d = L / 2 + 0.03
      partes.push(caixa(0.55, 1.0, 0.1, M.janela, [s * d, a * ANDAR - 1.9, c * d], [0, r, 0]))
    }
  }
  partes.push(caixa(1.2, 2.1, 0.12, M.madeiraEscura, [0, 1.05, L / 2 + 0.03]))
  // pombal: beiral largo com aberturas
  const topo = ANDAR * 4
  partes.push(caixa(L + 0.8, 0.25, L + 0.8, M.madeiraEscura, [0, topo + 0.1, 0]))
  for (const r of [0, PI / 2, PI, -PI / 2]) {
    const [s, c] = [Math.sin(r), Math.cos(r)]
    for (const o of [-1, 0, 1]) partes.push(caixa(0.4, 0.4, 0.1, M.vaoEscuro, [s * (L / 2 + 0.03) + c * o * 1.1, topo - 0.8, c * (L / 2 + 0.03) - s * o * 1.1], [0, r, 0]))
  }
  partes.push(parte(new THREE.ConeGeometry((L + 1.2) / Math.SQRT2, TORRE_TOPO - topo - 0.2, 4), M.ardosia, {
    pos: [0, topo + 0.2 + (TORRE_TOPO - topo - 0.2) / 2, 0],
    rot: [0, PI / 4, 0],
  }))
  await gerar("Torre_Pombos", "Torre dos Pombos", "Marco", partes)
}

// ---------------------------------------------------------------------------
// Oeste — Distrito Educacional e de Treinamento (seção 2.7)
// ---------------------------------------------------------------------------

// Escola de Esgrima Linha Firme: pedra cinza, portão largo, pátio interno com uma linha reta
await gerar("Escola_Esgrima", "Escola de Esgrima Linha Firme", "Marco", [
  // prédio do fundo
  caixa(20, 6, 6, M.pedraComum, [0, 3, -6]),
  telhado(20, 6, 2.6, M.ardosia, 6, { eixo: "x" }),
  ...[-7, -3.5, 3.5, 7].map((x) => caixa(0.8, 1.2, 0.1, M.janela, [x, 4.2, -2.97])),
  caixa(1.4, 2.3, 0.1, M.madeiraEscura, [0, 1.15, -2.97]),
  // muros laterais e da frente, com o portão largo no meio
  caixa(1, 3.6, 12, M.pedraComum, [-9.5, 1.8, 3]),
  caixa(1, 3.6, 12, M.pedraComum, [9.5, 1.8, 3]),
  caixa(7, 3.6, 1, M.pedraComum, [-6.5, 1.8, 8.5]),
  caixa(7, 3.6, 1, M.pedraComum, [6.5, 1.8, 8.5]),
  ...[-3.2, 3.2].map((x) => caixa(1.4, 4.8, 1.4, M.pedraClara, [x, 2.4, 8.5])),
  caixa(7.8, 0.6, 1.2, M.pedraClara, [0, 4.5, 8.5]),
  // folhas do portão, abertas para dentro
  ...[-1, 1].map((l) => caixa(0.15, 3.2, 2.4, M.madeiraEscura, [l * 2.4, 1.6, 6.9])),
  // pátio de terra batida com a linha reta pintada
  caixa(18, 0.04, 11, M.terra, [0, 0.02, 2.5]),
  caixa(0.3, 0.02, 10.5, M.giz, [0, 0.05, 2.75]),
])

// Biblioteca da Pena Gasta: pedra escura, antiga, janelas altas e estreitas
await gerar("Biblioteca", "Biblioteca da Pena Gasta", "Marco", [
  caixa(14, 10, 10, M.pedraEscura, [0, 5, 0]),
  telhado(14, 10, 5.5, M.ardosia, 10, { eixo: "x" }),
  caixa(14.3, 0.35, 10.3, M.pedraComum, [0, 0.17, 0]),
  ...[-5.5, -3.3, 3.3, 5.5].flatMap((x) => [
    caixa(0.7, 4.2, 0.1, M.janela, [x, 5.4, 5.03]),
    caixa(0.7, 4.2, 0.1, M.janela, [x, 5.4, -5.03]),
  ]),
  ...[-2.5, 0, 2.5].flatMap((z) => [caixa(0.1, 4.2, 0.7, M.janela, [7.03, 5.4, z]), caixa(0.1, 4.2, 0.7, M.janela, [-7.03, 5.4, z])]),
  // entrada com degraus
  caixa(2, 3.2, 0.12, M.madeiraEscura, [0, 1.6 + 0.35, 5.04]),
  caixa(3.4, 0.6, 0.4, M.pedraComum, [0, 3.85, 5.15]),
  caixa(4, 0.35, 1.4, M.pedraComum, [0, 0.17, 5.7]),
  // pena entalhada na fachada
  parte(prisma([[0, 0], [0.35, 0.9], [0.1, 1.8], [-0.15, 0.9]], 0.08), M.pedraClara, { pos: [0, 6.6, 5.04], rot: [0, 0, -0.5] }),
])

// Escola do Rumo Certo: casa baixa de pedra com uma grande bússola pintada na parede da frente
{
  const W = 10
  const D = 6
  const H = 3.6
  const zFrente = D / 2 + 0.03
  const estrela = []
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2 + PI / 2
    const r = i % 2 === 0 ? 1.35 : 0.38
    estrela.push([Math.cos(a) * r, Math.sin(a) * r])
  }
  const bussola = (y) => [
    parte(new THREE.CircleGeometry(1.55, 32), M.pedraClara, { pos: [0, y, zFrente] }),
    parte(new THREE.RingGeometry(1.42, 1.55, 32), M.pedraEscura, { pos: [0, y, zFrente + 0.01] }),
    parte(new THREE.ShapeGeometry(forma(estrela)), M.azul, { pos: [0, y, zFrente + 0.02] }),
    parte(new THREE.ShapeGeometry(forma([[0, 1.35], [0.2, 0.25], [-0.2, 0.25]])), M.vermelho, { pos: [0, y, zFrente + 0.03] }), // ponta do norte
    parte(new THREE.CircleGeometry(0.12, 12), M.amarelo, { pos: [0, y, zFrente + 0.04] }),
  ]
  await gerar("Escola_Rumo_Certo", "Escola do Rumo Certo (bússola na parede)", "Marco", [
    caixa(W, H, D, M.pedraComum, [0, H / 2, 0]),
    telhado(W, D, 2.4, M.telha, H, { eixo: "x" }),
    caixa(1.2, 2.2, 0.12, M.madeiraEscura, [-3.4, 1.1, zFrente]),
    ...[3.6, -3.6].map((x) => caixa(0.9, 1, 0.1, M.janela, [x, 2.1, -zFrente])),
    caixa(0.9, 1, 0.1, M.janela, [3.6, 2.1, zFrente]),
    ...bussola(1.95),
  ])
}

// Oficina das Mãos Abertas: comprida, de madeira clara, com portas largas abertas
await gerar("Oficina_Maos_Abertas", "Oficina das Mãos Abertas", "Marco", [
  caixa(18, 4.5, 7, M.madeiraClara, [0, 2.25, 0]),
  telhado(18, 7, 2.6, M.telha, 4.5, { eixo: "x" }),
  ...[-9, -4.5, 0, 4.5, 9].map((x) => caixa(0.3, 4.5, 0.3, M.madeiraEscura, [x, 2.25, 3.55])),
  ...[-5.25, 0, 5.25].flatMap((x) => [
    caixa(3.2, 3.2, 0.1, M.vaoEscuro, [x, 1.6, 3.53]),
    // folhas abertas para fora
    caixa(0.1, 3.2, 1.6, M.madeiraClara, [x - 1.65, 1.6, 4.35]),
    caixa(0.1, 3.2, 1.6, M.madeiraClara, [x + 1.65, 1.6, 4.35]),
  ]),
  // bancada e madeira empilhada na porta
  caixa(2.4, 0.9, 0.8, M.madeiraEscura, [-7.4, 0.45, 5]),
  caixa(2, 0.5, 0.9, M.madeiraClara, [7.4, 0.25, 5]),
])

// ---------------------------------------------------------------------------
const arquivoLista = join(SAIDA, "modelos.json")
const lista = JSON.parse(readFileSync(arquivoLista, "utf8"))
const nomes = new Set(modelos.map((m) => m.arquivo))
writeFileSync(arquivoLista, JSON.stringify([...lista.filter((m) => !nomes.has(m.arquivo)), ...modelos], null, 1))
console.log(`${modelos.length} modelos da maquete em ${SAIDA}`)
