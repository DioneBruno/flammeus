import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { MSG_ANTES_DE_INVALIDO, MSG_CONVERSA_ENCERRADA, MSG_CONVERSA_NAO_ENCONTRADA, MSG_PEDIDO_NAO_ENCONTRADO, POR_PAGINA } from "../conversas/conversas.repository";
import { pessoaDoPrestadorDoPedido } from "../pedidos/elegiveis";
import { travarPedido } from "../pedidos/travarPedido";
import { PedidoStatus } from "../shared/servicos.tipos";

export const MSG_JA_HA_INTERESSADO = "Já há prestador interessado neste pedido";
export const MSG_PEDIDO_NAO_ABERTO = "Pedido não está mais aberto";

export type Papel = "cliente" | "prestador";
export type Destinatario = { papel: "cliente" } | { papel: "prestador"; prestadorUuid: string };
export type Autor = { usuarioUuid: string } | { pessoaUuid: string };
/** Onde o atendimento é procurado: pela equipe, dentro do pedido; pelo app, pela própria pessoa. */
export type Escopo = { pedidoUuid: string } | { pessoaUuid: string };
/** Mensagem gravada: `pessoaUuid` é sempre a pessoa atendida, mesmo quando foi ela quem escreveu. */
export type MensagemDoAtendimento = { pedidoUuid: string; atendimentoUuid: string; mensagemUuid: string; pessoaUuid: string; tituloPedido: string };

/** Dá para escrever enquanto o serviço está em andamento. */
export const podeEscrever = (status: PedidoStatus) => status === "aberto" || status === "contratado";

const COM_CONVERSA = `EXISTS (SELECT 1 FROM servico_conversas cv WHERE cv.pedido_uuid = p.uuid AND cv.company_uuid = p.company_uuid AND cv.deleted_at IS NULL)`;
const COM_ATENDIMENTO = `EXISTS (SELECT 1 FROM servico_atendimentos at WHERE at.pedido_uuid = p.uuid AND at.company_uuid = p.company_uuid AND at.deleted_at IS NULL)`;

async function inserir(m: any, companyUuid: string, atendimentoUuid: string, autor: Autor, texto: string): Promise<string> {
  const uuid = randomUUID();
  await m.query(
    `INSERT INTO servico_atendimento_mensagens (uuid, company_uuid, atendimento_uuid, autor_usuario_uuid, autor_pessoa_uuid, texto) VALUES ($1, $2, $3, $4, $5, $6)`,
    [uuid, companyUuid, atendimentoUuid, "usuarioUuid" in autor ? autor.usuarioUuid : null, "pessoaUuid" in autor ? autor.pessoaUuid : null, texto],
  );
  await m.query(`UPDATE servico_atendimentos SET ultima_mensagem_em = now(), updated_at = now() WHERE uuid = $1 AND company_uuid = $2`, [atendimentoUuid, companyUuid]);
  return uuid;
}

/** Conversas da equipe com o cliente ou com um prestador sobre um pedido. Separadas das conversas entre cliente e prestador. */
export class AtendimentosRepository {
  constructor(private readonly hub: ConnectionHub) {}

  /**
   * Primeira mensagem da equipe para a pessoa (ou mais uma, se a conversa já existe). O atendimento do pedido só começa sem
   * interessados; depois de começado, segue mesmo que alguém se interesse. O pedido fica travado: não corre com um interesse.
   */
  async iniciar(companyUuid: string, usuarioUuid: string, pedidoUuid: string, para: Destinatario, texto: string): Promise<MensagemDoAtendimento> {
    return this.hub.database!.transaction(async (m) => {
      const pedido = await travarPedido(m, companyUuid, pedidoUuid, { equipe: true });
      if (pedido.status !== "aberto") throw new ApiError(MSG_PEDIDO_NAO_ABERTO, 409);
      const [p] = await m.query(`SELECT ${COM_CONVERSA} AS com_conversa, ${COM_ATENDIMENTO} AS com_atendimento FROM servico_pedidos p WHERE p.uuid = $1`, [pedidoUuid]);
      if (p.com_conversa && !p.com_atendimento) throw new ApiError(MSG_JA_HA_INTERESSADO, 409);
      const pessoaUuid = para.papel === "cliente" ? pedido.clienteUuid : await pessoaDoPrestadorDoPedido(m, companyUuid, pedidoUuid, para.prestadorUuid);
      const [atendimento] = await m.query(
        `INSERT INTO servico_atendimentos (uuid, company_uuid, pedido_uuid, pessoa_uuid, papel) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (pedido_uuid, pessoa_uuid) WHERE deleted_at IS NULL DO UPDATE SET updated_at = now()
         RETURNING uuid`,
        [randomUUID(), companyUuid, pedidoUuid, pessoaUuid, para.papel],
      );
      const mensagemUuid = await inserir(m, companyUuid, atendimento.uuid, { usuarioUuid }, texto);
      return { pedidoUuid, atendimentoUuid: atendimento.uuid, mensagemUuid, pessoaUuid, tituloPedido: pedido.titulo };
    });
  }

  /** Conversas da equipe neste pedido, com o que já dá para fazer nele; null se o pedido não existir. */
  async doPedido(companyUuid: string, pedidoUuid: string) {
    const db = this.hub.database!;
    const [p] = await db.query(
      `SELECT p.status, ${COM_CONVERSA} AS com_conversa, ${COM_ATENDIMENTO} AS com_atendimento
         FROM servico_pedidos p WHERE p.uuid = $1 AND p.company_uuid = $2 AND p.deleted_at IS NULL`,
      [pedidoUuid, companyUuid],
    );
    if (!p) return null;
    const linhas = await db.query(
      `SELECT a.uuid, a.papel, pe.nome, pr.uuid AS prestador_uuid,
              (SELECT count(*) FROM servico_atendimento_mensagens n
                WHERE n.atendimento_uuid = a.uuid AND n.deleted_at IS NULL AND n.lida_em IS NULL AND n.autor_pessoa_uuid IS NOT NULL)::int AS nao_lidas
         FROM servico_atendimentos a
         JOIN servico_pessoas pe ON pe.uuid = a.pessoa_uuid AND pe.company_uuid = a.company_uuid
         LEFT JOIN servico_prestadores pr ON a.papel = 'prestador' AND pr.pessoa_uuid = a.pessoa_uuid AND pr.company_uuid = a.company_uuid AND pr.deleted_at IS NULL
        WHERE a.pedido_uuid = $1 AND a.company_uuid = $2 AND a.deleted_at IS NULL
        ORDER BY a.papel, a.created_at, a.uuid`,
      [pedidoUuid, companyUuid],
    );
    return {
      podeIniciar: p.status === "aberto" && (!p.com_conversa || p.com_atendimento),
      podeEscrever: podeEscrever(p.status),
      atendimentos: linhas.map((l: any) => ({
        uuid: l.uuid as string,
        papel: l.papel as Papel,
        nome: l.nome as string,
        prestadorUuid: l.prestador_uuid as string | null,
        naoLidas: l.nao_lidas as number,
      })),
    };
  }

  /** Atendimentos da pessoa, para a lista de conversas do app. */
  async daPessoa(companyUuid: string, pessoaUuid: string) {
    const linhas = await this.hub.database!.query(
      `SELECT a.uuid, a.papel, p.uuid AS pedido_uuid, p.titulo, p.status, p.bairro, p.cidade, s.nome AS servico_nome,
              ult.texto, ult.created_at AS ult_em, ult.autor_pessoa_uuid,
              (SELECT count(*) FROM servico_atendimento_mensagens n
                WHERE n.atendimento_uuid = a.uuid AND n.deleted_at IS NULL AND n.lida_em IS NULL AND n.autor_usuario_uuid IS NOT NULL)::int AS nao_lidas
         FROM servico_atendimentos a
         JOIN servico_pedidos p ON p.uuid = a.pedido_uuid AND p.company_uuid = a.company_uuid AND p.deleted_at IS NULL
         LEFT JOIN servico_servicos s ON s.uuid = p.servico_uuid AND s.company_uuid = p.company_uuid
         JOIN LATERAL (SELECT texto, created_at, autor_pessoa_uuid FROM servico_atendimento_mensagens
                        WHERE atendimento_uuid = a.uuid AND deleted_at IS NULL ORDER BY created_at DESC, uuid DESC LIMIT 1) ult ON true
        WHERE a.company_uuid = $1 AND a.pessoa_uuid = $2 AND a.deleted_at IS NULL
        ORDER BY a.ultima_mensagem_em DESC, a.uuid`,
      [companyUuid, pessoaUuid],
    );
    return linhas.map((l: any) => ({
      uuid: l.uuid as string,
      papel: l.papel as Papel,
      pedido: { uuid: l.pedido_uuid as string, titulo: l.titulo as string, status: l.status as PedidoStatus },
      servico: l.servico_nome as string | null,
      // Só bairro e cidade: o endereço completo continua liberado apenas ao prestador contratado.
      bairro: l.bairro as string | null,
      cidade: l.cidade as string,
      ultimaMensagem: { texto: l.texto as string, minha: l.autor_pessoa_uuid !== null, criadoEm: l.ult_em as Date },
      naoLidas: l.nao_lidas as number,
      status: podeEscrever(l.status) ? ("ativa" as const) : ("somente_leitura" as const),
    }));
  }

  private async obter(db: { query(sql: string, p?: any[]): Promise<any> }, companyUuid: string, uuid: string, escopo: Escopo) {
    const porPedido = "pedidoUuid" in escopo;
    const [a] = await db.query(
      `SELECT a.uuid, a.pedido_uuid, a.pessoa_uuid, p.titulo, p.status
         FROM servico_atendimentos a JOIN servico_pedidos p ON p.uuid = a.pedido_uuid AND p.company_uuid = a.company_uuid AND p.deleted_at IS NULL
        WHERE a.uuid = $1 AND a.company_uuid = $2 AND a.deleted_at IS NULL AND ${porPedido ? "a.pedido_uuid" : "a.pessoa_uuid"} = $3`,
      [uuid, companyUuid, porPedido ? escopo.pedidoUuid : escopo.pessoaUuid],
    );
    if (!a) throw new ApiError(MSG_CONVERSA_NAO_ENCONTRADA, 404);
    return { uuid: a.uuid as string, pedidoUuid: a.pedido_uuid as string, pessoaUuid: a.pessoa_uuid as string, tituloPedido: a.titulo as string, status: a.status as PedidoStatus };
  }

  async enviar(companyUuid: string, uuid: string, escopo: Escopo, autor: Autor, texto: string): Promise<MensagemDoAtendimento> {
    return this.hub.database!.transaction(async (m) => {
      const atendimento = await this.obter(m, companyUuid, uuid, escopo);
      // Trava o pedido para não gravar depois de um cancelamento ou expiração simultâneos.
      const [p] = await m.query(
        `SELECT p.status FROM servico_pedidos p JOIN servico_atendimentos a ON a.pedido_uuid = p.uuid WHERE a.uuid = $1 AND p.company_uuid = $2 FOR SHARE OF p`,
        [uuid, companyUuid],
      );
      if (!p) throw new ApiError(MSG_PEDIDO_NAO_ENCONTRADO, 404);
      if (!podeEscrever(p.status)) throw new ApiError(MSG_CONVERSA_ENCERRADA, 409);
      const mensagemUuid = await inserir(m, companyUuid, uuid, autor, texto);
      return { pedidoUuid: atendimento.pedidoUuid, atendimentoUuid: uuid, mensagemUuid, pessoaUuid: atendimento.pessoaUuid, tituloPedido: atendimento.tituloPedido };
    });
  }

  /** Até 50 mensagens anteriores a `antesDe` (ou as últimas 50), em ordem cronológica. */
  async mensagens(companyUuid: string, uuid: string, escopo: Escopo, antesDe: string | null) {
    const db = this.hub.database!;
    await this.obter(db, companyUuid, uuid, escopo);
    if (antesDe) {
      const [ref] = await db.query(`SELECT 1 FROM servico_atendimento_mensagens WHERE uuid = $1 AND atendimento_uuid = $2 AND deleted_at IS NULL`, [antesDe, uuid]);
      if (!ref) throw new ApiError(MSG_ANTES_DE_INVALIDO, 400);
    }
    const linhas = await db.query(
      `SELECT m.uuid, m.texto, m.lida_em, m.created_at, m.autor_usuario_uuid, u.name AS usuario_nome, pe.nome AS pessoa_nome
         FROM servico_atendimento_mensagens m
         LEFT JOIN auth_users u ON u.uuid = m.autor_usuario_uuid
         LEFT JOIN servico_pessoas pe ON pe.uuid = m.autor_pessoa_uuid
        WHERE m.atendimento_uuid = $1 AND m.company_uuid = $2 AND m.deleted_at IS NULL
          AND ($3::uuid IS NULL OR (m.created_at, m.uuid) < (SELECT r.created_at, r.uuid FROM servico_atendimento_mensagens r WHERE r.uuid = $3))
        ORDER BY m.created_at DESC, m.uuid DESC LIMIT $4`,
      [uuid, companyUuid, antesDe, POR_PAGINA + 1],
    );
    return {
      temMais: linhas.length > POR_PAGINA,
      mensagens: linhas
        .slice(0, POR_PAGINA)
        .reverse()
        .map((l: any) => ({
          uuid: l.uuid as string,
          daEquipe: l.autor_usuario_uuid !== null,
          autorNome: (l.usuario_nome ?? l.pessoa_nome ?? null) as string | null,
          texto: l.texto as string,
          lidaEm: l.lida_em as Date | null,
          criadoEm: l.created_at as Date,
        })),
    };
  }

  /** Marca como lidas as mensagens do outro lado; devolve quantas mudaram. */
  async marcarLidas(companyUuid: string, uuid: string, escopo: Escopo): Promise<number> {
    const db = this.hub.database!;
    await this.obter(db, companyUuid, uuid, escopo);
    const doOutroLado = "pedidoUuid" in escopo ? "autor_pessoa_uuid" : "autor_usuario_uuid";
    // UPDATE ... RETURNING no driver do TypeORM devolve [linhas, quantidade].
    const [linhas] = await db.query(
      `UPDATE servico_atendimento_mensagens SET lida_em = now(), updated_at = now()
        WHERE atendimento_uuid = $1 AND company_uuid = $2 AND deleted_at IS NULL AND lida_em IS NULL AND ${doOutroLado} IS NOT NULL
        RETURNING uuid`,
      [uuid, companyUuid],
    );
    return linhas.length;
  }
}
