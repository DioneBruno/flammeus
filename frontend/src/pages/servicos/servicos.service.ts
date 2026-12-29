import { useQuasar } from "quasar";
import type { AparenciaHttp, AparenciaInput } from "src/@modules/servicos/aparencia.http";
import type { AvaliacaoHttp } from "src/@modules/servicos/avaliacao.http";
import type {
  CategoriaHttp,
  CategoriaNo,
  MudancaItem,
  NivelCatalogo,
  ResultadoCatalogo,
} from "src/@modules/servicos/categoria.http";
import type { CidadeAtendidaInput, CidadeHttp } from "src/@modules/servicos/cidade.http";
import type { ClienteHttp, ListarClientesFiltro } from "src/@modules/servicos/cliente.http";
import type { OcorrenciaHttp, OcorrenciaStatus } from "src/@modules/servicos/ocorrencia.http";
import type { PainelHttp } from "src/@modules/servicos/painel.http";
import type { DestinoAtendimento, ListarPedidosFiltro, PedidoHttp, PedidoStatus } from "src/@modules/servicos/pedido.http";
import type { PlanoHttp, PlanoInput } from "src/@modules/servicos/plano.http";
import type { PlanoClienteHttp, PlanoClienteInput } from "src/@modules/servicos/planoCliente.http";
import type {
  CadastroPrestadorInput,
  ListarPrestadoresFiltro,
  PrestadorHttp,
  PrestadorStatus,
} from "src/@modules/servicos/prestador.http";
import { MessageConfirmationService } from "src/shared/message.service";
import { inject } from "vue";

type Opcao<T extends string> = { value: T; label: string; color?: string };

export const PRESTADOR_STATUS: Opcao<PrestadorStatus>[] = [
  { value: "pendente", label: "Pendente", color: "orange-8" },
  { value: "aprovado", label: "Aprovado", color: "positive" },
  { value: "recusado", label: "Recusado", color: "negative" },
  { value: "suspenso", label: "Suspenso", color: "grey-7" },
];

export const PEDIDO_STATUS: Opcao<PedidoStatus>[] = [
  { value: "aberto", label: "Aberto", color: "primary" },
  { value: "contratado", label: "Contratado", color: "blue-6" },
  { value: "finalizado", label: "Finalizado", color: "teal" },
  { value: "avaliado", label: "Avaliado", color: "positive" },
  { value: "cancelado", label: "Cancelado", color: "grey-7" },
  { value: "nao_realizado", label: "Não realizado", color: "negative" },
  { value: "expirado", label: "Expirado", color: "grey-6" },
];

export const OCORRENCIA_STATUS: Opcao<OcorrenciaStatus>[] = [
  { value: "aberta", label: "Aberta", color: "orange-8" },
  { value: "resolvida", label: "Resolvida", color: "positive" },
];

function plural(n: number, singular: string, plural: string) {
  return `${n} ${n === 1 ? singular : plural}`;
}

export function mensagemCatalogo(r: ResultadoCatalogo) {
  if (!r.categorias && !r.grupos && !r.servicos) return "Nada novo: o catálogo base já estava cadastrado";
  let msg = `Importados: ${plural(r.categorias, "categoria", "categorias")}, ${plural(r.grupos, "grupo", "grupos")}, ${plural(r.servicos, "serviço", "serviços")}`;
  if (r.existentes) msg += ` (${r.existentes} já ${r.existentes === 1 ? "existia" : "existiam"})`;
  if (r.ligados) msg += `; ${plural(r.ligados, "inclusão", "inclusões")} em perfis de prestadores`;
  return msg;
}

export function labelDe<T extends string>(opcoes: Opcao<T>[], value: T | null | undefined) {
  return opcoes.find((o) => o.value === value)?.label ?? value ?? "-";
}

export function corDe<T extends string>(opcoes: Opcao<T>[], value: T | null | undefined) {
  return opcoes.find((o) => o.value === value)?.color ?? "grey-6";
}

export function formatarDataHora(iso: string | null | undefined) {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatarDocumento(valor: string | null | undefined) {
  if (!valor) return "";
  const d = valor.replace(/\D/g, "");
  if (d.length === 11) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  if (d.length === 14)
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  return valor;
}

export function formatarTelefone(valor: string | null | undefined) {
  if (!valor) return "—";
  const d = valor.replace(/\D/g, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return valor;
}

export type OpcaoCategoria = { value: string; label: string };
export type OpcaoServico = { value: string; label: string; caminho: string; categoria: string };

/** Opções dos filtros a partir da árvore do painel (inclui inativos: pedidos antigos podem estar neles). */
export function opcoesDaArvore(arvore: CategoriaNo[]) {
  const inativo = (ativo: boolean, texto: string) => (ativo ? texto : `${texto} (inativo)`);
  const categorias: OpcaoCategoria[] = arvore.map((c) => ({
    value: c.uuid,
    label: c.ativa ? c.nome : `${c.nome} (inativa)`,
  }));
  const servicos: OpcaoServico[] = arvore.flatMap((c) =>
    c.grupos.flatMap((g) =>
      g.servicos.map((s) => ({
        value: s.uuid,
        label: inativo(s.ativo, s.nome),
        caminho: `${c.nome} › ${g.nome}`,
        categoria: c.uuid,
      })),
    ),
  );
  return { categorias, servicos };
}

/** Busca sem acento e sem diferenciar maiúsculas. */
export function normalizarBusca(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Sucesso do painel traz `success: true`; o envio de imagem devolve só o `uuid`. */
function respostaOk(corpo: unknown) {
  if (typeof corpo !== "object" || corpo === null) return false;
  const { success, uuid } = corpo as { success?: unknown; uuid?: unknown };
  return success === true || (success === undefined && typeof uuid === "string");
}

export class ServicosService {
  private $painelHttp = inject("servicoPainelHttp") as PainelHttp;
  private $categoriaHttp = inject("servicoCategoriaHttp") as CategoriaHttp;
  private $planoHttp = inject("servicoPlanoHttp") as PlanoHttp;
  private $planoClienteHttp = inject("servicoPlanoClienteHttp") as PlanoClienteHttp;
  private $clienteHttp = inject("servicoClienteHttp") as ClienteHttp;
  private $cidadeHttp = inject("servicoCidadeHttp") as CidadeHttp;
  private $prestadorHttp = inject("servicoPrestadorHttp") as PrestadorHttp;
  private $pedidoHttp = inject("servicoPedidoHttp") as PedidoHttp;
  private $ocorrenciaHttp = inject("servicoOcorrenciaHttp") as OcorrenciaHttp;
  private $avaliacaoHttp = inject("servicoAvaliacaoHttp") as AvaliacaoHttp;
  private $aparenciaHttp = inject("servicoAparenciaHttp") as AparenciaHttp;
  private $q = useQuasar();
  private $confirmacao = new MessageConfirmationService();

  // Erro da API com `message` é notificado e lançado pelo interceptor do axios: aqui só devolvemos null/false.

  /**
   * `fn` devolve o corpo inteiro da resposta (não só o `data`), para dar para conferir se deu certo:
   * erro sem `message` (502 do proxy, por exemplo) volta resolvido (validateStatus) e sem aviso do interceptor.
   * `silencioso` não cobre a tela com o carregando (edição direta na lista).
   */
  private async executar<T>(fn: () => Promise<T>, sucesso?: string, silencioso = false): Promise<T | null> {
    try {
      if (!silencioso) this.$q.loading.show();
      const r = await fn();
      if (!respostaOk(r)) {
        this.$q.notify({ type: "negative", message: "Não foi possível concluir. Tente novamente." });
        return null;
      }
      if (sucesso) this.$q.notify({ type: "positive", message: sucesso });
      return r;
    } catch {
      return null;
    } finally {
      if (!silencioso) this.$q.loading.hide();
    }
  }

  /** Como `executar`, devolvendo só o `data` da resposta. */
  private async executarDados<T>(fn: () => Promise<{ data: T }>, sucesso?: string): Promise<T | null> {
    return (await this.executar(fn, sucesso))?.data ?? null;
  }

  private async listar<T>(fn: () => Promise<{ data: T[]; meta?: { total: number } }>) {
    try {
      const r = await fn();
      return { itens: r.data, total: r.meta?.total ?? r.data.length };
    } catch {
      return null;
    }
  }

  // Painel
  async buscarPainel() {
    return this.executarDados(() => this.$painelHttp.buscar());
  }

  // Categorias
  async listarCategorias() {
    return this.executarDados(() => this.$categoriaHttp.listar());
  }

  /** Salva só os campos de `mudanca`, sem aviso de sucesso nem carregando: a tela já mostra o valor novo. */
  async alterarItemCatalogo(nivel: NivelCatalogo, uuid: string, mudanca: MudancaItem) {
    const r = await this.executar(
      () => {
        if (nivel === "grupo") return this.$categoriaHttp.alterarGrupo(uuid, mudanca);
        if (nivel === "servico") return this.$categoriaHttp.alterarServico(uuid, mudanca);
        const { ativo, ...resto } = mudanca;
        return this.$categoriaHttp.alterar(uuid, { ...resto, ...(ativo === undefined ? {} : { ativa: ativo }) });
      },
      undefined,
      true,
    );
    return r !== null;
  }

  /** Inclui no fim da lista do pai (`paiUuid` é ignorado na categoria); devolve o uuid criado. */
  async incluirItemCatalogo(nivel: NivelCatalogo, paiUuid: string, nome: string, ordem: number): Promise<string | null> {
    if (nivel === "categoria") {
      return (await this.executar(() => this.$categoriaHttp.incluir({ nome, ordem }), undefined, true))?.data?.uuid ?? null;
    }
    if (nivel === "grupo") {
      const r = await this.executar(() => this.$categoriaHttp.incluirGrupo(paiUuid, { nome, ordem }), undefined, true);
      return r?.data?.uuid ?? null;
    }
    const r = await this.executar(() => this.$categoriaHttp.incluirServico(paiUuid, { nome, ordem }), undefined, true);
    // Quem já oferecia o grupo inteiro passa a oferecer o serviço novo.
    const ligados = r?.data?.ligados ?? 0;
    if (ligados > 0) {
      this.$q.notify({
        type: "positive",
        message: `Serviço criado e incluído para ${ligados} ${ligados === 1 ? "prestador" : "prestadores"}`,
      });
    }
    return r?.data?.uuid ?? null;
  }

  /** Envia a imagem do item; devolve o uuid para salvar nele. */
  async enviarImagemCatalogo(nivel: NivelCatalogo, arquivo: File): Promise<string | null> {
    const r = await this.executar(() =>
      nivel === "categoria"
        ? this.$categoriaHttp.enviarImagem(arquivo)
        : this.$categoriaHttp.enviarImagemItem(nivel, arquivo),
    );
    return r?.uuid ?? null;
  }

  async excluirCategoria(uuid: string) {
    if (!(await this.$confirmacao.execute("Excluir esta categoria? Esta ação não pode ser desfeita.")))
      return false;
    return (await this.executar(() => this.$categoriaHttp.deletar(uuid), "Categoria excluída")) !== null;
  }

  // Grupos (dentro da categoria)
  async excluirGrupo(uuid: string) {
    if (!(await this.$confirmacao.execute("Excluir este grupo? Esta ação não pode ser desfeita."))) return false;
    return (await this.executar(() => this.$categoriaHttp.excluirGrupo(uuid), "Grupo excluído")) !== null;
  }

  // Serviços (dentro do grupo)
  async excluirServico(uuid: string) {
    if (!(await this.$confirmacao.execute("Excluir este serviço? Esta ação não pode ser desfeita."))) return false;
    return (await this.executar(() => this.$categoriaHttp.excluirServico(uuid), "Serviço excluído")) !== null;
  }

  async cadastrarCatalogoBase() {
    const confirmou = await this.$confirmacao.execute(
      "Cadastrar os serviços base? Entram as categorias, grupos e serviços do catálogo que ainda não existem. O que já existe com o mesmo nome fica como está, e nada é apagado.",
    );
    if (!confirmou) return false;
    const r = await this.executar(() => this.$categoriaHttp.cadastrarCatalogoBase());
    if (!r?.data) return false;
    this.$q.notify({ type: "positive", message: mensagemCatalogo(r.data), timeout: 6000 });
    return true;
  }

  // Planos
  async listarPlanos() {
    return this.executarDados(() => this.$planoHttp.listar());
  }

  async salvarPlano(uuid: string | null, input: PlanoInput) {
    const r = await this.executar(
      () => (uuid ? this.$planoHttp.alterar(uuid, input) : this.$planoHttp.incluir(input)),
      "Plano salvo",
    );
    return r !== null;
  }

  async excluirPlano(uuid: string) {
    if (!(await this.$confirmacao.execute("Excluir este plano? Esta ação não pode ser desfeita.")))
      return false;
    return (await this.executar(() => this.$planoHttp.deletar(uuid), "Plano excluído")) !== null;
  }

  // Planos de cliente e clientes
  async listarPlanosCliente() {
    return this.executarDados(() => this.$planoClienteHttp.listar());
  }

  async salvarPlanoCliente(uuid: string | null, input: PlanoClienteInput) {
    const r = await this.executar(
      () => (uuid ? this.$planoClienteHttp.alterar(uuid, input) : this.$planoClienteHttp.incluir(input)),
      "Plano salvo",
    );
    return r !== null;
  }

  async excluirPlanoCliente(uuid: string) {
    if (!(await this.$confirmacao.execute("Excluir este plano? Esta ação não pode ser desfeita.")))
      return false;
    return (await this.executar(() => this.$planoClienteHttp.deletar(uuid), "Plano excluído")) !== null;
  }

  listarClientes(filtro: ListarClientesFiltro) {
    return this.listar(() => this.$clienteHttp.listar(filtro));
  }

  async alterarPlanoCliente(uuid: string, planoUuid: string | null) {
    return (await this.executar(() => this.$clienteHttp.alterarPlano(uuid, planoUuid), "Plano alterado")) !== null;
  }

  // Cidades atendidas e perímetros
  async listarCidades() {
    return this.executarDados(() => this.$cidadeHttp.listar());
  }

  async salvarCidade(uuid: string | null, input: CidadeAtendidaInput) {
    const r = await this.executar(
      () => (uuid ? this.$cidadeHttp.alterar(uuid, input) : this.$cidadeHttp.incluir(input)),
      "Cidade salva",
    );
    return r !== null;
  }

  async excluirCidade(uuid: string) {
    if (!(await this.$confirmacao.execute("Excluir esta cidade e seus perímetros? Pedidos com local marcado nela deixam de ser aceitos.")))
      return false;
    return (await this.executar(() => this.$cidadeHttp.deletar(uuid), "Cidade excluída")) !== null;
  }

  async buscarMunicipios(busca: string) {
    try {
      return (await this.$cidadeHttp.buscarMunicipios(busca)).data;
    } catch {
      return [];
    }
  }

  // Prestadores
  listarPrestadores(filtro: ListarPrestadoresFiltro) {
    return this.listar(() => this.$prestadorHttp.listar(filtro));
  }

  async buscarPrestador(uuid: string) {
    return this.executarDados(() => this.$prestadorHttp.buscar(uuid));
  }

  async aprovarPrestador(uuid: string, planoUuid: string) {
    return (await this.executar(() => this.$prestadorHttp.aprovar(uuid, planoUuid), "Prestador aprovado")) !== null;
  }

  async recusarPrestador(uuid: string, motivo: string) {
    return (await this.executar(() => this.$prestadorHttp.recusar(uuid, motivo), "Prestador recusado")) !== null;
  }

  async suspenderPrestador(uuid: string, motivo: string) {
    return (await this.executar(() => this.$prestadorHttp.suspender(uuid, motivo), "Prestador suspenso")) !== null;
  }

  async reativarPrestador(uuid: string) {
    if (!(await this.$confirmacao.execute("Reativar este prestador?"))) return false;
    return (await this.executar(() => this.$prestadorHttp.reativar(uuid), "Prestador reativado")) !== null;
  }

  async alterarPlanoPrestador(uuid: string, planoUuid: string) {
    return (await this.executar(() => this.$prestadorHttp.alterarPlano(uuid, planoUuid), "Plano alterado")) !== null;
  }

  alterarCadastroPrestador(uuid: string, input: CadastroPrestadorInput) {
    return this.salvarEdicaoPrestador(() => this.$prestadorHttp.alterarCadastro(uuid, input), "Cadastro salvo");
  }

  alterarServicosPrestador(uuid: string, servicosUuids: string[]) {
    return this.salvarEdicaoPrestador(() => this.$prestadorHttp.alterarServicos(uuid, servicosUuids), "Serviços salvos");
  }

  alterarCidadesPrestador(uuid: string, cidadesIbge: number[]) {
    return this.salvarEdicaoPrestador(() => this.$prestadorHttp.alterarCidades(uuid, cidadesIbge), "Cidades salvas");
  }

  /** Só `success` confirma que salvou; sem ele o formulário fica aberto, com o que foi digitado. */
  private async salvarEdicaoPrestador(fn: () => Promise<{ success?: boolean }>, sucesso: string) {
    const r = await this.executar(fn);
    if (!r?.success) return false;
    this.$q.notify({ type: "positive", message: sucesso });
    return true;
  }

  /** URLs temporárias de leitura; arquivos que falham são omitidos. */
  async urlsDeArquivos(uuids: string[]) {
    const urls = await Promise.all(
      uuids.map(async (uuid) => {
        try {
          return { uuid, url: (await this.$prestadorHttp.urlArquivo(uuid)).url };
        } catch {
          return null;
        }
      }),
    );
    return urls.filter((u): u is { uuid: string; url: string } => u !== null);
  }

  // Pedidos
  listarPedidos(filtro: ListarPedidosFiltro) {
    return this.listar(() => this.$pedidoHttp.listar(filtro));
  }

  async buscarPedido(uuid: string) {
    return this.executarDados(() => this.$pedidoHttp.buscar(uuid));
  }

  // Conversas e vínculo no pedido. Sem o "carregando" de tela cheia: o chat se atualiza sozinho.

  private async semBloquear<T>(fn: () => Promise<{ data: T }>): Promise<T | null> {
    try {
      return (await fn()).data ?? null;
    } catch {
      return null;
    }
  }

  /** Mesmo pedido de `buscarPedido`, para atualizar a tela sem o "carregando". */
  atualizarPedido(uuid: string) {
    return this.semBloquear(() => this.$pedidoHttp.buscar(uuid));
  }

  prestadoresDisponiveis(pedidoUuid: string, busca: string) {
    return this.semBloquear(() => this.$pedidoHttp.prestadoresDisponiveis(pedidoUuid, busca));
  }

  async vincularPrestador(pedidoUuid: string, prestadorUuid: string) {
    return (await this.executar(() => this.$pedidoHttp.vincular(pedidoUuid, prestadorUuid), "Prestador vinculado")) !== null;
  }

  mensagensDaConversa(pedidoUuid: string, conversaUuid: string, antesDe?: string) {
    return this.semBloquear(() => this.$pedidoHttp.mensagensDaConversa(pedidoUuid, conversaUuid, antesDe));
  }

  atendimentos(pedidoUuid: string) {
    return this.semBloquear(() => this.$pedidoHttp.atendimentos(pedidoUuid));
  }

  iniciarAtendimento(pedidoUuid: string, para: DestinoAtendimento, texto: string) {
    return this.semBloquear(() => this.$pedidoHttp.iniciarAtendimento(pedidoUuid, para, texto));
  }

  mensagensDoAtendimento(pedidoUuid: string, atendimentoUuid: string, antesDe?: string) {
    return this.semBloquear(() => this.$pedidoHttp.mensagensDoAtendimento(pedidoUuid, atendimentoUuid, antesDe));
  }

  enviarNoAtendimento(pedidoUuid: string, atendimentoUuid: string, texto: string) {
    return this.semBloquear(() => this.$pedidoHttp.enviarNoAtendimento(pedidoUuid, atendimentoUuid, texto));
  }

  marcarAtendimentoLido(pedidoUuid: string, atendimentoUuid: string) {
    return this.semBloquear(() => this.$pedidoHttp.marcarAtendimentoLido(pedidoUuid, atendimentoUuid));
  }

  // Ocorrências
  listarOcorrencias(filtro: { status?: OcorrenciaStatus | undefined; pagina?: number; porPagina?: number }) {
    return this.listar(() => this.$ocorrenciaHttp.listar(filtro));
  }

  async buscarOcorrencia(uuid: string) {
    return this.executarDados(() => this.$ocorrenciaHttp.buscar(uuid));
  }

  async resolverOcorrencia(uuid: string, observacao: string) {
    return (await this.executar(() => this.$ocorrenciaHttp.resolver(uuid, observacao), "Ocorrência resolvida")) !== null;
  }

  // Avaliações
  listarAvaliacoes(filtro: { pagina?: number; porPagina?: number }) {
    return this.listar(() => this.$avaliacaoHttp.listar(filtro));
  }

  async alternarComentario(uuid: string, ocultar: boolean) {
    const r = await this.executar(
      () => (ocultar ? this.$avaliacaoHttp.ocultarComentario(uuid) : this.$avaliacaoHttp.exibirComentario(uuid)),
      ocultar ? "Comentário ocultado" : "Comentário exibido",
    );
    return r !== null;
  }

  // Aparência
  async buscarAparencia() {
    return this.executarDados(() => this.$aparenciaHttp.buscar());
  }

  async salvarAparencia(input: AparenciaInput) {
    return this.executarDados(() => this.$aparenciaHttp.salvar(input), "Aparência salva");
  }
}
