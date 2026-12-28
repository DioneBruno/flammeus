import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  // O .env não vai para o git: sem ele os botões sairiam com link quebrado, então o build para aqui.
  if (!loadEnv(mode, process.cwd()).VITE_URL_APP) {
    throw new Error("Falta VITE_URL_APP. Copie .env.example para .env.");
  }
  return { server: { port: 9200 } };
});
