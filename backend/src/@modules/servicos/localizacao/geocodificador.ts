export type Ponto = { latitude: number; longitude: number };

/** Endereço digitado, com a cidade já conferida na lista do IBGE. */
export type EnderecoBusca = { cep: string; logradouro: string; numero: string; bairro: string; cidade: { nome: string; uf: string } };

/** `achouRua: false`: a rua não foi achada e o ponto é só o bairro ou a cidade. */
export type LocalAchado = { ponto: Ponto; achouRua: boolean };

/** O que o mapa sabe do ponto; o que ele não sabe vem vazio. O número não vem: o do mapa costuma ser o do vizinho. */
export type EnderecoAchado = { cep: string; logradouro: string; bairro: string; cidade: { nome: string; uf: string } | null };

/** Serviço de mapas: `null` quando não há resultado; rejeita se não respondeu. */
export interface Geocodificador {
  endereco(ponto: Ponto): Promise<EnderecoAchado | null>;
  ponto(endereco: EnderecoBusca): Promise<LocalAchado | null>;
}

export const LIMITE_LOGRADOURO = 150;
export const LIMITE_BAIRRO = 80;

/** 6 casas (~10 cm), o mesmo que o pedido guarda. */
export const seisCasas = (n: number) => Math.round(n * 1e6) / 1e6;

export function cepOuVazio(cep: string | undefined): string {
  const digitos = (cep ?? "").replace(/\D/g, "");
  return digitos.length === 8 ? digitos : "";
}
