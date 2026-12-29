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

const URL_OSM = "https://nominatim.openstreetmap.org";
const ESPERA_MS = 8000;
/** A política do Nominatim pede no máximo uma consulta por segundo, somando todos os usuários do servidor. */
const INTERVALO_MS = 1000;
/** Fila maior que isto não atende ninguém a tempo: melhor falhar logo. */
const FILA_MAXIMA = 10;

/** Nominatim (OpenStreetMap): sem chave, mas erra mais em rua e bairro. Usar uma instância só, por causa da fila. */
export class GeocodificadorOsm implements Geocodificador {
  private proximaEm = 0;

  constructor(private readonly intervaloMs = INTERVALO_MS) {}

  async endereco(ponto: Ponto): Promise<EnderecoAchado | null> {
    const { address: a } = await this.consultar<{ address?: Record<string, string> }>("reverse", {
      addressdetails: "1",
      zoom: "18",
      lat: String(ponto.latitude),
      lon: String(ponto.longitude),
    });
    if (!a) return null;
    const nome = a.city ?? a.town ?? a.municipality ?? a.village;
    const uf = a["ISO3166-2-lvl4"]?.replace(/^BR-/, "");
    // console.log("Osm: ", a);
    return {
      cep: cepOuVazio(a.postcode),
      logradouro: (a.road ?? "").slice(0, LIMITE_LOGRADOURO),
      bairro: (a.suburb ?? a.neighbourhood ?? a.quarter ?? "").slice(0, LIMITE_BAIRRO),
      cidade: nome && uf ? { nome, uf } : null,
    };
  }

  /** Do mais exato para o mais amplo: rua com bairro, rua, bairro, cidade. */
  async ponto(e: EnderecoBusca): Promise<LocalAchado | null> {
    const cidade = [e.cidade.nome, e.cidade.uf];
    const rua = [e.logradouro, e.numero];
    const tentativas = [
      ...(e.bairro ? [{ partes: [...rua, e.bairro, ...cidade], achouRua: true }] : []),
      // Sem o bairro: o nome digitado pode não ser o do mapa, e aí a busca com ele não acha nada.
      { partes: [...rua, ...cidade], achouRua: true },
      ...(e.bairro ? [{ partes: [e.bairro, ...cidade], achouRua: false }] : []),
      { partes: cidade, achouRua: false },
    ];
    for (const { partes, achouRua } of tentativas) {
      const [achado] = await this.consultar<{ lat: string; lon: string }[]>("search", {
        limit: "1",
        countrycodes: "br",
        q: partes.filter(Boolean).join(", "),
      });
      if (achado) return { ponto: { latitude: seisCasas(Number(achado.lat)), longitude: seisCasas(Number(achado.lon)) }, achouRua };
    }
    return null;
  }

  private async consultar<T>(rota: "search" | "reverse", params: Record<string, string>): Promise<T> {
    await this.esperarVez();
    const query = new URLSearchParams({ format: "jsonv2", "accept-language": "pt-BR", ...params });
    const resposta = await fetch(`${URL_OSM}/${rota}?${query}`, {
      signal: AbortSignal.timeout(ESPERA_MS),
      // O Nominatim recusa quem não se identifica.
      headers: { "User-Agent": process.env.SERVICOS_NOMINATIM_USER_AGENT || "servicos-backend/1.0" },
    });
    if (!resposta.ok) throw new Error(`Nominatim respondeu ${resposta.status}`);
    return (await resposta.json()) as T;
  }

  private async esperarVez(): Promise<void> {
    const agora = Date.now();
    const vez = Math.max(agora, this.proximaEm);
    if (vez - agora > FILA_MAXIMA * this.intervaloMs) throw new Error("Fila do Nominatim cheia");
    this.proximaEm = vez + this.intervaloMs;
    if (vez > agora) await new Promise((ok) => setTimeout(ok, vez - agora));
  }
}
