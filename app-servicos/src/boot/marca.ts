import { boot } from "quasar/wrappers";
import { useMarcaStore } from "src/stores/marca";

// Aguarda a configuração (login com Google, chave do mapa, limites) antes de montar o app.
export default boot(async ({ store }) => {
  await useMarcaStore(store).carregar();
});
