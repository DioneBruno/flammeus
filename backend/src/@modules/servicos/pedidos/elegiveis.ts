import { ApiError } from "src/@modules/shared/apiError";

/** Executor de SQL (a conexão ou o manager de uma transação). */
export type Sql = { query(sql: string, params?: any[]): Promise<any> };

export type PedidoParaAvisos = { uuid: string; companyUuid: string; servicoUuid: string; cidadeIbge: string; clienteUuid: string };

/**
 * Grava um aviso por prestador elegível: aprovado, com plano ativo, que atende o serviço e a cidade do pedido
 * e não é o próprio cliente. `liberar_em` = criação do pedido + atraso do plano (a onda).
 * Rodar na mesma transação que cria o pedido (now() é o mesmo instante do created_at).
 */
export async function gerarAvisos(m: Sql, pedido: PedidoParaAvisos): Promise<number> {
  const linhas = await m.query(
    `INSERT INTO servico_avisos (uuid, company_uuid, pedido_uuid, prestador_uuid, liberar_em)
     SELECT gen_random_uuid(), $1, $2, pr.uuid, now() + pl.atraso_aviso_minutos * interval '1 minute'
       FROM servico_prestadores pr
       JOIN servico_pessoas pe ON pe.uuid = pr.pessoa_uuid AND pe.company_uuid = pr.company_uuid AND pe.deleted_at IS NULL
       JOIN servico_planos pl ON pl.uuid = pr.plano_uuid AND pl.company_uuid = pr.company_uuid AND pl.ativo AND pl.deleted_at IS NULL
      WHERE pr.company_uuid = $1 AND pr.deleted_at IS NULL AND pr.status = 'aprovado'
        AND pr.pessoa_uuid <> $5
        AND EXISTS (SELECT 1 FROM servico_prestador_servicos ps
                     WHERE ps.prestador_uuid = pr.uuid AND ps.company_uuid = $1 AND ps.servico_uuid = $3 AND ps.deleted_at IS NULL)
        AND EXISTS (SELECT 1 FROM servico_prestador_cidades pci
                     WHERE pci.prestador_uuid = pr.uuid AND pci.company_uuid = $1 AND pci.cidade_ibge = $4 AND pci.deleted_at IS NULL)
     RETURNING uuid`,
    [pedido.companyUuid, pedido.uuid, pedido.servicoUuid, pedido.cidadeIbge, pedido.clienteUuid],
  );
  return linhas.length;
}

/**
 * Prestadores (`pr`, pessoa `pe`) que a equipe pode chamar ou vincular ao pedido `$2` da empresa `$1`: aprovados, que atendem o
 * serviço e a cidade e não são o próprio cliente. Diferente dos avisos, não exige plano ativo: a equipe decide.
 */
export const PRESTADORES_DO_PEDIDO = `
       FROM servico_pedidos p
       JOIN servico_prestadores pr ON pr.company_uuid = p.company_uuid AND pr.deleted_at IS NULL AND pr.status = 'aprovado' AND pr.pessoa_uuid <> p.cliente_uuid
       JOIN servico_pessoas pe ON pe.uuid = pr.pessoa_uuid AND pe.company_uuid = pr.company_uuid AND pe.deleted_at IS NULL
      WHERE p.company_uuid = $1 AND p.uuid = $2 AND p.deleted_at IS NULL
        AND EXISTS (SELECT 1 FROM servico_prestador_servicos ps
                     WHERE ps.prestador_uuid = pr.uuid AND ps.company_uuid = $1 AND ps.servico_uuid = p.servico_uuid AND ps.deleted_at IS NULL)
        AND EXISTS (SELECT 1 FROM servico_prestador_cidades pci
                     WHERE pci.prestador_uuid = pr.uuid AND pci.company_uuid = $1 AND pci.cidade_ibge = p.cidade_ibge AND pci.deleted_at IS NULL)`;

export const MSG_PRESTADOR_NAO_ATENDE = "Este prestador não está disponível para o serviço e a cidade do pedido";

/** Pessoa do prestador, se ele puder atender o pedido; senão 409. */
export async function pessoaDoPrestadorDoPedido(m: Sql, companyUuid: string, pedidoUuid: string, prestadorUuid: string): Promise<string> {
  const [pr] = await m.query(`SELECT pr.pessoa_uuid ${PRESTADORES_DO_PEDIDO} AND pr.uuid = $3`, [companyUuid, pedidoUuid, prestadorUuid]);
  if (!pr) throw new ApiError(MSG_PRESTADOR_NAO_ATENDE, 409);
  return pr.pessoa_uuid;
}
