import AxiosAdapter from "../http/axiosAdapter";
import type { Cidade } from "./cidade.http";
import type { EnderecoDigitado, LocalEscolhido } from "./geocodificar";

const http = new AxiosAdapter();
const base = "/servicos/app/locais";
/** Quem chama mostra o erro. */
const config = { semNotificacao: true };

/** Mesma mensagem do backend: a tela pergunta se a pessoa quer substituir. */
export const MSG_NOME_REPETIDO = "Já existe um local com este nome";

/** Local que o cliente salvou para escolher ao fazer um pedido. */
export interface LocalSalvo {
  uuid: string;
  nome: string;
  latitude: number;
  longitude: number;
  /** null quando só o ponto foi marcado no mapa. */
  endereco: EnderecoDigitado | null;
}

/** Local usado num pedido anterior; `cidade` vem mesmo quando só o ponto foi marcado. */
export interface LocalRecente extends LocalEscolhido {
  cidade: Cidade | null;
}

export const localSalvoHttp = {
  async listar(): Promise<{ locais: LocalSalvo[]; recentes: LocalRecente[] }> {
    const { locais, recentes } = await http.get(base, config);
    return {
      locais,
      recentes: (recentes ?? []).map(({ latitude, longitude, endereco, cidade }: any) => ({ ponto: { latitude, longitude }, endereco, cidade })),
    };
  },
  async salvar(nome: string, { ponto, endereco }: LocalEscolhido, substituir: boolean): Promise<LocalSalvo> {
    const { cidade, ...textos } = endereco ?? { cidade: null };
    const corpo = { nome, ...ponto, ...textos, ...(cidade ? { cidadeIbge: cidade.ibge } : {}), substituir };
    return (await http.post(base, corpo, config)).local;
  },
  async renomear(uuid: string, nome: string): Promise<LocalSalvo> {
    return (await http.patch(`${base}/${uuid}`, { nome }, config)).local;
  },
  async excluir(uuid: string): Promise<void> {
    await http.delete(`${base}/${uuid}`, config);
  },
};
