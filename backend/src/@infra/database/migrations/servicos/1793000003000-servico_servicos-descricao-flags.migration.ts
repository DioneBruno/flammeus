import { MigrationInterface, QueryRunner } from "typeorm";

/** Descrição e flags (palavras-chave) do serviço: entram na busca do app junto com o nome. */
export class MigrationServicoServicosDescricaoFlags1793000003000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_servicos ADD COLUMN IF NOT EXISTS descricao varchar(500) NULL`);
    await queryRunner.query(`ALTER TABLE servico_servicos ADD COLUMN IF NOT EXISTS flags text[] NOT NULL DEFAULT '{}'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_servicos DROP COLUMN IF EXISTS flags`);
    await queryRunner.query(`ALTER TABLE servico_servicos DROP COLUMN IF EXISTS descricao`);
  }
}
