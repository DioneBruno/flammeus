import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionCacheInterface } from "src/@modules/shared/connections/connectionCache.interface";
import { Cidade, cidadePorIbge, cidadePorNome } from "../cidades/cidades";
import { coordenadasValidas, MSG_COORDENADAS } from "../pedidos/criarPedido.usecase";
import { MSG_MUITAS_TENTATIVAS } from "../pessoas/limiteCadastro";
import { cepOuVazio, Geocodificador, LIMITE_BAIRRO, LIMITE_LOGRADOURO, LocalAchado } from "./geocodificador";

export const MSG_LOCALIZACAO_INDISPONIVEL = "Não foi possível buscar o endereço agora. Tente de novo.";
export const MSG_CIDADE_INVALIDA = "Cidade inválida";
export const MSG_RUA_OBRIGATORIA = "Informe a rua";
const JANELA_SEGUNDOS = 60 * 60;
const LIMITE_HORA_PADRAO = 100;

/** Serviços de mapas da empresa, na ordem em que são tentados. */
export type GeocodificadoresDaEmpresa = (companyUuid: string) => Promise<Geocodificador[]>;

/** Endereço do ponto como o formulário do app usa; a cidade vem da lista do IBGE. */
export type EnderecoDoPonto = { cep: string; logradouro: string; bairro: string; cidade: Cidade | null };

/** As buscas no Google são cobradas: limite por usuário e hora (SERVICOS_LOCALIZACAO_LIMITE_HORA, padrão 100). */
export class LimiteLocalizacao {
  constructor(private readonly cache: ConnectionCacheInterface | undefined) {}

  async consumir(userUuid: string): Promise<void> {
    if (!this.cache) return;
    const env = Number(process.env.SERVICOS_LOCALIZACAO_LIMITE_HORA);
    const limite = Number.isInteger(env) && env > 0 ? env : LIMITE_HORA_PADRAO;
    const total = await this.cache.incrementar(`servicos_localizacao:${userUuid}`, "total", JANELA_SEGUNDOS);
    if (total > limite) throw new ApiError(MSG_MUITAS_TENTATIVAS, 429);
  }
}

/** Tenta cada serviço na ordem; passa ao próximo se um falhar ou não achar. 502 se nenhum respondeu. */
async function primeiroQueAchar<T>(geocodificadores: Geocodificador[], buscar: (g: Geocodificador) => Promise<T | null>): Promise<T | null> {
  let respondeu = false;
  for (const g of geocodificadores) {
    try {
      const achado = await buscar(g);
      if (achado) return achado;
      respondeu = true;
    } catch (e) {
      console.warn(`[servicos] localização: ${g.constructor.name} falhou: ${(e as Error).message}`);
    }
  }
  if (!respondeu) throw new ApiError(MSG_LOCALIZACAO_INDISPONIVEL, 502);
  return null;
}

export class EnderecoDoPontoUsecase {
  constructor(
    private readonly geocodificadores: GeocodificadoresDaEmpresa,
    private readonly limite: LimiteLocalizacao,
  ) {}

  async execute(companyUuid: string, userUuid: string, lat: unknown, lng: unknown): Promise<EnderecoDoPonto | null> {
    const { latitude, longitude } = coordenadasValidas(lat, lng);
    if (latitude === null || longitude === null) throw new ApiError(MSG_COORDENADAS, 400);
    await this.limite.consumir(userUuid);
    const achado = await primeiroQueAchar(await this.geocodificadores(companyUuid), (g) => g.endereco({ latitude, longitude }));
    return achado && { ...achado, cidade: achado.cidade && cidadePorNome(achado.cidade.nome, achado.cidade.uf) };
  }
}

export class PontoDoEnderecoUsecase {
  constructor(
    private readonly geocodificadores: GeocodificadoresDaEmpresa,
    private readonly limite: LimiteLocalizacao,
  ) {}

  async execute(companyUuid: string, userUuid: string, body: any): Promise<LocalAchado | null> {
    const texto = (valor: unknown, maximo: number) => (typeof valor === "string" ? valor.trim().slice(0, maximo) : "");
    const cidade = cidadePorIbge(Number(body?.cidadeIbge));
    if (!cidade) throw new ApiError(MSG_CIDADE_INVALIDA, 400);
    const logradouro = texto(body.logradouro, LIMITE_LOGRADOURO);
    if (!logradouro) throw new ApiError(MSG_RUA_OBRIGATORIA, 400);
    const endereco = {
      cep: cepOuVazio(texto(body.cep, 9)),
      logradouro,
      numero: texto(body.numero, 20),
      bairro: texto(body.bairro, LIMITE_BAIRRO),
      cidade,
    };
    await this.limite.consumir(userUuid);
    return primeiroQueAchar(await this.geocodificadores(companyUuid), (g) => g.ponto(endereco));
  }
}
