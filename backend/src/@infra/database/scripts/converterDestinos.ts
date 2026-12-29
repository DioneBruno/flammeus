import dataSource from "../datasource";
import { CONVERTER_DESTINOS_SQL } from "../migrations/servicos/1793000003100-servico-paradas-planos-cliente.migration";

/** Rodar depois de subir o código novo: converte os pedidos com trajeto que o código antigo criou depois da migration. */
async function main() {
  await dataSource.initialize();
  try {
    await dataSource.query(CONVERTER_DESTINOS_SQL);
    console.log("Destinos convertidos em paradas.");
  } finally {
    await dataSource.destroy();
  }
}

if (require.main === module) {
  main().catch((erro) => {
    console.error(erro);
    process.exit(1);
  });
}
