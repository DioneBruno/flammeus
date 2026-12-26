import { MigrationInterface, QueryRunner } from "typeorm";

export class MigrationCreateServicoAtendimentos1793000002900 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_atendimentos (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_atendimentos" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        pedido_uuid uuid NOT NULL REFERENCES servico_pedidos(uuid),
        pessoa_uuid uuid NOT NULL REFERENCES servico_pessoas(uuid),
        papel varchar(10) NOT NULL,
        ultima_mensagem_em timestamptz NULL,
        email_enviado_em timestamptz NULL,
        CONSTRAINT "CK_servico_atendimentos_papel" CHECK (papel IN ('cliente','prestador'))
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_servico_atendimentos_par" ON servico_atendimentos (pedido_uuid, pessoa_uuid) WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_servico_atendimentos_pessoa" ON servico_atendimentos (pessoa_uuid) WHERE deleted_at IS NULL`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS servico_atendimento_mensagens (
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        deleted_at timestamp NULL,
        uuid uuid NOT NULL CONSTRAINT "PK_servico_atendimento_mensagens" PRIMARY KEY,
        company_uuid uuid NOT NULL REFERENCES auth_companies(uuid) ON DELETE CASCADE,
        atendimento_uuid uuid NOT NULL REFERENCES servico_atendimentos(uuid),
        autor_usuario_uuid uuid NULL REFERENCES auth_users(uuid),
        autor_pessoa_uuid uuid NULL REFERENCES servico_pessoas(uuid),
        texto text NOT NULL,
        lida_em timestamptz NULL,
        CONSTRAINT "CK_servico_atendimento_mensagens_autor" CHECK ((autor_usuario_uuid IS NULL) <> (autor_pessoa_uuid IS NULL))
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_servico_atendimento_mensagens" ON servico_atendimento_mensagens (atendimento_uuid, created_at) WHERE deleted_at IS NULL`,
    );
    // Quem da equipe vinculou o prestador; nulo quando o próprio cliente contratou.
    await queryRunner.query(`ALTER TABLE servico_pedidos ADD COLUMN IF NOT EXISTS vinculado_por_uuid uuid NULL REFERENCES auth_users(uuid)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE servico_pedidos DROP COLUMN IF EXISTS vinculado_por_uuid`);
    await queryRunner.query(`DROP TABLE IF EXISTS servico_atendimento_mensagens`);
    await queryRunner.query(`DROP TABLE IF EXISTS servico_atendimentos`);
  }
}
