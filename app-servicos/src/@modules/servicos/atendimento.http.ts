import AxiosAdapter from "../http/axiosAdapter";

const http = new AxiosAdapter();

/** Conversa com a equipe da empresa sobre um pedido. Só a equipe inicia. */
export interface AtendimentoResumo {
  uuid: string;
  papel: "cliente" | "prestador";
  pedido: { uuid: string; titulo: string; status: string };
  servico: string | null;
  bairro: string | null;
  cidade: string;
  ultimaMensagem: { texto: string; minha: boolean; criadoEm: string };
  naoLidas: number;
  status: "ativa" | "somente_leitura";
}

export interface MensagemAtendimento {
  uuid: string;
  minha: boolean;
  texto: string;
  criadoEm: string;
}

const base = "/servicos/app/atendimentos";

export const atendimentoHttp = {
  listar: (silencioso = false): Promise<AtendimentoResumo[]> => http.get(base, { silencioso }),
  mensagens: (uuid: string, antesDe?: string, silencioso = false): Promise<{ mensagens: MensagemAtendimento[]; temMais: boolean }> =>
    http.get(`${base}/${uuid}/mensagens`, { params: antesDe ? { antesDe } : undefined, silencioso }),
  enviar: (uuid: string, texto: string): Promise<{ uuid: string }> => http.post(`${base}/${uuid}/mensagens`, { texto }),
  lidas: (uuid: string): Promise<{ marcadas: number }> => http.post(`${base}/${uuid}/lidas`, {}, { silencioso: true }),
};
