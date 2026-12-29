import { Ponto } from "../cidades/perimetro";

const RAIO_TERRA_KM = 6371.0088;
const rad = (graus: number) => (graus * Math.PI) / 180;

const umaCasa = (km: number) => Math.round(km * 10) / 10;

function haversineKm(a: Ponto, b: Ponto): number {
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * RAIO_TERRA_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Distância em linha reta (fórmula de haversine) em quilômetros, com uma casa decimal. */
export function distanciaKm(a: Ponto, b: Ponto): number {
  return umaCasa(haversineKm(a, b));
}

/** Soma dos trechos em linha reta, na ordem dos pontos; só o total é arredondado (uma casa). */
export function distanciaPercursoKm(pontos: Ponto[]): number {
  return umaCasa(pontos.slice(1).reduce((total, p, i) => total + haversineKm(pontos[i], p), 0));
}
