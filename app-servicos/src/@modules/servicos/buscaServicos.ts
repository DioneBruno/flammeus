import AxiosAdapter from "../http/axiosAdapter";

const http = new AxiosAdapter();

export interface ResultadoBusca {
  servicoUuid: string;
  servicoNome: string;
  /** "Categoria › Grupo" */
  caminho: string;
  /** Ícone do serviço, ou o do grupo, ou o da categoria. */
  icone: string;
}

/**
 * Busca na API por nome, flags, descrição, grupo e categoria (sem diferenciar acento e maiúscula), já na ordem de
 * relevância. `sinal` cancela a requisição; quem chama mostra o erro.
 */
export function buscarServicos(termo: string, sinal: AbortSignal): Promise<ResultadoBusca[]> {
  return http.get("/servicos/publico/busca", { params: { termo }, signal: sinal, semNotificacao: true });
}
