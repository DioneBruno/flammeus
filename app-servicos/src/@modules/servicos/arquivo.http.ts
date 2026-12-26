import AxiosAdapter from "../http/axiosAdapter";

const http = new AxiosAdapter();

export type Midia = "foto" | "video" | "audio";
export type DonoArquivo = "pedido" | "mensagem" | "portfolio" | "foto_pessoa";

/** Arquivo preparado no aparelho, esperando (ou já em) envio. */
export interface MidiaPendente {
  id: string;
  midia: Midia;
  blob: Blob;
  /** Mime exato (sem `;codecs`): é o que o backend valida. */
  mime: string;
  duracao: number | null;
  previewUrl: string;
  estado: "aguardando" | "enviando" | "enviado" | "erro";
  uuid?: string;
  erro?: string | undefined;
}

export const arquivoHttp = {
  enviar: (dados: FormData): Promise<{ uuid: string }> => http.post("/servicos/app/arquivos", dados),
  url: (uuid: string): Promise<{ url: string }> => http.get(`/servicos/app/arquivos/${uuid}/url`, { silencioso: true }),
};

/**
 * Envia o arquivo pelo backend, que grava no storage, e devolve o uuid já confirmado.
 * `donoUuid`: pedido novo ainda não existe, vai sem dono e é ligado ao pedido ao criá-lo; portfólio e foto de perfil também
 * vão sem dono (o backend usa o prestador/a pessoa do token).
 */
export async function enviarArquivo(item: MidiaPendente, donoTipo: DonoArquivo, donoUuid: string | null): Promise<string> {
  if (item.uuid && item.estado === "enviado") return item.uuid;
  const dados = new FormData();
  dados.append("donoTipo", donoTipo);
  if (donoUuid) dados.append("donoUuid", donoUuid);
  dados.append("midia", item.midia);
  if (item.duracao !== null) dados.append("duracaoSegundos", String(item.duracao));
  // O tipo do arquivo no multipart é o do File: precisa ser o mime exato, sem `;codecs`.
  dados.append("arquivo", new File([item.blob], item.midia, { type: item.mime }));
  return (await arquivoHttp.enviar(dados)).uuid;
}

const cacheUrl = new Map<string, { url: string; ate: number }>();
const VALIDADE_MS = 8 * 60 * 1000; // a URL assinada dura 10 min

/** URL de leitura de um arquivo, com cache curto para não pedir a mesma a cada renderização. */
export async function urlDoArquivo(uuid: string): Promise<string> {
  const guardada = cacheUrl.get(uuid);
  if (guardada && guardada.ate > Date.now()) return guardada.url;
  const { url } = await arquivoHttp.url(uuid);
  cacheUrl.set(uuid, { url, ate: Date.now() + VALIDADE_MS });
  return url;
}
