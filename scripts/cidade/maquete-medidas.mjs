// Medidas compartilhadas entre os modelos da maquete (maquete-modelos.mjs) e a cena
// (maquete.mjs): onde fica a boca de cada chaminé, a altura do largo elevado etc.
// Tudo em metros, no sistema do próprio modelo (frente para +Z, origem no chão).

/** Boca da chaminé de cada modelo que solta fumaça: [x, y, z] */
export const CHAMINE = {
  Casa_Simples_Baixa: [1.6, 6.2, -1.2],
  Oficina_Pedra: [2.4, 8.4, -2.0],
  Forja: [4.5, 11.5, -3.0],
  Padaria_Forno: [5.6, 5.6, 0],
  Taverna: [-5, 12.4, -2.5],
}

/** Saídas de vapor no telhado das termas */
export const VAPOR_TERMAS = [
  [0, 6.6, -5.5],
  [0, 6.6, 0],
  [0, 6.6, 5.5],
]

/** Largo do Caldeirão: plataforma de pedra elevada */
export const LARGO = { raio: 14, altura: 2.4 }

/** Escadaria da Fumaça Doce: começa no largo (origem no topo) e desce para +Z */
export const ESCADARIA = { comprimento: 32.5, largura: 10 }

/** Colina da Torre dos Pombos */
export const COLINA = { raio: 12, altura: 3 }

/** Altura da torre dos pombos (sem a colina), onde os pombos voam */
export const TORRE_TOPO = 17.5
