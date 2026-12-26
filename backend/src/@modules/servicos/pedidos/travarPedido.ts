import { ApiError } from "src/@modules/shared/apiError";
import { PedidoStatus } from "../shared/servicos.tipos";
import { PedidoEntity } from "./pedido.entity";

export type PedidoTravado = {
  uuid: string;
  titulo: string;
  status: PedidoStatus;
  clienteUuid: string;
  prestadorContratadoUuid: string | null;
  entidade: PedidoEntity;
};

/** Quem é dono da ação: o cliente do pedido, a pessoa do prestador contratado ou a equipe da empresa (qualquer pedido dela). */
export type DonoDoPedido = { cliente: string } | { prestadorPessoa: string } | { equipe: true };

/**
 * Dentro da transação: pedido da empresa travado com `FOR UPDATE`. Quem não é o dono (ou pedido inexistente) recebe 404;
 * as regras de estado ficam em `PedidoEntity.transicionar`, chamado por quem usa o pedido travado.
 */
export async function travarPedido(m: any, companyUuid: string, uuid: string, dono: DonoDoPedido): Promise<PedidoTravado> {
  const papel = "cliente" in dono ? "cliente" : "equipe" in dono ? "equipe" : "prestador";
  const pessoaUuid = "cliente" in dono ? dono.cliente : "equipe" in dono ? null : dono.prestadorPessoa;
  const [p] = await m.query(
    `SELECT p.uuid, p.titulo, p.status, p.cliente_uuid, p.prestador_contratado_uuid, p.contratado_em
       FROM servico_pedidos p
      WHERE p.uuid = $1 AND p.company_uuid = $2 AND p.deleted_at IS NULL
        AND (CASE $4::text WHEN 'equipe' THEN true
                  WHEN 'cliente' THEN p.cliente_uuid = $3::uuid
                  ELSE p.prestador_contratado_uuid IN (SELECT pr.uuid FROM servico_prestadores pr
                                                        WHERE pr.company_uuid = $2 AND pr.pessoa_uuid = $3::uuid AND pr.deleted_at IS NULL) END)
      FOR UPDATE OF p`,
    [uuid, companyUuid, pessoaUuid, papel],
  );
  if (!p) throw new ApiError("Pedido não encontrado", 404);
  return {
    uuid: p.uuid,
    titulo: p.titulo,
    status: p.status,
    clienteUuid: p.cliente_uuid,
    prestadorContratadoUuid: p.prestador_contratado_uuid,
    entidade: new PedidoEntity(p.status, p.contratado_em),
  };
}
