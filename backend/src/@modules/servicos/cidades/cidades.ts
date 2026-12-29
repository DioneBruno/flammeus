import municipios from "./municipios.json";

export type Cidade = { ibge: number; nome: string; uf: string };

const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

const cidades: Cidade[] = municipios as Cidade[];
const indice = cidades.map((cidade) => ({ cidade, chave: normalizar(cidade.nome) }));
const porIbge = new Map(cidades.map((cidade) => [cidade.ibge, cidade]));

/** Busca por nome ignorando acento e caixa; quem começa com o texto vem antes de quem só contém. */
export function buscarCidades(busca: string, uf?: string, limite = 20): Cidade[] {
  const termo = normalizar(busca ?? "");
  const sigla = uf?.trim().toUpperCase();
  const prefixo: Cidade[] = [];
  const contem: Cidade[] = [];
  for (const { cidade, chave } of indice) {
    if (sigla && cidade.uf !== sigla) continue;
    if (chave.startsWith(termo)) prefixo.push(cidade);
    else if (chave.includes(termo)) contem.push(cidade);
  }
  return [...prefixo, ...contem].slice(0, limite);
}

export function cidadePorIbge(ibge: number): Cidade | null {
  return porIbge.get(ibge) ?? null;
}

/** Cidade pelo nome exato (sem diferenciar acento e caixa) e pela UF. */
export function cidadePorNome(nome: string, uf: string): Cidade | null {
  const chave = normalizar(nome);
  return indice.find((i) => i.chave === chave && i.cidade.uf === uf)?.cidade ?? null;
}

export const TOTAL_CIDADES = cidades.length;
