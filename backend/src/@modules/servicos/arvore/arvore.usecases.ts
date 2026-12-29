import { ApiError } from "src/@modules/shared/apiError";
import { StorageInterface } from "src/@modules/shared/connections/connectionStorage.interface";
import { MSG_CATEGORIA_NAO_ENCONTRADA } from "../categorias/categorias.repository";
import { ArquivosService } from "../arquivos/arquivos.service";
import { MSG_IMAGEM_FORMATO } from "../categorias/categoriaImagem.usecase";
import { comImagemUrl, MSG_IMAGEM_INVALIDA, URL_IMAGEM_EXPIRA_EM_SEGUNDOS } from "../categorias/categorias.usecases";
import { garantirUuid } from "../shared/garantirUuid";
import { caminhoImagemPublica } from "../categorias/imagemPublica.usecase";
import {
  ArvoreRepository,
  CategoriaNo,
  CategoriaPublicaNo,
  GrupoNo,
  GrupoNoComCaminho,
  ItemDados,
  MSG_GRUPO_NAO_ENCONTRADO,
  PARAMETROS_PADRAO,
  ParametrosServico,
  ServicoDados,
  TextosBusca,
  MSG_SERVICO_NAO_ENCONTRADO,
} from "./arvore.repository";

export type ItemInput = {
  companyUuid: string;
  nome?: unknown;
  icone?: unknown;
  ordem?: unknown;
  ativo?: unknown;
  imagemArquivoUuid?: unknown;
  mostrarNoInicio?: unknown;
};
type TipoItem = "grupo" | "servico";
export type IncluirGrupoInput = ItemInput & { categoriaUuid?: unknown };
export type ParametrosInput = { pedeTrajeto?: unknown; aceitaMidia?: unknown; variosDestinos?: unknown };
export type TextosInput = { descricao?: unknown; flags?: unknown };
export type IncluirServicoInput = ItemInput & ParametrosInput & TextosInput & { grupoUuid?: unknown };
export type AlterarItemInput = ItemInput & { uuid?: unknown };
export type AlterarServicoInput = AlterarItemInput & ParametrosInput & TextosInput;
export type DeletarItemInput = { companyUuid: string; uuid?: unknown };
export type ItemCriado = ItemDados & { uuid: string };

const MSG_NOME_GRUPO = "Nome do grupo deve ter entre 1 e 80 caracteres";
const MSG_NOME_SERVICO = "Nome do serviço deve ter entre 1 e 80 caracteres";
const NOME_MAXIMO = 80;
const DESCRICAO_MAXIMA = 500;
const FLAGS_MAXIMO = 30;
const FLAG_MAXIMA = 40;
const TERMO_MINIMO = 2;
const ORDEM_MINIMA = -32768;
const ORDEM_MAXIMA = 32767;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function exigirEmpresa(companyUuid: string) {
  if (!companyUuid) throw new ApiError("Empresa não identificada", 401);
}

function validarNome(valor: unknown, mensagem: string): string {
  const nome = typeof valor === "string" ? valor.trim() : "";
  if (nome.length < 1 || nome.length > NOME_MAXIMO) throw new ApiError(mensagem);
  return nome;
}

/** Nome de ícone do Material Icons (ex.: plumbing); vazio/nulo deixa sem ícone. */
function validarIcone(valor: unknown): string | null {
  if (valor === undefined || valor === null || valor === "") return null;
  if (typeof valor !== "string" || valor.trim().length > 60) throw new ApiError("Ícone deve ter no máximo 60 caracteres");
  return valor.trim() || null;
}

function validarOrdem(valor: unknown): number {
  if (!Number.isInteger(valor) || (valor as number) < ORDEM_MINIMA || (valor as number) > ORDEM_MAXIMA) throw new ApiError("Ordem inválida");
  return valor as number;
}

function validarAtivo(valor: unknown): boolean {
  if (typeof valor !== "boolean") throw new ApiError("Campo ativo deve ser verdadeiro ou falso");
  return valor;
}

function validarBooleano(valor: unknown, campo: string): boolean {
  if (typeof valor !== "boolean") throw new ApiError(`Campo ${campo} deve ser verdadeiro ou falso`);
  return valor;
}

/** Campo ausente mantém o valor `atual` (o padrão, ao incluir). Vários destinos depende do trajeto: sem ele, desliga junto. */
function parametros(input: ParametrosInput, atual: ParametrosServico): ParametrosServico {
  const pedeTrajeto = input.pedeTrajeto === undefined ? atual.pedeTrajeto : validarBooleano(input.pedeTrajeto, "pedeTrajeto");
  const variosDestinos = input.variosDestinos === undefined ? atual.variosDestinos && pedeTrajeto : validarBooleano(input.variosDestinos, "variosDestinos");
  if (variosDestinos && !pedeTrajeto) throw new ApiError("Ligue o trajeto para aceitar vários destinos", 400);
  return {
    pedeTrajeto,
    variosDestinos,
    aceitaMidia: input.aceitaMidia === undefined ? atual.aceitaMidia : validarBooleano(input.aceitaMidia, "aceitaMidia"),
  };
}

function validarDescricao(valor: unknown): string | null {
  if (valor === null || valor === "") return null;
  if (typeof valor !== "string" || valor.trim().length > DESCRICAO_MAXIMA) {
    throw new ApiError(`Descrição deve ter no máximo ${DESCRICAO_MAXIMA} caracteres`);
  }
  return valor.trim() || null;
}

/** Lista de palavras-chave: tira espaços, vazias e repetidas (sem diferenciar maiúsculas). */
function validarFlags(valor: unknown): string[] {
  if (!Array.isArray(valor) || valor.some((f) => typeof f !== "string")) throw new ApiError("Flags deve ser uma lista de textos");
  const porChave = new Map<string, string>();
  for (const bruta of valor as string[]) {
    const flag = bruta.trim();
    if (flag.length > FLAG_MAXIMA) throw new ApiError(`Cada flag deve ter no máximo ${FLAG_MAXIMA} caracteres`);
    if (flag && !porChave.has(flag.toLowerCase())) porChave.set(flag.toLowerCase(), flag);
  }
  if (porChave.size > FLAGS_MAXIMO) throw new ApiError(`O serviço pode ter no máximo ${FLAGS_MAXIMO} flags`);
  return [...porChave.values()];
}

/** Campo ausente mantém o valor `atual` (vazio, ao incluir). */
function textosBusca(input: TextosInput, atual: TextosBusca): TextosBusca {
  return {
    descricao: input.descricao === undefined ? atual.descricao : validarDescricao(input.descricao),
    flags: input.flags === undefined ? atual.flags : validarFlags(input.flags),
  };
}

/** Vazio/nulo remove a imagem; senão precisa ser arquivo do tipo (`grupo` ou `servico`) confirmado da empresa. */
async function validarImagem(repo: ArvoreRepository, companyUuid: string, tipo: TipoItem, valor: unknown): Promise<string | null> {
  if (valor === null || valor === "") return null;
  if (typeof valor !== "string" || !UUID.test(valor)) throw new ApiError(MSG_IMAGEM_INVALIDA, 400);
  const uuid = valor.toLowerCase();
  if (!(await repo.imagemValida(companyUuid, tipo, uuid))) throw new ApiError(MSG_IMAGEM_INVALIDA, 400);
  return uuid;
}

/** Ao incluir: grupo fica fora do início até ser marcado; serviço aparece no início do grupo até ser desmarcado. */
const MOSTRAR_NO_INICIO_PADRAO: Record<TipoItem, boolean> = { grupo: false, servico: true };

async function dadosNovos(repo: ArvoreRepository, input: ItemInput, tipo: TipoItem, mensagemNome: string): Promise<ItemDados> {
  return {
    nome: validarNome(input.nome, mensagemNome),
    icone: validarIcone(input.icone),
    ordem: input.ordem === undefined ? 0 : validarOrdem(input.ordem),
    ativo: input.ativo === undefined ? true : validarAtivo(input.ativo),
    imagemArquivoUuid: input.imagemArquivoUuid === undefined ? null : await validarImagem(repo, input.companyUuid, tipo, input.imagemArquivoUuid),
    mostrarNoInicio:
      input.mostrarNoInicio === undefined ? MOSTRAR_NO_INICIO_PADRAO[tipo] : validarBooleano(input.mostrarNoInicio, "mostrarNoInicio"),
  };
}

async function dadosAlterados(repo: ArvoreRepository, input: ItemInput, atual: ItemDados, tipo: TipoItem, mensagemNome: string): Promise<ItemDados> {
  return {
    nome: input.nome === undefined ? atual.nome : validarNome(input.nome, mensagemNome),
    icone: input.icone === undefined ? atual.icone : validarIcone(input.icone),
    ordem: input.ordem === undefined ? atual.ordem : validarOrdem(input.ordem),
    ativo: input.ativo === undefined ? atual.ativo : validarAtivo(input.ativo),
    imagemArquivoUuid:
      input.imagemArquivoUuid === undefined ? atual.imagemArquivoUuid : await validarImagem(repo, input.companyUuid, tipo, input.imagemArquivoUuid),
    mostrarNoInicio: input.mostrarNoInicio === undefined ? atual.mostrarNoInicio : validarBooleano(input.mostrarNoInicio, "mostrarNoInicio"),
  };
}

async function urlAssinada(storage: StorageInterface, path: string | null): Promise<string | null> {
  return path ? storage.generatePresignerUrl(path, URL_IMAGEM_EXPIRA_EM_SEGUNDOS) : null;
}

/** Painel: troca o caminho da imagem do grupo e de cada serviço pela URL assinada. */
async function gruposComImagemUrl(storage: StorageInterface, grupos: GrupoNoComCaminho[]): Promise<GrupoNo[]> {
  return Promise.all(
    grupos.map(async ({ imagemPath, servicos, ...grupo }) => ({
      ...grupo,
      imagemUrl: await urlAssinada(storage, imagemPath),
      servicos: await Promise.all(servicos.map(async ({ imagemPath: caminho, ...s }) => ({ ...s, imagemUrl: await urlAssinada(storage, caminho) }))),
    })),
  );
}

/** App: endereço fixo da imagem (em cache no navegador), só se o arquivo existe e está confirmado. */
function imagemPublica(item: { imagemPath: string | null; imagemArquivoUuid: string | null }): string | null {
  return item.imagemPath && item.imagemArquivoUuid ? caminhoImagemPublica(item.imagemArquivoUuid) : null;
}

/** Imagem de grupo ou serviço enviada pelo painel: passa pelo servidor, só JPG, PNG ou WebP (como a da categoria). */
export class ItemImagemUsecase {
  constructor(private readonly arquivos: ArquivosService) {}

  enviar(companyUuid: string, tipo: TipoItem, buffer: unknown): Promise<{ uuid: string }> {
    return this.arquivos.gravarDaEmpresa(companyUuid, tipo, buffer, ["image/jpeg", "image/png", "image/webp"], MSG_IMAGEM_FORMATO);
  }
}

/** Árvore completa do painel (inclui inativos e ramos vazios), com a URL assinada das imagens. */
export class ArvorePainelUsecase {
  constructor(
    readonly repo: ArvoreRepository,
    readonly storage: StorageInterface,
  ) {}
  async execute(companyUuid: string): Promise<CategoriaNo[]> {
    exigirEmpresa(companyUuid);
    const arvore = await this.repo.arvore(companyUuid, false);
    return Promise.all(
      arvore.map(async ({ grupos, ...categoria }) => ({
        ...(await comImagemUrl(this.storage, categoria)),
        grupos: await gruposComImagemUrl(this.storage, grupos),
      })),
    );
  }
}

/**
 * Árvore da vitrine: só o visível, com os campos que o app usa. A imagem sai com endereço fixo (`/servicos/imagens/…`),
 * não URL assinada: assim a resposta é estável (ETag/304) e o navegador guarda a imagem em cache.
 */
export class ArvorePublicaUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(companyUuid: string): Promise<CategoriaPublicaNo[]> {
    exigirEmpresa(companyUuid);
    const arvore = await this.repo.arvore(companyUuid, true);
    return arvore.map((categoria) => ({
      uuid: categoria.uuid,
      nome: categoria.nome,
      icone: categoria.icone,
      imagemUrl: imagemPublica(categoria),
      mostrarNoInicio: categoria.mostrarNoInicio,
      grupos: categoria.grupos.map((g) => ({
        uuid: g.uuid,
        nome: g.nome,
        icone: g.icone,
        imagemUrl: imagemPublica(g),
        mostrarNoInicio: g.mostrarNoInicio,
        servicos: g.servicos.map((s) => ({
          uuid: s.uuid,
          nome: s.nome,
          icone: s.icone,
          imagemUrl: imagemPublica(s),
          mostrarNoInicio: s.mostrarNoInicio,
          pedeTrajeto: s.pedeTrajeto,
          aceitaMidia: s.aceitaMidia,
          variosDestinos: s.variosDestinos,
        })),
      })),
    }));
  }
}

export type ResultadoBusca = {
  servicoUuid: string;
  servicoNome: string;
  /** "Categoria › Grupo" */
  caminho: string;
  /** Ícone do serviço, ou o do grupo, ou o da categoria. */
  icone: string;
};

function normalizarBusca(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Busca do app nos serviços visíveis, sem diferenciar acento e maiúscula. O campo casa quando tem todas as palavras do
 * termo. Vem primeiro quem casou pelo nome, depois pelas flags, pela descrição e pelo grupo/categoria; no empate, a
 * ordem da árvore. Filtra em memória: o catálogo tem poucas centenas de serviços e o banco não tem `unaccent`.
 */
export class BuscarServicosUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(companyUuid: string, termo: string): Promise<ResultadoBusca[]> {
    exigirEmpresa(companyUuid);
    const normalizado = normalizarBusca(termo);
    if (normalizado.length < TERMO_MINIMO) return [];
    const palavras = normalizado.split(/\s+/);
    const casa = (texto: string) => {
      const alvo = normalizarBusca(texto);
      return palavras.every((p) => alvo.includes(p));
    };
    const porCampo: ResultadoBusca[][] = [[], [], [], []];
    for (const c of await this.repo.arvore(companyUuid, true)) {
      for (const g of c.grupos) {
        const caminho = `${c.nome} › ${g.nome}`;
        for (const s of g.servicos) {
          const campo = [s.nome, s.flags.join(" "), s.descricao ?? "", caminho].findIndex(casa);
          if (campo < 0) continue;
          porCampo[campo].push({ servicoUuid: s.uuid, servicoNome: s.nome, caminho, icone: s.icone || g.icone || c.icone || "build" });
        }
      }
    }
    return porCampo.flat();
  }
}

export class IncluirGrupoUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(input: IncluirGrupoInput): Promise<ItemCriado> {
    exigirEmpresa(input.companyUuid);
    const categoriaUuid = garantirUuid(input.categoriaUuid, MSG_CATEGORIA_NAO_ENCONTRADA);
    const dados = await dadosNovos(this.repo, input, "grupo", MSG_NOME_GRUPO);
    const { uuid } = await this.repo.incluirGrupo(input.companyUuid, categoriaUuid, dados);
    return { uuid, ...dados };
  }
}

export class AlterarGrupoUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(input: AlterarItemInput): Promise<void> {
    exigirEmpresa(input.companyUuid);
    const uuid = garantirUuid(input.uuid, MSG_GRUPO_NAO_ENCONTRADO);
    const atual = await this.repo.buscarGrupo(input.companyUuid, uuid);
    if (!atual) throw new ApiError(MSG_GRUPO_NAO_ENCONTRADO, 404);
    await this.repo.alterarGrupo(input.companyUuid, uuid, await dadosAlterados(this.repo, input, atual, "grupo", MSG_NOME_GRUPO));
  }
}

export class DeletarGrupoUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(input: DeletarItemInput): Promise<void> {
    exigirEmpresa(input.companyUuid);
    await this.repo.deletarGrupo(input.companyUuid, garantirUuid(input.uuid, MSG_GRUPO_NAO_ENCONTRADO));
  }
}

/** `ligados`: quantos prestadores receberam o serviço novo por já terem o grupo inteiro marcado. */
export class IncluirServicoUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(input: IncluirServicoInput): Promise<ServicoDados & { uuid: string; ligados: number }> {
    exigirEmpresa(input.companyUuid);
    const grupoUuid = garantirUuid(input.grupoUuid, MSG_GRUPO_NAO_ENCONTRADO);
    const dados: ServicoDados = { ...(await dadosNovos(this.repo, input, "servico", MSG_NOME_SERVICO)), ...parametros(input, PARAMETROS_PADRAO), ...textosBusca(input, { descricao: null, flags: [] }) };
    const { uuid, ligados } = await this.repo.incluirServico(input.companyUuid, grupoUuid, dados);
    return { uuid, ...dados, ligados };
  }
}

export class AlterarServicoUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(input: AlterarServicoInput): Promise<void> {
    exigirEmpresa(input.companyUuid);
    const uuid = garantirUuid(input.uuid, MSG_SERVICO_NAO_ENCONTRADO);
    const atual = await this.repo.buscarServico(input.companyUuid, uuid);
    if (!atual) throw new ApiError(MSG_SERVICO_NAO_ENCONTRADO, 404);
    await this.repo.alterarServico(input.companyUuid, uuid, {
      ...(await dadosAlterados(this.repo, input, atual, "servico", MSG_NOME_SERVICO)),
      ...parametros(input, atual),
      ...textosBusca(input, atual),
    });
  }
}

export class DeletarServicoUsecase {
  constructor(readonly repo: ArvoreRepository) {}
  async execute(input: DeletarItemInput): Promise<void> {
    exigirEmpresa(input.companyUuid);
    await this.repo.deletarServico(input.companyUuid, garantirUuid(input.uuid, MSG_SERVICO_NAO_ENCONTRADO));
  }
}
