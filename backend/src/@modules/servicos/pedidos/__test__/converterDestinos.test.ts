import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { CONVERTER_DESTINOS_SQL } from "src/@infra/database/migrations/servicos/1793000003100-servico-paradas-planos-cliente.migration";
import { criarArvore } from "../../__test__/arvore.fixture";

const A = "b0f70000-0000-4000-8000-000000000001";
const USER = "b0f70000-0000-4000-8000-000000000002";

describe("conversão de destino_* em paradas", () => {
  async function limpar() {
    for (const t of ["servico_pedidos", "servico_pessoas", "servico_servicos", "servico_grupos", "servico_categorias"]) {
      await dataSource.query(`DELETE FROM ${t} WHERE company_uuid = $1`, [A]);
    }
  }

  beforeAll(async () => {
    await dataSource.initialize();
    await dataSource.query(`INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, 'test-serv-conv', 'Empresa Teste Conversao', '00000000000000') ON CONFLICT DO NOTHING`, [A]);
    await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Teste Conversao') ON CONFLICT DO NOTHING`, [USER]);
    await limpar();
  });

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = $1`, [USER]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid = $1`, [A]);
    await dataSource.destroy();
  });

  test("cada pedido com trajeto ganha uma parada, uma vez só; encerrado nasce entregue", async () => {
    const cliente = randomUUID();
    await dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome) VALUES ($1, $2, $3, 'PF', 'Fulano')`, [cliente, A, USER]);
    const arvore = await criarArvore(A);
    const pedido = async (status: string, comTrajeto = true) => {
      const uuid = randomUUID();
      const encerrado = status === "finalizado" || status === "avaliado";
      await dataSource.query(
        `INSERT INTO servico_pedidos (uuid, company_uuid, cliente_uuid, categoria_uuid, servico_uuid, titulo, status, finalizado_em,
                                      destino_latitude, destino_longitude, destino_cidade, destino_uf, distancia_km)
         VALUES ($1, $2, $3, $4, $5, 'Entrega', $6, $7, $8, $9, $10, $11, $12)`,
        [uuid, A, cliente, arvore.categoriaUuid, arvore.servicosUuids[0], status, encerrado ? "2026-01-02 10:00:00" : null, ...(comTrajeto ? [-15.65, -56.05, "Cuiabá", "MT", 7.7] : [null, null, null, null, null])],
      );
      return uuid;
    };
    const aberto = await pedido("aberto");
    const finalizado = await pedido("finalizado");
    const avaliado = await pedido("avaliado");
    const semTrajeto = await pedido("aberto", false);

    await dataSource.query(CONVERTER_DESTINOS_SQL);
    await dataSource.query(CONVERTER_DESTINOS_SQL);

    const linhas = await dataSource.query(
      `SELECT pa.pedido_uuid, pa.ordem, pa.latitude, pa.longitude, pa.cidade, pa.uf, pa.status, pa.marcada_em IS NOT DISTINCT FROM p.finalizado_em AS horario_ok
         FROM servico_pedido_paradas pa JOIN servico_pedidos p ON p.uuid = pa.pedido_uuid WHERE pa.company_uuid = $1`,
      [A],
    );
    const base = { ordem: 1, latitude: "-15.650000", longitude: "-56.050000", cidade: "Cuiabá", uf: "MT", horario_ok: true };
    expect(linhas).toHaveLength(3);
    expect(linhas).toEqual(
      expect.arrayContaining([
        { ...base, pedido_uuid: aberto, status: "pendente" },
        { ...base, pedido_uuid: finalizado, status: "entregue" },
        { ...base, pedido_uuid: avaliado, status: "entregue" },
      ]),
    );
    expect(linhas.some((l: any) => l.pedido_uuid === semTrajeto)).toBe(false);

    // O código antigo, ainda no ar depois da migration, finaliza sem mexer na parada; a conversão repetida acerta.
    await dataSource.query(`UPDATE servico_pedidos SET status = 'finalizado', finalizado_em = '2026-01-03 09:00:00' WHERE uuid = $1`, [aberto]);
    const emAndamento = await pedido("contratado");
    // Uma marcação feita pelo prestador não é refeita.
    await dataSource.query(`UPDATE servico_pedido_paradas SET status = 'nao_entregue', motivo = 'Fechado' WHERE pedido_uuid = $1`, [avaliado]);
    await dataSource.query(CONVERTER_DESTINOS_SQL);

    const depois = await dataSource.query(
      `SELECT pa.pedido_uuid, pa.status, pa.marcada_em IS NOT DISTINCT FROM p.finalizado_em AS horario_ok
         FROM servico_pedido_paradas pa JOIN servico_pedidos p ON p.uuid = pa.pedido_uuid WHERE pa.company_uuid = $1`,
      [A],
    );
    expect(depois).toHaveLength(4);
    expect(depois).toEqual(
      expect.arrayContaining([
        { pedido_uuid: aberto, status: "entregue", horario_ok: true },
        { pedido_uuid: avaliado, status: "nao_entregue", horario_ok: true },
        { pedido_uuid: emAndamento, status: "pendente", horario_ok: true },
      ]),
    );
  });
});
