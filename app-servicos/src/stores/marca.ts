import { defineStore } from "pinia";
import { servicosHttp } from "src/@modules/http/servicos.http";
import type { Limites } from "src/@modules/http/servicos.http";

/** O boot espera a configuração para montar o app: sem resposta em 5 s segue sem ela. */
const ESPERA_LAYOUT_MS = 5000;

/** Configuração que vem do servidor. Nome, cor e ícone são fixos (`@modules/servicos/marca.ts`). */
export const useMarcaStore = defineStore("marca", {
  state: () => ({
    limites: null as Limites | null,
    googleClientId: null as string | null,
    googleMapsKey: null as string | null,
  }),

  actions: {
    async carregar() {
      try {
        const layout = await servicosHttp.layout(ESPERA_LAYOUT_MS);
        this.limites = layout.limites ?? null;
        this.googleClientId = layout.googleClientId || null;
        this.googleMapsKey = layout.googleMapsKey || null;
      } catch {
        // sem configuração o app abre assim mesmo: sem Google e com os limites pedidos depois
      }
    },

    /** Os limites de mídia só existem se o layout carregou; tenta de novo quando uma tela precisa deles. */
    async garantirLimites(): Promise<Limites | null> {
      if (this.limites) return this.limites;
      try {
        this.limites = (await servicosHttp.layout()).limites ?? null;
      } catch {
        this.limites = null;
      }
      return this.limites;
    },
  },
});
