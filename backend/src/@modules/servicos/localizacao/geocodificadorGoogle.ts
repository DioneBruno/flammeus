import {
  cepOuVazio,
  EnderecoAchado,
  EnderecoBusca,
  Geocodificador,
  LIMITE_BAIRRO,
  LIMITE_LOGRADOURO,
  LocalAchado,
  Ponto,
  seisCasas,
} from "./geocodificador";

type Componente = { long_name: string; short_name: string; types: string[] };
type Resultado = {
  address_components: Componente[];
  geometry: { location: { lat: number; lng: number } };
  /** O Google não achou exatamente o que foi pedido e devolveu algo parecido. */
  partial_match?: boolean;
};

const URL_GOOGLE = "https://maps.googleapis.com/maps/api/geocode/json";
const ESPERA_MS = 6000;
/** Como o Google chama as vias sem nome cadastrado. */
const RUA_SEM_NOME = /^(unnamed road|(rua|estrada|via) sem nome)$/i;

const parte = (r: Resultado, tipo: string) => r.address_components.find((c) => c.types.includes(tipo));

function rua(r: Resultado): string {
  const nome = parte(r, "route")?.long_name ?? "";
  return RUA_SEM_NOME.test(nome) ? "" : nome;
}

/** Sem acento, maiúscula nem pontuação, para comparar nomes digitados com os do mapa. */
const simplificar = (nome: string) =>
  nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Geocoding API do Google. A chave é de servidor (restrita por IP): a do mapa, restrita por site, é recusada aqui. */
export class GeocodificadorGoogle implements Geocodificador {
  constructor(private readonly chave: string) {}

  async endereco(ponto: Ponto): Promise<EnderecoAchado | null> {
    const resultados = await this.consultar({ latlng: `${ponto.latitude},${ponto.longitude}` });
    // Rua, bairro e CEP saem do mesmo resultado, para não misturar endereços vizinhos.
    const principal = resultados.find(rua) ?? resultados[0];
    if (!principal) return null;
    const doMaisExato = (tipo: string) => parte(principal, tipo) ?? resultados.map((r) => parte(r, tipo)).find(Boolean);
    const bairro = doMaisExato("sublocality_level_1") ?? doMaisExato("sublocality") ?? doMaisExato("neighborhood");
    // No Brasil o município é o nível 2; "locality" pode ser um distrito.
    const cidade = doMaisExato("administrative_area_level_2") ?? doMaisExato("locality");
    const uf = doMaisExato("administrative_area_level_1")?.short_name;
    const logradouro = rua(principal);
    if (!logradouro && !bairro && !cidade) return null;
    return {
      cep: cepOuVazio(parte(principal, "postal_code")?.long_name),
      logradouro: logradouro.slice(0, LIMITE_LOGRADOURO),
      bairro: (bairro?.long_name ?? "").slice(0, LIMITE_BAIRRO),
      cidade: cidade && uf ? { nome: cidade.long_name, uf } : null,
    };
  }

  async ponto(e: EnderecoBusca): Promise<LocalAchado | null> {
    const address = [e.logradouro, e.numero, e.bairro, `${e.cidade.nome} - ${e.cidade.uf}`, e.cep].filter(Boolean).join(", ");
    const resultados = await this.consultar({ address, components: "country:BR" });
    const cidade = simplificar(e.cidade.nome);
    // Resultado em outra cidade não serve.
    const naCidade = resultados.filter(
      (r) =>
        parte(r, "administrative_area_level_1")?.short_name === e.cidade.uf &&
        ["administrative_area_level_2", "locality"].some((tipo) => simplificar(parte(r, tipo)?.long_name ?? "") === cidade),
    );
    const achado = naCidade.find(rua) ?? naCidade[0];
    if (!achado) return null;
    const nomeRua = simplificar(rua(achado));
    // Resultado aproximado pode ser outra rua: só vale se tem a última palavra da digitada ("Av. Paulista" → "paulista").
    const palavra = simplificar(e.logradouro).split(" ").pop() ?? "";
    const { lat, lng } = achado.geometry.location;
    return {
      ponto: { latitude: seisCasas(lat), longitude: seisCasas(lng) },
      achouRua: !!nomeRua && (!achado.partial_match || nomeRua.split(" ").includes(palavra)),
    };
  }

  private async consultar(params: Record<string, string>): Promise<Resultado[]> {
    const query = new URLSearchParams({ ...params, language: "pt-BR", region: "br", key: this.chave });
    const resposta = await fetch(`${URL_GOOGLE}?${query}`, { signal: AbortSignal.timeout(ESPERA_MS) });
    if (!resposta.ok) throw new Error(`Google Geocoding respondeu ${resposta.status}`);
    // Recusa de chave e cota estourada chegam com HTTP 200 e o motivo no `status`.
    const { status, results } = (await resposta.json()) as { status: string; results?: Resultado[] };
    if (status !== "OK" && status !== "ZERO_RESULTS") throw new Error(`Google Geocoding respondeu ${status}`);
    return results ?? [];
  }
}
