import { MigrationInterface, QueryRunner } from "typeorm";

/** Locais que o cliente salvou para escolher ao fazer um pedido. O pedido guarda a própria cópia do endereço. */
export class MigrationCreateServicoLocaisSalvos1793000003200 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_locais_salvos (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        uuid uuid NOT NULL CONSTRAINT "PK_servico_locais_salvos" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        pessoa_uuid uuid NOT NULL REFERENCES servico_pessoas(uuid) ON DELETE CASCADE,
        nome varchar(40) NOT NULL,
        cep varchar(8) NULL,
        logradouro varchar(150) NULL,
        numero varchar(20) NULL,
        complemento varchar(80) NULL,
        bairro varchar(80) NULL,
        cidade_ibge integer NULL,
        latitude numeric(9,6) NOT NULL,
        longitude numeric(9,6) NOT NULL,
        CONSTRAINT "CK_servico_locais_salvos_local" CHECK (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_locais_salvos_nome" ON servico_locais_salvos (company_uuid, pessoa_uuid, lower(nome))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS servico_locais_salvos`);
  }
}
