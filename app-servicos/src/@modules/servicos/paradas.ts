import type { EnderecoDigitado } from "./geocodificar";
import { soDigitos } from "./formatar";
import { formatarKm, type Coordenadas } from "./localizacao";

/** Um destino do pedido novo, na tela. */
export interface ParadaForm {
  /** Só para a tela: a ordem muda, a chave não. */
  chave: string;
  ponto: Coordenadas;
  /** null quando o ponto foi marcado direto no mapa. */
  endereco: EnderecoDigitado | null;
  recebedorNome: string;
  recebedorTelefone: string;
  observacao: string;
}

/** Um destino como vai no pedido; campo vazio não vai. */
export interface ParadaInput {
  latitude: number;
  longitude: number;
  cep?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidadeIbge?: number;
  recebedorNome?: string;
  recebedorTelefone?: string;
  observacao?: string;
}

let contador = 0;

export function novaParada(ponto: Coordenadas, endereco: EnderecoDigitado | null): ParadaForm {
  return { chave: `parada-${++contador}`, ponto, endereco, recebedorNome: "", recebedorTelefone: "", observacao: "" };
}

/** Mesma regra do backend: DDD e número, com ou sem o 55 na frente. */
export function telefoneInvalido(telefone: string): boolean {
  if (!telefone.trim()) return false;
  const d = soDigitos(telefone);
  const semDdi = d.length >= 12 && d.startsWith("55") ? d.slice(2) : d;
  return semDdi.length < 10 || semDdi.length > 11;
}

export function paraEnvio(p: ParadaForm): ParadaInput {
  const { cidade, ...e } = p.endereco ?? { cidade: null };
  const textos = { ...e, recebedorNome: p.recebedorNome, recebedorTelefone: p.recebedorTelefone, observacao: p.observacao };
  const preenchidos = Object.entries(textos)
    .map(([campo, valor]) => [campo, valor.trim()])
    .filter(([, valor]) => valor);
  return { ...p.ponto, ...(cidade ? { cidadeIbge: cidade.ibge } : {}), ...Object.fromEntries(preenchidos) };
}

export type StatusParada = "pendente" | "entregue" | "nao_entregue";

/** Um destino do pedido publicado, com a situação da entrega. */
export interface Parada {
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
  status: StatusParada;
  motivo: string | null;
  marcadaEm: string | null;
}

export function enderecoDaParada(p: Parada): string {
  const rua = [p.logradouro, p.numero].filter(Boolean).join(", ");
  return [rua, p.complemento, p.bairro, p.cidade && `${p.cidade} - ${p.uf}`].filter(Boolean).join(" · ") || "Ponto marcado no mapa";
}

/** Mais de um destino, para quem ainda não foi contratado: "4 entregas · 8,4 km · Cuiabá - MT". */
export function resumoDeVarias(t: { paradasQtd: number; distanciaKm: number; cidades: string[] }): string {
  return `${t.paradasQtd} entregas · ${formatarKm(t.distanciaKm)} · ${t.cidades.join(", ") || "fora das cidades atendidas"}`;
}
