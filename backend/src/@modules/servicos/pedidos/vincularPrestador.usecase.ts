import { ApiError } from "src/@modules/shared/apiError";
import { AvisaPessoa } from "../avisos/avisarPessoa";
import { ServicosNotificador } from "../eventos/servicosEventos";
import { garantirUuid } from "../shared/garantirUuid";
import { PedidosRepository } from "./pedidos.repository";

const MSG_PEDIDO = "Pedido não encontrado";

export class VincularPrestadorUsecase {
  constructor(
    private readonly repository: PedidosRepository,
    private readonly notificador: ServicosNotificador,
    private readonly avisos: AvisaPessoa,
  ) {}

  async disponiveis(companyUuid: string, pedidoUuid: string, busca?: unknown) {
    const lista = await this.repository.prestadoresDisponiveis(companyUuid, garantirUuid(pedidoUuid, MSG_PEDIDO), typeof busca === "string" ? busca.trim() : "");
    if (!lista) throw new ApiError(MSG_PEDIDO, 404);
    return lista;
  }

  /** A equipe fecha o pedido com o prestador. Os avisos saem depois do commit e nunca derrubam o vínculo. */
  async execute(companyUuid: string, usuarioUuid: string, pedidoUuid: string, body: any): Promise<{ status: "contratado" }> {
    const uuid = garantirUuid(pedidoUuid, MSG_PEDIDO);
    let prestadorUuid: string;
    try {
      prestadorUuid = garantirUuid(body?.prestadorUuid, "Prestador inválido");
    } catch {
      throw new ApiError("Prestador inválido", 400);
    }
    const c = await this.repository.vincular(companyUuid, usuarioUuid, uuid, prestadorUuid, new Date());
    for (const pessoaUuid of [c.clienteUuid, ...c.prestadoresPessoaUuids]) {
      this.notificador.emitirParaPessoa(companyUuid, pessoaUuid, "pedido:atualizado", { pedidoUuid: uuid, status: c.status });
    }
    await Promise.all([
      this.avisos.avisar(companyUuid, c.contratadoPessoaUuid, { titulo: "Você foi contratado!", texto: `você foi contratado para ${c.titulo}!` }),
      this.avisos.avisar(companyUuid, c.clienteUuid, { titulo: "Encontramos um prestador", texto: `encontramos um prestador para ${c.titulo}. Veja o contato no app.` }),
    ]);
    return { status: "contratado" };
  }
}
