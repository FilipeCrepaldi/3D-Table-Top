// Monta casas inteiras com as peças modulares do Medieval Village (paredes, cantos, telhados)
// e grava cada casa como um único modelo em public/models/cidade/Casa_*.gltf.
//
//   node scripts/cidade/casas.mjs
//
// Por que unir: uma casa de dois andares tem umas 40 peças. Com 20 casas na praça seriam
// 800 objetos para o editor e para a placa de vídeo. Unidas, cada casa vira um objeto só,
// e as texturas continuam sendo as do pacote medieval (o arquivo aponta para ../medieval/).
//
// Convenção de cada casa: origem no centro da planta, no chão; FACHADA (porta) para +Z.
import { NodeIO } from "@gltf-transform/core"
import { KHRMaterialsUnlit } from "@gltf-transform/extensions"
import { dedup, flatten, join as unirMalhas, mergeDocuments, prune } from "@gltf-transform/functions"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { CASAS } from "./casas-medidas.mjs"
import { material, parte, salvarGlb, THREE } from "./gltf.mjs"

const PECAS = "public/models/medieval"
const SAIDA = "public/models/cidade"
const io = new NodeIO().registerExtensions([KHRMaterialsUnlit])

const PI = Math.PI
const ANDAR = 3.12 // altura de uma parede do kit

// ---------------------------------------------------------------------------
// Composição: a lista de peças de uma casa
// ---------------------------------------------------------------------------

/**
 * @param {object} c
 * @param {number} c.largura   módulos de 2 m na frente (x): 2, 3 ou 4
 * @param {number} c.fundo     módulos de 2 m na lateral (z)
 * @param {1|2} c.andares
 * @param {"Plaster"|"WoodGrid"} c.superior  acabamento do andar de cima
 * @param {boolean} [c.chamine]
 */
function compor(c) {
  const pecas = []
  const W = c.largura * 2
  const D = c.fundo * 2
  let contagem = 0
  const add = (id, x, y, z, rotY = 0, escala) => pecas.push({ id, pos: [x, y, z], rotY, escala })
  // Peça presa a uma parede: (dx, dz) é o deslocamento no sistema da parede
  const naParede = (id, x, y, z, rotY, dx = 0, dz = 0) =>
    add(id, x + dx * Math.cos(rotY) + dz * Math.sin(rotY), y, z - dx * Math.sin(rotY) + dz * Math.cos(rotY), rotY)
  // Parede com o que vai no vão: vidraça na janela, folha na porta (senão a casa fica vazada)
  const parede = (id, x, y, z, rotY) => {
    add(id, x, y, z, rotY)
    contagem++
    if (id.includes("Window_Wide")) {
      naParede("Window_Wide_Round1", x, y, z, rotY)
      if (contagem % 3 === 0) naParede("WindowShutters_Wide_Round_Open", x, y, z, rotY)
    } else if (id.includes("Window_Thin")) {
      naParede("Window_Thin_Round1", x, y, z, rotY)
    } else if (id.includes("Door")) {
      naParede("Door_1_Round", x, y, z, rotY, -0.51, -0.1)
    }
  }

  // índices (ao longo de cada parede) que recebem janela
  const janelas = (n, pular = -1) => [...Array(n).keys()].filter((i) => i !== pular && (n <= 2 || i % 2 === (n % 2 === 0 ? 0 : 1) || i === 0 || i === n - 1))

  for (let andar = 0; andar < c.andares; andar++) {
    const y = andar * ANDAR
    const terreo = andar === 0
    const reta = terreo ? "Wall_UnevenBrick_Straight" : c.superior === "WoodGrid" ? "Wall_Plaster_WoodGrid" : "Wall_Plaster_Straight"
    const janela = terreo ? "Wall_UnevenBrick_Window_Wide_Round" : "Wall_Plaster_Window_Wide_Round"
    const janelaFina = terreo ? "Wall_UnevenBrick_Window_Thin_Round" : "Wall_Plaster_Window_Thin_Round"
    const porta = "Wall_UnevenBrick_Door_Round"

    // Frente (+Z) e fundos (-Z)
    const meio = Math.floor((c.largura - 1) / 2)
    const comJanelaFrente = janelas(c.largura)
    for (let i = 0; i < c.largura; i++) {
      const x = -W / 2 + 1 + i * 2
      let frente = comJanelaFrente.includes(i) ? janela : reta
      if (terreo && i === meio) frente = porta
      else if (!terreo) frente = janela
      parede(frente, x, y, D / 2, 0)
      parede(i === meio ? janelaFina : reta, x, y, -D / 2, PI)
    }
    // Laterais (+X e -X)
    for (let j = 0; j < c.fundo; j++) {
      const z = D / 2 - 1 - j * 2
      const comJanela = j % 2 === 1 || (c.fundo <= 2 && j === 0)
      parede(comJanela ? janelaFina : reta, W / 2, y, z, PI / 2)
      parede(comJanela ? janelaFina : reta, -W / 2, y, z, -PI / 2)
    }
    // Cantos
    const canto = terreo ? "Corner_Exterior_Brick" : "Corner_Exterior_Wood"
    add(canto, W / 2, y, D / 2, 0)
    add(canto, -W / 2, y, D / 2, -PI / 2)
    add(canto, -W / 2, y, -D / 2, PI)
    add(canto, W / 2, y, -D / 2, PI / 2)
  }

  // Miolo escuro: visto pelas janelas, parece o interior da casa (e não a grama do outro lado)
  add("__interior", 0, 0, 0, 0, [W - 0.75, c.andares * ANDAR - 0.05, D - 0.75])

  // Friso entre os andares
  if (c.andares === 2) {
    for (let i = 0; i < c.largura; i++) {
      const x = -W / 2 + 1 + i * 2
      add("Wall_BottomCover", x, ANDAR, D / 2, 0)
      add("Wall_BottomCover", x, ANDAR, -D / 2, PI)
    }
    for (let j = 0; j < c.fundo; j++) {
      const z = D / 2 - 1 - j * 2
      add("Wall_BottomCover", W / 2, ANDAR, z, PI / 2)
      add("Wall_BottomCover", -W / 2, ANDAR, z, -PI / 2)
    }
  }

  // Telhado: cumeeira no eixo Z, com as empenas (triângulos) na frente e nos fundos
  const topo = c.andares * ANDAR
  add(`Roof_RoundTiles_${W}x${D}`, 0, topo, 0, 0)
  add(`Roof_Front_Brick${W}`, 0, topo, D / 2, 0)
  add(`Roof_Front_Brick${W}`, 0, topo, -D / 2, PI)
  if (c.chamine) add("Prop_Chimney", W / 2 - 1.2, topo - 1.2, -D / 2 + 1.5, 0)

  return pecas
}

// ---------------------------------------------------------------------------
// União das peças num único modelo
// ---------------------------------------------------------------------------

// Caixa de 1 x 1 x 1 m (base no chão) para o miolo das casas
const INTERIOR = join(tmpdir(), "cidade-interior.glb")
await salvarGlb(INTERIOR, "Interior", [
  parte(new THREE.BoxGeometry(1, 1, 1), material("Interior", "#2A2320", { rugosidade: 1 }), { pos: [0, 0.5, 0] }),
])

const cache = new Map()
async function lerPeca(id) {
  if (id === "__interior") return io.read(INTERIOR)
  if (!cache.has(id)) cache.set(id, readFileSync(join(PECAS, `${id}.gltf`), "utf8"))
  return io.readJSON({ json: JSON.parse(cache.get(id)), resources: await recursos(id) })
}

const recursosCache = new Map()
async function recursos(id) {
  const json = JSON.parse(cache.get(id))
  const r = {}
  for (const b of json.buffers ?? []) r[b.uri] = readFileSync(join(PECAS, b.uri))
  for (const im of json.images ?? []) {
    if (!recursosCache.has(im.uri)) recursosCache.set(im.uri, readFileSync(join(PECAS, im.uri)))
    r[im.uri] = recursosCache.get(im.uri)
  }
  return r
}

async function unir(nome, pecas) {
  const doc = await io.readJSON({ json: { asset: { version: "2.0" } }, resources: {} })
  const raiz = doc.createNode(nome)
  doc.createScene(nome).addChild(raiz)

  for (const p of pecas) {
    const fonte = await lerPeca(p.id)
    const mapa = mergeDocuments(doc, fonte)
    const cenaNova = mapa.get(fonte.getRoot().getDefaultScene() ?? fonte.getRoot().listScenes()[0])
    const s = Math.sin(p.rotY / 2)
    const c = Math.cos(p.rotY / 2)
    const no = doc.createNode(p.id).setTranslation(p.pos).setRotation([0, s, 0, c])
    if (p.escala) no.setScale(p.escala)
    for (const filho of cenaNova.listChildren()) no.addChild(filho)
    raiz.addChild(no)
    cenaNova.dispose()
  }

  // um buffer só
  const buffers = doc.getRoot().listBuffers()
  for (const b of buffers.slice(1)) {
    for (const a of doc.getRoot().listAccessors()) if (a.getBuffer() === b) a.setBuffer(buffers[0])
    b.dispose()
  }
  buffers[0].setURI(`${nome}.bin`)

  await doc.transform(dedup(), flatten(), unirMalhas({ keepNamed: false }), dedup(), prune())

  // texturas: aponta para as do pacote medieval, sem copiar
  for (const t of doc.getRoot().listTextures()) t.setURI(`../medieval/${t.getURI() || `${t.getName()}.png`}`)

  const { json, resources } = await io.writeJSON(doc)
  writeFileSync(join(SAIDA, `${nome}.gltf`), JSON.stringify(json))
  writeFileSync(join(SAIDA, `${nome}.bin`), resources[`${nome}.bin`])
}

const lista = JSON.parse(readFileSync(join(SAIDA, "modelos.json"), "utf8")).filter((m) => !m.arquivo.startsWith("Casa_"))
for (const [arquivo, casa] of Object.entries(CASAS)) {
  await unir(arquivo, compor(casa))
  lista.push({ arquivo, nome: casa.nome, tipo: "Casa", ext: ".gltf" })
  console.log(`  ${arquivo}.gltf`)
}
writeFileSync(join(SAIDA, "modelos.json"), JSON.stringify(lista, null, 1))
