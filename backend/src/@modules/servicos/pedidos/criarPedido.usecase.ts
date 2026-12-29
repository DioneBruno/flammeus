import { ApiError } from "src/@modules/shared/apiError";
import { Cidade, cidadePorIbge } from "../cidades/cidades";
import { Ponto } from "../cidades/perimetro";
import { PessoaServico } from "../pessoas/pessoas.repository";
import { PlanosClienteRepository } from "../planosCliente/planosCliente.repository";
import { distanciaPercursoKm } from "../shared/distancia";
import { itensDeParada, MSG_UM_DESTINO, TrajetoNovo, validarParada } from "./paradas";
import { PedidosRepository } from "./pedidos.repository";
import { coordenadasValidas, opcional, texto } from "./validacao";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MSG_FORA_DA_AREA = "O local marcado fica fora da área atendida";
export const MSG_FORA_DA_AREA_PARTIDA = "O local de partida fica fora da área atendida";
export const MSG_SEM_PARTIDA = "Marque o local de partida no mapa";
export const MSG_SEM_MIDIA = "Este serviço não aceita áudio, fotos ou vídeos";
export const MSG_SEM_DESCRICAO = "Descreva o que você precisa";

type Localizar = (ponto: Ponto) => Cidade | null;
export type LocalizadorDeCidade = { daEmpresa(companyUuid: string): Promise<Localizar> };

export class CriarPedidoUsecase {
  constructor(
    private readonly repository: PedidosRepository,
    /** Acha a cidade atendida cujo perímetro contém o ponto; sem ele, pedido com coordenadas fica fora da área. */
    private readonly localizarCidade?: LocalizadorDeCidade,
    /** Plano do cliente, que libera vários destinos; sem ele, um destino por pedido. */
    private readonly planos?: Pick<PlanosClienteRepository, "planoDaPessoa">,
  ) {}

  async execute(companyUuid: string, cliente: PessoaServico, body: any): Promise<{ uuid: string }> {
    const servicoUuid = texto(body?.servicoUuid).toLowerCase();
    const servico = UUID.test(servicoUuid) ? await this.repository.servicoVisivel(companyUuid, servicoUuid) : null;
    if (!servico) throw new ApiError("Serviço inválido", 400);

    const titulo = opcional(body.titulo, 120, "Título muito longo") ?? servico.nome;
    const descricao = opcional(body.descricao, 5000, "Descrição muito longa");
    const quando = opcional(body.quando, 60, "Informe o quando em até 60 caracteres");

    const e = body.endereco ?? {};
    const { latitude, longitude } = coordenadasValidas(e.latitude, e.longitude);
    // Com o local marcado, a cidade vem do perímetro cadastrado no painel e o bairro é opcional;
    // sem ele, cidade e bairro são obrigatórios.
    const comLocal = latitude !== null && longitude !== null;
    // Com trajeto, o local do pedido é a partida: marcado no mapa, dentro da área (a cidade dele decide quem é avisado).
    if (servico.pedeTrajeto && !comLocal) throw new ApiError(MSG_SEM_PARTIDA, 400);
    const localizar: Localizar = (comLocal && (await this.localizarCidade?.daEmpresa(companyUuid))) || (() => null);
    let cidade: Cidade | null;
    if (comLocal) {
      cidade = localizar({ latitude, longitude });
      if (!cidade) throw new ApiError(servico.pedeTrajeto ? MSG_FORA_DA_AREA_PARTIDA : MSG_FORA_DA_AREA, 400);
    } else {
      cidade = Number.isInteger(Number(e.cidadeIbge)) && String(e.cidadeIbge).trim() !== "" ? cidadePorIbge(Number(e.cidadeIbge)) : null;
      if (!cidade) throw new ApiError("Cidade inválida", 400);
    }
    const bairro = texto(e.bairro) || null;
    if (!bairro && !comLocal) throw new ApiError("Informe o bairro", 400);
    if (bairro && bairro.length > 80) throw new ApiError("Bairro muito longo", 400);
    const cep = texto(e.cep).replace(/\D/g, "");
    if (cep && cep.length !== 8) throw new ApiError("CEP inválido", 400);

    if (body.arquivosUuids !== undefined && !Array.isArray(body.arquivosUuids)) throw new ApiError(MSG_ARQUIVO, 400);
    const ids: unknown[] = body.arquivosUuids ?? [];
    if (ids.some((id) => typeof id !== "string" || !UUID.test(id))) throw new ApiError(MSG_ARQUIVO, 400);
    const arquivosUuids = [...new Set((ids as string[]).map((id) => id.toLowerCase()))];
    if (!servico.aceitaMidia && arquivosUuids.length) throw new ApiError(MSG_SEM_MIDIA, 400);

    // Destinos só em serviço com trajeto (num serviço sem trajeto, o que vier é ignorado); podem ficar fora da área.
    const trajeto = servico.pedeTrajeto
      ? await this.trajeto(companyUuid, cliente.uuid, servico.variosDestinos, { latitude: latitude!, longitude: longitude! }, body, localizar)
      : null;

    // O trajeto já diz o que é o pedido; sem ele, precisa de texto (ou de mídia, se o serviço aceita).
    if (!trajeto && !descricao) {
      if (!servico.aceitaMidia) throw new ApiError(MSG_SEM_DESCRICAO, 400);
      if (!arquivosUuids.length) throw new ApiError("Conte o que precisa por texto, áudio ou foto", 400);
    }

    const uuid = await this.repository.criar({
      companyUuid,
      clienteUuid: cliente.uuid,
      servicoUuid,
      categoriaUuid: servico.categoriaUuid,
      titulo,
      descricao,
      quando,
      endereco: {
        cep: cep || null,
        logradouro: opcional(e.logradouro, 150, "Logradouro muito longo"),
        numero: opcional(e.numero, 20, "Número muito longo"),
        complemento: opcional(e.complemento, 80, "Complemento muito longo"),
        bairro,
        cidade: cidade.nome,
        uf: cidade.uf,
        cidadeIbge: String(cidade.ibge),
        latitude,
        longitude,
      },
      arquivosUuids,
      trajeto,
    });
    return { uuid };
  }

  private async trajeto(companyUuid: string, clienteUuid: string, variosDestinos: boolean, partida: Ponto, body: any, localizar: Localizar): Promise<TrajetoNovo> {
    const itens = itensDeParada(body);
    // A quantidade vem antes de tudo: uma lista enorme não chega a ser validada nem localizada item a item.
    if (itens.length > 1) {
      const plano = variosDestinos ? ((await this.planos?.planoDaPessoa(companyUuid, clienteUuid)) ?? null) : null;
      if (!plano) throw new ApiError(MSG_UM_DESTINO, 400);
      if (itens.length > plano.maxDestinos) throw new ApiError(`Seu plano permite até ${plano.maxDestinos} destinos por pedido`, 400);
    }
    const paradas = itens.map((item) => validarParada(item, variosDestinos));
    for (const p of paradas) {
      const atendida = localizar(p);
      if (atendida) Object.assign(p, { cidade: atendida.nome, uf: atendida.uf });
    }
    return { paradas, distanciaKm: distanciaPercursoKm([partida, ...paradas]) };
  }
}

const MSG_ARQUIVO = "Arquivo inválido";
