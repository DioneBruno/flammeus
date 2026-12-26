import { ApiError } from "src/@modules/shared/apiError";
import { garantirUuid } from "../shared/garantirUuid";
import { ConversasRepository, MSG_CONVERSA_NAO_ENCONTRADA } from "./conversas.repository";
import { cursorDe } from "./conversas.usecases";

/** Leitura, pela equipe, das conversas entre cliente e prestadores. Não marca nada como lido nem avisa ninguém. */
export class PainelConversasUsecase {
  constructor(private readonly repository: ConversasRepository) {}

  async mensagens(companyUuid: string, pedidoUuid: string, conversaUuid: string, antesDe?: unknown) {
    const conversa = await this.repository.doPedido(
      companyUuid,
      garantirUuid(pedidoUuid, MSG_CONVERSA_NAO_ENCONTRADA),
      garantirUuid(conversaUuid, MSG_CONVERSA_NAO_ENCONTRADA),
    );
    if (!conversa) throw new ApiError(MSG_CONVERSA_NAO_ENCONTRADA, 404);
    const { mensagens, temMais } = await this.repository.mensagens(companyUuid, conversa.uuid, conversa.clienteUuid, cursorDe(antesDe));
    return {
      temMais,
      mensagens: mensagens.reverse().map(({ minha, autorPessoaUuid: _autor, ...m }) => ({
        ...m,
        autor: m.sistema ? ("sistema" as const) : minha ? ("cliente" as const) : ("prestador" as const),
      })),
    };
  }
}
