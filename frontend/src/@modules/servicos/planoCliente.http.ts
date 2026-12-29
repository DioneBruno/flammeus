import type HttpClient from "../http/httpClient.interface";

/** Plano do cliente (loja, farmácia...): `maxDestinos` é o máximo de destinos num pedido de entrega. */
export type PlanoCliente = {
  uuid: string;
  nome: string;
  valorMensal: number;
  maxDestinos: number;
  ativo: boolean;
};
export type PlanoClienteInput = Omit<PlanoCliente, "uuid">;

export class PlanoClienteHttp {
  constructor(readonly http: HttpClient) {}

  async listar(): Promise<{ data: PlanoCliente[] }> {
    return this.http.get("servicos/painel/planos-cliente");
  }

  async incluir(input: PlanoClienteInput): Promise<{ data: PlanoCliente }> {
    return this.http.post("servicos/painel/planos-cliente", input);
  }

  async alterar(uuid: string, input: PlanoClienteInput) {
    return this.http.patch(`servicos/painel/planos-cliente/${uuid}`, input);
  }

  async deletar(uuid: string) {
    return this.http.delete(`servicos/painel/planos-cliente/${uuid}`);
  }
}
