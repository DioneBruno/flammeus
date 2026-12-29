import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { MSG_PLANO_EM_USO, MSG_PLANO_NAO_ENCONTRADO } from "../planos/planos.repository";
import { PessoaTipo } from "../shared/servicos.tipos";

export const MSG_PLANO_NOME_DUPLICADO = "Já existe um plano com este nome";
export const MSG_PLANO_INVALIDO = "Plano inválido";
export const MSG_CLIENTE_NAO_ENCONTRADO = "Cliente não encontrado";

/** Plano do cliente (loja, farmácia...): libera vários destinos no mesmo pedido. O do prestador é `servico_planos`. */
export type PlanoCliente = { uuid: string; nome: string; valorMensal: number; maxDestinos: number; ativo: boolean };
export type PlanoClienteDados = Omit<PlanoCliente, "uuid">;

export type ClientePainel = {
  uuid: string;
  nome: string;
  tipo: PessoaTipo;
  telefone: string | null;
  email: string | null;
  plano: { uuid: string; nome: string; ativo: boolean } | null;
};

export type ListarClientesFiltro = { busca?: string; planoUuid?: string; pagina: number; porPagina: number };

const COLUNAS = `uuid, nome, valor_mensal, max_destinos, ativo`;

const mapear = (l: any): PlanoCliente => ({
  uuid: l.uuid,
  nome: l.nome,
  valorMensal: Number(l.valor_mensal),
  maxDestinos: l.max_destinos,
  ativo: l.ativo,
});

function traduzirErro(e: any): never {
  if (e?.code === "23505") throw new ApiError(MSG_PLANO_NOME_DUPLICADO, 409);
  throw e;
}

export class PlanosClienteRepository {
  constructor(private readonly hub: ConnectionHub) {}

  /** O plano que vale para a pessoa (ativo), ou null. */
  async planoDaPessoa(companyUuid: string, pessoaUuid: string): Promise<{ nome: string; maxDestinos: number } | null> {
    const [l] = await this.hub.database!.query(
      `SELECT pl.nome, pl.max_destinos
         FROM servico_pessoas pe
         JOIN servico_planos_cliente pl ON pl.uuid = pe.plano_cliente_uuid AND pl.company_uuid = pe.company_uuid AND pl.ativo AND pl.deleted_at IS NULL
        WHERE pe.company_uuid = $1 AND pe.uuid = $2 AND pe.deleted_at IS NULL`,
      [companyUuid, pessoaUuid],
    );
    return l ? { nome: l.nome, maxDestinos: l.max_destinos } : null;
  }

  async listar(companyUuid: string): Promise<PlanoCliente[]> {
    const linhas = await this.hub.database!.query(
      `SELECT ${COLUNAS} FROM servico_planos_cliente WHERE company_uuid = $1 AND deleted_at IS NULL ORDER BY max_destinos, nome`,
      [companyUuid],
    );
    return linhas.map(mapear);
  }

  async buscar(companyUuid: string, uuid: string): Promise<PlanoCliente | null> {
    const [l] = await this.hub.database!.query(
      `SELECT ${COLUNAS} FROM servico_planos_cliente WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL`,
      [companyUuid, uuid],
    );
    return l ? mapear(l) : null;
  }

  async incluir(companyUuid: string, d: PlanoClienteDados): Promise<PlanoCliente> {
    const uuid = randomUUID();
    await this.hub
      .database!.query(
        `INSERT INTO servico_planos_cliente (uuid, company_uuid, nome, valor_mensal, max_destinos, ativo) VALUES ($1, $2, $3, $4, $5, $6)`,
        [uuid, companyUuid, d.nome, d.valorMensal, d.maxDestinos, d.ativo],
      )
      .catch(traduzirErro);
    return { uuid, ...d };
  }

  async alterar(companyUuid: string, uuid: string, d: PlanoClienteDados): Promise<void> {
    // UPDATE ... RETURNING no driver do TypeORM devolve [linhas, quantidade].
    const [linhas] = await this.hub
      .database!.query(
        `UPDATE servico_planos_cliente SET nome = $3, valor_mensal = $4, max_destinos = $5, ativo = $6, updated_at = now()
          WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL RETURNING uuid`,
        [companyUuid, uuid, d.nome, d.valorMensal, d.maxDestinos, d.ativo],
      )
      .catch(traduzirErro);
    if (!linhas?.length) throw new ApiError(MSG_PLANO_NAO_ENCONTRADO, 404);
  }

  /** Numa transação: trava o plano, recusa se há cliente nele e faz o soft delete. */
  async deletar(companyUuid: string, uuid: string): Promise<void> {
    await this.hub.database!.transaction(async (m) => {
      const [plano] = await m.query(`SELECT uuid FROM servico_planos_cliente WHERE company_uuid = $1 AND uuid = $2 AND deleted_at IS NULL FOR UPDATE`, [companyUuid, uuid]);
      if (!plano) throw new ApiError(MSG_PLANO_NAO_ENCONTRADO, 404);
      const [uso] = await m.query(`SELECT 1 FROM servico_pessoas WHERE company_uuid = $1 AND plano_cliente_uuid = $2 AND deleted_at IS NULL LIMIT 1`, [companyUuid, uuid]);
      if (uso) throw new ApiError(MSG_PLANO_EM_USO, 409);
      await m.query(`UPDATE servico_planos_cliente SET deleted_at = now(), updated_at = now() WHERE company_uuid = $1 AND uuid = $2`, [companyUuid, uuid]);
    });
  }

  /** `planoUuid` nulo retira o plano. O plano fica travado (FOR SHARE) para não ser excluído enquanto é atribuído. */
  async atribuir(companyUuid: string, pessoaUuid: string, planoUuid: string | null): Promise<void> {
    await this.hub.database!.transaction(async (m) => {
      if (planoUuid) {
        const [plano] = await m.query(`SELECT 1 FROM servico_planos_cliente WHERE company_uuid = $1 AND uuid = $2 AND ativo AND deleted_at IS NULL FOR SHARE`, [companyUuid, planoUuid]);
        if (!plano) throw new ApiError(MSG_PLANO_INVALIDO, 400);
      }
      const [linhas] = await m.query(
        `UPDATE servico_pessoas SET plano_cliente_uuid = $3, updated_at = now()
          WHERE company_uuid = $1 AND uuid = $2 AND eh_cliente AND deleted_at IS NULL RETURNING uuid`,
        [companyUuid, pessoaUuid, planoUuid],
      );
      if (!linhas.length) throw new ApiError(MSG_CLIENTE_NAO_ENCONTRADO, 404);
    });
  }

  async listarClientes(companyUuid: string, f: ListarClientesFiltro): Promise<{ data: ClientePainel[]; total: number }> {
    const valores: unknown[] = [companyUuid];
    let where = `pe.company_uuid = $1 AND pe.eh_cliente AND pe.deleted_at IS NULL`;
    if (f.planoUuid) {
      valores.push(f.planoUuid);
      where += ` AND pe.plano_cliente_uuid = $${valores.length}`;
    }
    const busca = f.busca?.trim();
    if (busca) {
      valores.push(`%${busca.replace(/[\\%_]/g, "\\$&")}%`);
      where += ` AND (pe.nome ILIKE $${valores.length} OR pe.nome_fantasia ILIKE $${valores.length} OR pe.email ILIKE $${valores.length}`;
      const digitos = busca.replace(/\D/g, "");
      if (digitos) {
        valores.push(`%${digitos}%`);
        where += ` OR pe.telefone LIKE $${valores.length}`;
      }
      where += `)`;
    }
    const base = `FROM servico_pessoas pe
                  LEFT JOIN servico_planos_cliente pl ON pl.uuid = pe.plano_cliente_uuid AND pl.company_uuid = pe.company_uuid AND pl.deleted_at IS NULL
                 WHERE ${where}`;
    const [{ total }] = await this.hub.database!.query(`SELECT count(*)::int AS total ${base}`, valores);
    const linhas = await this.hub.database!.query(
      `SELECT pe.uuid, pe.nome, pe.tipo, pe.telefone, pe.email, pl.uuid AS plano_uuid, pl.nome AS plano_nome, pl.ativo AS plano_ativo
         ${base} ORDER BY pe.nome, pe.uuid LIMIT $${valores.length + 1} OFFSET $${valores.length + 2}`,
      [...valores, f.porPagina, (f.pagina - 1) * f.porPagina],
    );
    return {
      total,
      data: linhas.map((l: any) => ({
        uuid: l.uuid,
        nome: l.nome,
        tipo: l.tipo,
        telefone: l.telefone,
        email: l.email,
        plano: l.plano_uuid ? { uuid: l.plano_uuid, nome: l.plano_nome, ativo: l.plano_ativo } : null,
      })),
    };
  }
}
