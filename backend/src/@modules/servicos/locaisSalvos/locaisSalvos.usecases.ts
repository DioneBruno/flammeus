import { ApiError } from "src/@modules/shared/apiError";
import { cidadePorIbge } from "../cidades/cidades";
import { MSG_CIDADE_INVALIDA } from "../localizacao/localizacao.usecases";
import { coordenadasValidas, MSG_COORDENADAS, opcional, texto } from "../pedidos/validacao";
import type { MeuPerfilUsecase } from "../pessoas/pessoas.usecases";
import { LocaisSalvosRepository, LocalRecente, LocalSalvo, LocalSalvoDados } from "./locaisSalvos.repository";

const NOME_MAXIMO = 40;

function nomeValido(v: unknown): string {
  const nome = opcional(v, NOME_MAXIMO, "Nome do local muito longo");
  if (!nome) throw new ApiError("Informe o nome do local", 400);
  return nome;
}

function dadosValidos(body: any): LocalSalvoDados {
  const nome = nomeValido(body?.nome);
  const { latitude, longitude } = coordenadasValidas(body.latitude, body.longitude);
  if (latitude === null || longitude === null) throw new ApiError(MSG_COORDENADAS, 400);
  const cep = texto(body.cep).replace(/\D/g, "");
  if (cep && cep.length !== 8) throw new ApiError("CEP inválido", 400);
  const endereco = {
    cep: cep || null,
    logradouro: opcional(body.logradouro, 150, "Logradouro muito longo"),
    numero: opcional(body.numero, 20, "Número muito longo"),
    complemento: opcional(body.complemento, 80, "Complemento muito longo"),
    bairro: opcional(body.bairro, 80, "Bairro muito longo"),
  };
  const semCidade = body.cidadeIbge === undefined || body.cidadeIbge === null;
  // O endereço só aparece com a cidade; sem nada preenchido, o local é só o ponto do mapa.
  if (semCidade && !Object.values(endereco).some(Boolean)) return { nome, latitude, longitude, ...endereco, cidadeIbge: null };
  const cidade = semCidade ? null : cidadePorIbge(Number(body.cidadeIbge));
  if (!cidade) throw new ApiError(MSG_CIDADE_INVALIDA, 400);
  return { nome, latitude, longitude, ...endereco, cidadeIbge: cidade.ibge };
}

/** Locais salvos da pessoa do token. */
export class LocaisSalvosUsecase {
  constructor(
    private readonly repository: LocaisSalvosRepository,
    private readonly perfil: Pick<MeuPerfilUsecase, "pessoa">,
  ) {}

  async listar(companyUuid: string, userUuid: string): Promise<LocalSalvo[]> {
    const pessoa = await this.perfil.pessoa(companyUuid, userUuid);
    return this.repository.listar(companyUuid, pessoa.uuid);
  }

  async recentes(companyUuid: string, userUuid: string): Promise<LocalRecente[]> {
    const pessoa = await this.perfil.pessoa(companyUuid, userUuid);
    return this.repository.recentes(companyUuid, pessoa.uuid);
  }

  /** Nome repetido é recusado, a menos que venha `substituir: true` (a pessoa confirmou a troca). */
  async salvar(companyUuid: string, userUuid: string, body: any): Promise<LocalSalvo> {
    const dados = dadosValidos(body);
    const pessoa = await this.perfil.pessoa(companyUuid, userUuid);
    return this.repository.salvar(companyUuid, pessoa.uuid, dados, body.substituir === true);
  }

  async renomear(companyUuid: string, userUuid: string, uuid: string, nome: unknown): Promise<LocalSalvo> {
    const novo = nomeValido(nome);
    const pessoa = await this.perfil.pessoa(companyUuid, userUuid);
    return this.repository.renomear(companyUuid, pessoa.uuid, uuid, novo);
  }

  async excluir(companyUuid: string, userUuid: string, uuid: string): Promise<void> {
    const pessoa = await this.perfil.pessoa(companyUuid, userUuid);
    await this.repository.excluir(companyUuid, pessoa.uuid, uuid);
  }
}
