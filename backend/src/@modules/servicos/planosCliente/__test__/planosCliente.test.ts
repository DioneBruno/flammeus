import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { PessoasRepository } from "../../pessoas/pessoas.repository";
import { MeuPerfilUsecase } from "../../pessoas/pessoas.usecases";
import { PlanosClienteRepository } from "../planosCliente.repository";
import { AlterarPlanoClienteUsecase, ClientesPainelUsecase, DeletarPlanoClienteUsecase, IncluirPlanoClienteUsecase, ListarPlanosClienteUsecase } from "../planosCliente.usecases";

const id = (n: number) => `b0f40000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = id(1);
const B = id(2);
const U = { loja: id(11), farmacia: id(12), prestador: id(13), outra: id(14) };
const P = { loja: id(21), farmacia: id(22), prestador: id(23), outra: id(24) };

async function erro(fn: () => Promise<unknown>): Promise<{ status: number; message: string } | null> {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

async function limpar() {
  for (const t of ["servico_pessoas", "servico_planos_cliente"]) await dataSource.query(`DELETE FROM ${t} WHERE company_uuid = ANY($1)`, [[A, B]]);
}

describe("planos de cliente e clientes (painel)", () => {
  const hub = new ConnectionHub({ database: dataSource });
  const repo = new PlanosClienteRepository(hub);
  const listar = new ListarPlanosClienteUsecase(repo);
  const incluir = new IncluirPlanoClienteUsecase(repo);
  const alterar = new AlterarPlanoClienteUsecase(repo);
  const deletar = new DeletarPlanoClienteUsecase(repo);
  const clientes = new ClientesPainelUsecase(repo);
  const loja = { nome: "Loja", valorMensal: 99.9, maxDestinos: 5 };

  beforeAll(async () => {
    await dataSource.initialize();
    for (const [c, tenant] of [[A, "test-serv-plcli-a"], [B, "test-serv-plcli-b"]]) {
      await dataSource.query(`INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Plano Cliente', '00000000000000') ON CONFLICT DO NOTHING`, [c, tenant]);
    }
    for (const u of Object.values(U)) await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Teste Plano Cliente') ON CONFLICT DO NOTHING`, [u]);
  });

  beforeEach(async () => {
    await limpar();
    const pessoa = (uuid: string, company: string, user: string, nome: string, telefone: string, email: string | null, ehCliente: boolean) =>
      dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, telefone, email, eh_cliente) VALUES ($1, $2, $3, 'PJ', $4, $5, $6, $7)`, [uuid, company, user, nome, telefone, email, ehCliente]);
    await pessoa(P.loja, A, U.loja, "Loja da Ana", "65999990001", "ana@loja.com", true);
    await pessoa(P.farmacia, A, U.farmacia, "Farmácia Boa", "65988880002", null, true);
    await pessoa(P.prestador, A, U.prestador, "Só Prestador", "65977770003", null, false);
    await pessoa(P.outra, B, U.outra, "Loja da outra empresa", "65999990001", null, true);
  });

  afterAll(async () => {
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [Object.values(U)]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid = ANY($1)`, [[A, B]]);
    await dataSource.destroy();
  });

  describe("planos", () => {
    test("inclui, altera em parte e lista só os da empresa", async () => {
      const plano = await incluir.execute({ companyUuid: A, ...loja });
      expect(plano).toMatchObject({ ...loja, ativo: true });
      await alterar.execute({ companyUuid: A, uuid: plano.uuid, maxDestinos: 20 });
      await incluir.execute({ companyUuid: B, ...loja });
      expect(await listar.execute(A)).toEqual([{ uuid: plano.uuid, ...loja, maxDestinos: 20, ativo: true }]);
      expect(await erro(() => alterar.execute({ companyUuid: B, uuid: plano.uuid, nome: "X" }))).toEqual({ status: 404, message: "Plano não encontrado" });
    });

    test("máximo de destinos é inteiro entre 2 e 50; nome não repete", async () => {
      for (const maxDestinos of [1, 51, 2.5, "5", undefined]) {
        expect(await erro(() => incluir.execute({ companyUuid: A, ...loja, maxDestinos }))).toEqual({ status: 400, message: "Máximo de destinos deve ser entre 2 e 50" });
      }
      await incluir.execute({ companyUuid: A, ...loja });
      expect(await erro(() => incluir.execute({ companyUuid: A, ...loja, nome: "LOJA" }))).toEqual({ status: 409, message: "Já existe um plano com este nome" });
      expect(await erro(() => incluir.execute({ companyUuid: A, ...loja, nome: " " }))).toMatchObject({ status: 400 });
    });

    test("plano atribuído não é excluído; retirado do cliente, é", async () => {
      const { uuid } = await incluir.execute({ companyUuid: A, ...loja });
      await clientes.alterarPlano(A, P.loja, uuid);
      expect(await erro(() => deletar.execute({ companyUuid: A, uuid }))).toEqual({ status: 409, message: "Plano em uso" });
      await clientes.alterarPlano(A, P.loja, null);
      expect(await erro(() => deletar.execute({ companyUuid: B, uuid }))).toMatchObject({ status: 404 });
      await deletar.execute({ companyUuid: A, uuid });
      expect(await listar.execute(A)).toEqual([]);
    });
  });

  describe("atribuir", () => {
    test("só plano ativo da mesma empresa, e só a cliente da empresa", async () => {
      const ativo = (await incluir.execute({ companyUuid: A, ...loja })).uuid;
      const inativo = (await incluir.execute({ companyUuid: A, ...loja, nome: "Velho", ativo: false })).uuid;
      const deB = (await incluir.execute({ companyUuid: B, ...loja })).uuid;
      for (const plano of [inativo, deB, id(99), "abc", undefined]) {
        expect(await erro(() => clientes.alterarPlano(A, P.loja, plano))).toEqual({ status: 400, message: "Plano inválido" });
      }
      for (const pessoa of [P.outra, P.prestador, id(98)]) {
        expect(await erro(() => clientes.alterarPlano(A, pessoa, ativo))).toEqual({ status: 404, message: "Cliente não encontrado" });
      }
      await clientes.alterarPlano(A, P.loja, ativo);
      expect(await repo.planoDaPessoa(A, P.loja)).toEqual({ nome: "Loja", maxDestinos: 5 });
      expect(await repo.planoDaPessoa(B, P.loja)).toBeNull();
    });

    test("plano desativado deixa de valer e volta ao reativar; o perfil do app mostra só o que vale", async () => {
      const perfil = new MeuPerfilUsecase(new PessoasRepository(hub), repo);
      expect((await perfil.obter(A, U.loja)).planoCliente).toBeNull();
      const { uuid } = await incluir.execute({ companyUuid: A, ...loja });
      await clientes.alterarPlano(A, P.loja, uuid);
      expect((await perfil.obter(A, U.loja)).planoCliente).toEqual({ nome: "Loja", maxDestinos: 5 });
      await alterar.execute({ companyUuid: A, uuid, ativo: false });
      expect(await repo.planoDaPessoa(A, P.loja)).toBeNull();
      expect((await perfil.obter(A, U.loja)).planoCliente).toBeNull();
      await alterar.execute({ companyUuid: A, uuid, ativo: true });
      expect(await repo.planoDaPessoa(A, P.loja)).toEqual({ nome: "Loja", maxDestinos: 5 });
    });
  });

  describe("listar clientes", () => {
    const nomes = async (q: object) => (await clientes.listar(A, q)).data.map((c) => c.nome);

    test("só clientes da empresa, com o plano, inclusive desativado", async () => {
      const { uuid } = await incluir.execute({ companyUuid: A, ...loja });
      await clientes.alterarPlano(A, P.loja, uuid);
      await alterar.execute({ companyUuid: A, uuid, ativo: false });
      const { data, meta } = await clientes.listar(A, {});
      expect(meta).toEqual({ total: 2 });
      expect(data).toEqual([
        { uuid: P.farmacia, nome: "Farmácia Boa", tipo: "PJ", telefone: "65988880002", email: null, plano: null },
        { uuid: P.loja, nome: "Loja da Ana", tipo: "PJ", telefone: "65999990001", email: "ana@loja.com", plano: { uuid, nome: "Loja", ativo: false } },
      ]);
      expect(await nomes({ planoUuid: uuid })).toEqual(["Loja da Ana"]);
      expect(await erro(() => clientes.listar(A, { planoUuid: "x" }))).toEqual({ status: 400, message: "Plano inválido" });
    });

    test("busca por nome, telefone com máscara e e-mail; % e _ são texto", async () => {
      expect(await nomes({ busca: "farm" })).toEqual(["Farmácia Boa"]);
      expect(await nomes({ busca: "(65) 99999-0001" })).toEqual(["Loja da Ana"]);
      expect(await nomes({ busca: "ANA@loja" })).toEqual(["Loja da Ana"]);
      expect(await nomes({ busca: "%" })).toEqual([]);
      expect(await nomes({ busca: "_" })).toEqual([]);
    });

    test("pagina mantendo o total", async () => {
      const p2 = await clientes.listar(A, { pagina: "2", porPagina: "1" });
      expect(p2.data.map((c) => c.nome)).toEqual(["Loja da Ana"]);
      expect(p2.meta.total).toBe(2);
    });
  });
});
