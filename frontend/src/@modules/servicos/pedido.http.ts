import type HttpClient from "../http/httpClient.interface";

export type PedidoStatus = "aberto" | "contratado" | "finalizado" | "avaliado" | "cancelado" | "nao_realizado" | "expirado";

export type PedidoResumo = {
  uuid: string;
  titulo: string;
  status: PedidoStatus;
  categoriaNome: string | null;
  servico: { uuid: string; nome: string | null };
  clienteNome: string | null;
  cidade: string;
  uf: string;
  cidadeIbge: string;
  criadoEm: string;
  /** Aberto e sem conversa com prestador. */
  semInteressados: boolean;
};

/** Um destino do pedido e a situação da entrega. */
export type ParadaPedido = {
  uuid: string;
  ordem: number;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  latitude: number;
  longitude: number;
  recebedorNome: string | null;
  recebedorTelefone: string | null;
  observacao: string | null;
  status: "pendente" | "entregue" | "nao_entregue";
  motivo: string | null;
  marcadaEm: string | null;
};

export type PedidoDetalhe = {
  uuid: string;
  titulo: string;
  descricao: string | null;
  quando: string | null;
  status: PedidoStatus;
  categoria: { uuid: string; nome: string | null };
  servico: { uuid: string; nome: string | null };
  cliente: { uuid: string; nome: string | null; telefone: string | null; email: string | null };
  endereco: {
    cep: string | null;
    logradouro: string | null;
    numero: string | null;
    complemento: string | null;
    bairro: string | null;
    cidade: string;
    uf: string;
    cidadeIbge: string;
    latitude: number | null;
    longitude: number | null;
  };
  /** Serviço com trajeto: o endereço é a partida; aqui os destinos, na ordem, e a distância total em linha reta. */
  trajeto: { distanciaKm: number; paradas: ParadaPedido[] } | null;
  criadoEm: string;
  contratadoEm: string | null;
  finalizadoEm: string | null;
  canceladoEm: string | null;
  expiraEm: string | null;
  contratado: { uuid: string; nome: string | null; telefone: string | null } | null;
  arquivos: { uuid: string; midia: "foto" | "video" | "audio"; duracaoSegundos: number | null }[];
  semInteressados: boolean;
  interessados: Interessado[];
};

export type Interessado = { uuid: string; nome: string | null; conversaUuid: string; conversaStatus: string };

export type PrestadorDisponivel = { uuid: string; nome: string; telefone: string | null; notaMedia: number | null };

export type Atendimento = {
  uuid: string;
  papel: "cliente" | "prestador";
  nome: string;
  prestadorUuid: string | null;
  naoLidas: number;
};

export type AtendimentosDoPedido = { podeIniciar: boolean; podeEscrever: boolean; atendimentos: Atendimento[] };

export type MensagemAtendimento = {
  uuid: string;
  daEquipe: boolean;
  autorNome: string | null;
  texto: string;
  lidaEm: string | null;
  criadoEm: string;
};

export type MensagemConversa = {
  uuid: string;
  autor: "cliente" | "prestador" | "sistema";
  texto: string | null;
  arquivo: { uuid: string; midia: "foto" | "video" | "audio"; duracaoSegundos: number | null } | null;
  lidaEm: string | null;
  criadoEm: string;
};

export type Pagina<T> = { mensagens: T[]; temMais: boolean };

export type DestinoAtendimento = { papel: "cliente" } | { papel: "prestador"; prestadorUuid: string };

export type ListarPedidosFiltro = {
  status?: PedidoStatus | undefined;
  categoria?: string | undefined;
  servico?: string | undefined;
  cidadeIbge?: string | undefined;
  de?: string | undefined;
  ate?: string | undefined;
  pagina?: number;
  porPagina?: number;
};

const cursor = (antesDe?: string) => (antesDe ? `?antesDe=${encodeURIComponent(antesDe)}` : "");

export class PedidoHttp {
  constructor(readonly http: HttpClient) {}

  async listar(filtro: ListarPedidosFiltro): Promise<{ data: PedidoResumo[]; meta: { total: number } }> {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filtro)) if (v !== undefined && String(v) !== "") params.set(k, String(v));
    return this.http.get(`servicos/painel/pedidos?${params.toString()}`);
  }

  async buscar(uuid: string): Promise<{ data: PedidoDetalhe }> {
    return this.http.get(`servicos/painel/pedidos/${uuid}`);
  }

  async prestadoresDisponiveis(uuid: string, busca: string): Promise<{ data: PrestadorDisponivel[] }> {
    return this.http.get(`servicos/painel/pedidos/${uuid}/prestadores-disponiveis?${new URLSearchParams({ busca }).toString()}`);
  }

  async vincular(uuid: string, prestadorUuid: string): Promise<{ data: { status: PedidoStatus } }> {
    return this.http.post(`servicos/painel/pedidos/${uuid}/vincular`, { prestadorUuid });
  }

  async mensagensDaConversa(uuid: string, conversaUuid: string, antesDe?: string): Promise<{ data: Pagina<MensagemConversa> }> {
    return this.http.get(`servicos/painel/pedidos/${uuid}/conversas/${conversaUuid}/mensagens${cursor(antesDe)}`);
  }

  async atendimentos(uuid: string): Promise<{ data: AtendimentosDoPedido }> {
    return this.http.get(`servicos/painel/pedidos/${uuid}/atendimentos`);
  }

  async iniciarAtendimento(uuid: string, para: DestinoAtendimento, texto: string): Promise<{ data: { atendimentoUuid: string } }> {
    return this.http.post(`servicos/painel/pedidos/${uuid}/atendimentos`, { ...para, texto });
  }

  async mensagensDoAtendimento(uuid: string, atendimentoUuid: string, antesDe?: string): Promise<{ data: Pagina<MensagemAtendimento> }> {
    return this.http.get(`servicos/painel/pedidos/${uuid}/atendimentos/${atendimentoUuid}/mensagens${cursor(antesDe)}`);
  }

  async enviarNoAtendimento(uuid: string, atendimentoUuid: string, texto: string): Promise<{ data: { uuid: string } }> {
    return this.http.post(`servicos/painel/pedidos/${uuid}/atendimentos/${atendimentoUuid}/mensagens`, { texto });
  }

  async marcarAtendimentoLido(uuid: string, atendimentoUuid: string): Promise<{ data: { marcadas: number } }> {
    return this.http.post(`servicos/painel/pedidos/${uuid}/atendimentos/${atendimentoUuid}/lidas`, {});
  }

  async urlArquivo(uuid: string): Promise<{ url: string }> {
    return this.http.get(`servicos/app/arquivos/${uuid}/url`);
  }
}
