import { digitosCep } from "./cep";
import type { Cidade } from "./cidade.http";
import {
  arredondar,
  geocodificarNoGoogle,
  type Coordenadas,
  type PedidoGeocoderGoogle,
  type ResultadoGeocoderGoogle,
} from "./localizacao";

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

const ESPERA_GOOGLE_MS = 8000;

/** Resultados do Google; vazio sem chave, se ele falhar ou demorar, para quem chama seguir no OpenStreetMap. */
async function tentarNoGoogle(chave: string | null, pedido: PedidoGeocoderGoogle): Promise<ResultadoGeocoderGoogle[]> {
  if (!chave) return [];
  let limite: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      geocodificarNoGoogle(chave, pedido),
      new Promise<never>((_, rejeitar) => {
        limite = setTimeout(() => rejeitar(new Error("O Google não respondeu a tempo.")), ESPERA_GOOGLE_MS);
      }),
    ]);
  } catch (e) {
    // Ex.: REQUEST_DENIED quando a Geocoding API não está ativada na chave.
    console.warn("Busca de endereço no Google falhou; usando o OpenStreetMap.", e);
    return [];
  } finally {
    clearTimeout(limite);
  }
}

/** Sem acento, maiúscula nem pontuação, para comparar nomes digitados com os do mapa. */
function simplificar(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Ponto do endereço digitado nos resultados do Google; null se nenhum é na cidade escolhida. */
export function pontoDoGoogle(e: EnderecoDigitado, resultados: ResultadoGeocoderGoogle[]): EnderecoLocalizado | null {
  const cidade = simplificar(e.cidade.nome);
  const naCidade = resultados.filter((r) => {
    const tem = (tipo: string, igual: (c: { long_name: string; short_name: string }) => boolean) =>
      r.address_components.some((c) => c.types.includes(tipo) && igual(c));
    return (
      tem("administrative_area_level_1", (c) => c.short_name === e.cidade.uf) &&
      (tem("administrative_area_level_2", (c) => simplificar(c.long_name) === cidade) ||
        tem("locality", (c) => simplificar(c.long_name) === cidade))
    );
  });
  const rua = (r: ResultadoGeocoderGoogle) => r.address_components.find((c) => c.types.includes("route"))?.long_name;
  const achado = naCidade.find(rua) ?? naCidade[0];
  if (!achado) return null;
  const nomeRua = simplificar(rua(achado) ?? "");
  // Resultado aproximado pode ser outra rua: só vale se tem a última palavra da digitada ("Av. Paulista" → "paulista").
  const palavra = simplificar(e.logradouro).split(" ").pop() ?? "";
  const achouRua = !!nomeRua && (!achado.partial_match || nomeRua.split(" ").includes(palavra));
  const { location } = achado.geometry;
  return { ponto: { latitude: arredondar(location.lat()), longitude: arredondar(location.lng()) }, achouRua };
}

/**
 * Acha o ponto do endereço: no Google quando há chave; sem ela, ou se ele falhar ou não achar na cidade, no
 * OpenStreetMap. Devolve null se nada foi achado; rejeita se a busca não respondeu.
 */
export async function localizarEndereco(e: EnderecoDigitado, chaveGoogle: string | null): Promise<EnderecoLocalizado | null> {
  const address = [e.logradouro, e.numero, e.bairro, `${e.cidade.nome} - ${e.cidade.uf}`, e.cep].filter(Boolean).join(", ");
  const resultados = await tentarNoGoogle(chaveGoogle, { address, componentRestrictions: { country: "BR" } });
  return pontoDoGoogle(e, resultados) ?? localizarNoOpenStreetMap(e);
}

/**
 * Acha o ponto do endereço no OpenStreetMap, do mais exato para o mais amplo (rua com bairro, rua, bairro, cidade).
 * Devolve null se nada foi achado; rejeita se a busca não respondeu.
 */
async function localizarNoOpenStreetMap(e: EnderecoDigitado): Promise<EnderecoLocalizado | null> {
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

/** Como o Google chama as vias sem nome cadastrado. */
const RUA_SEM_NOME = /^(unnamed road|(rua|estrada|via) sem nome)$/i;

/** Monta o endereço com os resultados do Google; null se nenhum tem rua, bairro ou cidade. */
export function enderecoDoGoogle(resultados: ResultadoGeocoderGoogle[]): EnderecoDoPonto | null {
  const parte = (r: ResultadoGeocoderGoogle | undefined, tipo: string) => r?.address_components.find((c) => c.types.includes(tipo));
  const rua = (r: ResultadoGeocoderGoogle) => {
    const nome = parte(r, "route")?.long_name ?? "";
    return RUA_SEM_NOME.test(nome) ? "" : nome;
  };
  // Rua, bairro e CEP saem do mesmo resultado, para não misturar endereços vizinhos.
  const principal = resultados.find(rua) ?? resultados[0];
  if (!principal) return null;
  const doMaisExato = (tipo: string) => parte(principal, tipo) ?? resultados.map((r) => parte(r, tipo)).find(Boolean);
  const bairro = doMaisExato("sublocality_level_1") ?? doMaisExato("sublocality") ?? doMaisExato("neighborhood");
  // No Brasil o município é o nível 2; "locality" pode ser um distrito.
  const cidade = doMaisExato("administrative_area_level_2") ?? doMaisExato("locality");
  const uf = doMaisExato("administrative_area_level_1")?.short_name;
  const cep = digitosCep(parte(principal, "postal_code")?.long_name);
  const logradouro = rua(principal);
  if (!logradouro && !bairro && !cidade) return null;
  return {
    cep: cep.length === 8 ? cep : "",
    // Os mesmos limites do formulário e do backend.
    logradouro: logradouro.slice(0, 150),
    bairro: (bairro?.long_name ?? "").slice(0, 80),
    cidade: cidade && uf ? { nome: cidade.long_name, uf } : null,
  };
}

/**
 * Endereço do ponto: no Google quando há chave; sem ela, ou se ele falhar ou não achar nada, no OpenStreetMap.
 * null se não há nada ali. Rejeita se a busca não respondeu.
 */
export async function enderecoDoPonto(c: Coordenadas, chaveGoogle: string | null): Promise<EnderecoDoPonto | null> {
  const resultados = await tentarNoGoogle(chaveGoogle, { location: { lat: c.latitude, lng: c.longitude } });
  return enderecoDoGoogle(resultados) ?? enderecoNoOpenStreetMap(c);
}

async function enderecoNoOpenStreetMap(c: Coordenadas): Promise<EnderecoDoPonto | null> {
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
