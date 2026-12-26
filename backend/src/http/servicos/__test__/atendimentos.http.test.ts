process.env.AUTH_JWT_SECRET = "segredo-de-teste";
jest.mock("src/@modules/notificacao/sms/enviarSmsRepository", () => ({ EnviarSmsRepository: class {} }));
import { Global, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { randomUUID } from "crypto";
import dataSource from "src/@infra/database/datasource";
import { criarServicosNasCategorias } from "src/@modules/servicos/__test__/arvore.fixture";
import { ApiJwt } from "src/@modules/shared/apiJwt";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { GlobalErrorFilter } from "../../shared/globalErrorFilter";
import { ServicosModule } from "../servicos.module";

const id = (n: number) => `b0ab0000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const EMPRESA = id(1);
const [U_CLIENTE, U_PREST, U_EQUIPE] = [id(11), id(12), id(13)];
const [P_CLIENTE, P_PREST] = [id(21), id(22)];
const PRESTADOR = id(31);
const CATEGORIA = id(41);
const PEDIDO = id(51);

@Global()
@Module({ providers: [{ provide: ConnectionHub, useFactory: () => new ConnectionHub({ database: dataSource }) }], exports: [ConnectionHub] })
class HubTesteModule {}

let app: any;
const token = (user: object) => ApiJwt.tokenSigning({ user, company: { uuid: EMPRESA } });
const equipe = () => token({ uuid: U_EQUIPE, position: "admin", roles: [] });
const externo = (uuid: string) => token({ uuid, roles: ["usuario-externo"] });
const chamar = (metodo: "get" | "post", rota: string, jwt: string, corpo?: object) =>
  request(app.getHttpServer())[metodo](`/servicos/${rota}`).set("Authorization", `Bearer ${jwt}`).send(corpo);

async function limpar() {
  for (const t of ["servico_atendimento_mensagens", "servico_atendimentos", "servico_mensagens", "servico_conversas", "servico_pedidos", "servico_prestador_cidades", "servico_prestador_servicos", "servico_prestadores", "servico_servicos", "servico_grupos", "servico_categorias", "servico_pessoas", "auth_company_modulos"])
    await dataSource.query(`DELETE FROM ${t} WHERE company_uuid = $1`, [EMPRESA]);
}

describe("atendimento da equipe por HTTP", () => {
  beforeAll(async () => {
    await dataSource.initialize();
    await dataSource.query(`INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, 'test-serv-athttp', 'Empresa AtHttp', '00000000000000') ON CONFLICT DO NOTHING`, [EMPRESA]);
    await limpar();
    await dataSource.query(`INSERT INTO auth_company_modulos (uuid, company_uuid, modulo) VALUES ($1, $2, 'servicos')`, [randomUUID(), EMPRESA]);
    for (const u of [U_CLIENTE, U_PREST, U_EQUIPE]) await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Teste AtHttp') ON CONFLICT DO NOTHING`, [u]);
    await dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome) VALUES ($1, $3, $4, 'PF', 'Cliente'), ($2, $3, $5, 'PF', 'Prestador')`, [P_CLIENTE, P_PREST, EMPRESA, U_CLIENTE, U_PREST]);
    await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome) VALUES ($1, $2, 'Cat AtHttp')`, [CATEGORIA, EMPRESA]);
    const servico = (await criarServicosNasCategorias([CATEGORIA]))[CATEGORIA];
    await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status) VALUES ($1, $2, $3, 'aprovado')`, [PRESTADOR, EMPRESA, P_PREST]);
    await dataSource.query(`INSERT INTO servico_prestador_servicos (uuid, company_uuid, prestador_uuid, servico_uuid) VALUES (gen_random_uuid(), $1, $2, $3)`, [EMPRESA, PRESTADOR, servico]);
    await dataSource.query(`INSERT INTO servico_prestador_cidades (uuid, company_uuid, prestador_uuid, cidade_ibge, cidade, uf) VALUES (gen_random_uuid(), $1, $2, '3550308', 'São Paulo', 'SP')`, [EMPRESA, PRESTADOR]);
    await dataSource.query(`INSERT INTO servico_pedidos (uuid, company_uuid, cliente_uuid, categoria_uuid, servico_uuid, titulo, cidade, uf, cidade_ibge) VALUES ($1, $2, $3, $4, $5, 'Pedido AtHttp', 'São Paulo', 'SP', '3550308')`, [PEDIDO, EMPRESA, P_CLIENTE, CATEGORIA, servico]);
    const modulo = await Test.createTestingModule({ imports: [HubTesteModule, ServicosModule] }).compile();
    app = modulo.createNestApplication();
    app.useGlobalFilters(new GlobalErrorFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await limpar();
    await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [[U_CLIENTE, U_PREST, U_EQUIPE]]);
    await dataSource.query(`DELETE FROM auth_companies WHERE uuid = $1`, [EMPRESA]);
    await dataSource.destroy();
  });

  test("cliente não acessa as rotas da equipe; sem login → 401", async () => {
    const base = `painel/pedidos/${PEDIDO}`;
    for (const rota of ["prestadores-disponiveis", "atendimentos", `atendimentos/${id(99)}/mensagens`, `conversas/${id(99)}/mensagens`])
      await chamar("get", `${base}/${rota}`, externo(U_CLIENTE)).expect(403);
    for (const rota of ["vincular", "atendimentos", `atendimentos/${id(99)}/mensagens`, `atendimentos/${id(99)}/lidas`])
      await chamar("post", `${base}/${rota}`, externo(U_CLIENTE), {}).expect(403);
    await request(app.getHttpServer()).get("/servicos/app/atendimentos").expect(401);
  });

  test("equipe chama, cliente responde, equipe vincula e lê a conversa que nasceu", async () => {
    const base = `painel/pedidos/${PEDIDO}`;
    const { body: aberto } = await chamar("post", `${base}/atendimentos`, equipe(), { papel: "cliente", texto: "Podemos ajudar?" }).expect(201);
    const at = aberto.data.atendimentoUuid;
    const { body: lista } = await chamar("get", "app/atendimentos", externo(U_CLIENTE)).expect(200);
    expect(lista).toMatchObject([{ uuid: at, naoLidas: 1 }]);
    await chamar("post", `app/atendimentos/${at}/mensagens`, externo(U_CLIENTE), { texto: "Sim" }).expect(201);
    await chamar("post", `app/atendimentos/${at}/mensagens`, externo(U_PREST), { texto: "intruso" }).expect(404);
    const { body: msgs } = await chamar("get", `${base}/atendimentos/${at}/mensagens`, equipe()).expect(200);
    expect(msgs.data.mensagens.map((m: any) => m.texto)).toEqual(["Podemos ajudar?", "Sim"]);
    await chamar("post", `${base}/atendimentos/${at}/lidas`, equipe(), {}).expect(200);

    const { body: disp } = await chamar("get", `${base}/prestadores-disponiveis?busca=prest`, equipe()).expect(200);
    expect(disp.data).toMatchObject([{ uuid: PRESTADOR, nome: "Prestador" }]);
    await chamar("post", `${base}/vincular`, equipe(), { prestadorUuid: PRESTADOR }).expect(200);
    await chamar("post", `${base}/vincular`, equipe(), { prestadorUuid: PRESTADOR }).expect(409);
    const { body: detalhe } = await chamar("get", base, equipe()).expect(200);
    expect(detalhe.data).toMatchObject({ status: "contratado", contratado: { uuid: PRESTADOR } });
    const { body: conversa } = await chamar("get", `${base}/conversas/${detalhe.data.interessados[0].conversaUuid}/mensagens`, equipe()).expect(200);
    expect(conversa.data.mensagens).toMatchObject([{ autor: "sistema" }]);
  });
});
