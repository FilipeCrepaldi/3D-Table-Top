"use client"

import { useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import { AdditiveBlending, Color, NormalBlending, type OrthographicCamera, type ShaderMaterial } from "three"

import { useCena } from "@/lib/store"
import type { Emissor, Qualidade, TipoEmissor } from "@/lib/tipos"

// Partículas presas a um lugar: fumaça de chaminé, vapor, névoa baixa, brilho e pássaros.
//
// Todo o movimento é calculado na placa de vídeo, a partir do tempo e de números sorteados
// uma vez para cada partícula. Assim, dezenas de chaminés não custam nada ao processador.

const FATOR: Record<Qualidade, number> = { baixa: 0.4, media: 1, alta: 1.3 }

const CODIGO_TIPO: Record<TipoEmissor, number> = { fumaca: 0, vapor: 1, nevoa: 2, brilho: 3, passaros: 4 }

const VERTICE = /* glsl */ `
  attribute vec4 aSorte;
  uniform float uTempo;
  uniform float uTipo;
  uniform vec3 uArea;
  uniform float uAltura;
  uniform float uTamanho;
  uniform float uEscala;
  uniform float uOrto;
  varying float vAlfa;
  varying float vAsa;

  const float PI = 3.14159265;

  void main() {
    vec3 p = vec3(0.0);
    float tamanho = uTamanho;
    vAlfa = 1.0;
    vAsa = 0.0;

    if (uTipo < 1.5) {
      // fumaça (0) e vapor (1): sobem, abrem e somem
      float vida = uTipo < 0.5 ? 9.0 + aSorte.w * 5.0 : 3.5 + aSorte.w * 2.0;
      float fase = fract(uTempo / vida + aSorte.x);
      p = (aSorte.xyz * 2.0 - 1.0) * uArea;
      p.y = fase * uAltura;
      float vento = uTipo < 0.5 ? 0.35 : 0.12;
      p.x += pow(fase, 1.4) * uAltura * vento + sin(uTempo * 0.6 + aSorte.y * 9.0) * 0.25 * fase;
      p.z += sin(uTempo * 0.4 + aSorte.z * 7.0) * 0.3 * fase;
      tamanho *= 0.35 + fase * 1.3;
      vAlfa = sin(fase * PI) * (1.0 - fase * 0.4);
    } else if (uTipo < 2.5) {
      // névoa local: nuvens baixas que derivam devagar e respiram
      p = (aSorte.xyz * 2.0 - 1.0) * uArea;
      p.y = aSorte.y * uArea.y * 2.0;
      p.x += sin(uTempo * 0.05 + aSorte.w * 6.28) * uArea.x * 0.25;
      p.z += cos(uTempo * 0.04 + aSorte.x * 6.28) * uArea.z * 0.25;
      vAlfa = 0.65 + 0.35 * sin(uTempo * 0.3 + aSorte.z * 6.28);
    } else if (uTipo < 3.5) {
      // brilho: pontinhos pequenos e lentos subindo
      float vida = 5.0 + aSorte.w * 4.0;
      float fase = fract(uTempo / vida + aSorte.x);
      p = (aSorte.xyz * 2.0 - 1.0) * uArea;
      p.y += fase * uAltura;
      p.x += sin(uTempo * 0.8 + aSorte.w * 12.0) * 0.15;
      vAlfa = sin(fase * PI);
    } else {
      // pássaros: voam em círculos largos, batendo asas
      float raio = mix(0.45, 1.0, aSorte.x);
      float sentido = aSorte.y < 0.5 ? -1.0 : 1.0;
      float a = uTempo * (0.04 + aSorte.z * 0.05) * sentido + aSorte.w * 6.28;
      p = vec3(cos(a) * uArea.x * raio, (aSorte.y * 2.0 - 1.0) * uArea.y + sin(uTempo * 0.3 + aSorte.x * 6.0), sin(a) * uArea.z * raio);
      vAsa = sin(uTempo * (7.0 + aSorte.z * 3.0) + aSorte.w * 40.0);
    }

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    // tamanho em metros convertido para pixels, na câmera em perspectiva e na isométrica
    gl_PointSize = tamanho * uEscala * projectionMatrix[1][1] / (uOrto > 0.5 ? 1.0 : -mv.z);
  }
`

const FRAGMENTO = /* glsl */ `
  uniform vec3 uCor;
  uniform float uOpacidade;
  uniform float uTipo;
  varying float vAlfa;
  varying float vAsa;

  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float alfa;
    if (uTipo > 3.5) {
      // um "v" de asas: a abertura acompanha a batida
      float x = abs(c.x);
      float curva = mix(-0.05, 0.45, vAsa * 0.5 + 0.5);
      float linha = abs(c.y + curva - x * mix(0.9, 0.2, vAsa * 0.5 + 0.5));
      alfa = (1.0 - smoothstep(0.06, 0.14, linha)) * step(x, 0.95);
    } else if (uTipo > 2.5) {
      float d = length(c);
      alfa = pow(max(0.0, 1.0 - d), 2.5);
    } else {
      float d = length(c);
      alfa = smoothstep(1.0, 0.0, d);
      alfa *= alfa;
    }
    alfa *= vAlfa * uOpacidade;
    if (alfa < 0.01) discard;
    gl_FragColor = vec4(uCor, alfa);
    #include <colorspace_fragment>
  }
`

function EmissorPontos({ emissor, quantidade }: { emissor: Emissor; quantidade: number }) {
  const material = useRef<ShaderMaterial>(null)

  const [posicoes, sortes] = useMemo(() => {
    const s = new Float32Array(quantidade * 4)
    for (let i = 0; i < s.length; i++) s[i] = Math.random()
    return [new Float32Array(quantidade * 3), s]
  }, [quantidade])

  const uniforms = useMemo(
    () => ({
      uTempo: { value: 0 },
      uTipo: { value: 0 },
      uArea: { value: [0, 0, 0] },
      uAltura: { value: 0 },
      uTamanho: { value: 1 },
      uEscala: { value: 500 },
      uOrto: { value: 0 },
      uCor: { value: new Color() },
      uOpacidade: { value: 1 },
    }),
    [],
  )

  useFrame(({ clock, camera, size, viewport }) => {
    // lê do material de verdade: o React Three Fiber pode ter copiado o objeto de uniforms
    const u = material.current?.uniforms as typeof uniforms | undefined
    if (!u) return
    u.uTempo.value = clock.elapsedTime
    u.uTipo.value = CODIGO_TIPO[emissor.tipo]
    u.uArea.value = emissor.area
    u.uAltura.value = emissor.altura
    u.uTamanho.value = emissor.tamanho
    u.uEscala.value = (size.height * viewport.dpr) / 2
    u.uOrto.value = (camera as OrthographicCamera).isOrthographicCamera ? 1 : 0
    u.uCor.value.set(emissor.cor)
    u.uOpacidade.value = emissor.opacidade
  })

  const somar = emissor.tipo === "brilho"
  return (
    <points position={emissor.posicao} frustumCulled={false} renderOrder={5}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[posicoes, 3]} />
        <bufferAttribute attach="attributes-aSorte" args={[sortes, 4]} />
      </bufferGeometry>
      <shaderMaterial
        ref={material}
        vertexShader={VERTICE}
        fragmentShader={FRAGMENTO}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={somar ? AdditiveBlending : NormalBlending}
      />
    </points>
  )
}

export default function Emissores() {
  const emissores = useCena((s) => s.ambiente.emissores)
  const qualidade = useCena((s) => s.qualidade)
  return (
    <>
      {emissores.map((e) => {
        const quantidade = Math.max(1, Math.round(e.quantidade * FATOR[qualidade]))
        return <EmissorPontos key={`${e.id}-${quantidade}`} emissor={e} quantidade={quantidade} />
      })}
    </>
  )
}
