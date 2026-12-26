import { digitosCep } from "./cep";
import type { Cidade } from "./cidade.http";
import { arredondar, type Coordenadas } from "./localizacao";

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

const URL_BUSCA = "https://nominatim.openstreetmap.org/search";
const URL_INVERSA = "https://nominatim.openstreetmap.org/reverse";
// A política de uso do Nominatim pede no máximo uma consulta por segundo.
const INTERVALO_MS = 1000;

export function textoEndereco(e: EnderecoDigitado): string {
  const rua = [e.logradouro, e.numero].filter(Boolean).join(", ");
  return [rua, e.complemento, e.bairro, `${e.cidade.nome} - ${e.cidade.uf}`].filter(Boolean).join(" · ");
}

async function consultar(partes: string[]): Promise<Coordenadas | null> {
  const params = new URLSearchParams({ format: "jsonv2", limit: "1", countrycodes: "br", q: partes.filter(Boolean).join(", ") });
  const resposta = await fetch(`${URL_BUSCA}?${params}`, { signal: AbortSignal.timeout(15000) });
  if (!resposta.ok) throw new Error(`Nominatim respondeu ${resposta.status}`);
  const [achado] = (await resposta.json()) as { lat: string; lon: string }[];
  return achado ? { latitude: arredondar(Number(achado.lat)), longitude: arredondar(Number(achado.lon)) } : null;
}

/**
 * Acha o ponto do endereço no OpenStreetMap, do mais exato para o mais amplo (rua com bairro, rua, bairro, cidade).
 * Devolve null se nada foi achado; rejeita se a busca não respondeu.
 */
export async function localizarEndereco(e: EnderecoDigitado): Promise<EnderecoLocalizado | null> {
  const cidade = [e.cidade.nome, e.cidade.uf];
  const rua = [e.logradouro, e.numero];
  const tentativas = [
    ...(e.bairro ? [{ partes: [...rua, e.bairro, ...cidade], achouRua: true }] : []),
    // Sem o bairro: o nome digitado pode não ser o do mapa, e aí a busca com ele não acha nada.
    { partes: [...rua, ...cidade], achouRua: true },
    ...(e.bairro ? [{ partes: [e.bairro, ...cidade], achouRua: false }] : []),
    { partes: cidade, achouRua: false },
  ];
  for (const [i, { partes, achouRua }] of tentativas.entries()) {
    if (i) await new Promise((ok) => setTimeout(ok, INTERVALO_MS));
    const ponto = await consultar(partes);
    if (ponto) return { ponto, achouRua };
  }
  return null;
}

/** O que o mapa sabe do ponto; o que ele não sabe vem vazio. O número não vem: o do mapa costuma ser o do vizinho. */
export interface EnderecoDoPonto {
  cep: string;
  logradouro: string;
  bairro: string;
  /** Nome e UF como estão no mapa (sem o código do IBGE). */
  cidade: { nome: string; uf: string } | null;
}

/** Endereço do ponto no OpenStreetMap; null se não há nada ali. Rejeita se a busca não respondeu. */
export async function enderecoDoPonto(c: Coordenadas): Promise<EnderecoDoPonto | null> {
  const params = new URLSearchParams({
    format: "jsonv2",
    addressdetails: "1",
    zoom: "18",
    "accept-language": "pt-BR",
    lat: String(c.latitude),
    lon: String(c.longitude),
  });
  const resposta = await fetch(`${URL_INVERSA}?${params}`, { signal: AbortSignal.timeout(8000) });
  if (!resposta.ok) throw new Error(`Nominatim respondeu ${resposta.status}`);
  const { address: a } = (await resposta.json()) as { address?: Record<string, string> };
  if (!a) return null;
  const cep = digitosCep(a.postcode);
  const nome = a.city ?? a.town ?? a.municipality ?? a.village;
  const uf = a["ISO3166-2-lvl4"]?.replace(/^BR-/, "");
  return {
    cep: cep.length === 8 ? cep : "",
    // Os mesmos limites do formulário e do backend.
    logradouro: (a.road ?? "").slice(0, 150),
    bairro: (a.suburb ?? a.neighbourhood ?? a.quarter ?? "").slice(0, 80),
    cidade: nome && uf ? { nome, uf } : null,
  };
}
