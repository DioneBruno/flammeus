import type HttpClient from "../http/httpClient.interface";
import type { PedidoStatus } from "./pedido.http";

/** `total` é o número real; `itens` traz até 10, dos mais antigos para os mais novos. */
export type Pendencia<T> = { total: number; itens: T[] };

export type PainelServicos = {
  prestadoresPendentes: Pendencia<{ uuid: string; nome: string | null; criadoEm: string }>;
  pedidosSemInteressados: Pendencia<{
    uuid: string;
    titulo: string;
    clienteNome: string | null;
    cidade: string | null;
    uf: string | null;
    criadoEm: string;
  }>;
  ocorrenciasAbertas: Pendencia<{
    uuid: string;
    pedidoTitulo: string | null;
    clienteNome: string | null;
    prestadorNome: string | null;
    criadaEm: string;
  }>;
  /** `total` soma as mensagens; cada item é um atendimento. */
  mensagensNaoLidas: Pendencia<{
    uuid: string;
    pedidoUuid: string;
    pedidoTitulo: string;
    nome: string | null;
    papel: "cliente" | "prestador";
    naoLidas: number;
    desde: string;
  }>;
  ultimos30Dias: { pedidos: number; contratados: number; concluidos: number; notaMedia: number | null };
  pedidosRecentes: {
    uuid: string;
    titulo: string;
    status: PedidoStatus;
    clienteNome: string | null;
    criadoEm: string;
  }[];
};

export class PainelHttp {
  constructor(readonly http: HttpClient) {}

  async buscar(): Promise<{ data: PainelServicos }> {
    return this.http.get("servicos/painel/resumo");
  }
}
