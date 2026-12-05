// Ferramentas para gerar modelos .glb a partir de geometrias do Three.js, sem Blender.
// Usadas por scripts/cidade/modelos.mjs.
//
// Cada modelo é uma lista de partes { geometria, material }. As partes do mesmo material
// são unidas numa só malha, então um modelo inteiro custa poucas chamadas de desenho.
import { Document, NodeIO } from "@gltf-transform/core"
import { readFileSync, writeFileSync } from "node:fs"
import { KHRMaterialsUnlit } from "@gltf-transform/extensions"
import * as THREE from "three"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"

/** "#D9CFBF" -> [r, g, b] em espaço linear (o que o glTF espera em baseColorFactor). */
export function linear(hex) {
  const c = new THREE.Color(hex) // Three converte o hex (sRGB) para linear
  return [c.r, c.g, c.b]
}

/**
 * Material de um modelo.
 *  cor: cor principal (hex)
 *  emissiva: cor que brilha sozinha (hex), opcional
 *  forca: intensidade do brilho (padrão 1)
 *  alfa: opacidade (1 = opaco)
 *  semLuz: não recebe iluminação (cor "pura", bom para brilhos)
 *  liso: sombreamento suave (sem facetas)
 *  rugosidade, metal: PBR
 *  textura: do pacote medieval ("Brick", "Plaster"...) ou nossa ("cidade:PedraClara"); a cor tinge
 *  metrosPorTextura: quantos metros uma repetição da textura cobre (padrão 2)
 */
export function material(nome, cor, opcoes = {}) {
  return { nome, cor, rugosidade: 0.9, metal: 0, alfa: 1, forca: 1, liso: false, metrosPorTextura: 2, ...opcoes }
}

/** Uma parte do modelo: a geometria (já posicionada) e o material. */
export function parte(geometria, mat, { pos = [0, 0, 0], rot = [0, 0, 0], escala = [1, 1, 1] } = {}) {
  const g = geometria.clone()
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(...escala),
  )
  g.applyMatrix4(m)
  return { geometria: g, mat }
}

// Deixa todas as geometrias com os mesmos atributos (posição, normal e, se houver, cor),
// sem índices, para poderem ser unidas.
function normalizar(g, liso, comCor) {
  // superfícies lisas mantêm os índices (arquivo menor); as facetadas precisam de vértices soltos
  let geo = liso ? g.clone() : g.index ? g.toNonIndexed() : g.clone()
  for (const nome of Object.keys(geo.attributes)) {
    if (!["position", "normal", "color"].includes(nome)) geo.deleteAttribute(nome)
  }
  if (!liso || !geo.attributes.normal) {
    geo.deleteAttribute("normal")
    geo.computeVertexNormals() // sem índices, cada triângulo ganha a própria normal (facetado)
  }
  if (comCor && !geo.attributes.color) {
    const n = geo.attributes.position.count
    geo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3))
  }
  if (!comCor && geo.attributes.color) geo.deleteAttribute("color")
  return geo
}

// Coordenadas de textura por projeção em caixa: cada face usa o plano mais alinhado a ela.
// Serve bem para peças facetadas de pedra (a textura não estica nas paredes nem no topo).
function uvCaixa(geo, metros) {
  const pos = geo.attributes.position
  const nor = geo.attributes.normal
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i))
    const ay = Math.abs(nor.getY(i))
    const az = Math.abs(nor.getZ(i))
    let u, v
    if (ay >= ax && ay >= az) [u, v] = [pos.getX(i), pos.getZ(i)]
    else if (ax >= az) [u, v] = [pos.getZ(i), pos.getY(i)]
    else [u, v] = [pos.getX(i), pos.getY(i)]
    uv[i * 2] = u / metros
    uv[i * 2 + 1] = -v / metros
  }
  return uv
}

const PASTA_TEXTURAS = "public/models/medieval"

/**
 * Escreve o modelo. Sem texturas sai um .glb (arquivo único); com texturas sai um .gltf + .bin
 * que aponta para as texturas do pacote medieval (../medieval/), sem copiá-las.
 * `caminho` vem sem extensão. Devolve a extensão usada.
 * Origem do modelo: o ponto (0, 0, 0) das geometrias.
 */
export async function salvarModelo(caminho, nome, partes) {
  const doc = new Document()
  doc.createBuffer().setURI(`${nome}.bin`)
  const unlit = doc.createExtension(KHRMaterialsUnlit)
  const cena = doc.createScene(nome)
  const malha = doc.createMesh(nome)
  const texturas = new Map()
  // "T_Brick_BaseColor" -> textura do pacote medieval; "cidade:PedraClara" -> textura nossa
  const textura = (arquivo) => {
    if (!texturas.has(arquivo)) {
      const nossa = arquivo.startsWith("cidade:")
      const nome = nossa ? arquivo.slice(7) : arquivo
      texturas.set(
        arquivo,
        doc
          .createTexture(nome)
          .setMimeType("image/png")
          .setURI(nossa ? `texturas/${nome}.png` : `../medieval/${nome}.png`)
          .setImage(readFileSync(nossa ? `public/models/cidade/texturas/${nome}.png` : `${PASTA_TEXTURAS}/${nome}.png`)),
      )
    }
    return texturas.get(arquivo)
  }

  // agrupa por material
  const porMaterial = new Map()
  for (const p of partes) {
    if (!porMaterial.has(p.mat.nome)) porMaterial.set(p.mat.nome, { mat: p.mat, geos: [] })
    porMaterial.get(p.mat.nome).geos.push(p.geometria)
  }

  for (const { mat, geos } of porMaterial.values()) {
    const comCor = geos.some((g) => g.attributes.color)
    const liso = mat.liso && geos.every((g) => g.index)
    const unida = mergeGeometries(geos.map((g) => normalizar(g, liso, comCor)), false)
    const posicoes = unida.attributes.position.array
    const normais = unida.attributes.normal.array

    const material = doc
      .createMaterial(mat.nome)
      .setBaseColorFactor([...linear(mat.cor), mat.alfa])
      .setRoughnessFactor(mat.rugosidade)
      .setMetallicFactor(mat.metal)
      .setDoubleSided(Boolean(mat.duasFaces))
    if (mat.alfa < 1) material.setAlphaMode("BLEND")
    if (mat.emissiva) {
      const e = linear(mat.emissiva).map((v) => Math.min(1, v * mat.forca))
      material.setEmissiveFactor(e)
    }
    if (mat.semLuz) material.setExtension("KHR_materials_unlit", unlit.createUnlit())
    if (mat.textura?.startsWith("cidade:")) {
      material.setBaseColorTexture(textura(mat.textura))
    } else if (mat.textura) {
      material.setBaseColorTexture(textura(`T_${mat.textura}_BaseColor`))
      material.setNormalTexture(textura(`T_${mat.textura}_Normal`))
    }

    const prim = doc
      .createPrimitive()
      .setMaterial(material)
      .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(posicoes)))
      .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(new Float32Array(normais)))
    if (unida.index) prim.setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(unida.index.array)))
    if (comCor) {
      prim.setAttribute("COLOR_0", doc.createAccessor().setType("VEC3").setArray(new Float32Array(unida.attributes.color.array)))
    }
    if (mat.textura) {
      prim.setAttribute("TEXCOORD_0", doc.createAccessor().setType("VEC2").setArray(uvCaixa(unida, mat.metrosPorTextura)))
    }
    malha.addPrimitive(prim)
  }

  cena.addChild(doc.createNode(nome).setMesh(malha))
  const io = new NodeIO().registerExtensions([KHRMaterialsUnlit])
  if (texturas.size === 0) {
    await io.write(`${caminho}.glb`, doc)
    return ".glb"
  }
  const { json, resources } = await io.writeJSON(doc)
  writeFileSync(`${caminho}.gltf`, JSON.stringify(json))
  writeFileSync(`${caminho}.bin`, resources[`${nome}.bin`])
  return ".gltf"
}

/** Atalho para quem precisa de um .glb sem texturas (ex.: peças internas). */
export async function salvarGlb(caminho, nome, partes) {
  return salvarModelo(caminho.replace(/\.glb$/, ""), nome, partes)
}

export { THREE }
