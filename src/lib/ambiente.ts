import type { ConfigAmbiente, Emissor, Terreno, TipoEmissor, TipoParticula, Vec3 } from "./tipos"

/** Cores do céu: de cima, no horizonte e "embaixo" (o que se vê abaixo do horizonte). */
export type PresetDeCeu = {
  id: string
  nome: string
  topo: string
  horizonte: string
  base: string
  estrelas: boolean
}

export const PRESETS_DE_CEU: PresetDeCeu[] = [
  { id: "dia", nome: "Dia", topo: "#3b7fd6", horizonte: "#bfe1f6", base: "#8fa8b4", estrelas: false },
  { id: "amanhecer", nome: "Amanhecer", topo: "#5b74b8", horizonte: "#ffc8a0", base: "#8a7a86", estrelas: false },
  { id: "entardecer", nome: "Entardecer", topo: "#3a3f7c", horizonte: "#ff9a5c", base: "#4b3856", estrelas: false },
  { id: "noite", nome: "Noite", topo: "#04060e", horizonte: "#1c2347", base: "#0a0c16", estrelas: true },
  { id: "nublado", nome: "Nublado", topo: "#8b939d", horizonte: "#cbd1d8", base: "#9aa1a9", estrelas: false },
  { id: "tempestade", nome: "Tempestade", topo: "#262b34", horizonte: "#59616d", base: "#323841", estrelas: false },
]

/** Atmosfera padrão: céu de dia, sem névoa e sem partículas. */
export function ambienteBase(): ConfigAmbiente {
  const dia = PRESETS_DE_CEU[0]
  return {
    nevoaAtiva: false,
    nevoaCor: "#8a8f99",
    nevoaDensidade: 0.04,
    particulas: "nenhuma",
    particulasQuantidade: 800,
    ceuTopo: dia.topo,
    ceuHorizonte: dia.horizonte,
    ceuBase: dia.base,
    estrelas: dia.estrelas,
    emissores: [],
  }
}

/** Chão padrão das cenas novas: grama escura, sem pintura. */
export function terrenoBase(): Terreno {
  return { corBase: "#4b5d3a", pintura: null, tamanho: 64 }
}

/** Chão das cenas salvas antes de existir pintura: o cinza de sempre. */
export function terrenoAntigo(): Terreno {
  return { corBase: "#3a3a3a", pintura: null, tamanho: 64 }
}

/** Quantidade sugerida ao escolher cada tipo de partícula. */
export const QUANTIDADE_PADRAO: Record<TipoParticula, number> = {
  nenhuma: 0,
  poeira: 80,
  chuva: 2000,
  neve: 800,
}

/** Valores de partida de cada tipo de emissor (o que aparece ao criar um novo no painel). */
export const EMISSOR_PADRAO: Record<TipoEmissor, Omit<Emissor, "id" | "nome" | "tipo" | "posicao">> = {
  fumaca: { area: [0.3, 0, 0.3], altura: 9, quantidade: 40, tamanho: 1.6, cor: "#cfcac4", opacidade: 0.5 },
  vapor: { area: [2, 0, 2], altura: 4, quantidade: 50, tamanho: 1.4, cor: "#f4f6f8", opacidade: 0.35 },
  nevoa: { area: [4, 0.4, 4], altura: 1, quantidade: 60, tamanho: 2.5, cor: "#eef1f4", opacidade: 0.22 },
  brilho: { area: [1, 1, 0.2], altura: 3, quantidade: 40, tamanho: 0.12, cor: "#cfe8ff", opacidade: 0.9 },
  passaros: { area: [40, 4, 40], altura: 0, quantidade: 8, tamanho: 1, cor: "#3a3a42", opacidade: 0.9 },
}

export const NOMES_EMISSOR: Record<TipoEmissor, string> = {
  fumaca: "Fumaça",
  vapor: "Vapor",
  nevoa: "Névoa local",
  brilho: "Brilho",
  passaros: "Pássaros",
}

export function novoEmissor(tipo: TipoEmissor, posicao: Vec3 = [0, 0, 0], nome?: string): Emissor {
  return { id: crypto.randomUUID(), nome: nome ?? NOMES_EMISSOR[tipo], tipo, posicao, ...structuredClone(EMISSOR_PADRAO[tipo]) }
}
