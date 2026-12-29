import { ApiError } from "src/@modules/shared/apiError";
import { ServicosNotificador } from "../eventos/servicosEventos";
import type { Parada, StatusParada } from "./paradas";
import { PedidosRepository } from "./pedidos.repository";
import { opcional } from "./validacao";

const SITUACOES: StatusParada[] = ["pendente", "entregue", "nao_entregue"];

export class MarcarParadaUsecase {
  constructor(
    private readonly repository: PedidosRepository,
    private readonly notificador: ServicosNotificador,
  ) {}

  /** Só o prestador contratado, só em andamento; `pendente` desfaz a marcação. O cliente acompanha na tela, sem SMS nem e-mail. */
  async execute(companyUuid: string, pessoaUuid: string, pedidoUuid: string, paradaUuid: string, body: { status?: unknown; motivo?: unknown }): Promise<Parada> {
    const status = body?.status as StatusParada;
    if (!SITUACOES.includes(status)) throw new ApiError("Situação da entrega inválida", 400);
    const motivo = status === "nao_entregue" ? opcional(body.motivo, 200, "Motivo muito longo") : null;
    if (status === "nao_entregue" && !motivo) throw new ApiError("Informe o motivo", 400);
    const { parada, clienteUuid } = await this.repository.marcarParada(companyUuid, pessoaUuid, pedidoUuid, paradaUuid, { status, motivo });
    this.notificador.emitirParaPessoa(companyUuid, clienteUuid, "pedido:atualizado", { pedidoUuid, status: "contratado" });
    return parada;
  }
}
