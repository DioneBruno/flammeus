import { ConnectionHub } from "src/@modules/shared/connections/connectionHub";
import { JANELA_EMAIL_MINUTOS } from "../conversas/emailAgrupado";
import { ServicosNotificador } from "../eventos/servicosEventos";
import { urlApp } from "../shared/urlApp";
import { MensagemDoAtendimento } from "./atendimentos.repository";

type Enviador = { execute(input: any): Promise<unknown> };
type Layout = { layout(companyUuid: string): Promise<{ nomeApp: string }> };

const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Mensagem da equipe gravada: avisa a pessoa pelo socket e, se ela não está online, por e-mail (no máximo um a cada 15 min por
 * atendimento; a vaga é reivindicada no próprio registro antes do envio). Nunca lança.
 */
export class NotificarAtendimento {
  constructor(
    private readonly hub: ConnectionHub,
    private readonly notificador: ServicosNotificador,
    private readonly email: Enviador,
    private readonly config: Layout,
  ) {}

  /** Atualiza o painel de quem é da equipe; serve para os dois lados da conversa. */
  equipe(companyUuid: string, m: MensagemDoAtendimento): void {
    try {
      this.notificador.emitirParaEquipe(companyUuid, { pedidoUuid: m.pedidoUuid, atendimentoUuid: m.atendimentoUuid });
    } catch (e: any) {
      console.error("[servicos] falha ao avisar a equipe", e?.message ?? e);
    }
  }

  async execute(companyUuid: string, m: MensagemDoAtendimento): Promise<void> {
    this.equipe(companyUuid, m);
    try {
      this.notificador.emitirParaPessoa(companyUuid, m.pessoaUuid, "atendimento:mensagem", { atendimentoUuid: m.atendimentoUuid });
      if (this.notificador.estaOnline(companyUuid, m.pessoaUuid)) return;
    } catch (e: any) {
      console.error("[servicos] falha ao emitir atendimento:mensagem", e?.message ?? e);
    }
    try {
      // UPDATE ... RETURNING no driver do TypeORM devolve [linhas, quantidade].
      const [vagas] = await this.hub.database!.query(
        `UPDATE servico_atendimentos a SET email_enviado_em = now()
           FROM servico_pessoas pe
          WHERE a.uuid = $1 AND a.company_uuid = $2 AND pe.uuid = a.pessoa_uuid AND pe.email IS NOT NULL AND pe.deleted_at IS NULL
            AND (a.email_enviado_em IS NULL OR a.email_enviado_em < now() - $3 * interval '1 minute')
         RETURNING pe.email`,
        [m.atendimentoUuid, companyUuid, JANELA_EMAIL_MINUTOS],
      );
      if (!vagas.length) return;
      const [{ nomeApp }, url] = await Promise.all([this.config.layout(companyUuid), urlApp(this.hub, companyUuid)]);
      const link = url ? `<p><a href="${escapar(`${url}/atendimentos/${m.atendimentoUuid}`)}">Abrir a conversa</a></p>` : "";
      await this.email.execute({
        companyUuid,
        destinatario: vagas[0].email,
        titulo: `${nomeApp}: nova mensagem sobre ${m.tituloPedido}`,
        mensagem: `<p>A equipe ${escapar(nomeApp)} enviou uma mensagem sobre ${escapar(m.tituloPedido)}.</p>${link}`,
        nomeAmigavel: nomeApp,
      });
    } catch (e: any) {
      console.error("[servicos] falha ao enviar e-mail de atendimento", e?.message ?? e);
    }
  }
}
