import { ApiError } from "src/@modules/shared/apiError";

export const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
/** Texto sem espaços nas pontas, ou null se vazio; acima de `max`, 400 com a mensagem. */
export const opcional = (v: unknown, max: number, mensagem: string): string | null => {
  const t = texto(v);
  if (t.length > max) throw new ApiError(mensagem, 400);
  return t || null;
};

export const MSG_COORDENADAS = "Localização inválida";

const vazio = (v: unknown) => v === undefined || v === null || v === "";

/** Latitude e longitude opcionais: as duas ou nenhuma, números nos limites, guardadas com 6 casas (~10 cm). */
export function coordenadasValidas(lat: unknown, lng: unknown): { latitude: number | null; longitude: number | null } {
  if (vazio(lat) && vazio(lng)) return { latitude: null, longitude: null };
  const latitude = typeof lat === "string" ? Number(lat.trim().replace(",", ".")) : lat;
  const longitude = typeof lng === "string" ? Number(lng.trim().replace(",", ".")) : lng;
  if (typeof latitude !== "number" || typeof longitude !== "number" || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new ApiError(MSG_COORDENADAS, 400);
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) throw new ApiError(MSG_COORDENADAS, 400);
  const seis = (n: number) => Math.round(n * 1e6) / 1e6;
  return { latitude: seis(latitude), longitude: seis(longitude) };
}
