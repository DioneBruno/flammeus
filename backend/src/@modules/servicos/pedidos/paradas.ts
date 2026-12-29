import { ApiError } from "src/@modules/shared/apiError";
import { cidadePorIbge } from "../cidades/cidades";
import { normalizarTelefone } from "../shared/telefone";
import { coordenadasValidas, opcional, texto } from "./validacao";

export type StatusParada = "pendente" | "entregue" | "nao_entregue";

/** Um destino do pedido, na ordem do cliente, com a situação da entrega. */
export type Parada = {
  uuid: string;
  ordem: number;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  /** A do perímetro atendido que contém o ponto; fora dele, a do endereço digitado (se houver). */
  cidade: string | null;
  uf: string | null;
  latitude: number;
  longitude: number;
  recebedorNome: string | null;
  recebedorTelefone: string | null;
  observacao: string | null;
  status: StatusParada;
  motivo: string | null;
  marcadaEm: Date | null;
};

export type ParadaNova = Omit<Parada, "uuid" | "ordem" | "status" | "motivo" | "marcadaEm">;

/** Serviço com trajeto: o endereço do pedido é a partida; aqui ficam os destinos e a distância total em linha reta. */
export type TrajetoNovo = { paradas: ParadaNova[]; distanciaKm: number };

/**
 * Quanto do trajeto sai na resposta: `resumo` antes de contratar (sem endereço nem ponto), `completa` para o cliente, a
 * equipe e o contratado em andamento, `encerrada` para o contratado depois do fim (sem os dados de quem recebe).
 */
export type VisaoTrajeto = "resumo" | "completa" | "encerrada";

export type TrajetoResposta = {
  distanciaKm: number;
  paradasQtd: number;
  variosDestinos: boolean;
  /** "Cuiabá - MT", sem repetir, na ordem das paradas. */
  cidades: string[];
  /** A última parada: só para o app antigo em cache, que mostra um destino. */
  destino: { cidade: string | null; uf: string | null; latitude?: number; longitude?: number };
  paradas?: Parada[];
};

export const MSG_SEM_DESTINO = "Informe o local de chegada";
export const MSG_SEM_CHEGADA = "Marque o local de chegada no mapa";
export const MSG_DESTINOS_INVALIDOS = "Destinos inválidos";
export const MSG_UM_DESTINO = "Este pedido aceita só um destino";

/** Itens de `paradas` ou, no app antigo em cache, o `destino` único. */
export function itensDeParada(body: any): any[] {
  const vieram = body?.paradas !== undefined && body.paradas !== null;
  if (!vieram && (body?.destino === undefined || body.destino === null)) throw new ApiError(MSG_SEM_DESTINO, 400);
  const itens = vieram ? body.paradas : [body.destino];
  if (!Array.isArray(itens)) throw new ApiError(MSG_DESTINOS_INVALIDOS, 400);
  if (!itens.length) throw new ApiError(MSG_SEM_DESTINO, 400);
  return itens;
}

/** `cidade` fica com a do endereço digitado; quem cria o pedido troca pela do perímetro, quando houver. */
export function validarParada(item: any, comRecebedor: boolean): ParadaNova {
  if (!item || typeof item !== "object" || Array.isArray(item)) throw new ApiError(MSG_DESTINOS_INVALIDOS, 400);
  const { latitude, longitude } = coordenadasValidas(item.latitude, item.longitude);
  if (latitude === null || longitude === null) throw new ApiError(MSG_SEM_CHEGADA, 400);
  const cep = texto(item.cep).replace(/\D/g, "");
  if (cep && cep.length !== 8) throw new ApiError("CEP inválido", 400);
  const cidade = Number.isInteger(item.cidadeIbge) ? cidadePorIbge(item.cidadeIbge) : null;
  const telefone = comRecebedor ? texto(item.recebedorTelefone) : "";
  const recebedorTelefone = normalizarTelefone(telefone);
  if (telefone && !recebedorTelefone) throw new ApiError("Telefone de quem recebe inválido", 400);
  return {
    latitude,
    longitude,
    cep: cep || null,
    logradouro: opcional(item.logradouro, 150, "Logradouro muito longo"),
    numero: opcional(item.numero, 20, "Número muito longo"),
    complemento: opcional(item.complemento, 80, "Complemento muito longo"),
    bairro: opcional(item.bairro, 80, "Bairro muito longo"),
    cidade: cidade?.nome ?? null,
    uf: cidade?.uf ?? null,
    recebedorNome: comRecebedor ? opcional(item.recebedorNome, 150, "Nome de quem recebe muito longo") : null,
    recebedorTelefone,
    observacao: comRecebedor ? opcional(item.observacao, 300, "Observação do destino muito longa") : null,
  };
}

/** `linha` traz `distancia_km` e `varios_destinos`; pedido sem trajeto (distância nula) → null. */
export function montarTrajeto(linha: any, paradas: Parada[], visao: VisaoTrajeto): TrajetoResposta | null {
  if (linha.distancia_km === null || linha.distancia_km === undefined) return null;
  const ultima = paradas.at(-1);
  const resposta: TrajetoResposta = {
    distanciaKm: Number(linha.distancia_km),
    paradasQtd: paradas.length,
    variosDestinos: !!linha.varios_destinos,
    cidades: [...new Set(paradas.filter((p) => p.cidade).map((p) => `${p.cidade} - ${p.uf}`))],
    destino: { cidade: ultima?.cidade ?? null, uf: ultima?.uf ?? null },
  };
  if (visao === "resumo") return resposta;
  if (ultima) Object.assign(resposta.destino, { latitude: ultima.latitude, longitude: ultima.longitude });
  resposta.paradas = visao === "completa" ? paradas : paradas.map((p) => ({ ...p, recebedorNome: null, recebedorTelefone: null, observacao: null }));
  return resposta;
}
