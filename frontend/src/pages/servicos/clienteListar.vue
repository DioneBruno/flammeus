<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Clientes</p>
        <p class="text-caption text-grey-6 q-ma-none">Cadastros de clientes e o plano de cada um</p>
      </div>
    </div>

    <q-card flat bordered class="q-mb-md">
      <q-card-section class="filter-bar">
        <div class="col-12 col-sm-5">
          <q-input v-model="busca" dense outlined placeholder="Buscar por nome, telefone ou e-mail..." clearable debounce="400">
            <template v-slot:prepend><q-icon name="search" /></template>
          </q-input>
        </div>
        <div class="col-12 col-sm-3">
          <q-select v-model="planoFiltro" dense outlined clearable emit-value map-options label="Plano" :options="planosFiltro" />
        </div>
      </q-card-section>
    </q-card>

    <q-table
      v-model:pagination="paginacao"
      flat
      bordered
      :grid="modoCartoes"
      card-container-class="q-pt-xs table-cards"
      :rows="itens"
      :columns="colunas"
      row-key="uuid"
      :loading="carregando"
      :rows-per-page-options="[10, 20, 50]"
      no-data-label="Nenhum cliente encontrado"
      loading-label="Carregando..."
      rows-per-page-label="Por página"
      @request="aoPaginar"
    >
      <template v-slot:body-cell-acoes="props">
        <q-td :props="props" auto-width>
          <q-btn flat dense no-caps color="primary" label="Alterar plano" @click="abrirDialogo(props.row)" />
        </q-td>
      </template>

      <template v-slot:item="props">
        <div class="col-12 col-sm-6 q-pa-xs">
          <q-card flat bordered class="table-card">
            <q-card-section>
              <div class="table-card__title">{{ props.row.nome }}</div>
              <div class="text-caption text-muted q-mt-xs">{{ formatarTelefone(props.row.telefone) }}</div>
              <div v-if="props.row.email" class="text-caption text-muted">{{ props.row.email }}</div>
              <div class="text-caption text-muted q-mt-xs">Plano: {{ nomeDoPlano(props.row) }}</div>
              <q-btn flat dense no-caps color="primary" label="Alterar plano" class="q-mt-xs" @click="abrirDialogo(props.row)" />
            </q-card-section>
          </q-card>
        </div>
      </template>
    </q-table>

    <q-dialog v-model="dialogo" persistent>
      <q-card style="width: 420px; max-width: 95vw">
        <q-card-section>
          <p class="text-h6 q-ma-none">Alterar plano</p>
          <p class="text-caption text-grey-7 q-ma-none">{{ cliente?.nome }}</p>
        </q-card-section>
        <q-card-section>
          <q-select v-model="planoNovo" filled emit-value map-options label="Plano" :options="opcoesDePlano" />
          <p v-if="cliente?.plano && !cliente.plano.ativo" class="text-caption text-grey-7 q-mt-sm q-mb-none">
            O plano atual ({{ cliente.plano.nome }}) está inativo e não vale para novos pedidos.
          </p>
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat no-caps label="Cancelar" color="grey-7" @click="dialogo = false" />
          <q-btn unelevated no-caps label="Salvar" color="primary" :disable="planoNovo === (cliente?.plano?.uuid ?? null)" @click="salvar" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script lang="ts">
import { useQuasar } from "quasar";
import { computed, defineComponent, onMounted, reactive, toRefs, watch } from "vue";
import type { Cliente } from "src/@modules/servicos/cliente.http";
import type { PlanoCliente } from "src/@modules/servicos/planoCliente.http";
import { ServicosService, formatarTelefone } from "./servicos.service";

const nomeComSituacao = (p: { nome: string; ativo: boolean }) => (p.ativo ? p.nome : `${p.nome} (inativo)`);
const nomeDoPlano = (c: Cliente) => (c.plano ? nomeComSituacao(c.plano) : "Sem plano");

const COLUNAS = [
  { name: "nome", label: "Nome", field: "nome", align: "left" as const },
  { name: "telefone", label: "Telefone", field: "telefone", align: "left" as const, format: formatarTelefone },
  { name: "email", label: "E-mail", field: (r: Cliente) => r.email ?? "-", align: "left" as const },
  { name: "plano", label: "Plano", field: nomeDoPlano, align: "left" as const },
  { name: "acoes", label: "", field: "uuid", align: "right" as const },
];

export default defineComponent({
  name: "ClienteListar",
  setup() {
    const $q = useQuasar();
    const $service = new ServicosService();
    const modoCartoes = computed(() => $q.screen.lt.md);

    const data = reactive({
      carregando: false,
      itens: [] as Cliente[],
      planos: [] as PlanoCliente[],
      busca: "",
      planoFiltro: null as string | null,
      paginacao: { page: 1, rowsPerPage: 20, rowsNumber: 0 },
      dialogo: false,
      cliente: null as Cliente | null,
      planoNovo: null as string | null,
    });

    async function carregar() {
      data.carregando = true;
      const resultado = await $service.listarClientes({
        busca: data.busca?.trim() || undefined,
        planoUuid: data.planoFiltro ?? undefined,
        pagina: data.paginacao.page,
        porPagina: data.paginacao.rowsPerPage,
      });
      if (resultado) {
        data.itens = resultado.itens;
        data.paginacao.rowsNumber = resultado.total;
      }
      data.carregando = false;
    }

    function aoPaginar(props: { pagination: { page: number; rowsPerPage: number } }) {
      data.paginacao.page = props.pagination.page;
      data.paginacao.rowsPerPage = props.pagination.rowsPerPage;
      void carregar();
    }

    function abrirDialogo(cliente: Cliente) {
      data.cliente = cliente;
      data.planoNovo = cliente.plano?.uuid ?? null;
      data.dialogo = true;
    }

    async function salvar() {
      if (!data.cliente) return;
      if (await $service.alterarPlanoCliente(data.cliente.uuid, data.planoNovo)) {
        data.dialogo = false;
        await carregar();
      }
    }

    watch(
      () => [data.busca, data.planoFiltro],
      () => {
        data.paginacao.page = 1;
        void carregar();
      },
    );
    onMounted(async () => {
      void carregar();
      data.planos = (await $service.listarPlanosCliente()) ?? [];
    });

    return {
      ...toRefs(data),
      colunas: COLUNAS,
      modoCartoes,
      planosFiltro: computed(() => data.planos.map((p) => ({ label: nomeComSituacao(p), value: p.uuid }))),
      // Plano inativo não pode ser atribuído: só aparece quando é o atual, para não ser retirado sem querer.
      opcoesDePlano: computed(() => [
        { label: "Sem plano", value: null },
        ...(data.cliente?.plano && !data.cliente.plano.ativo ? [{ label: nomeComSituacao(data.cliente.plano), value: data.cliente.plano.uuid }] : []),
        ...data.planos.filter((p) => p.ativo).map((p) => ({ label: `${p.nome} (até ${p.maxDestinos} destinos)`, value: p.uuid })),
      ]),
      nomeDoPlano,
      formatarTelefone,
      aoPaginar,
      abrirDialogo,
      salvar,
    };
  },
});
</script>
