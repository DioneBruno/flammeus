import { randomUUID } from "crypto";
import { ApiError } from "src/@modules/shared/apiError";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { Cidade, cidadePorIbge } from "../cidades/cidades";

export const MAX_LOCAIS_SALVOS = 50;
export const MSG_LOCAL_NOME_DUPLICADO = "Já existe um local com este nome";
export const MSG_LOCAL_LIMITE = `Você já tem ${MAX_LOCAIS_SALVOS} locais salvos. Exclua um para salvar outro.`;
export const MSG_LOCAL_NAO_ENCONTRADO = "Local não encontrado";

/** Local que o cliente salvou para escolher ao fazer um pedido; `endereco` nulo quando só marcou o ponto no mapa. */
export type LocalSalvo = {
  uuid: string;
  nome: string;
  latitude: number;
  longitude: number;
  /** Campo não informado vem vazio, como no formulário do app. */
  endereco: { cep: string; logradouro: string; numero: string; complemento: string; bairro: string; cidade: Cidade } | null;
};

export type LocalSalvoDados = {
  nome: string;
  latitude: number;
  longitude: number;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidadeIbge: number | null;
};

const COLUNAS = `uuid, nome, cep, logradouro, numero, complemento, bairro, cidade_ibge, latitude, longitude`;

function mapear(l: any): LocalSalvo {
  const cidade = l.cidade_ibge === null ? null : cidadePorIbge(l.cidade_ibge);
  return {
    uuid: l.uuid,
    nome: l.nome,
    latitude: Number(l.latitude),
    longitude: Number(l.longitude),
    endereco: cidade && {
      cep: l.cep ?? "",
      logradouro: l.logradouro ?? "",
      numero: l.numero ?? "",
      complemento: l.complemento ?? "",
      bairro: l.bairro ?? "",
      cidade,
    },
  };
}

function traduzirErro(e: any): never {
  if (e?.code === "23505") throw new ApiError(MSG_LOCAL_NOME_DUPLICADO, 409);
  throw e;
}

export class LocaisSalvosRepository {
  constructor(private readonly hub: ConnectionHub) {}

  async listar(companyUuid: string, pessoaUuid: string): Promise<LocalSalvo[]> {
    const linhas = await this.hub.database.query(
      `SELECT ${COLUNAS} FROM servico_locais_salvos WHERE company_uuid = $1 AND pessoa_uuid = $2 ORDER BY lower(nome)`,
      [companyUuid, pessoaUuid],
    );
    return linhas.map(mapear);
  }

  /** Numa transação que trava a pessoa: dois salvamentos ao mesmo tempo não passam do limite. */
  async salvar(companyUuid: string, pessoaUuid: string, d: LocalSalvoDados, substituir: boolean): Promise<LocalSalvo> {
    return this.hub.database
      .transaction(async (m) => {
        await m.query(`SELECT 1 FROM servico_pessoas WHERE company_uuid = $1 AND uuid = $2 FOR UPDATE`, [companyUuid, pessoaUuid]);
        const [mesmoNome] = await m.query(
          `SELECT uuid FROM servico_locais_salvos WHERE company_uuid = $1 AND pessoa_uuid = $2 AND lower(nome) = lower($3) FOR UPDATE`,
          [companyUuid, pessoaUuid, d.nome],
        );
        if (mesmoNome && !substituir) throw new ApiError(MSG_LOCAL_NOME_DUPLICADO, 409);
        const dados = [d.nome, d.cep, d.logradouro, d.numero, d.complemento, d.bairro, d.cidadeIbge, d.latitude, d.longitude];
        if (mesmoNome) {
          // UPDATE ... RETURNING no driver do TypeORM devolve [linhas, quantidade].
          const [linhas] = await m.query(
            `UPDATE servico_locais_salvos
              SET nome = $4, cep = $5, logradouro = $6, numero = $7, complemento = $8, bairro = $9, cidade_ibge = $10,
                  latitude = $11, longitude = $12, updated_at = now()
            WHERE company_uuid = $1 AND pessoa_uuid = $2 AND uuid = $3 RETURNING ${COLUNAS}`,
            [companyUuid, pessoaUuid, mesmoNome.uuid, ...dados],
          );
          return mapear(linhas[0]);
        }
        const [{ total }] = await m.query(`SELECT count(*)::int AS total FROM servico_locais_salvos WHERE company_uuid = $1 AND pessoa_uuid = $2`, [
          companyUuid,
          pessoaUuid,
        ]);
        if (total >= MAX_LOCAIS_SALVOS) throw new ApiError(MSG_LOCAL_LIMITE, 409);
        const [linha] = await m.query(
          `INSERT INTO servico_locais_salvos (company_uuid, pessoa_uuid, uuid, nome, cep, logradouro, numero, complemento, bairro, cidade_ibge, latitude, longitude)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING ${COLUNAS}`,
          [companyUuid, pessoaUuid, randomUUID(), ...dados],
        );
        return mapear(linha);
      })
      .catch(traduzirErro);
  }

  async renomear(companyUuid: string, pessoaUuid: string, uuid: string, nome: string): Promise<LocalSalvo> {
    const [linhas] = await this.hub.database
      .query(
        `UPDATE servico_locais_salvos SET nome = $4, updated_at = now()
          WHERE company_uuid = $1 AND pessoa_uuid = $2 AND uuid::text = $3 RETURNING ${COLUNAS}`,
        [companyUuid, pessoaUuid, uuid, nome],
      )
      .catch(traduzirErro);
    if (!linhas.length) throw new ApiError(MSG_LOCAL_NAO_ENCONTRADO, 404);
    return mapear(linhas[0]);
  }

  /** Apaga a linha de verdade: é endereço pessoal, e nenhum pedido aponta para ela. */
  async excluir(companyUuid: string, pessoaUuid: string, uuid: string): Promise<void> {
    const [linhas] = await this.hub.database.query(
      `DELETE FROM servico_locais_salvos WHERE company_uuid = $1 AND pessoa_uuid = $2 AND uuid::text = $3 RETURNING uuid`,
      [companyUuid, pessoaUuid, uuid],
    );
    if (!linhas.length) throw new ApiError(MSG_LOCAL_NAO_ENCONTRADO, 404);
  }
}
