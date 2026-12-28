import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { PedidoStatus } from "../shared/servicos.tipos";

/** `total` é o número real; `itens` traz só os mais antigos (até `MAX_ITENS`). */
export type Pendencia<T> = { total: number; itens: T[] };

export type ResumoPainel = {
  prestadoresPendentes: Pendencia<{ uuid: string; nome: string | null; criadoEm: Date }>;
  pedidosSemInteressados: Pendencia<{
    uuid: string;
    titulo: string;
    clienteNome: string | null;
    cidade: string | null;
    uf: string | null;
    criadoEm: Date;
  }>;
  ocorrenciasAbertas: Pendencia<{
    uuid: string;
    pedidoTitulo: string | null;
    clienteNome: string | null;
    prestadorNome: string | null;
    criadaEm: Date;
  }>;
  /** `total` soma as mensagens; cada item é um atendimento. */
  mensagensNaoLidas: Pendencia<{
    uuid: string;
    pedidoUuid: string;
    pedidoTitulo: string;
    nome: string | null;
    papel: "cliente" | "prestador";
    naoLidas: number;
    desde: Date;
  }>;
  ultimos30Dias: { pedidos: number; contratados: number; concluidos: number; notaMedia: number | null };
  pedidosRecentes: { uuid: string; titulo: string; status: PedidoStatus; clienteNome: string | null; criadoEm: Date }[];
};

const MAX_ITENS = 10;
const MAX_RECENTES = 5;
const NO_PERIODO = `>= now() - interval '30 days'`;

/** Números e pendências da tela inicial do painel. Toda consulta filtra `company_uuid` e `deleted_at`. */
export class PainelResumoRepository {
  constructor(private readonly hub: ConnectionHub) {}

  async obter(companyUuid: string): Promise<ResumoPainel> {
    const [prestadoresPendentes, pedidosSemInteressados, ocorrenciasAbertas, mensagensNaoLidas, ultimos30Dias, pedidosRecentes] = await Promise.all([
      this.prestadoresPendentes(companyUuid),
      this.pedidosSemInteressados(companyUuid),
      this.ocorrenciasAbertas(companyUuid),
      this.mensagensNaoLidas(companyUuid),
      this.ultimos30Dias(companyUuid),
      this.pedidosRecentes(companyUuid),
    ]);
    return { prestadoresPendentes, pedidosSemInteressados, ocorrenciasAbertas, mensagensNaoLidas, ultimos30Dias, pedidosRecentes };
  }

  /** O SELECT precisa trazer `total` (calculado com janela, antes do LIMIT). */
  private async pendencia<T>(sql: string, companyUuid: string, item: (l: any) => T): Promise<Pendencia<T>> {
    const linhas = await this.hub.database.query(`${sql} LIMIT ${MAX_ITENS}`, [companyUuid]);
    return { total: linhas[0]?.total ?? 0, itens: linhas.map(item) };
  }

  private prestadoresPendentes(companyUuid: string) {
    return this.pendencia(
      `SELECT pr.uuid, pe.nome, pr.created_at, (count(*) OVER ())::int AS total
         FROM servico_prestadores pr
         LEFT JOIN servico_pessoas pe ON pe.uuid = pr.pessoa_uuid AND pe.company_uuid = pr.company_uuid AND pe.deleted_at IS NULL
        WHERE pr.company_uuid = $1 AND pr.deleted_at IS NULL AND pr.status = 'pendente'
        ORDER BY pr.created_at, pr.uuid`,
      companyUuid,
      (l) => ({ uuid: l.uuid as string, nome: (l.nome ?? null) as string | null, criadoEm: l.created_at as Date }),
    );
  }

  private pedidosSemInteressados(companyUuid: string) {
    return this.pendencia(
      `SELECT p.uuid, p.titulo, p.cidade, p.uf, p.created_at, cl.nome AS cliente_nome, (count(*) OVER ())::int AS total
         FROM servico_pedidos p
         LEFT JOIN servico_pessoas cl ON cl.uuid = p.cliente_uuid AND cl.company_uuid = p.company_uuid AND cl.deleted_at IS NULL
        WHERE p.company_uuid = $1 AND p.deleted_at IS NULL AND p.status = 'aberto'
          AND NOT EXISTS (SELECT 1 FROM servico_conversas cv WHERE cv.pedido_uuid = p.uuid AND cv.company_uuid = p.company_uuid AND cv.deleted_at IS NULL)
        ORDER BY p.created_at, p.uuid`,
      companyUuid,
      (l) => ({
        uuid: l.uuid as string,
        titulo: l.titulo as string,
        clienteNome: (l.cliente_nome ?? null) as string | null,
        cidade: l.cidade as string | null,
        uf: l.uf as string | null,
        criadoEm: l.created_at as Date,
      }),
    );
  }

  private ocorrenciasAbertas(companyUuid: string) {
    return this.pendencia(
      `SELECT o.uuid, o.created_at, p.titulo, cl.nome AS cliente_nome, pe.nome AS prestador_nome, (count(*) OVER ())::int AS total
         FROM servico_ocorrencias o
         LEFT JOIN servico_pedidos p ON p.uuid = o.pedido_uuid AND p.company_uuid = o.company_uuid AND p.deleted_at IS NULL
         LEFT JOIN servico_pessoas cl ON cl.uuid = o.cliente_uuid AND cl.company_uuid = o.company_uuid AND cl.deleted_at IS NULL
         LEFT JOIN servico_prestadores pr ON pr.uuid = o.prestador_uuid AND pr.company_uuid = o.company_uuid AND pr.deleted_at IS NULL
         LEFT JOIN servico_pessoas pe ON pe.uuid = pr.pessoa_uuid AND pe.company_uuid = o.company_uuid AND pe.deleted_at IS NULL
        WHERE o.company_uuid = $1 AND o.deleted_at IS NULL AND o.status = 'aberta'
        ORDER BY o.created_at, o.uuid`,
      companyUuid,
      (l) => ({
        uuid: l.uuid as string,
        pedidoTitulo: (l.titulo ?? null) as string | null,
        clienteNome: (l.cliente_nome ?? null) as string | null,
        prestadorNome: (l.prestador_nome ?? null) as string | null,
        criadaEm: l.created_at as Date,
      }),
    );
  }

  /** Mensagens de clientes e prestadores para a equipe; as da própria equipe não contam. */
  private mensagensNaoLidas(companyUuid: string) {
    return this.pendencia(
      `SELECT a.uuid, a.papel, p.uuid AS pedido_uuid, p.titulo, pe.nome, count(*)::int AS nao_lidas, min(m.created_at) AS desde,
              (sum(count(*)) OVER ())::int AS total
         FROM servico_atendimento_mensagens m
         JOIN servico_atendimentos a ON a.uuid = m.atendimento_uuid AND a.company_uuid = m.company_uuid AND a.deleted_at IS NULL
         JOIN servico_pedidos p ON p.uuid = a.pedido_uuid AND p.company_uuid = a.company_uuid AND p.deleted_at IS NULL
         LEFT JOIN servico_pessoas pe ON pe.uuid = a.pessoa_uuid AND pe.company_uuid = a.company_uuid AND pe.deleted_at IS NULL
        WHERE m.company_uuid = $1 AND m.deleted_at IS NULL AND m.lida_em IS NULL AND m.autor_pessoa_uuid IS NOT NULL
        GROUP BY a.uuid, a.papel, p.uuid, p.titulo, pe.nome
        ORDER BY min(m.created_at), a.uuid`,
      companyUuid,
      (l) => ({
        uuid: l.uuid as string,
        pedidoUuid: l.pedido_uuid as string,
        pedidoTitulo: l.titulo as string,
        nome: (l.nome ?? null) as string | null,
        papel: l.papel as "cliente" | "prestador",
        naoLidas: l.nao_lidas as number,
        desde: l.desde as Date,
      }),
    );
  }

  private async ultimos30Dias(companyUuid: string) {
    const [l] = await this.hub.database.query(
      `SELECT count(*) FILTER (WHERE created_at ${NO_PERIODO})::int AS pedidos,
              count(*) FILTER (WHERE contratado_em ${NO_PERIODO})::int AS contratados,
              count(*) FILTER (WHERE finalizado_em ${NO_PERIODO})::int AS concluidos,
              (SELECT round(avg(nota)::numeric, 1) FROM servico_avaliacoes
                WHERE company_uuid = $1 AND deleted_at IS NULL AND created_at ${NO_PERIODO}) AS nota_media
         FROM servico_pedidos WHERE company_uuid = $1 AND deleted_at IS NULL`,
      [companyUuid],
    );
    return {
      pedidos: l.pedidos as number,
      contratados: l.contratados as number,
      concluidos: l.concluidos as number,
      notaMedia: l.nota_media === null ? null : Number(l.nota_media),
    };
  }

  private async pedidosRecentes(companyUuid: string): Promise<ResumoPainel["pedidosRecentes"]> {
    const linhas = await this.hub.database.query(
      `SELECT p.uuid, p.titulo, p.status, p.created_at, cl.nome AS cliente_nome
         FROM servico_pedidos p
         LEFT JOIN servico_pessoas cl ON cl.uuid = p.cliente_uuid AND cl.company_uuid = p.company_uuid AND cl.deleted_at IS NULL
        WHERE p.company_uuid = $1 AND p.deleted_at IS NULL
        ORDER BY p.created_at DESC, p.uuid DESC LIMIT ${MAX_RECENTES}`,
      [companyUuid],
    );
    return linhas.map((l: any) => ({
      uuid: l.uuid as string,
      titulo: l.titulo as string,
      status: l.status as PedidoStatus,
      clienteNome: (l.cliente_nome ?? null) as string | null,
      criadoEm: l.created_at as Date,
    })) as ResumoPainel["pedidosRecentes"];
  }
}
