import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Uma parada para cada pedido com trajeto que ainda não tem nenhuma, a partir das colunas antigas `destino_*`. Pode ser
 * repetido sem duplicar: rode de novo depois do deploy (`servicos:converter-destinos`), para pegar os pedidos que o
 * código antigo criou entre a migration e a troca. O segundo comando acerta os que ele finalizou nesse intervalo, sem
 * mexer na parada (no código novo, pedido finalizado nunca tem parada pendente).
 */
export const CONVERTER_DESTINOS_SQL = `
  INSERT INTO servico_pedido_paradas (uuid, company_uuid, pedido_uuid, ordem, latitude, longitude, cidade, uf, status, marcada_em, created_at)
  SELECT gen_random_uuid(), p.company_uuid, p.uuid, 1, p.destino_latitude, p.destino_longitude, p.destino_cidade, p.destino_uf,
         CASE WHEN p.status IN ('finalizado', 'avaliado') THEN 'entregue' ELSE 'pendente' END,
         CASE WHEN p.status IN ('finalizado', 'avaliado') THEN p.finalizado_em END,
         p.created_at
    FROM servico_pedidos p
   WHERE p.distancia_km IS NOT NULL AND p.destino_latitude IS NOT NULL AND p.destino_longitude IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM servico_pedido_paradas pa WHERE pa.pedido_uuid = p.uuid);

  UPDATE servico_pedido_paradas pa
     SET status = 'entregue', marcada_em = p.finalizado_em, updated_at = now()
    FROM servico_pedidos p
   WHERE p.uuid = pa.pedido_uuid AND p.company_uuid = pa.company_uuid
     AND p.status IN ('finalizado', 'avaliado') AND pa.status = 'pendente' AND pa.deleted_at IS NULL`;

/**
 * Pedidos com vários destinos.
 * - `servico_pedido_paradas`: os destinos do pedido, na ordem do cliente, com a situação de cada entrega. Vale para todo
 *   pedido com trajeto; as colunas `servico_pedidos.destino_*` ficam sem uso e saem numa versão seguinte.
 * - `servico_planos_cliente` e `servico_pessoas.plano_cliente_uuid`: o plano que libera vários destinos ao cliente.
 * - `servico_servicos.varios_destinos`: o serviço aceita mais de um destino.
 * - `servico_pedidos.distancia_km` passa a ser o total do percurso, em linha reta.
 */
export class MigrationServicoParadasPlanosCliente1793000003100 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_planos_cliente (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_planos_cliente" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        nome varchar(60) NOT NULL,
        valor_mensal decimal(12,2) NOT NULL DEFAULT 0,
        max_destinos smallint NOT NULL,
        ativo boolean NOT NULL DEFAULT true,
        CONSTRAINT "CK_servico_planos_cliente_max_destinos" CHECK (max_destinos BETWEEN 2 AND 50)
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_planos_cliente_nome" ON servico_planos_cliente (company_uuid, lower(nome)) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(`ALTER TABLE servico_pessoas ADD COLUMN IF NOT EXISTS plano_cliente_uuid uuid NULL REFERENCES servico_planos_cliente(uuid)`);
    await queryRunner.query(`ALTER TABLE servico_servicos ADD COLUMN IF NOT EXISTS varios_destinos boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_pedido_paradas (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_pedido_paradas" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        pedido_uuid uuid NOT NULL REFERENCES servico_pedidos(uuid) ON DELETE CASCADE,
        ordem smallint NOT NULL,
        cep varchar(8) NULL,
        logradouro varchar(150) NULL,
        numero varchar(20) NULL,
        complemento varchar(80) NULL,
        bairro varchar(80) NULL,
        cidade varchar(80) NULL,
        uf varchar(2) NULL,
        latitude numeric(9,6) NOT NULL,
        longitude numeric(9,6) NOT NULL,
        recebedor_nome varchar(150) NULL,
        recebedor_telefone varchar(11) NULL,
        observacao varchar(300) NULL,
        status varchar(12) NOT NULL DEFAULT 'pendente',
        motivo varchar(200) NULL,
        marcada_em timestamp NULL,
        CONSTRAINT "CK_servico_pedido_paradas_ordem" CHECK (ordem >= 1),
        CONSTRAINT "CK_servico_pedido_paradas_local" CHECK (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180),
        CONSTRAINT "CK_servico_pedido_paradas_status" CHECK (status IN ('pendente', 'entregue', 'nao_entregue')),
        CONSTRAINT "CK_servico_pedido_paradas_motivo" CHECK ((status = 'nao_entregue') = (motivo IS NOT NULL))
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_pedido_paradas_ordem" ON servico_pedido_paradas (pedido_uuid, ordem) WHERE deleted_at IS NULL`,
    );
    // Pedido novo guarda a distância sem as colunas `destino_*`.
    await queryRunner.query(`ALTER TABLE servico_pedidos DROP CONSTRAINT IF EXISTS "CK_servico_pedidos_destino"`);
    await queryRunner.query(`ALTER TABLE servico_pedidos ADD CONSTRAINT "CK_servico_pedidos_distancia" CHECK (distancia_km IS NULL OR distancia_km >= 0)`);
    await queryRunner.query(CONVERTER_DESTINOS_SQL);
  }

  /** Não recria `CK_servico_pedidos_destino`: os pedidos criados depois desta migration não o respeitam. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_pedidos DROP CONSTRAINT IF EXISTS "CK_servico_pedidos_distancia"`);
    await queryRunner.query(`DROP TABLE IF EXISTS servico_pedido_paradas`);
    await queryRunner.query(`ALTER TABLE servico_servicos DROP COLUMN IF EXISTS varios_destinos`);
    await queryRunner.query(`ALTER TABLE servico_pessoas DROP COLUMN IF EXISTS plano_cliente_uuid`);
    await queryRunner.query(`DROP TABLE IF EXISTS servico_planos_cliente`);
  }
}
