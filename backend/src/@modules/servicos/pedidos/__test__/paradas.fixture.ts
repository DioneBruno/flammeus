import dataSource from "src/@infra/database/datasource";
import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { criarServicosNasCategorias } from "../../__test__/arvore.fixture";
import { CidadesAtendidasRepository } from "../../cidades/cidadesAtendidas.repository";
import { LocalizarCidadeUsecase } from "../../cidades/cidadesAtendidas.usecases";
import { PessoaServico } from "../../pessoas/pessoas.repository";
import { PlanosClienteRepository } from "../../planosCliente/planosCliente.repository";
import { CriarPedidoUsecase } from "../criarPedido.usecase";
import { PedidosRepository } from "../pedidos.repository";

export const PARTIDA = { latitude: -15.6, longitude: -56.1 };
/** Na área atendida (Cuiabá). */
export const D1 = { latitude: -15.65, longitude: -56.05 };
export const D2 = { latitude: -15.55, longitude: -56.15 };
/** Fora da área. */
export const FORA = { latitude: -15.6, longitude: -56.4 };

export async function erro(fn: () => Promise<unknown>): Promise<{ status: number; message: string } | null> {
  try {
    await fn();
  } catch (e: any) {
    return { status: e.statusCode, message: e.message };
  }
  return null;
}

/** Empresa A com cliente (plano de 3 destinos), dois prestadores e um serviço de entrega; empresa B com um prestador. `prefixo`: 8 dígitos hex por suíte. */
export function cenarioParadas(prefixo: string) {
  const id = (n: number) => `${prefixo}-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const A = id(1);
  const B = id(2);
  const U = { cliente: id(11), moto: id(12), outro: id(13), deB: id(14) };
  const P = { cliente: id(21), moto: id(22), outro: id(23), deB: id(24) };
  const PR = { moto: id(32), outro: id(33) };
  const CAT = id(41);
  const PLANO = id(51);
  const PLANO_CLIENTE = id(61);
  const hub = new ConnectionHub({ database: dataSource });
  const repo = new PedidosRepository(hub);
  const cidades = new CidadesAtendidasRepository(hub);
  const listarCidades = jest.fn((c: string) => cidades.listar(c));
  const criar = new CriarPedidoUsecase(repo, new LocalizarCidadeUsecase({ listar: listarCidades }), new PlanosClienteRepository(hub));
  const cliente = { uuid: P.cliente } as PessoaServico;
  const servico = { uuid: "" };

  async function limpar() {
    for (const t of ["servico_avaliacoes", "servico_mensagens", "servico_conversas", "servico_avisos", "servico_pedidos", "servico_cidades", "servico_prestador_cidades", "servico_prestador_servicos", "servico_prestadores", "servico_planos", "servico_servicos", "servico_grupos", "servico_categorias", "servico_pessoas", "servico_planos_cliente"]) {
      await dataSource.query(`DELETE FROM ${t} WHERE company_uuid = ANY($1)`, [[A, B]]);
    }
  }

  return {
    A, B, P, PR, PLANO_CLIENTE, repo, criar, listarCidades, cliente, servico, limpar,

    async iniciar() {
      await dataSource.initialize();
      for (const c of [A, B]) await dataSource.query(`INSERT INTO auth_companies (uuid, tenant_id, name, cpf_cnpj) VALUES ($1, $2, 'Empresa Teste Paradas', '00000000000000') ON CONFLICT DO NOTHING`, [c, `test-serv-${c.slice(0, 8)}-${c.slice(-1)}`]);
      for (const u of Object.values(U)) await dataSource.query(`INSERT INTO auth_users (uuid, name) VALUES ($1, 'Teste Paradas') ON CONFLICT DO NOTHING`, [u]);
    },

    async montar() {
      await limpar();
      jest.clearAllMocks();
      for (const [k, p] of Object.entries(P)) {
        await dataSource.query(`INSERT INTO servico_pessoas (uuid, company_uuid, user_uuid, tipo, nome, eh_cliente) VALUES ($1, $2, $3, 'PF', $4, true)`, [p, k === "deB" ? B : A, (U as any)[k], `Pessoa ${k}`]);
      }
      await dataSource.query(`INSERT INTO servico_categorias (uuid, company_uuid, nome, ativa) VALUES ($1, $2, 'Cat Paradas', true)`, [CAT, A]);
      servico.uuid = (await criarServicosNasCategorias([CAT]))[CAT];
      await dataSource.query(`UPDATE servico_servicos SET pede_trajeto = true, varios_destinos = true WHERE uuid = $1`, [servico.uuid]);
      await dataSource.query(`INSERT INTO servico_cidades (uuid, company_uuid, cidade_ibge, cidade, uf, poligonos) VALUES ($1, $2, '5103403', 'Cuiabá', 'MT', $3::jsonb)`, [
        id(71), A,
        JSON.stringify([[{ latitude: -15.5, longitude: -56.2 }, { latitude: -15.5, longitude: -56.0 }, { latitude: -15.7, longitude: -56.0 }, { latitude: -15.7, longitude: -56.2 }]]),
      ]);
      await dataSource.query(`INSERT INTO servico_planos (uuid, company_uuid, nome, prioridade, atraso_aviso_minutos, ativo) VALUES ($1, $2, 'Ouro', 1, 0, true)`, [PLANO, A]);
      for (const k of ["moto", "outro"] as const) {
        await dataSource.query(`INSERT INTO servico_prestadores (uuid, company_uuid, pessoa_uuid, status, plano_uuid) VALUES ($1, $2, $3, 'aprovado', $4)`, [PR[k], A, P[k], PLANO]);
        await dataSource.query(`INSERT INTO servico_prestador_servicos (uuid, company_uuid, prestador_uuid, servico_uuid) VALUES (gen_random_uuid(), $1, $2, $3)`, [A, PR[k], servico.uuid]);
        await dataSource.query(`INSERT INTO servico_prestador_cidades (uuid, company_uuid, prestador_uuid, cidade_ibge, cidade, uf) VALUES (gen_random_uuid(), $1, $2, '5103403', 'Cuiabá', 'MT')`, [A, PR[k]]);
      }
      await dataSource.query(`INSERT INTO servico_planos_cliente (uuid, company_uuid, nome, max_destinos) VALUES ($1, $2, 'Loja', 3)`, [PLANO_CLIENTE, A]);
      await dataSource.query(`UPDATE servico_pessoas SET plano_cliente_uuid = $1 WHERE uuid = $2`, [PLANO_CLIENTE, P.cliente]);
    },

    pedir: (paradas: unknown, extra: object = {}) => criar.execute(A, cliente, { servicoUuid: servico.uuid, endereco: PARTIDA, paradas, ...extra }),

    async contratarMoto(pedidoUuid: string) {
      await dataSource.query(`UPDATE servico_pedidos SET status = 'contratado', prestador_contratado_uuid = $2, contratado_em = now() WHERE uuid = $1`, [pedidoUuid, PR.moto]);
    },

    linhas: (pedidoUuid: string) => dataSource.query(`SELECT * FROM servico_pedido_paradas WHERE pedido_uuid = $1 ORDER BY ordem`, [pedidoUuid]),

    async encerrar() {
      await limpar();
      await dataSource.query(`DELETE FROM auth_users WHERE uuid = ANY($1)`, [Object.values(U)]);
      await dataSource.query(`DELETE FROM auth_companies WHERE uuid = ANY($1)`, [[A, B]]);
      await dataSource.destroy();
    },
  };
}
