import { randomUUID } from "crypto";
import type { Sql } from "./elegiveis";
import type { Parada, ParadaNova, StatusParada } from "./paradas";

export const COLUNAS_PARADA = `uuid, pedido_uuid, ordem, cep, logradouro, numero, complemento, bairro, cidade, uf, latitude, longitude,
  recebedor_nome, recebedor_telefone, observacao, status, motivo, marcada_em`;

export function mapearParada(l: any): Parada {
  return {
    uuid: l.uuid,
    ordem: l.ordem,
    cep: l.cep,
    logradouro: l.logradouro,
    numero: l.numero,
    complemento: l.complemento,
    bairro: l.bairro,
    cidade: l.cidade,
    uf: l.uf,
    latitude: Number(l.latitude),
    longitude: Number(l.longitude),
    recebedorNome: l.recebedor_nome,
    recebedorTelefone: l.recebedor_telefone,
    observacao: l.observacao,
    status: l.status,
    motivo: l.motivo,
    marcadaEm: l.marcada_em,
  };
}

/** Rodar na transação que cria o pedido. A ordem é a da lista, a partir de 1. */
export async function inserirParadas(m: Sql, companyUuid: string, pedidoUuid: string, paradas: ParadaNova[]): Promise<void> {
  for (const [i, p] of paradas.entries()) {
    await m.query(
      `INSERT INTO servico_pedido_paradas (uuid, company_uuid, pedido_uuid, ordem, cep, logradouro, numero, complemento, bairro, cidade, uf,
                                           latitude, longitude, recebedor_nome, recebedor_telefone, observacao)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
      [randomUUID(), companyUuid, pedidoUuid, i + 1, p.cep, p.logradouro, p.numero, p.complemento, p.bairro, p.cidade, p.uf,
       p.latitude, p.longitude, p.recebedorNome, p.recebedorTelefone, p.observacao],
    );
  }
}

/** Paradas de vários pedidos numa consulta só, em ordem. Pedido sem parada não aparece no mapa. */
export async function paradasDosPedidos(db: Sql, companyUuid: string, pedidos: string[]): Promise<Map<string, Parada[]>> {
  const porPedido = new Map<string, Parada[]>();
  if (!pedidos.length) return porPedido;
  const linhas = await db.query(
    `SELECT ${COLUNAS_PARADA} FROM servico_pedido_paradas
      WHERE company_uuid = $1 AND pedido_uuid = ANY($2::uuid[]) AND deleted_at IS NULL ORDER BY pedido_uuid, ordem`,
    [companyUuid, pedidos],
  );
  for (const l of linhas) {
    const lista = porPedido.get(l.pedido_uuid) ?? [];
    lista.push(mapearParada(l));
    porPedido.set(l.pedido_uuid, lista);
  }
  return porPedido;
}

/** Rodar com o pedido travado. Parada que não é do pedido → null. */
export async function gravarSituacao(m: Sql, companyUuid: string, pedidoUuid: string, uuid: string, s: { status: StatusParada; motivo: string | null }): Promise<Parada | null> {
  const [linhas] = await m.query(
    `UPDATE servico_pedido_paradas
        SET status = $4::varchar, motivo = $5, marcada_em = CASE WHEN $4::varchar = 'pendente' THEN NULL ELSE now() END, updated_at = now()
      WHERE company_uuid = $1 AND pedido_uuid = $2 AND uuid = $3 AND deleted_at IS NULL RETURNING ${COLUNAS_PARADA}`,
    [companyUuid, pedidoUuid, uuid, s.status, s.motivo],
  );
  return linhas.length ? mapearParada(linhas[0]) : null;
}
