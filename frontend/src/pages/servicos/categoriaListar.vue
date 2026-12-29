<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md q-gutter-y-sm">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Categorias</p>
        <p class="text-caption text-grey-7 q-ma-none" role="status">
          {{ pendentes ? "Salvando..." : "Categorias, grupos e serviços do app. As mudanças são salvas na hora." }}
        </p>
      </div>
      <div class="col-auto">
        <q-btn
          v-if="ehAdmin"
          outline
          color="primary"
          icon="playlist_add"
          label="Cadastrar Serviços Base"
          @click="cadastrarCatalogoBase"
        >
          <q-tooltip>Cadastra as categorias, grupos e serviços do catálogo base que ainda não existem</q-tooltip>
        </q-btn>
      </div>
    </div>

    <q-input
      v-model="busca"
      outlined
      dense
      clearable
      bg-color="white"
      class="q-mb-md"
      placeholder="Buscar categoria, grupo ou serviço"
      aria-label="Buscar categoria, grupo ou serviço"
      @keydown.enter.prevent="resultados[0] && irPara(resultados[0])"
      @keydown.esc="busca = ''"
    >
      <template v-slot:prepend><q-icon name="search" /></template>
    </q-input>

    <q-card v-if="termo" flat bordered>
      <q-list separator>
        <q-item v-if="!resultados.length">
          <q-item-section class="text-grey-7">Nada encontrado para "{{ busca }}"</q-item-section>
        </q-item>
        <q-item v-for="r in resultados" :key="r.uuid" clickable @click="irPara(r)">
          <q-item-section>
            <q-item-label>{{ r.nome }}</q-item-label>
            <q-item-label caption>{{ r.caminho }}</q-item-label>
          </q-item-section>
        </q-item>
      </q-list>
    </q-card>

    <q-card v-show="!termo" flat bordered class="painel" :class="{ 'painel--estreito': estreito }">
      <q-resize-observer @resize="({ width }) => width && (largura = width)" />
      <q-inner-loading :showing="carregando" label="Carregando..." class="painel__carregando" />
      <ColunaCatalogo
        v-if="!estreito || passo === 'categoria'"
        nivel="categoria"
        titulo="Categorias"
        :itens="itens"
        :selecionado="categoria?.uuid ?? null"
        icone-herdado="category"
        :vazio="carregando ? '' : 'Nenhuma categoria cadastrada.'"
        rotulo-novo="Nova categoria"
        :pode-excluir="ehAdmin"
        :unica="estreito"
        @selecionar="(i) => abrirCategoria(i.uuid)"
        @alterar="(i, m) => alterar('categoria', i, m)"
        @ordenar="(l) => ordenar('categoria', l)"
        @incluir="(nome, falhou) => incluir('categoria', nome, falhou)"
        @imagem="(i, f) => trocarImagem('categoria', i, f)"
        @imagem-rejeitada="imagemRejeitada"
        @excluir="(i) => excluir('categoria', i)"
      />
      <ColunaCatalogo
        v-if="categoria && (!estreito || passo === 'grupo')"
        :key="`g-${categoria.uuid}`"
        nivel="grupo"
        titulo="Grupos"
        :pai="categoria.nome"
        :itens="categoria.grupos"
        :selecionado="grupo?.uuid ?? null"
        :icone-herdado="categoria.icone || 'folder'"
        vazio="Nenhum grupo. Sem grupos e serviços ativos, a categoria não aparece no app."
        rotulo-novo="Novo grupo"
        :pode-excluir="ehAdmin"
        :unica="estreito"
        :pode-voltar="estreito"
        @voltar="passo = 'categoria'"
        @selecionar="(i) => abrirGrupo(i.uuid)"
        @alterar="(i, m) => alterar('grupo', i, m)"
        @ordenar="(l) => ordenar('grupo', l)"
        @incluir="(nome, falhou) => incluir('grupo', nome, falhou)"
        @imagem="(i, f) => trocarImagem('grupo', i, f)"
        @imagem-rejeitada="imagemRejeitada"
        @excluir="(i) => excluir('grupo', i)"
      />
      <ColunaCatalogo
        v-if="categoria && grupo && (!estreito || passo === 'servico')"
        :key="`s-${grupo.uuid}`"
        nivel="servico"
        titulo="Serviços"
        :pai="grupo.nome"
        :itens="grupo.servicos"
        :selecionado="destaque"
        :icone-herdado="grupo.icone || categoria.icone || 'build'"
        vazio="Nenhum serviço neste grupo."
        rotulo-novo="Novo serviço"
        :pode-excluir="ehAdmin"
        :unica="estreito"
        :pode-voltar="estreito"
        @voltar="passo = 'grupo'"
        @alterar="(i, m) => alterar('servico', i, m)"
        @ordenar="(l) => ordenar('servico', l)"
        @incluir="(nome, falhou) => incluir('servico', nome, falhou)"
        @imagem="(i, f) => trocarImagem('servico', i, f)"
        @imagem-rejeitada="imagemRejeitada"
        @excluir="(i) => excluir('servico', i)"
      />
    </q-card>
  </q-page>
</template>

<script lang="ts">
import { computed, defineComponent, nextTick, onBeforeUnmount, onMounted, ref, toRaw } from "vue";
import { useQuasar } from "quasar";
import TokenDecode from "src/@modules/auth/tokenDecode";
import type {
  CategoriaNo,
  GrupoNo,
  MudancaItem,
  NivelCatalogo,
  NoCatalogo,
  ServicoNo,
} from "src/@modules/servicos/categoria.http";
import ColunaCatalogo from "src/components/servicos/ColunaCatalogo.vue";
import { normalizarBusca, ServicosService } from "./servicos.service";

type Resultado = { uuid: string; nome: string; caminho: string; categoria: string; grupo?: string; servico?: string };

/** Abaixo disto as três colunas não cabem: mostra uma por vez. */
const LARGURA_TRES_COLUNAS = 900;
const MAXIMO_RESULTADOS = 50;

export default defineComponent({
  name: "CategoriaListar",
  components: { ColunaCatalogo },
  setup() {
    const $service = new ServicosService();
    const $q = useQuasar();
    // O DELETE do backend é só para admin.
    const ehAdmin = TokenDecode.execute()?.user?.position === "admin";

    const carregando = ref(false);
    const itens = ref<CategoriaNo[]>([]);
    const categoriaUuid = ref<string | null>(null);
    const grupoUuid = ref<string | null>(null);
    /** Serviço achado pela busca. */
    const destaque = ref<string | null>(null);
    const largura = ref($q.screen.width);
    const estreito = computed(() => largura.value < LARGURA_TRES_COLUNAS);
    /** Coluna à vista quando só cabe uma. */
    const passo = ref<NivelCatalogo>("categoria");

    // Sem escolha (ou com a escolha excluída), vale o primeiro da lista.
    const categoria = computed(() => itens.value.find((c) => c.uuid === categoriaUuid.value) ?? itens.value[0] ?? null);
    const grupo = computed(() => {
      const grupos = categoria.value?.grupos ?? [];
      return grupos.find((g) => g.uuid === grupoUuid.value) ?? grupos[0] ?? null;
    });

    async function carregar() {
      carregando.value = true;
      const arvore = await $service.listarCategorias();
      if (arvore) itens.value = arvore;
      carregando.value = false;
    }

    function abrirCategoria(uuid: string) {
      categoriaUuid.value = uuid;
      grupoUuid.value = null;
      destaque.value = null;
      passo.value = "grupo";
    }

    function abrirGrupo(uuid: string) {
      grupoUuid.value = uuid;
      destaque.value = null;
      passo.value = "servico";
    }

    // Gravações uma por vez, na ordem em que foram feitas: dois cliques seguidos no mesmo campo não se cruzam.
    const pendentes = ref(0);
    let fila: Promise<unknown> = Promise.resolve();
    function enfileirar<T>(fn: () => Promise<T>): Promise<T> {
      pendentes.value++;
      const vez = fila.then(fn).finally(() => pendentes.value--);
      fila = vez.catch(() => undefined);
      return vez;
    }

    function aplicar(item: NoCatalogo, mudanca: MudancaItem) {
      const { ativo, ...resto } = mudanca;
      Object.assign(item, resto);
      if (ativo === undefined) return;
      if ("ativa" in item) item.ativa = ativo;
      else item.ativo = ativo;
    }

    function valorAtual(item: NoCatalogo, campo: string): unknown {
      const chave = campo === "ativo" && "ativa" in item ? "ativa" : campo;
      // Sem o proxy do Vue, para comparar listas (flags) por referência.
      return toRaw((item as unknown as Record<string, unknown>)[chave]);
    }

    /** Mostra a mudança na hora e salva; se falhar, volta o que ninguém mudou de novo nesse meio-tempo. */
    async function alterar(nivel: NivelCatalogo, item: NoCatalogo, mudanca: MudancaItem) {
      const campos = Object.keys(mudanca);
      const anterior = Object.fromEntries(campos.map((c) => [c, valorAtual(item, c)]));
      aplicar(item, mudanca);
      if (await enfileirar(() => $service.alterarItemCatalogo(nivel, item.uuid, mudanca))) return true;
      const novos = mudanca as Record<string, unknown>;
      const voltar = campos.filter((c) => valorAtual(item, c) === novos[c]);
      aplicar(item, Object.fromEntries(voltar.map((c) => [c, anterior[c]])));
      return false;
    }

    function trocarLista(nivel: NivelCatalogo, lista: NoCatalogo[]) {
      if (nivel === "categoria") itens.value = lista as CategoriaNo[];
      else if (nivel === "grupo" && categoria.value) categoria.value.grupos = lista as GrupoNo[];
      else if (nivel === "servico" && grupo.value) grupo.value.servicos = lista as ServicoNo[];
    }

    // Muda quando uma ordenação falha: as que estavam na fila partiram de uma lista que não vale mais.
    let geracao = 0;
    async function ordenar(nivel: NivelCatalogo, lista: NoCatalogo[]) {
      // Fixa a escolha antes de mexer: sem ela, "o primeiro da lista" passaria a ser outro.
      categoriaUuid.value = categoria.value?.uuid ?? null;
      grupoUuid.value = grupo.value?.uuid ?? null;
      trocarLista(nivel, lista);
      const minha = geracao;
      await enfileirar(async () => {
        if (minha !== geracao) return;
        for (const [ordem, item] of lista.entries()) {
          if (item.ordem === ordem) continue;
          if (!(await $service.alterarItemCatalogo(nivel, item.uuid, { ordem }))) {
            geracao++;
            await carregar();
            return;
          }
          item.ordem = ordem;
        }
      });
    }

    async function incluir(nivel: NivelCatalogo, nome: string, falhou: () => void) {
      // O pai é o de agora: a pessoa pode trocar de categoria enquanto salva.
      const paiCategoria = categoria.value;
      const paiGrupo = grupo.value;
      const irmaos = (): NoCatalogo[] =>
        nivel === "categoria" ? itens.value : nivel === "grupo" ? (paiCategoria?.grupos ?? []) : (paiGrupo?.servicos ?? []);
      const paiUuid = (nivel === "grupo" ? paiCategoria?.uuid : paiGrupo?.uuid) ?? "";
      await enfileirar(async () => {
        const ordem = irmaos().reduce((maior, i) => Math.max(maior, i.ordem), -1) + 1;
        const uuid = await $service.incluirItemCatalogo(nivel, paiUuid, nome, ordem);
        if (!uuid) return falhou();
        const base = { uuid, nome, ordem, icone: null, imagemArquivoUuid: null, imagemUrl: null };
        // Os mesmos padrões do backend: grupo novo fica fora do início; categoria e serviço entram.
        if (nivel === "categoria") itens.value.push({ ...base, ativa: true, mostrarNoInicio: true, grupos: [] });
        else if (nivel === "grupo") paiCategoria?.grupos.push({ ...base, ativo: true, mostrarNoInicio: false, servicos: [] });
        else
          paiGrupo?.servicos.push({
            ...base,
            ativo: true,
            mostrarNoInicio: true,
            pedeTrajeto: false,
            variosDestinos: false,
            aceitaMidia: true,
            descricao: null,
            flags: [],
          });
        await nextTick();
        document.querySelector(`[data-uuid="${uuid}"]`)?.scrollIntoView({ block: "nearest" });
      });
    }

    // Prévias locais das imagens trocadas nesta visita (a URL assinada só vem ao recarregar).
    const previas: string[] = [];
    async function trocarImagem(nivel: NivelCatalogo, item: NoCatalogo, arquivo: File | null) {
      const uuid = arquivo ? await $service.enviarImagemCatalogo(nivel, arquivo) : null;
      if (arquivo && !uuid) return;
      if (!(await alterar(nivel, item, { imagemArquivoUuid: uuid }))) return;
      if (arquivo) previas.push(URL.createObjectURL(arquivo));
      item.imagemUrl = arquivo ? (previas.at(-1) ?? null) : null;
    }

    function imagemRejeitada() {
      $q.notify({ type: "negative", message: "Envie a imagem em JPG, PNG ou WebP" });
    }

    async function excluir(nivel: NivelCatalogo, item: NoCatalogo) {
      const excluiu =
        nivel === "categoria"
          ? await $service.excluirCategoria(item.uuid)
          : nivel === "grupo"
            ? await $service.excluirGrupo(item.uuid)
            : await $service.excluirServico(item.uuid);
      if (excluiu) await carregar();
    }

    async function cadastrarCatalogoBase() {
      if (await $service.cadastrarCatalogoBase()) await carregar();
    }

    const busca = ref<string | null>("");
    const termo = computed(() => normalizarBusca(busca.value ?? ""));
    const resultados = computed<Resultado[]>(() => {
      if (!termo.value) return [];
      const todos: Resultado[] = itens.value.flatMap((c) => [
        { uuid: c.uuid, nome: c.nome, caminho: "Categoria", categoria: c.uuid },
        ...c.grupos.flatMap((g) => [
          { uuid: g.uuid, nome: g.nome, caminho: `Grupo em ${c.nome}`, categoria: c.uuid, grupo: g.uuid },
          ...g.servicos.map((s) => ({
            uuid: s.uuid,
            nome: s.nome,
            caminho: `Serviço em ${c.nome} › ${g.nome}`,
            categoria: c.uuid,
            grupo: g.uuid,
            servico: s.uuid,
          })),
        ]),
      ]);
      return todos.filter((r) => normalizarBusca(r.nome).includes(termo.value)).slice(0, MAXIMO_RESULTADOS);
    });

    async function irPara(r: Resultado) {
      categoriaUuid.value = r.categoria;
      grupoUuid.value = r.grupo ?? null;
      destaque.value = r.servico ?? null;
      // No celular, abre a lista em que o item está.
      passo.value = r.servico ? "servico" : r.grupo ? "grupo" : "categoria";
      busca.value = "";
      await nextTick();
      for (const uuid of [r.categoria, r.grupo, r.servico]) {
        if (uuid) document.querySelector(`[data-uuid="${uuid}"]`)?.scrollIntoView({ block: "nearest" });
      }
    }

    onMounted(() => void carregar());
    onBeforeUnmount(() => previas.forEach((p) => URL.revokeObjectURL(p)));

    return {
      ehAdmin,
      carregando,
      itens,
      categoria,
      grupo,
      destaque,
      largura,
      estreito,
      passo,
      pendentes,
      busca,
      termo,
      resultados,
      abrirCategoria,
      abrirGrupo,
      irPara,
      alterar,
      ordenar,
      incluir,
      trocarImagem,
      imagemRejeitada,
      excluir,
      cadastrarCatalogoBase,
    };
  },
});
</script>

<style scoped lang="scss">
.painel {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.3fr);
  grid-template-rows: minmax(0, 1fr);
  height: calc(100vh - 230px);
  min-height: 420px;
  overflow: hidden;
}
.painel > .coluna + .coluna {
  border-left: 1px solid var(--app-border);
}
.painel--estreito {
  grid-template-columns: minmax(0, 1fr);
  height: auto;
  min-height: 0;
}
.painel__carregando {
  z-index: 1;
}
</style>
