import AxiosAdapter from "../http/axiosAdapter";
import type { Cidade } from "./cidade.http";
import type { Coordenadas } from "./localizacao";

const http = new AxiosAdapter();
const base = "/servicos/app/localizacao";

/** Endereço digitado pelo cliente para um ponto do pedido. */
export interface EnderecoDigitado {
  /** Só números; vazio se a pessoa não informou. */
  cep: string;
  cidade: Cidade;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
}

/** Ponto confirmado, com o endereço digitado que levou até ele (null se foi marcado só no mapa). */
export interface LocalEscolhido {
  ponto: Coordenadas;
  endereco: EnderecoDigitado | null;
}

export interface EnderecoLocalizado {
  ponto: Coordenadas;
  /** false: a rua não foi achada e o ponto é só o bairro ou a cidade. */
  achouRua: boolean;
}

export function textoEndereco(e: EnderecoDigitado): string {
  const rua = [e.logradouro, e.numero].filter(Boolean).join(", ");
  return [rua, e.complemento, e.bairro, `${e.cidade.nome} - ${e.cidade.uf}`].filter(Boolean).join(" · ");
}

/** Ponto do endereço digitado, achado pelo backend; null se nada foi achado. Rejeita se a busca não respondeu. */
export async function localizarEndereco(e: EnderecoDigitado): Promise<EnderecoLocalizado | null> {
  const { cep, logradouro, numero, bairro, cidade } = e;
  const { local } = (await http.post(`${base}/ponto`, { cep, logradouro, numero, bairro, cidadeIbge: cidade.ibge }, { silencioso: true })) as {
    local: EnderecoLocalizado | null;
  };
  return local;
}

/** O que o mapa sabe do ponto; o que ele não sabe vem vazio. O número não vem: o do mapa costuma ser o do vizinho. */
export interface EnderecoDoPonto {
  cep: string;
  logradouro: string;
  bairro: string;
  cidade: Cidade | null;
}

/** Endereço do ponto, achado pelo backend; null se não há nada ali. Rejeita se a busca não respondeu. */
export async function enderecoDoPonto(c: Coordenadas): Promise<EnderecoDoPonto | null> {
  const { endereco } = (await http.get(`${base}/endereco?latitude=${c.latitude}&longitude=${c.longitude}`, { silencioso: true })) as {
    endereco: EnderecoDoPonto | null;
  };
  return endereco;
}

/** Endereço do ponto para o formulário; sem resposta do mapa, só a cidade atendida (se houver). */
export async function sugestaoDoPonto(
  ponto: Coordenadas,
  atendida: Cidade | undefined,
  anterior: EnderecoDigitado | null,
): Promise<Partial<EnderecoDigitado>> {
  const achado = await enderecoDoPonto(ponto).catch(() => null);
  const cidadeDoPonto = atendida ?? achado?.cidade;
  // Só ajustou o pino na mesma rua: o número e o complemento já digitados continuam.
  const mesmaRua =
    !!achado?.logradouro && achado.logradouro === anterior?.logradouro;
  return {
    ...(cidadeDoPonto ? { cidade: cidadeDoPonto } : {}),
    cep: achado?.cep ?? "",
    logradouro: achado?.logradouro ?? "",
    bairro: achado?.bairro ?? "",
    numero: mesmaRua ? anterior.numero : "",
    complemento: mesmaRua ? anterior.complemento : "",
  };
}
