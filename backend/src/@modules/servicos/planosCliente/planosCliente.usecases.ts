import { ApiError } from "src/@modules/shared/apiError";
import { MSG_PLANO_NAO_ENCONTRADO } from "../planos/planos.repository";
import { exigirEmpresa, validarAtivo, validarNome, validarValor } from "../planos/planos.usecases";
import { garantirUuid } from "../shared/garantirUuid";
import { ClientePainel, MSG_CLIENTE_NAO_ENCONTRADO, MSG_PLANO_INVALIDO, PlanoCliente, PlanosClienteRepository } from "./planosCliente.repository";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PlanoClienteInput = { nome?: unknown; valorMensal?: unknown; maxDestinos?: unknown; ativo?: unknown };

export const MIN_DESTINOS_PLANO = 2;
export const MAX_DESTINOS_PLANO = 50;

function validarMaxDestinos(valor: unknown): number {
  if (!Number.isInteger(valor) || (valor as number) < MIN_DESTINOS_PLANO || (valor as number) > MAX_DESTINOS_PLANO)
    throw new ApiError(`Máximo de destinos deve ser entre ${MIN_DESTINOS_PLANO} e ${MAX_DESTINOS_PLANO}`, 400);
  return valor as number;
}

export class ListarPlanosClienteUsecase {
  constructor(readonly repo: PlanosClienteRepository) {}
  async execute(companyUuid: string): Promise<PlanoCliente[]> {
    exigirEmpresa(companyUuid);
    return this.repo.listar(companyUuid);
  }
}

export class IncluirPlanoClienteUsecase {
  constructor(readonly repo: PlanosClienteRepository) {}
  async execute(input: PlanoClienteInput & { companyUuid: string }): Promise<PlanoCliente> {
    exigirEmpresa(input.companyUuid);
    return this.repo.incluir(input.companyUuid, {
      nome: validarNome(input.nome),
      valorMensal: input.valorMensal === undefined ? 0 : validarValor(input.valorMensal),
      maxDestinos: validarMaxDestinos(input.maxDestinos),
      ativo: input.ativo === undefined ? true : validarAtivo(input.ativo),
    });
  }
}

export class AlterarPlanoClienteUsecase {
  constructor(readonly repo: PlanosClienteRepository) {}
  async execute(input: PlanoClienteInput & { companyUuid: string; uuid: string }): Promise<void> {
    exigirEmpresa(input.companyUuid);
    const uuid = garantirUuid(input.uuid, MSG_PLANO_NAO_ENCONTRADO);
    const atual = await this.repo.buscar(input.companyUuid, uuid);
    if (!atual) throw new ApiError(MSG_PLANO_NAO_ENCONTRADO, 404);
    await this.repo.alterar(input.companyUuid, uuid, {
      nome: input.nome === undefined ? atual.nome : validarNome(input.nome),
      valorMensal: input.valorMensal === undefined ? atual.valorMensal : validarValor(input.valorMensal),
      maxDestinos: input.maxDestinos === undefined ? atual.maxDestinos : validarMaxDestinos(input.maxDestinos),
      ativo: input.ativo === undefined ? atual.ativo : validarAtivo(input.ativo),
    });
  }
}

export class DeletarPlanoClienteUsecase {
  constructor(readonly repo: PlanosClienteRepository) {}
  async execute(input: { companyUuid: string; uuid: string }): Promise<void> {
    exigirEmpresa(input.companyUuid);
    await this.repo.deletar(input.companyUuid, garantirUuid(input.uuid, MSG_PLANO_NAO_ENCONTRADO));
  }
}

export class ClientesPainelUsecase {
  constructor(private readonly repo: PlanosClienteRepository) {}

  async listar(companyUuid: string, q: { busca?: string; planoUuid?: string; pagina?: string; porPagina?: string }): Promise<{ data: ClientePainel[]; meta: { total: number } }> {
    exigirEmpresa(companyUuid);
    if (q.planoUuid && !UUID.test(q.planoUuid)) throw new ApiError(MSG_PLANO_INVALIDO, 400);
    const { data, total } = await this.repo.listarClientes(companyUuid, {
      busca: q.busca,
      planoUuid: q.planoUuid || undefined,
      pagina: Number(q.pagina) > 0 ? Math.floor(Number(q.pagina)) : 1,
      porPagina: Number(q.porPagina) > 0 ? Math.min(Math.ceil(Number(q.porPagina)), 100) : 20,
    });
    return { data, meta: { total } };
  }

  /** `null` retira o plano. */
  async alterarPlano(companyUuid: string, pessoaUuid: string, planoUuid: unknown): Promise<void> {
    exigirEmpresa(companyUuid);
    const pessoa = garantirUuid(pessoaUuid, MSG_CLIENTE_NAO_ENCONTRADO);
    if (planoUuid !== null && (typeof planoUuid !== "string" || !UUID.test(planoUuid))) throw new ApiError(MSG_PLANO_INVALIDO, 400);
    await this.repo.atribuir(companyUuid, pessoa, planoUuid as string | null);
  }
}
