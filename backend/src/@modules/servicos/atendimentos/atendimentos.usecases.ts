import { ApiError } from "src/@modules/shared/apiError";
import { MSG_CONVERSA_NAO_ENCONTRADA, MSG_PEDIDO_NAO_ENCONTRADO } from "../conversas/conversas.repository";
import { MSG_TEXTO_OBRIGATORIO, cursorDe, textoOpcional } from "../conversas/conversas.usecases";
import { garantirUuid } from "../shared/garantirUuid";
import { AtendimentosRepository, Destinatario } from "./atendimentos.repository";
import { NotificarAtendimento } from "./notificarAtendimento";

function textoObrigatorio(body: any): string {
  const texto = textoOpcional(body?.texto);
  if (!texto) throw new ApiError(MSG_TEXTO_OBRIGATORIO, 400);
  return texto;
}

function destinatario(body: any): Destinatario {
  if (body?.papel === "cliente") return { papel: "cliente" };
  if (body?.papel !== "prestador") throw new ApiError("Destinatário inválido", 400);
  try {
    return { papel: "prestador", prestadorUuid: garantirUuid(body.prestadorUuid, "Prestador inválido") };
  } catch {
    throw new ApiError("Prestador inválido", 400);
  }
}

const doAtendimento = (uuid: string) => garantirUuid(uuid, MSG_CONVERSA_NAO_ENCONTRADA);

/** Lado da equipe: sempre dentro de um pedido da empresa. */
export class PainelAtendimentosUsecase {
  constructor(
    private readonly repository: AtendimentosRepository,
    private readonly notificar: NotificarAtendimento,
  ) {}

  async listar(companyUuid: string, pedidoUuid: string) {
    const r = await this.repository.doPedido(companyUuid, garantirUuid(pedidoUuid, MSG_PEDIDO_NAO_ENCONTRADO));
    if (!r) throw new ApiError(MSG_PEDIDO_NAO_ENCONTRADO, 404);
    return r;
  }

  async iniciar(companyUuid: string, usuarioUuid: string, pedidoUuid: string, body: any) {
    const para = destinatario(body);
    const texto = textoObrigatorio(body);
    const gravada = await this.repository.iniciar(companyUuid, usuarioUuid, garantirUuid(pedidoUuid, MSG_PEDIDO_NAO_ENCONTRADO), para, texto);
    await this.notificar.execute(companyUuid, gravada);
    return { atendimentoUuid: gravada.atendimentoUuid };
  }

  mensagens(companyUuid: string, pedidoUuid: string, uuid: string, antesDe?: unknown) {
    return this.repository.mensagens(companyUuid, doAtendimento(uuid), this.escopo(pedidoUuid), cursorDe(antesDe));
  }

  async enviar(companyUuid: string, usuarioUuid: string, pedidoUuid: string, uuid: string, body: any) {
    const gravada = await this.repository.enviar(companyUuid, doAtendimento(uuid), this.escopo(pedidoUuid), { usuarioUuid }, textoObrigatorio(body));
    await this.notificar.execute(companyUuid, gravada);
    return { uuid: gravada.mensagemUuid };
  }

  async lidas(companyUuid: string, pedidoUuid: string, uuid: string) {
    return { marcadas: await this.repository.marcarLidas(companyUuid, doAtendimento(uuid), this.escopo(pedidoUuid)) };
  }

  private escopo(pedidoUuid: string) {
    return { pedidoUuid: garantirUuid(pedidoUuid, MSG_PEDIDO_NAO_ENCONTRADO) };
  }
}

/** Lado do cliente ou do prestador: só os próprios atendimentos; nunca recebe o nome de quem escreveu pela equipe. */
export class AppAtendimentosUsecase {
  constructor(
    private readonly repository: AtendimentosRepository,
    private readonly notificar: NotificarAtendimento,
  ) {}

  listar(companyUuid: string, pessoaUuid: string) {
    return this.repository.daPessoa(companyUuid, pessoaUuid);
  }

  async mensagens(companyUuid: string, pessoaUuid: string, uuid: string, antesDe?: unknown) {
    const { mensagens, temMais } = await this.repository.mensagens(companyUuid, doAtendimento(uuid), { pessoaUuid }, cursorDe(antesDe));
    return {
      temMais,
      mensagens: mensagens.map((m: any) => ({ uuid: m.uuid as string, minha: !m.daEquipe, texto: m.texto as string, criadoEm: m.criadoEm as Date })),
    };
  }

  async enviar(companyUuid: string, pessoaUuid: string, uuid: string, body: any) {
    const gravada = await this.repository.enviar(companyUuid, doAtendimento(uuid), { pessoaUuid }, { pessoaUuid }, textoObrigatorio(body));
    this.notificar.equipe(companyUuid, gravada);
    return { uuid: gravada.mensagemUuid };
  }

  async lidas(companyUuid: string, pessoaUuid: string, uuid: string) {
    return { marcadas: await this.repository.marcarLidas(companyUuid, doAtendimento(uuid), { pessoaUuid }) };
  }
}
