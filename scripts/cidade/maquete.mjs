// Gera a cena "Cidade dos Começos — Maquete" (Cena 2 do documento de montagem) em
// exemplos/Cidade_dos_Comecos_Maquete.tabletop.json, pronta para importar no app.
//
//   node scripts/cidade/maquete.mjs
//
// Mesma orientação da Cena 1: 1 unidade = 1 m, origem no centro da Praça Central,
// norte = -Z, sul = +Z, leste = +X, oeste = -X.
//
// O que é [CANÔNICO] (direção de cada distrito, marcos e onde ficam uns em relação aos
// outros) segue o documento; as distâncias são [LIVRE] (seção 2.2) e seguem as sugeridas.
// Para ficar leve (seção 2.1): poucas casas genéricas repetidas, casas sem sombra (só os
// marcos projetam sombra), poucas luzes.
import { randomUUID } from "node:crypto"
import { writeFileSync } from "node:fs"
import sharp from "sharp"
import { CHAMINE, COLINA, ESCADARIA, LARGO, TORRE_TOPO, VAPOR_TERMAS } from "./maquete-medidas.mjs"
import { ARCO_TOPO } from "./medidas.mjs"

const PI = Math.PI
const SAIDA = "exemplos/Cidade_dos_Comecos_Maquete.tabletop.json"
const TAMANHO_TERRENO = 480 // o chão vai de -240 a 240 m

// ---------------------------------------------------------------------------
// Objetos, grupos e espaço ocupado
// ---------------------------------------------------------------------------
const objetos = []
const grupos = []
const id = () => randomUUID()

function grupo(nome) {
  const g = { id: id(), nome, travado: false, posicao: [0, 0, 0], rotacao: [0, 0, 0], escala: [1, 1, 1] }
  grupos.push(g)
  return g.id
}

/** sombra: só os marcos projetam sombra; casas, enfeites e árvores não (desempenho, seção 2.1) */
function objeto(assetId, nome, [x, y, z], rotY = 0, { grupoId, escala = [1, 1, 1], sombra = false } = {}) {
  const o = { id: id(), nome, assetId, posicao: [r2(x), r2(y), r2(z)], rotacao: [0, r3(rotY), 0], escala }
  if (!sombra) o.semSombra = true
  if (grupoId) o.grupoId = grupoId
  objetos.push(o)
  return o
}
const r2 = (n) => Math.round(n * 100) / 100
const r3 = (n) => Math.round(n * 1000) / 1000

/** Rotação (em Y) para a frente do modelo (+Z) olhar para o ponto (alvoX, alvoZ). */
const olharPara = (x, z, alvoX = 0, alvoZ = 0) => Math.atan2(alvoX - x, alvoZ - z)
/** Ponto à frente (f) e ao lado (l) de um objeto girado em rot */
const naFrente = (x, z, rot, f, l = 0) => [x + Math.sin(rot) * f + Math.cos(rot) * l, z + Math.cos(rot) * f - Math.sin(rot) * l]

let semente = 20261205
const sorte = () => ((semente = (semente * 16807) % 2147483647) / 2147483647)

// Espaço reservado (círculos) e ruas (retângulos): as casas genéricas não entram neles
const reservas = []
const reservar = (x, z, raio) => reservas.push({ x, z, raio })
const ruas = [] // { nome, x0, z0, x1, z1, cor }
function rua(nome, x0, z0, x1, z1, cor = "rua") {
  ruas.push({ nome, x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), cor })
}
function livre(x, z, raio) {
  if (Math.hypot(x, z) < 36 + raio) return false // praça, anel e arcos
  if (reservas.some((r) => Math.hypot(x - r.x, z - r.z) < r.raio + raio)) return false
  return !ruas.some((q) => {
    if (q.cor === "campo" || q.cor === "floresta" || q.cor === "plantacao") return false
    const cx = Math.max(q.x0, Math.min(x, q.x1))
    const cz = Math.max(q.z0, Math.min(z, q.z1))
    return Math.hypot(x - cx, z - cz) < raio * 0.75
  })
}

// Casas genéricas (maquete-modelos.mjs): largura (frente) e fundo
const CASA = {
  Reboco: { asset: "cidade/Casa_Simples_Reboco", W: 7, D: 6, nome: "Casa" },
  Madeira: { asset: "cidade/Casa_Simples_Madeira", W: 6, D: 6, nome: "Casa de madeira" },
  Baixa: { asset: "cidade/Casa_Simples_Baixa", W: 6, D: 5, nome: "Casa com chaminé", chamine: CHAMINE.Casa_Simples_Baixa },
  Oficina: { asset: "cidade/Oficina_Pedra", W: 8, D: 7, nome: "Oficina", chamine: CHAMINE.Oficina_Pedra },
}

const chamines = [] // [x, y, z] das bocas de chaminé, para a fumaça
function bocaDaChamine(x, z, rot, [cx, cy, cz]) {
  const [px, pz] = naFrente(x, z, rot, cz, cx)
  return [r2(px), cy + 0.3, r2(pz)]
}

/**
 * Fileira de casas ao longo de uma rua reta, de frente para ela.
 * eixo "z": rua norte-sul em x = linha; eixo "x": rua leste-oeste em z = linha.
 * lado: +1 (x ou z maior) ou -1. Devolve as casas colocadas.
 */
function fileira({ eixo, linha, meia, de, ate, lado, tipos, grupoId, recuo = 1.2, folga = 1.6, prefixo = "" }) {
  const feitas = []
  let t = Math.min(de, ate)
  let i = 0
  while (t < Math.max(de, ate)) {
    const c = CASA[tipos[i % tipos.length]]
    const centro = t + c.W / 2
    if (centro + c.W / 2 > Math.max(de, ate)) break
    const afast = linha + lado * (meia + recuo + c.D / 2)
    const [x, z] = eixo === "z" ? [afast, centro] : [centro, afast]
    const rot = eixo === "z" ? olharPara(x, z, linha, z) : olharPara(x, z, x, linha)
    const raio = Math.max(c.W, c.D) / 2
    if (livre(x, z, raio * 0.9)) {
      objeto(c.asset, `${prefixo}${c.nome}`, [x, 0, z], rot, { grupoId })
      reservar(x, z, raio * 0.9)
      if (c.chamine) chamines.push(bocaDaChamine(x, z, rot, c.chamine))
      feitas.push({ x, z, rot, c })
      i++
      t += c.W + folga
    } else {
      t += 2
    }
  }
  return feitas
}

// ---------------------------------------------------------------------------
// CENTRO — Praça Central simplificada (seção 2.3)
// ---------------------------------------------------------------------------
const gCentro = grupo("Centro — Praça Central")
objeto("cidade/Portal", "Portal de teletransporte", [0, 0, 0], 0, { grupoId: gCentro, sombra: true })
objeto("cidade/Painel_Missoes", "Painel de missões", [20, 0, 0], olharPara(20, 0), { grupoId: gCentro, sombra: true })
for (const [nome, x, z, simbolo] of [
  ["Arco das Lanternas (norte)", 0, -32, "Lanterna"],
  ["Arco do Pão (sul)", 0, 32, "Pao"],
  ["Arco das Fitas (leste)", 32, 0, "Fita"],
  ["Arco da Primeira Guarda (oeste)", -32, 0, "EspadaEscudo"],
]) {
  const rot = olharPara(x, z)
  objeto("cidade/Arco", nome, [x, 0, z], rot, { grupoId: gCentro, sombra: true })
  objeto(`cidade/Simbolo_${simbolo}`, `Símbolo: ${nome}`, [x, ARCO_TOPO, z], rot, { grupoId: gCentro, sombra: true })
}
// Anel de casas baixas em volta da praça, três por quadrante, fachada para o centro
for (const base of [PI / 4, (3 * PI) / 4, (5 * PI) / 4, (7 * PI) / 4]) {
  for (const d of [-0.36, 0, 0.36]) {
    const a = base + d
    const x = Math.cos(a) * 41
    const z = Math.sin(a) * 41
    const c = d === 0 ? CASA.Reboco : CASA.Madeira
    objeto(c.asset, "Casa do anel", [x, 0, z], olharPara(x, z), { grupoId: gCentro })
  }
}

// ---------------------------------------------------------------------------
// NORTE — Distrito Comercial (seção 2.4)
// ---------------------------------------------------------------------------
const gNorte = grupo("Norte — Distrito Comercial")
rua("Alameda das Lanternas", -5, -34, 5, -116)
rua("Pátio do Sino", -16, -115, 16, -137, "patio")
rua("Ladeira das Centelhas", -16, -121.5, -62, -128.5)
rua("Rua do Orvalho", 16, -121.5, 62, -128.5)

// Pátio do Sino [CANÔNICO]: no fim da Alameda; sino no centro, toldos e bancas em volta
objeto("cidade/Sino_Patio", "Sino de bronze (Pátio do Sino)", [0, 0, -125], 0, { grupoId: gNorte, sombra: true })
const bancas = ["Vermelho", "Amarelo", "Azul", "Verde"]
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * 2 * PI + PI / 8
  const x = Math.cos(a) * 10.5
  const z = -125 + Math.sin(a) * 7.5
  objeto(`cidade/Banca_Toldo_${bancas[i % 4]}`, "Banca com toldo", [x, 0, z], olharPara(x, z, 0, -125), { grupoId: gNorte, sombra: true })
}
reservar(0, -126, 17)

// Forja da Primeira Chama [CANÔNICO]: noroeste do distrito, na Ladeira (lado norte)
const forja = { x: -50, z: -135.5 }
objeto("cidade/Forja", "Forja da Primeira Chama", [forja.x, 0, forja.z], 0, { grupoId: gNorte, sombra: true })
chamines.push(bocaDaChamine(forja.x, forja.z, 0, CHAMINE.Forja))
reservar(forja.x, forja.z, 9)

// Entreposto das Quatro Rotas [CANÔNICO]: região central, junto da Alameda, maior que as lojas
const entreposto = { x: 13, z: -78 }
objeto("cidade/Entreposto", "Entreposto das Quatro Rotas", [entreposto.x, 0, entreposto.z], -PI / 2, {
  grupoId: gNorte,
  sombra: true,
})
reservar(entreposto.x, entreposto.z, 10)

// Alameda das Lanternas [CANÔNICO]: rua larga e reta, lanterna em todas as fachadas
const lojas = [
  ...fileira({ eixo: "z", linha: 0, meia: 5, de: -114, ate: -38, lado: -1, tipos: ["Reboco", "Madeira"], grupoId: gNorte, prefixo: "Loja da Alameda — " }),
  ...fileira({ eixo: "z", linha: 0, meia: 5, de: -114, ate: -38, lado: 1, tipos: ["Madeira", "Reboco"], grupoId: gNorte, prefixo: "Loja da Alameda — " }),
]
lojas.push({ x: entreposto.x, z: entreposto.z, rot: -PI / 2, c: { W: 16, D: 12 } })
for (const l of lojas) {
  for (const lado of l.c.W > 10 ? [-4.5, 4.5] : [2.3]) {
    const [x, z] = naFrente(l.x, l.z, l.rot, l.c.D / 2, lado)
    objeto("cidade/Lanterna_Parede", "Lanterna da Alameda", [x, 3.3, z], l.rot, { grupoId: gNorte })
  }
}

// Ladeira das Centelhas [CANÔNICO]: oficinas de pedra robustas, chaminés com fumaça,
// brilho alaranjado nas portas. (A inclinação não aparece: o chão do app é plano.)
fileira({ eixo: "x", linha: -125, meia: 3.5, de: -62, ate: -18, lado: -1, tipos: ["Oficina"], grupoId: gNorte, prefixo: "Ladeira das Centelhas — " })
fileira({ eixo: "x", linha: -125, meia: 3.5, de: -62, ate: -18, lado: 1, tipos: ["Oficina"], grupoId: gNorte, prefixo: "Ladeira das Centelhas — " })

// Rua do Orvalho [CANÔNICO]: fachadas de madeira clara com plantas, caixotes de ervas verdes
for (const lado of [-1, 1]) {
  const casas = fileira({ eixo: "x", linha: -125, meia: 3.5, de: 18, ate: 62, lado, tipos: ["Madeira"], grupoId: gNorte, prefixo: "Rua do Orvalho — " })
  for (const c of casas) {
    const [x, z] = naFrente(c.x, c.z, c.rot, c.c.D / 2 + 0.6, 1.9)
    objeto("cidade/Caixote_Ervas", "Caixote de ervas", [x, 0, z], c.rot, { grupoId: gNorte })
  }
}
// Casas em volta do pátio (deixando a estrada do norte livre)
for (const x of [-11, 11]) objeto(CASA.Reboco.asset, "Casa do Pátio do Sino", [x, 0, -143], 0, { grupoId: gNorte })
reservar(-11, -143, 4)
reservar(11, -143, 4)

// ---------------------------------------------------------------------------
// SUL — Distrito Gastronômico (seção 2.5)
// ---------------------------------------------------------------------------
const gSul = grupo("Sul — Distrito Gastronômico")
rua("Travessa do Pão Partido", -3, 34, 3, 75.5)
rua("Rua dos Bancos Compridos", -45, 75.5, 45, 84.5)
rua("Subida para o Largo", -5, 84.5, 5, 98)
rua("Largo do Caldeirão", -15.5, 99, 15.5, 131, "largo")
rua("Pé da escadaria", -8, 158, 8, 166, "patio")

// Forno da Aurora [CANÔNICO]: no começo da Travessa, logo depois do Arco do Pão
const forno = { x: 8, z: 40 }
objeto("cidade/Padaria_Forno", "Forno da Aurora", [forno.x, 0, forno.z], -PI / 2, { grupoId: gSul, sombra: true })
chamines.push(bocaDaChamine(forno.x, forno.z, -PI / 2, CHAMINE.Padaria_Forno))
reservar(forno.x + 0.5, forno.z + 2, 6.5)
const vaporPao = []
// Travessa do Pão Partido [CANÔNICO]: rua estreita com padarias e cestos de pão nas portas
for (const lado of [-1, 1]) {
  const padarias = fileira({ eixo: "z", linha: 0, meia: 3, de: 36, ate: 73, lado, tipos: ["Reboco", "Madeira"], grupoId: gSul, prefixo: "Padaria — " })
  for (const c of padarias) {
    const [x, z] = naFrente(c.x, c.z, c.rot, c.c.D / 2 + 0.5, 1.8)
    objeto("cidade/Cestos_Pao", "Cestos de pão", [x, 0, z], c.rot, { grupoId: gSul })
  }
}
{
  const [x, z] = naFrente(forno.x, forno.z, -PI / 2, 4.1, 1.8)
  objeto("cidade/Cestos_Pao", "Cestos de pão (Forno da Aurora)", [x, 0, z], -PI / 2, { grupoId: gSul })
  vaporPao.push([r2(x), 1.1, r2(z)])
}

// Rua dos Bancos Compridos [CANÔNICO]: cruza a travessa em z = 80; mesas compridas dos dois
// lados e a taverna de dois andares com varanda larga
for (const z of [77.1, 82.9]) {
  for (const x of [-38, -27, -16, 16, 27, 38]) objeto("cidade/Mesa_Comprida", "Mesa comprida com bancos", [x, 0, z], 0, { grupoId: gSul })
}
const taverna = { x: 17, z: 91.5 }
objeto("cidade/Taverna", "Taverna (varanda larga)", [taverna.x, 0, taverna.z], PI, { grupoId: gSul, sombra: true })
chamines.push(bocaDaChamine(taverna.x, taverna.z, PI, CHAMINE.Taverna))
reservar(taverna.x, taverna.z, 8.5)
for (const lado of [-1, 1]) {
  fileira({ eixo: "x", linha: 80, meia: 4.5, de: -46, ate: 46, lado, tipos: ["Baixa", "Reboco", "Baixa"], grupoId: gSul, prefixo: "Rua dos Bancos Compridos — " })
}

// Largo do Caldeirão [CANÔNICO] em (0, 0, 115): largo de pedra com o caldeirão gigante no centro.
// O largo fica sobre uma plataforma, para a Escadaria da Fumaça Doce poder DESCER para o sul.
objeto("cidade/Largo_Elevado", "Largo do Caldeirão", [0, 0, 115], 0, { grupoId: gSul, sombra: true })
objeto("cidade/Caldeirao", "Caldeirão de ferro gigante", [0, LARGO.altura, 115], 0, { grupoId: gSul, sombra: true })
reservar(0, 115, LARGO.raio + 2)
// Escadaria da Fumaça Doce [CANÔNICO]: desce para o sul a partir do largo até z = 160
const escadaInicio = 115 + 12.5
objeto("cidade/Escadaria", "Escadaria da Fumaça Doce", [0, 0, escadaInicio], 0, { grupoId: gSul, sombra: true })
for (let z = escadaInicio; z < escadaInicio + ESCADARIA.comprimento; z += 6) reservar(0, z, 7)
// Porta da adega [CANÔNICO]: no pé da escadaria
objeto("cidade/Adega", "Porta da adega", [0, 0, escadaInicio + ESCADARIA.comprimento + 1.6], PI, { grupoId: gSul, sombra: true })
reservar(0, escadaInicio + ESCADARIA.comprimento + 4, 7)
// Casas em volta do largo e da escadaria (chaminés: várias pelo distrito)
for (const [x, z, t] of [
  [-24, 104, "Baixa"],
  [24, 108, "Baixa"],
  [-24, 122, "Reboco"],
  [25, 124, "Baixa"],
  [-16, 140, "Baixa"],
  [16, 142, "Madeira"],
  [-15, 154, "Baixa"],
  [15, 156, "Baixa"],
]) {
  const c = CASA[t]
  const rot = x < 0 ? PI / 2 : -PI / 2
  if (!livre(x, z, 3.5)) continue
  objeto(c.asset, `Casa do Largo — ${c.nome}`, [x, 0, z], rot, { grupoId: gSul })
  reservar(x, z, 3.5)
  if (c.chamine) chamines.push(bocaDaChamine(x, z, rot, c.chamine))
}

// ---------------------------------------------------------------------------
// LESTE — Distrito Residencial e de Lazer (seção 2.6)
// ---------------------------------------------------------------------------
const gLeste = grupo("Leste — Distrito Residencial e de Lazer")
rua("Rua dos Varais", 34, -3.5, 92, 3.5)
rua("Largo das Termas", 88, -3.5, 96, 16, "patio")
rua("Estrada para os vilarejos de ervas", 96, -3, 240, 3, "estrada")
rua("Rua da Ponte", 108, 3, 112, 14)
rua("Rua do Relógio", 118, -18, 122, -3)
rua("Praça do Relógio de Sol", 108, -42, 132, -18, "praca")
const CANAL_Z = 20
rua("Canal Manso", 38, CANAL_Z - 3, 240, CANAL_Z + 3, "canal")

// Pousada da Porta Azul [CANÔNICO]: perto do Arco das Fitas, na Rua dos Varais
objeto("cidade/Pousada_Porta_Azul", "Pousada da Porta Azul", [43, 0, -9.2], 0, { grupoId: gLeste, sombra: true })
reservar(43, -9.2, 6)

// Canal Manso [CANÔNICO]: de oeste para leste em z = 20, seguindo para fora da cidade
for (let x = 40; x < 240; x += 20) objeto("cidade/Canal", "Canal Manso", [x + 10, 0, CANAL_Z], 0, { grupoId: gLeste, escala: [2, 1, 1] })
// Ponte dos Recados [CANÔNICO]: no meio do distrito, sobre o canal
objeto("cidade/Ponte_Recados", "Ponte dos Recados", [110, 0, CANAL_Z], 0, { grupoId: gLeste, sombra: true })
reservar(110, CANAL_Z, 7)
// Palco da Lua Cheia [CANÔNICO]: na margem do canal, perto da ponte; canal ao fundo do palco
objeto("cidade/Palco_Lua_Cheia", "Palco da Lua Cheia", [128, 0, 26.5], 0, { grupoId: gLeste, sombra: true })
reservar(128, 32, 14)
// Termas da Pedra Morna [CANÔNICO]: no fim da Rua dos Varais, junto ao canal; vapor no telhado
const termas = { x: 102, z: 10.3, rot: -PI / 2 }
objeto("cidade/Termas", "Termas da Pedra Morna", [termas.x, 0, termas.z], termas.rot, { grupoId: gLeste, sombra: true })
reservar(termas.x, termas.z, 10)
const vaporTermas = VAPOR_TERMAS.map(([vx, vy, vz]) => {
  const [x, z] = naFrente(termas.x, termas.z, termas.rot, vz, vx)
  return [r2(x), vy, r2(z)]
})

// Rua dos Varais [CANÔNICO]: casas de dois andares, paredes claras, floreiras; varais com
// roupas coloridas cruzando a rua
for (const lado of [-1, 1]) {
  const casas = fileira({ eixo: "x", linha: 0, meia: 3.5, de: 36, ate: 90, lado, tipos: ["Reboco", "Madeira"], grupoId: gLeste, prefixo: "Rua dos Varais — " })
  for (const c of casas) {
    const [x, z] = naFrente(c.x, c.z, c.rot, c.c.D / 2 + 0.3, -1.9)
    objeto("cidade/Floreira", "Floreira", [x, 0, z], c.rot, { grupoId: gLeste })
  }
}
for (const x of [52, 64, 76, 86]) objeto("cidade/Varal", "Varal cruzando a rua", [x, 4.3, 0], PI / 2, { grupoId: gLeste })

// Praça do Relógio de Sol [CANÔNICO] em (120, 0, -30): praça arborizada, relógio no centro
objeto("cidade/Relogio_Sol", "Relógio de sol", [120, 0, -30], 0, { grupoId: gLeste, sombra: true })
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * 2 * PI + PI / 8
  objeto(`natureza-lowpoly/CommonTree_${(i % 4) + 1}`, "Árvore da praça", [120 + Math.cos(a) * 9.5, 0, -30 + Math.sin(a) * 9.5], sorte() * 2 * PI, {
    grupoId: gLeste,
    escala: [2.4, 2.4, 2.4],
  })
}
reservar(120, -30, 14)
// Horta das Sete Cercas [CANÔNICO]: atrás da praça do relógio
objeto("cidade/Horta_Sete_Cercas", "Horta das Sete Cercas", [120, 0, -52], 0, { grupoId: gLeste, sombra: true })
reservar(108, -52, 6)
reservar(120, -52, 6)
reservar(132, -52, 6)
// Torre dos Pombos [CANÔNICO]: no ponto mais alto do distrito (uma colina), perto da praça
const torre = { x: 147, z: -34 }
objeto("cidade/Colina", "Colina da Torre dos Pombos", [torre.x, 0, torre.z], 0, { grupoId: gLeste })
objeto("cidade/Torre_Pombos", "Torre dos Pombos", [torre.x, COLINA.altura - 0.15, torre.z], -PI / 2, { grupoId: gLeste, sombra: true })
reservar(torre.x, torre.z, COLINA.raio)
// Mais casas do bairro: na rua do relógio e em volta da praça
fileira({ eixo: "z", linha: 120, meia: 2, de: -17, ate: -4, lado: -1, tipos: ["Madeira", "Reboco"], grupoId: gLeste })
fileira({ eixo: "z", linha: 120, meia: 2, de: -17, ate: -4, lado: 1, tipos: ["Reboco", "Madeira"], grupoId: gLeste })
for (const [x, z] of [
  [100, -24],
  [100, -36],
  [140, -18],
  [104, -66],
  [118, -68],
  [134, -66],
  [88, -20],
  [76, -18],
  [64, -20],
  [150, -2 - 12],
]) {
  if (!livre(x, z, 3.6)) continue
  const c = sorte() < 0.5 ? CASA.Reboco : CASA.Madeira
  objeto(c.asset, `Casa do bairro — ${c.nome}`, [x, 0, z], olharPara(x, z, 120, -30), { grupoId: gLeste })
  reservar(x, z, 3.6)
}
// Casas ao sul do canal, de frente para a água
for (const x of [60, 74, 88, 148, 162]) {
  const z = CANAL_Z + 3 + 1.5 + 3
  if (!livre(x, z, 3.6)) continue
  objeto(CASA.Reboco.asset, "Casa da margem", [x, 0, z], PI, { grupoId: gLeste })
  reservar(x, z, 3.6)
}

// ---------------------------------------------------------------------------
// OESTE — Distrito Educacional e de Treinamento (seção 2.7)
// ---------------------------------------------------------------------------
const gOeste = grupo("Oeste — Distrito Educacional e de Treinamento")
rua("Pátio da Primeira Guarda", -36, -7, -50, 7, "terra")
rua("Rua da Lousa", -50, -3.5, -126, 3.5)
const CAMPO = { x0: -174, x1: -128, z0: -17, z1: 17 }
rua("Campo dos Mil Passos", CAMPO.x0, CAMPO.z0, CAMPO.x1, CAMPO.z1, "campo")
rua("Estrada para a cidade agrícola", -176, -3, -240, 3, "estrada")

// Escola de Esgrima Linha Firme [CANÔNICO]: ao lado do pátio; portão largo para o pátio
objeto("cidade/Escola_Esgrima", "Escola de Esgrima Linha Firme", [-43, 0, -17.6], 0, { grupoId: gOeste, sombra: true })
reservar(-43, -17.6, 11)
// Biblioteca da Pena Gasta [CANÔNICO]: no fim da Rua da Lousa
objeto("cidade/Biblioteca", "Biblioteca da Pena Gasta", [-118, 0, -12.2], 0, { grupoId: gOeste, sombra: true })
reservar(-118, -12.2, 8.5)
// Oficina das Mãos Abertas [CANÔNICO]: na Rua da Lousa, perto do campo; portas largas abertas
objeto("cidade/Oficina_Maos_Abertas", "Oficina das Mãos Abertas", [-108, 0, 9], PI, { grupoId: gOeste, sombra: true })
reservar(-108, 9, 9.5)
// Campo dos Mil Passos [CANÔNICO] em (-150, 0, 0): bonecos de treino em fileiras
for (const z of [-9, -3, 3, 9]) {
  for (const x of [-164, -158, -152, -146, -140]) objeto("cidade/Boneco_Treino", "Boneco de treino", [x, 0, z], PI / 2, { grupoId: gOeste, escala: [1.3, 1.3, 1.3] })
}
reservar(-151, 0, 24)
// Escola do Rumo Certo [CANÔNICO]: na borda do campo, com a bússola virada para ele
objeto("cidade/Escola_Rumo_Certo", "Escola do Rumo Certo", [-151, 0, CAMPO.z1 + 6.5], PI, { grupoId: gOeste, sombra: true })
reservar(-151, CAMPO.z1 + 6.5, 6)
// Rua da Lousa [CANÔNICO]: lousas pretas presas nas paredes
for (const lado of [-1, 1]) {
  const casas = fileira({ eixo: "x", linha: 0, meia: 3.5, de: -126, ate: -52, lado, tipos: ["Reboco", "Baixa"], grupoId: gOeste, prefixo: "Rua da Lousa — " })
  for (const c of casas) {
    const [x, z] = naFrente(c.x, c.z, c.rot, c.c.D / 2, 2.2)
    objeto("cidade/Lousa", "Lousa", [x, 1.6, z], c.rot, { grupoId: gOeste, escala: [1.4, 1.4, 1.4] })
  }
}
// Pátio da Primeira Guarda [CANÔNICO]: pequeno pátio de terra batida (pintado no chão)

// ---------------------------------------------------------------------------
// ARREDORES (seção 2.8)
// ---------------------------------------------------------------------------
const gArredores = grupo("Arredores")
// Norte: estrada para uma floresta iluminada e acolhedora (o caminho para o Labirinto)
rua("Estrada da floresta", -3, -137, 3, -240, "estrada")
rua("Floresta", -120, -168, 120, -240, "floresta")
const arvores = []
for (let i = 0; i < 600 && arvores.length < 80; i++) {
  const x = (sorte() - 0.5) * 220
  const z = -172 - sorte() * 64
  if (Math.abs(x) < 9) continue
  if (arvores.some(([ax, az]) => Math.hypot(ax - x, az - z) < 7.5)) continue
  arvores.push([x, z])
  const t = sorte()
  const asset = t < 0.75 ? `natureza-lowpoly/CommonTree_${1 + Math.floor(sorte() * 5)}` : `natureza-lowpoly/PineTree_${1 + Math.floor(sorte() * 5)}`
  const s = 3.2 + sorte() * 1.2
  objeto(asset, "Árvore da floresta", [x, 0, z], sorte() * 2 * PI, { grupoId: gArredores, escala: [s, s, s] })
}
for (let i = 0; i < 14; i++) {
  const x = (i % 2 ? 1 : -1) * (12 + sorte() * 90)
  const z = -166 - sorte() * 8
  objeto(sorte() < 0.5 ? "natureza-estilizada/Bush_Large_Flowers" : "natureza-estilizada/Bush_Large", "Arbusto na borda da floresta", [x, 0, z], sorte() * 2 * PI, {
    grupoId: gArredores,
    escala: [1.8, 1.8, 1.8],
  })
}
// lanternas ao longo da estrada da floresta: a luz suave entre as árvores
const lanternasFloresta = []
for (let z = -150; z > -236; z -= 14) {
  for (const lado of [-1, 1]) {
    const x = lado * 4.5
    objeto("cidade/Poste_Lanterna", "Lanterna da estrada da floresta", [x, 0, z + (lado > 0 ? 7 : 0)], lado > 0 ? -PI / 2 : PI / 2, { grupoId: gArredores })
    lanternasFloresta.push([x, z + (lado > 0 ? 7 : 0)])
  }
}
// Oeste: estrada para os campos de plantação (pintados no chão)
rua("Plantações", -186, -90, -240, 90, "plantacao")
// Sudoeste: montanhas ao longe
objeto("rts/Mountain_Group_1", "Montanhas ao longe", [-205, 0, 205], 0.6, { grupoId: gArredores, escala: [26, 26, 26] })
objeto("rts/Mountain_Group_2", "Montanhas ao longe", [-150, 0, 228], 2.1, { grupoId: gArredores, escala: [24, 22, 24] })
objeto("rts/MountainLarge_Single", "Montanha ao longe", [-232, 0, 150], 0, { grupoId: gArredores, escala: [30, 30, 30] })
// Sudeste: campos abertos com pequenos relevos
for (const [x, z, s] of [
  [150, 150, 1.4],
  [195, 120, 1],
  [185, 200, 1.6],
  [120, 210, 0.9],
  [215, 160, 0.8],
]) {
  objeto("cidade/Colina", "Relevo do campo", [x, 0, z], 0, { grupoId: gArredores, escala: [s * 1.6, s * 0.7, s * 1.3] })
}
// Sul: algumas casinhas espalhadas ao longe (vilarejos do sul)
for (const [x, z, r] of [
  [-62, 205, 0.4],
  [-48, 214, -0.3],
  [38, 200, 2.8],
  [52, 214, 3.4],
  [64, 203, 2.2],
  [-8, 226, 0.1],
]) {
  objeto(CASA.Baixa.asset, "Casinha dos vilarejos do sul", [x, 0, z], r, { grupoId: gArredores })
}
rua("Estrada do sul", -2.5, 166, 2.5, 240, "estrada")

// ---------------------------------------------------------------------------
// Chão pintado: praça, ruas, pátios, canal, campo, plantações, floresta
// ---------------------------------------------------------------------------
async function pinturaDoChao() {
  const PX = 4096
  const k = PX / TAMANHO_TERRENO
  const p = (m) => (m + TAMANHO_TERRENO / 2) * k
  const r = (m) => m * k
  const COR = {
    grama: "#7FB069",
    rua: "#A89F94",
    patio: "#D9CFBF",
    praca: "#D9CFBF",
    largo: "#C4B8A6",
    terra: "#B59A72",
    estrada: "#BFA582",
    canal: "#6FA8B8",
    campo: "#98AE68",
    floresta: "#93C072",
  }
  const ret = (q, cor) => `<rect x="${p(q.x0)}" y="${p(q.z0)}" width="${r(q.x1 - q.x0)}" height="${r(q.z1 - q.z0)}" fill="${cor}" />`
  const camadas = { fundo: [], base: [], topo: [] }
  for (const q of ruas) {
    if (q.cor === "floresta") camadas.fundo.push(ret(q, COR.floresta))
    else if (q.cor === "plantacao") {
      // faixas de plantação em cores suaves de lavoura
      const cores = ["#A9C46E", "#C9C27A", "#8FB861", "#D6C68A", "#9DBF67"]
      for (let z = q.z0, i = 0; z < q.z1; z += 12, i++) camadas.fundo.push(ret({ x0: q.x0, x1: q.x1, z0: z, z1: Math.min(z + 11, q.z1) }, cores[i % cores.length]))
    } else if (q.cor === "campo") {
      camadas.base.push(ret(q, COR.campo))
      // caminho gasto em volta de todo o campo
      camadas.topo.push(
        `<rect x="${p(q.x0 + 2)}" y="${p(q.z0 + 2)}" width="${r(q.x1 - q.x0 - 4)}" height="${r(q.z1 - q.z0 - 4)}" rx="${r(4)}" fill="none" stroke="${COR.terra}" stroke-width="${r(2.4)}" />`,
      )
      // trechos de terra entre as fileiras de bonecos
      for (const z of [-9, -3, 3, 9]) camadas.topo.push(ret({ x0: -167, x1: -137, z0: z - 1, z1: z + 1 }, "#AE9670"))
    } else if (q.cor === "canal") {
      camadas.base.push(ret({ ...q, z0: q.z0 + 0.5, z1: q.z1 - 0.5 }, COR.canal))
    } else {
      camadas.base.push(ret(q, COR[q.cor] ?? COR.rua))
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${PX}" height="${PX}">
  <defs><filter id="suave"><feGaussianBlur stdDeviation="${r(2.5)}" /></filter></defs>
  <rect width="100%" height="100%" fill="${COR.grama}" />
  <g filter="url(#suave)">${camadas.fundo.join("")}
    <ellipse cx="${p(170)}" cy="${p(170)}" rx="${r(60)}" ry="${r(45)}" fill="#8DBA6C" />
    <ellipse cx="${p(120)}" cy="${p(200)}" rx="${r(40)}" ry="${r(25)}" fill="#A3C47A" />
  </g>
  ${camadas.base.join("")}
  <circle cx="${p(0)}" cy="${p(0)}" r="${r(34)}" fill="#C4B8A6" />
  <circle cx="${p(0)}" cy="${p(0)}" r="${r(30)}" fill="${COR.praca}" stroke="#B9AD9A" stroke-width="${r(0.4)}" />
  <g stroke="#C6BAA7" stroke-width="${r(0.12)}" fill="none">${[6, 12, 18, 24].map((a) => `<circle cx="${p(0)}" cy="${p(0)}" r="${r(a)}" />`).join("")}</g>
  <circle cx="${p(120)}" cy="${p(-30)}" r="${r(12)}" fill="${COR.praca}" />
  <circle cx="${p(0)}" cy="${p(115)}" r="${r(15.5)}" fill="${COR.largo}" />
  ${camadas.topo.join("")}
</svg>`
  const webp = await sharp(Buffer.from(svg)).webp({ quality: 85 }).toBuffer()
  return `data:image/webp;base64,${webp.toString("base64")}`
}

// ---------------------------------------------------------------------------
// Partículas e luzes
// ---------------------------------------------------------------------------
const emissor = (nome, tipo, posicao, extra) => ({ id: id(), nome, tipo, posicao, ...extra })
const brilhoDoPortal = (quantidade, opacidade) =>
  emissor("Brilho do Portal", "brilho", [0, 2.6, 0], { area: [1.45, 1.4, 0.08], altura: 2.2, quantidade, tamanho: 0.12, cor: "#CFE8FF", opacidade })
const fumacas = (opacidade, tamanho) =>
  chamines.map((c, i) =>
    emissor(`Fumaça de chaminé ${i + 1}`, "fumaca", c, { area: [0.3, 0, 0.3], altura: 9, quantidade: 12, tamanho, cor: "#dcd6cf", opacidade }),
  )
const vaporTermasEm = (opacidade) =>
  vaporTermas.map((v, i) => emissor(`Vapor das termas ${i + 1}`, "vapor", v, { area: [0.6, 0, 0.6], altura: 4.5, quantidade: 14, tamanho: 1.3, cor: "#f4f1ec", opacidade }))
const nevoaEscadaria = (opacidade) =>
  emissor("Névoa fina na escadaria", "nevoa", [0, 0.6, escadaInicio + ESCADARIA.comprimento / 2], {
    area: [4.5, 0.6, ESCADARIA.comprimento / 2],
    altura: 0,
    quantidade: 26,
    tamanho: 3.2,
    cor: "#f3ede6",
    opacidade,
  })
const pombos = () =>
  emissor("Pombos da torre", "passaros", [torre.x, COLINA.altura + TORRE_TOPO + 3, torre.z], {
    area: [9, 1.5, 9],
    altura: 0,
    quantidade: 10,
    tamanho: 0.8,
    cor: "#6d6a72",
    opacidade: 0.9,
  })
const passaros = () =>
  emissor("[LIVRE] Pássaros sobre a cidade", "passaros", [0, 55, 0], { area: [160, 10, 160], altura: 0, quantidade: 14, tamanho: 2.2, cor: "#3d3d46", opacidade: 0.8 })
// luz suave entre as árvores: pontinhos dourados e lentos (pólen ao sol), sem cara de magia
const luzDaFloresta = (opacidade) =>
  emissor("Luz suave entre as árvores", "brilho", [0, 1, -205], { area: [70, 2, 34], altura: 5, quantidade: 140, tamanho: 0.35, cor: "#FFE6A8", opacidade })
const vaporDosPaes = (opacidade) =>
  vaporPao.map((v) => emissor("Vapor dos pães", "vapor", v, { area: [0.45, 0, 0.2], altura: 1.4, quantidade: 8, tamanho: 0.6, cor: "#f7f3ee", opacidade }))

const luz = (nome, posicao, cor, intensidade, alcance) => ({ id: id(), nome, posicao, cor, intensidade, alcance })
const luzDoPortal = (i, a) => luz("Luz do Portal", [0, 3.9, 0], "#CFE8FF", i, a)
// poucas luzes (seção 2.1): o Portal, a Alameda, o Pátio do Sino e a estrada da floresta
const luzesDaNoite = () => [
  ...[-48, -70, -92].map((z) => luz("Lanternas da Alameda", [0, 4, z], "#FFC46A", 90, 26)),
  luz("Lanternas do Pátio do Sino", [0, 5, -125], "#FFC46A", 90, 24),
  luz("Lanternas da estrada da floresta", [0, 5, -170], "#FFC46A", 70, 26),
  luz("Lanternas da estrada da floresta", [0, 5, -205], "#FFC46A", 70, 26),
]
const luzesDaFloresta = () => [luz("Luz suave da floresta", [0, 6, -190], "#FFE2A8", 30, 40), luz("Luz suave da floresta", [0, 6, -222], "#FFE2A8", 30, 40)]

function ambiente({ topo, horizonte, base, nevoa, densidade, estrelas = false, emissores }) {
  return {
    nevoaAtiva: Boolean(nevoa),
    nevoaCor: nevoa ?? "#dcebf5",
    nevoaDensidade: densidade ?? 0.001,
    particulas: "nenhuma",
    particulasQuantidade: 0,
    ceuTopo: topo,
    ceuHorizonte: horizonte,
    ceuBase: base,
    estrelas,
    emissores,
  }
}

const SOMBRA = 240 // a cidade inteira

const ESTADOS = {
  // Dia: sol alto, quente e suave, céu limpo (estado padrão do primeiro andar)
  dia: {
    nome: "Dia",
    luz: {
      ambienteCor: "#e3ecf5",
      ambienteIntensidade: 0.85,
      solCor: "#FFF0D8",
      solIntensidade: 2.8,
      solPosicao: [130, 260, 90],
      sombraArea: SOMBRA,
      pontuais: [luzDoPortal(8, 12), ...luzesDaFloresta()],
    },
    ambiente: ambiente({
      topo: "#4f9fe0",
      horizonte: "#9ED0F0",
      base: "#a2b8a0",
      emissores: [brilhoDoPortal(30, 0.7), ...fumacas(0.4, 2.2), ...vaporTermasEm(0.4), nevoaEscadaria(0.35), ...vaporDosPaes(0.3), pombos(), passaros(), luzDaFloresta(0.55)],
    }),
  },
  // Entardecer: luz dourada vinda do oeste; fumaça das chaminés mais visível
  entardecer: {
    nome: "Entardecer",
    luz: {
      ambienteCor: "#f0d2c2",
      ambienteIntensidade: 0.85,
      solCor: "#FFB870",
      solIntensidade: 2.9,
      solPosicao: [-240, 120, -40],
      sombraArea: SOMBRA,
      pontuais: [luzDoPortal(18, 16), ...luzesDaFloresta()],
    },
    ambiente: ambiente({
      topo: "#6b78c0",
      horizonte: "#ffb48a",
      base: "#8a7480",
      nevoa: "#f1c7aa",
      densidade: 0.0011,
      emissores: [brilhoDoPortal(45, 0.85), ...fumacas(0.75, 2.8), ...vaporTermasEm(0.5), nevoaEscadaria(0.45), ...vaporDosPaes(0.3), pombos(), passaros(), luzDaFloresta(0.7)],
    }),
  },
  // Noite: luz baixa azulada; lanternas da Alameda acesas; Portal visível; vapor das termas
  noite: {
    nome: "Noite",
    luz: {
      ambienteCor: "#7f95c8",
      ambienteIntensidade: 0.55,
      solCor: "#7F95C8",
      solIntensidade: 0.7,
      solPosicao: [-90, 220, 130],
      sombraArea: SOMBRA,
      pontuais: [luzDoPortal(160, 40), ...luzesDaNoite()],
    },
    ambiente: ambiente({
      topo: "#0b1430",
      horizonte: "#2a3767",
      base: "#141a2c",
      nevoa: "#1f2a4f",
      densidade: 0.0011,
      estrelas: true,
      emissores: [brilhoDoPortal(70, 1), ...fumacas(0.3, 2.2), ...vaporTermasEm(0.65), nevoaEscadaria(0.4)],
    }),
  },
}
const estados = Object.values(ESTADOS).map((e) => ({ id: id(), nome: e.nome, luz: e.luz, ambiente: e.ambiente, trilhas: [] }))

// ---------------------------------------------------------------------------
// Câmeras salvas (seção 2.10), exatamente nas posições do documento
// ---------------------------------------------------------------------------
const ponto = (nome, modo, posicao, alvo, zoom = 1) => ({ id: id(), nome, vista: { modo, posicao, alvo, zoom } })
const pontosCamera = [
  ponto("Cidade inteira", "perspectiva", [180, 200, 180], [0, 0, 0]),
  ponto("Distrito Comercial", "perspectiva", [60, 70, -40], [0, 0, -110]),
  ponto("Distrito Gastronômico", "perspectiva", [-60, 70, 40], [0, 0, 110]),
  ponto("Distrito Residencial", "perspectiva", [40, 70, 60], [110, 0, 0]),
  ponto("Distrito Educacional", "perspectiva", [-40, 70, -60], [-110, 0, 0]),
  // extra: a mesma maquete em vista isométrica, como uma maquete sobre a mesa
  ponto("Maquete (isométrica)", "isometrica", [180, 200, 180], [0, 0, 0], 2.6),
]

const cena = {
  versao: 1,
  id: randomUUID(),
  nome: "Cidade dos Começos — Maquete",
  salvoEm: new Date().toISOString(),
  objetos,
  grupos,
  pontosCamera,
  cartoes: [],
  trilhas: [],
  modoCamera: "perspectiva",
  vista: pontosCamera[0].vista,
  luz: structuredClone(ESTADOS.dia.luz),
  ambiente: structuredClone(ESTADOS.dia.ambiente),
  terreno: { corBase: "#7FB069", pintura: await pinturaDoChao(), tamanho: TAMANHO_TERRENO },
  estados,
}

writeFileSync(SAIDA, JSON.stringify(cena, null, 1))
console.log(`${objetos.length} objetos, ${chamines.length} chaminés com fumaça, em ${SAIDA}`)
console.log(grupos.map((g) => `${g.nome}: ${objetos.filter((o) => o.grupoId === g.id).length}`).join("\n"))
console.log(`com sombra: ${objetos.filter((o) => !o.semSombra).length}`)
