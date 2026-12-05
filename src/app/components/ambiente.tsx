"use client"

import { useState } from "react"
import { NOMES_EMISSOR, novoEmissor, QUANTIDADE_PADRAO } from "@/lib/ambiente"
import { useCena } from "@/lib/store"
import type { Emissor, Qualidade, TipoEmissor, TipoParticula } from "@/lib/tipos"
import { CampoNumero, CamposVec3 } from "./campos"

const PARTICULAS: { valor: TipoParticula; rotulo: string }[] = [
  { valor: "nenhuma", rotulo: "Nenhuma" },
  { valor: "poeira", rotulo: "Poeira" },
  { valor: "chuva", rotulo: "Chuva" },
  { valor: "neve", rotulo: "Neve" },
]

const QUALIDADES: { valor: Qualidade; rotulo: string }[] = [
  { valor: "baixa", rotulo: "Baixa (sem sombras)" },
  { valor: "media", rotulo: "Média" },
  { valor: "alta", rotulo: "Alta" },
]

// Névoa, partículas, estados da cena e ajustes de desempenho.
export default function Ambiente() {
  const ambiente = useCena((s) => s.ambiente)
  const estados = useCena((s) => s.estados)
  const qualidade = useCena((s) => s.qualidade)
  const mostrarFps = useCena((s) => s.mostrarFps)
  const { atualizarAmbiente, salvarEstado, aplicarEstado, removerEstado, definirQualidade, alternarFps } =
    useCena.getState()

  const [nomeEstado, setNomeEstado] = useState("")

  return (
    <>
      <details>
        <summary>
          <strong>Atmosfera</strong>
        </summary>

        <div style={{ margin: "8px 0" }}>
          <label>
            <input
              type="checkbox"
              checked={ambiente.nevoaAtiva}
              onChange={(e) => atualizarAmbiente({ nevoaAtiva: e.target.checked })}
            />{" "}
            Névoa
          </label>
          {ambiente.nevoaAtiva && (
            <div style={{ marginLeft: 20 }}>
              <label>
                Cor{" "}
                <input
                  type="color"
                  value={ambiente.nevoaCor}
                  onChange={(e) => atualizarAmbiente({ nevoaCor: e.target.value })}
                />
              </label>
              <CampoNumero
                rotulo="Densidade"
                valor={ambiente.nevoaDensidade}
                passo={0.01}
                minimo={0}
                aoMudar={(n) => atualizarAmbiente({ nevoaDensidade: n })}
              />
            </div>
          )}
        </div>

        <div style={{ margin: "8px 0" }}>
          <label>
            Partículas{" "}
            <select
              value={ambiente.particulas}
              onChange={(e) => {
                const tipo = e.target.value as TipoParticula
                atualizarAmbiente({ particulas: tipo, particulasQuantidade: QUANTIDADE_PADRAO[tipo] })
              }}
            >
              {PARTICULAS.map((p) => (
                <option key={p.valor} value={p.valor}>
                  {p.rotulo}
                </option>
              ))}
            </select>
          </label>
          {ambiente.particulas !== "nenhuma" && (
            <CampoNumero
              rotulo="Quantidade"
              valor={ambiente.particulasQuantidade}
              passo={50}
              minimo={0}
              aoMudar={(n) => atualizarAmbiente({ particulasQuantidade: Math.round(n) })}
            />
          )}
        </div>
      </details>

      <EmissoresPainel />

      <details style={{ marginTop: 8 }}>
        <summary>
          <strong>Estados da cena ({estados.length})</strong>
        </summary>
        <div style={{ opacity: 0.7, margin: "6px 0" }}>
          Guarda a iluminação e a atmosfera atuais (ex.: Dia, Noite, Tempestade) para alternar rápido.
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <input
            placeholder="Nome (ex.: Noite)"
            value={nomeEstado}
            onChange={(e) => setNomeEstado(e.target.value)}
            style={{ flex: 1 }}
          />
          <button
            onClick={() => {
              salvarEstado(nomeEstado)
              setNomeEstado("")
            }}
          >
            Guardar
          </button>
        </div>
        <ul style={{ listStyle: "none", padding: 0, margin: "6px 0 0" }}>
          {estados.map((e) => (
            <li key={e.id} style={{ display: "flex", gap: 6, marginBottom: 4 }}>
              <button onClick={() => aplicarEstado(e.id)} style={{ flex: 1, textAlign: "left" }}>
                {e.nome}
              </button>
              <button onClick={() => removerEstado(e.id)} title="Excluir estado">
                ✕
              </button>
            </li>
          ))}
        </ul>
      </details>

      <details style={{ marginTop: 8 }}>
        <summary>
          <strong>Desempenho</strong>
        </summary>
        <div style={{ margin: "8px 0" }}>
          <label>
            Qualidade{" "}
            <select value={qualidade} onChange={(e) => definirQualidade(e.target.value as Qualidade)}>
              {QUALIDADES.map((q) => (
                <option key={q.valor} value={q.valor}>
                  {q.rotulo}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          <input type="checkbox" checked={mostrarFps} onChange={alternarFps} /> Mostrar FPS
        </label>
      </details>
    </>
  )
}

// Partículas presas a um lugar (fumaça de chaminé, vapor, névoa baixa, brilho, pássaros).
// Fazem parte da atmosfera, então cada estado da cena guarda as suas.
function EmissoresPainel() {
  const emissores = useCena((s) => s.ambiente.emissores)
  const { atualizarAmbiente } = useCena.getState()
  const [tipoNovo, setTipoNovo] = useState<TipoEmissor>("fumaca")

  const mudar = (id: string, alteracao: Partial<Emissor>) =>
    atualizarAmbiente({ emissores: emissores.map((e) => (e.id === id ? { ...e, ...alteracao } : e)) })

  return (
    <details style={{ marginTop: 8 }}>
      <summary>
        <strong>Partículas locais ({emissores.length})</strong>
      </summary>
      <div style={{ opacity: 0.7, margin: "6px 0" }}>
        Fumaça, vapor, névoa baixa, brilho ou pássaros num ponto da cena. Entram nos estados da cena.
      </div>
      {emissores.map((e) => (
        <fieldset key={e.id} style={{ margin: "6px 0", padding: 6 }}>
          <legend>
            <input value={e.nome} onChange={(ev) => mudar(e.id, { nome: ev.target.value })} style={{ width: 160 }} />
          </legend>
          <label>
            Tipo{" "}
            <select value={e.tipo} onChange={(ev) => mudar(e.id, { tipo: ev.target.value as TipoEmissor })}>
              {Object.entries(NOMES_EMISSOR).map(([valor, rotulo]) => (
                <option key={valor} value={valor}>
                  {rotulo}
                </option>
              ))}
            </select>
          </label>
          <CamposVec3 titulo="Posição" valor={e.posicao} passo={0.5} aoMudar={(posicao) => mudar(e.id, { posicao })} />
          <CamposVec3 titulo="Espalhamento (x, y, z)" valor={e.area} passo={0.5} aoMudar={(area) => mudar(e.id, { area })} />
          <CampoNumero rotulo="Altura que sobe" valor={e.altura} passo={0.5} minimo={0} aoMudar={(altura) => mudar(e.id, { altura })} />
          <CampoNumero
            rotulo="Quantidade"
            valor={e.quantidade}
            passo={5}
            minimo={0}
            aoMudar={(n) => mudar(e.id, { quantidade: Math.round(n) })}
          />
          <CampoNumero rotulo="Tamanho (m)" valor={e.tamanho} passo={0.1} minimo={0.01} aoMudar={(tamanho) => mudar(e.id, { tamanho })} />
          <CampoNumero
            rotulo="Opacidade (0 a 1)"
            valor={e.opacidade}
            passo={0.05}
            minimo={0}
            aoMudar={(n) => mudar(e.id, { opacidade: Math.min(1, n) })}
          />
          <label>
            Cor <input type="color" value={e.cor} onChange={(ev) => mudar(e.id, { cor: ev.target.value })} />
          </label>{" "}
          <button onClick={() => atualizarAmbiente({ emissores: emissores.filter((x) => x.id !== e.id) })}>Remover</button>
        </fieldset>
      ))}
      <div style={{ display: "flex", gap: 6 }}>
        <select value={tipoNovo} onChange={(e) => setTipoNovo(e.target.value as TipoEmissor)}>
          {Object.entries(NOMES_EMISSOR).map(([valor, rotulo]) => (
            <option key={valor} value={valor}>
              {rotulo}
            </option>
          ))}
        </select>
        <button onClick={() => atualizarAmbiente({ emissores: [...emissores, novoEmissor(tipoNovo)] })}>Adicionar</button>
      </div>
    </details>
  )
}
