<template>
  <section class="coluna" :class="{ 'coluna--unica': unica }" :aria-label="titulo">
    <header class="coluna__topo">
      <q-btn v-if="podeVoltar" flat dense round icon="arrow_back" aria-label="Voltar" @click="$emit('voltar')" />
      <div class="col">
        <div class="text-subtitle1 text-weight-bold">{{ titulo }}</div>
        <div v-if="pai" class="text-caption text-grey-7 ellipsis">em {{ pai }}</div>
      </div>
    </header>

    <div class="coluna__lista">
      <div v-if="!itens.length" class="q-pa-md text-grey-7">{{ vazio }}</div>
      <draggable
        :model-value="itens"
        handle=".alca"
        :animation="150"
        ghost-class="linha--fantasma"
        @update:model-value="$emit('ordenar', $event)"
      >
        <div
          v-for="(i, indice) in itens"
          :key="i.uuid"
          :data-uuid="i.uuid"
          class="linha"
          :class="{ 'linha--selecionada': i.uuid === selecionado, 'linha--clicavel': navegavel }"
          @click="selecionar(i)"
        >
          <button
            type="button"
            class="alca"
            :aria-label="`Reordenar ${i.nome}: use as setas para cima e para baixo`"
            @click.stop
            @keydown.up.prevent="mover(indice, -1)"
            @keydown.down.prevent="mover(indice, 1)"
          >
            <q-icon name="drag_indicator" size="20px" />
          </button>

          <q-btn flat dense class="figura" :aria-label="`Ícone e imagem de ${i.nome}`" @click.stop>
            <q-img v-if="i.imagemUrl" :src="i.imagemUrl" class="rounded-borders" width="32px" height="32px" fit="cover" />
            <q-icon v-else :name="i.icone || iconeHerdado" size="22px" :color="i.icone ? 'grey-8' : 'grey-5'" />
            <q-tooltip v-if="menu !== i.uuid">Trocar ícone ou imagem</q-tooltip>
            <q-menu
              :model-value="menu === i.uuid"
              @update:model-value="(v: boolean) => (menu = v ? i.uuid : null)"
              @before-show="icone = i.icone ?? ''"
            >
              <div class="q-pa-md menu-figura">
                <q-input
                  v-model="icone"
                  label="Ícone"
                  filled
                  dense
                  autofocus
                  maxlength="60"
                  hint="Nome em fonts.google.com/icons, ex.: plumbing. Vazio: usa o ícone padrão."
                  @keydown.enter.prevent="salvarIcone(i)"
                >
                  <template v-slot:prepend><q-icon :name="icone.trim() || iconeHerdado" /></template>
                  <template v-slot:append>
                    <q-btn flat dense round icon="check" color="primary" aria-label="Salvar ícone" @click="salvarIcone(i)" />
                  </template>
                </q-input>
                <q-file
                  :model-value="null"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  filled
                  dense
                  class="q-mt-md"
                  :label="i.imagemUrl ? 'Trocar imagem' : 'Escolher imagem'"
                  hint="JPG, PNG ou WebP. Com imagem, o app não mostra o ícone."
                  @update:model-value="(f: File | null) => f && $emit('imagem', i, f)"
                  @rejected="$emit('imagem-rejeitada')"
                >
                  <template v-slot:prepend><q-icon name="image" /></template>
                </q-file>
                <q-btn
                  v-if="i.imagemArquivoUuid"
                  v-close-popup
                  flat
                  dense
                  no-caps
                  color="negative"
                  icon="delete"
                  label="Remover imagem"
                  class="q-mt-sm"
                  @click="$emit('imagem', i, null)"
                />
              </div>
            </q-menu>
          </q-btn>

          <div class="linha__texto">
            <q-input
              v-if="editando === i.uuid"
              v-model="nome"
              dense
              autofocus
              maxlength="80"
              aria-label="Nome"
              @click.stop
              @focus="(e: Event) => (e.target as HTMLInputElement).select()"
              @keydown.enter.prevent="salvarNome(i)"
              @keydown.esc.stop="editando = null"
              @blur="salvarNome(i)"
            />
            <template v-else>
              <span class="nome" :class="{ 'text-grey-6': !ativo(i) }" @click="clicarNome($event, i)">{{ i.nome }}</span>
              <div v-if="legenda(i)" class="text-caption text-grey-7">{{ legenda(i) }}</div>
            </template>
          </div>

          <div class="linha__acoes" @click.stop>
            <q-btn flat dense round size="sm" icon="edit" color="grey-7" :aria-label="`Renomear ${i.nome}`" @click="editar(i)">
              <q-tooltip>Renomear</q-tooltip>
            </q-btn>
            <q-btn
              v-if="nivel === 'servico'"
              flat
              dense
              round
              size="sm"
              icon="manage_search"
              :color="temTextos(i) ? 'primary' : 'grey-5'"
              :aria-label="`Descrição e flags de ${i.nome}`"
            >
              <q-tooltip v-if="textosDe !== i.uuid">Descrição e flags para a busca do app</q-tooltip>
              <q-menu
                :model-value="textosDe === i.uuid"
                @update:model-value="(v: boolean) => (textosDe = v ? i.uuid : null)"
                @before-show="abrirTextos(i)"
              >
                <div class="q-pa-md menu-figura">
                  <q-input
                    v-model="descricao"
                    label="Descrição"
                    type="textarea"
                    filled
                    autogrow
                    autofocus
                    maxlength="500"
                    counter
                  />
                  <q-select
                    v-model="flags"
                    label="Flags"
                    class="q-mt-sm"
                    filled
                    multiple
                    use-chips
                    use-input
                    hide-dropdown-icon
                    input-debounce="0"
                    hint="Outras palavras que o cliente usaria. Separe por vírgula e tecle Enter."
                    @new-value="incluirFlag"
                    @input-value="(v: string) => (flagDigitada = v)"
                    @blur="incluirDigitada"
                  />
                  <div class="row justify-end q-mt-md">
                    <q-btn flat dense no-caps color="primary" icon="check" label="Salvar" @click="salvarTextos(i)" />
                  </div>
                </div>
              </q-menu>
            </q-btn>
            <q-btn
              v-for="o in opcoes"
              :key="o.campo"
              flat
              dense
              round
              size="sm"
              :icon="o.icone"
              :color="ligado(i, o.campo) ? 'primary' : 'grey-5'"
              :aria-label="`${o.nome}: ${i.nome}`"
              :aria-pressed="ligado(i, o.campo)"
              :disable="semTrajeto(i, o.campo)"
              @click="$emit('alterar', i, mudancaDaOpcao(i, o.campo))"
            >
              <q-tooltip>
                {{ o.nome }}: {{ ligado(i, o.campo) ? "sim" : "não" }}. {{ o.dica }}
                {{ semTrajeto(i, o.campo) ? "Ligue o trajeto primeiro." : "" }}
              </q-tooltip>
            </q-btn>
            <q-toggle
              :model-value="ativo(i)"
              dense
              size="sm"
              :aria-label="`Ativo: ${i.nome}`"
              @update:model-value="(v: boolean) => $emit('alterar', i, { ativo: v })"
            >
              <q-tooltip>{{ ativo(i) ? "Ativo" : "Inativo" }}</q-tooltip>
            </q-toggle>
            <q-btn
              v-if="podeExcluir"
              flat
              dense
              round
              size="sm"
              color="negative"
              icon="delete_outline"
              :aria-label="`Excluir ${i.nome}`"
              @click="$emit('excluir', i)"
            >
              <q-tooltip>Excluir</q-tooltip>
            </q-btn>
          </div>
        </div>
      </draggable>
    </div>

    <footer class="coluna__rodape">
      <q-input
        v-model="novo"
        dense
        filled
        maxlength="80"
        :label="rotuloNovo"
        @keydown.enter.prevent="incluir"
      >
        <template v-slot:append>
          <q-btn flat dense round icon="add" color="primary" :disable="!novo.trim()" :aria-label="rotuloNovo" @click="incluir" />
        </template>
      </q-input>
      <div class="legenda text-caption text-grey-7">
        <span v-for="o in opcoes" :key="o.campo"><q-icon :name="o.icone" /> {{ o.nome }}</span>
      </div>
    </footer>
  </section>
</template>

<script lang="ts">
import { computed, defineComponent, nextTick, ref } from "vue";
import type { PropType } from "vue";
import { VueDraggableNext as draggable } from "vue-draggable-next";
import type { MudancaItem, NivelCatalogo, NoCatalogo, ServicoNo } from "src/@modules/servicos/categoria.http";

type CampoOpcao = "mostrarNoInicio" | "pedeTrajeto" | "variosDestinos" | "aceitaMidia";
type Opcao = { campo: CampoOpcao; icone: string; nome: string; dica: string };

const DICA_INICIO: Record<NivelCatalogo, string> = {
  categoria: "Aparece na faixa de categorias do início do app.",
  grupo: "Vira uma lista no início do app, com os serviços marcados.",
  servico: "Aparece na lista do grupo, quando o grupo está no início do app.",
};
const OPCOES_SERVICO: Opcao[] = [
  { campo: "pedeTrajeto", icone: "route", nome: "Trajeto", dica: "O cliente marca partida e chegada, e o pedido mostra os km." },
  { campo: "variosDestinos", icone: "alt_route", nome: "Vários destinos", dica: "Clientes com plano informam vários destinos no mesmo pedido." },
  { campo: "aceitaMidia", icone: "perm_media", nome: "Mídia", dica: "O pedido aceita áudio, fotos e vídeos." },
];

/** Limites da API. */
const FLAGS_MAXIMO = 30;
const FLAG_MAXIMA = 40;

/** Uma coluna do catálogo (categorias, grupos ou serviços), com edição direta. Quem salva é a página. */
export default defineComponent({
  name: "ColunaCatalogo",
  components: { draggable },
  props: {
    nivel: { type: String as PropType<NivelCatalogo>, required: true },
    titulo: { type: String, required: true },
    /** Nome do item a que a lista pertence. */
    pai: { type: String, default: "" },
    itens: { type: Array as PropType<NoCatalogo[]>, required: true },
    selecionado: { type: String as PropType<string | null>, default: null },
    /** Ícone de quem não tem um próprio. */
    iconeHerdado: { type: String, required: true },
    vazio: { type: String, required: true },
    rotuloNovo: { type: String, required: true },
    podeExcluir: { type: Boolean, default: false },
    /** Só esta coluna à vista: tocar no nome sempre abre o item, e o lápis renomeia. */
    unica: { type: Boolean, default: false },
    podeVoltar: { type: Boolean, default: false },
  },
  emits: {
    voltar: null as unknown as () => void,
    selecionar: null as unknown as (item: NoCatalogo) => void,
    alterar: null as unknown as (item: NoCatalogo, mudanca: MudancaItem) => void,
    ordenar: null as unknown as (itens: NoCatalogo[]) => void,
    /** `falhou` devolve o nome ao campo. */
    incluir: null as unknown as (nome: string, falhou: () => void) => void,
    imagem: null as unknown as (item: NoCatalogo, arquivo: File | null) => void,
    "imagem-rejeitada": null as unknown as () => void,
    excluir: null as unknown as (item: NoCatalogo) => void,
  },
  setup(props, { emit }) {
    const editando = ref<string | null>(null);
    const nome = ref("");
    /** Item com o menu de ícone e imagem aberto. */
    const menu = ref<string | null>(null);
    const icone = ref("");
    const novo = ref("");
    /** Serviço com o menu de descrição e flags aberto. */
    const textosDe = ref<string | null>(null);
    const descricao = ref<string | null>("");
    const flags = ref<string[]>([]);
    /** Flag ainda no campo, sem Enter: também é salva. */
    const flagDigitada = ref("");

    const navegavel = computed(() => props.nivel !== "servico");
    const opcoes = computed<Opcao[]>(() => [
      { campo: "mostrarNoInicio", icone: "home", nome: "Início do app", dica: DICA_INICIO[props.nivel] },
      ...(props.nivel === "servico" ? OPCOES_SERVICO : []),
    ]);

    function ativo(i: NoCatalogo) {
      return "ativa" in i ? i.ativa : i.ativo;
    }

    function ligado(i: NoCatalogo, campo: CampoOpcao) {
      return (i as Partial<Record<CampoOpcao, boolean>>)[campo] === true;
    }

    function semTrajeto(i: NoCatalogo, campo: CampoOpcao) {
      return campo === "variosDestinos" && !ligado(i, "pedeTrajeto");
    }

    /** Sem trajeto não há destino: desligar um desliga o outro. */
    function mudancaDaOpcao(i: NoCatalogo, campo: CampoOpcao): MudancaItem {
      const novoValor = !ligado(i, campo);
      return campo === "pedeTrajeto" && !novoValor ? { pedeTrajeto: false, variosDestinos: false } : { [campo]: novoValor };
    }

    function plural(n: number, um: string, varios: string) {
      return `${n} ${n === 1 ? um : varios}`;
    }

    function legenda(i: NoCatalogo) {
      if ("grupos" in i) {
        const servicos = i.grupos.reduce((n, g) => n + g.servicos.length, 0);
        return `${plural(i.grupos.length, "grupo", "grupos")} · ${plural(servicos, "serviço", "serviços")}`;
      }
      return "servicos" in i ? plural(i.servicos.length, "serviço", "serviços") : "";
    }

    function selecionar(i: NoCatalogo) {
      if (navegavel.value) emit("selecionar", i);
    }

    function editar(i: NoCatalogo) {
      nome.value = i.nome;
      editando.value = i.uuid;
    }

    /** Em categoria e grupo o primeiro clique abre o item; no já aberto, o nome vira campo. */
    function clicarNome(e: Event, i: NoCatalogo) {
      if (navegavel.value && (props.unica || i.uuid !== props.selecionado)) return;
      e.stopPropagation();
      editar(i);
    }

    /** Enter e a perda de foco chegam aqui; só o primeiro salva. Nome vazio volta ao anterior. */
    function salvarNome(i: NoCatalogo) {
      if (editando.value !== i.uuid) return;
      editando.value = null;
      const valor = nome.value.trim();
      if (valor && valor !== i.nome) emit("alterar", i, { nome: valor });
    }

    function salvarIcone(i: NoCatalogo) {
      menu.value = null;
      const valor = icone.value.trim() || null;
      if (valor !== i.icone) emit("alterar", i, { icone: valor });
    }

    function temTextos(i: NoCatalogo) {
      const { descricao: d, flags: f } = i as ServicoNo;
      return !!d || !!f?.length;
    }

    function abrirTextos(i: NoCatalogo) {
      const s = i as ServicoNo;
      descricao.value = s.descricao ?? "";
      flags.value = [...(s.flags ?? [])];
      flagDigitada.value = "";
    }

    /** Acrescenta as flags separadas por vírgula, sem repetir (maiúsculas não contam), nos limites da API. */
    function comFlags(atuais: string[], texto: string) {
      const lista = [...atuais];
      for (const f of texto.split(",").map((t) => t.trim().slice(0, FLAG_MAXIMA).trim())) {
        if (f && !lista.some((x) => x.toLowerCase() === f.toLowerCase())) lista.push(f);
      }
      return lista.slice(0, FLAGS_MAXIMO);
    }

    function incluirFlag(texto: string, feito: (item?: string) => void) {
      flags.value = comFlags(flags.value, texto);
      feito();
    }

    /** Ao sair do campo (inclusive para clicar em Salvar), o Quasar apaga o texto digitado: antes disso ele vira flag. */
    function incluirDigitada() {
      if (flagDigitada.value.trim()) flags.value = comFlags(flags.value, flagDigitada.value);
    }

    function salvarTextos(i: NoCatalogo) {
      const s = i as ServicoNo;
      const novaDescricao = descricao.value?.trim() || null;
      const novasFlags = comFlags(flags.value, flagDigitada.value);
      textosDe.value = null;
      const mudanca: MudancaItem = {};
      if (novaDescricao !== (s.descricao ?? null)) mudanca.descricao = novaDescricao;
      if (novasFlags.join() !== (s.flags ?? []).join()) mudanca.flags = novasFlags;
      if (Object.keys(mudanca).length) emit("alterar", i, mudanca);
    }

    function incluir() {
      const valor = novo.value.trim();
      if (!valor) return;
      novo.value = "";
      // Se não salvar, devolve o nome ao campo (a não ser que já haja outro sendo digitado).
      emit("incluir", valor, () => {
        if (!novo.value) novo.value = valor;
      });
    }

    function mover(indice: number, passo: number) {
      const destino = indice + passo;
      if (destino < 0 || destino >= props.itens.length) return;
      const lista = [...props.itens];
      const [i] = lista.splice(indice, 1);
      if (!i) return;
      lista.splice(destino, 0, i);
      emit("ordenar", lista);
      // Mover o elemento na página tira o foco da alça.
      void nextTick(() => document.querySelector<HTMLElement>(`[data-uuid="${i.uuid}"] .alca`)?.focus());
    }

    return {
      editando,
      nome,
      menu,
      icone,
      novo,
      textosDe,
      descricao,
      flags,
      flagDigitada,
      temTextos,
      abrirTextos,
      incluirFlag,
      incluirDigitada,
      salvarTextos,
      navegavel,
      opcoes,
      semTrajeto,
      mudancaDaOpcao,
      ativo,
      ligado,
      legenda,
      selecionar,
      editar,
      clicarNome,
      salvarNome,
      salvarIcone,
      incluir,
      mover,
    };
  },
});
</script>

<style scoped lang="scss">
.coluna {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.coluna__topo {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 66px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--app-border);
}
.coluna__lista {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.coluna__rodape {
  padding: 8px 12px;
  border-top: 1px solid var(--app-border);
}
.legenda {
  display: flex;
  flex-wrap: wrap;
  gap: 0 12px;
  margin-top: 6px;
}
.linha {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 4px;
  padding: 6px 8px 6px 2px;
  border-left: 3px solid transparent;
  border-bottom: 1px solid var(--app-border);
  background: var(--app-surface);
}
.linha--clicavel {
  cursor: pointer;
}
.linha:hover {
  background: var(--app-bg);
}
.linha--selecionada {
  border-left-color: var(--q-primary);
  background: var(--app-bg);
}
.linha--fantasma {
  opacity: 0.4;
}
.linha__texto {
  flex: 1 1 110px;
  min-width: 0;
}
.nome {
  overflow-wrap: anywhere;
  cursor: text;
}
.linha--clicavel:not(.linha--selecionada) .nome,
.coluna--unica .linha--clicavel .nome {
  cursor: pointer;
}
.linha__acoes {
  display: flex;
  align-items: center;
  margin-left: auto;
}
.alca {
  padding: 4px 0;
  border: 0;
  background: none;
  color: var(--app-text-muted);
  cursor: grab;
  touch-action: none;
}
.figura {
  width: 40px;
  height: 40px;
}
.menu-figura {
  width: 300px;
  max-width: 90vw;
}
</style>
