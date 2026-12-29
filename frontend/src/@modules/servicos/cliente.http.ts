import type HttpClient from "../http/httpClient.interface";

export type Cliente = {
  uuid: string;
  nome: string;
  tipo: "PF" | "PJ";
  telefone: string | null;
  email: string | null;
  /** Plano desativado continua no cliente, mas não vale. */
  plano: { uuid: string; nome: string; ativo: boolean } | null;
};

export type ListarClientesFiltro = {
  busca?: string | undefined;
  planoUuid?: string | undefined;
  pagina?: number;
  porPagina?: number;
};

export class ClienteHttp {
  constructor(readonly http: HttpClient) {}

  async listar(filtro: ListarClientesFiltro): Promise<{ data: Cliente[]; meta: { total: number } }> {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filtro)) if (v !== undefined && String(v) !== "") params.set(k, String(v));
    return this.http.get(`servicos/painel/clientes?${params.toString()}`);
  }

  /** `null` retira o plano. */
  async alterarPlano(uuid: string, planoUuid: string | null) {
    return this.http.patch(`servicos/painel/clientes/${uuid}/plano`, { planoUuid });
  }
}
