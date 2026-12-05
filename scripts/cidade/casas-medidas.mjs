// As casas da praça (seção 1.7 do documento): 1 a 2 andares, base de pedra, parte de cima
// em reboco claro ou enxaimel de madeira escura, telhado de telha.
//
// largura/fundo: em módulos de 2 m (as paredes do Medieval Village têm 2 m).
// x/z: tamanho real da planta em metros, com o beiral do telhado (medido nos modelos gerados).
// Fica separado de casas.mjs para a cena poder ler as medidas sem gerar os modelos.
export const CASAS = {
  Casa_A: { nome: "Casa 6x6, 2 andares, reboco", largura: 3, fundo: 3, andares: 2, superior: "Plaster", chamine: true, x: 8.25, z: 8.03 },
  Casa_B: { nome: "Casa 6x8, 2 andares, enxaimel", largura: 3, fundo: 4, andares: 2, superior: "WoodGrid", x: 8.25, z: 9.68 },
  Casa_C: { nome: "Casa estreita 4x6, 2 andares", largura: 2, fundo: 3, andares: 2, superior: "Plaster", x: 5.51, z: 7.59 },
  Casa_D: { nome: "Casa larga 8x8, 1 andar", largura: 4, fundo: 4, andares: 1, superior: "Plaster", chamine: true, x: 9.95, z: 10.33 },
  Casa_E: { nome: "Casa 6x6, 1 andar", largura: 3, fundo: 3, andares: 1, superior: "Plaster", x: 8.25, z: 8.03 },
  Casa_F: { nome: "Casa 4x8, 2 andares, enxaimel", largura: 2, fundo: 4, andares: 2, superior: "WoodGrid", chamine: true, x: 5.51, z: 9.68 },
}
