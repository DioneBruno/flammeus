<template>
  <div>
    <div class="row items-center q-mb-md">
      <p class="col text-caption text-grey-6 q-ma-none">Cliente com plano pode informar vários destinos no mesmo pedido de entrega.</p>
      <div class="col-auto">
        <q-btn unelevated color="primary" icon="add" label="Novo plano" @click="abrirDialogo(null)" />
      </div>
    </div>

    <q-table
      flat
      bordered
      :rows="itens"
      :columns="colunas"
      row-key="uuid"
      :loading="carregando"
      :rows-per-page-options="[0]"
      hide-pagination
      no-data-label="Nenhum plano cadastrado"
      loading-label="Carregando..."
    >
      <template v-slot:body-cell-ativo="props">
        <q-td :props="props">
          <q-badge :color="props.row.ativo ? 'positive' : 'grey-6'" :label="props.row.ativo ? 'Ativo' : 'Inativo'" />
        </q-td>
      </template>
      <template v-slot:body-cell-acoes="props">
        <q-td :props="props" auto-width>
          <q-btn flat dense round icon="edit" :aria-label="`Editar ${props.row.nome}`" @click="abrirDialogo(props.row)" />
          <q-btn
            v-if="ehAdmin"
            flat
            dense
            round
            color="negative"
            icon="delete"
            :aria-label="`Excluir ${props.row.nome}`"
            @click="excluir(props.row.uuid)"
          />
        </q-td>
      </template>
    </q-table>

    <q-dialog v-model="dialogo" persistent>
      <q-card style="width: 480px; max-width: 95vw">
        <q-form greedy @submit.prevent="salvar">
          <q-card-section>
            <p class="text-h6 q-ma-none">{{ editando ? "Editar plano" : "Novo plano" }}</p>
          </q-card-section>
          <q-card-section class="q-gutter-md">
            <q-input v-model="form.nome" label="Nome *" filled :rules="[(v) => !!v?.trim() || 'O nome é obrigatório']" lazy-rules no-error-icon />
            <q-input v-model.number="form.valorMensal" label="Valor mensal (R$)" type="number" step="0.01" min="0" filled />
            <q-input
              v-model.number="form.maxDestinos"
              label="Máximo de destinos por pedido *"
              type="number"
              min="2"
              max="50"
              filled
              :rules="[(v) => (Number.isInteger(v) && v >= 2 && v <= 50) || 'Informe um número de 2 a 50']"
              lazy-rules
              no-error-icon
            />
            <q-toggle v-model="form.ativo" label="Ativo" />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn flat no-caps label="Cancelar" color="grey-7" @click="dialogo = false" />
            <q-btn unelevated no-caps type="submit" label="Salvar" color="primary" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>
  </div>
</template>

<script lang="ts">
import { defineComponent, onMounted, reactive, toRefs } from "vue";
import TokenDecode from "src/@modules/auth/tokenDecode";
import type { PlanoCliente } from "src/@modules/servicos/planoCliente.http";
import { ServicosService } from "src/pages/servicos/servicos.service";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const COLUNAS = [
  { name: "nome", label: "Nome", field: "nome", align: "left" as const },
  { name: "valor", label: "Valor mensal", field: "valorMensal", align: "left" as const, format: (v: number) => brl.format(v) },
  { name: "maxDestinos", label: "Máximo de destinos", field: "maxDestinos", align: "left" as const },
  { name: "ativo", label: "Situação", field: "ativo", align: "left" as const },
  { name: "acoes", label: "", field: "uuid", align: "right" as const },
];

/** Aba "Clientes" da tela de planos. */
export default defineComponent({
  name: "PlanosCliente",
  setup() {
    const $service = new ServicosService();
    // O DELETE do backend é só para admin.
    const ehAdmin = TokenDecode.execute()?.user?.position === "admin";

    const data = reactive({
      carregando: false,
      itens: [] as PlanoCliente[],
      dialogo: false,
      editando: null as string | null,
      form: { nome: "", valorMensal: 0, maxDestinos: 5, ativo: true },
    });

    async function carregar() {
      data.carregando = true;
      data.itens = (await $service.listarPlanosCliente()) ?? [];
      data.carregando = false;
    }

    function abrirDialogo(plano: PlanoCliente | null) {
      data.editando = plano?.uuid ?? null;
      data.form = {
        nome: plano?.nome ?? "",
        valorMensal: plano?.valorMensal ?? 0,
        maxDestinos: plano?.maxDestinos ?? 5,
        ativo: plano?.ativo ?? true,
      };
      data.dialogo = true;
    }

    async function salvar() {
      const ok = await $service.salvarPlanoCliente(data.editando, {
        nome: data.form.nome.trim(),
        valorMensal: Number(data.form.valorMensal) || 0,
        maxDestinos: Number(data.form.maxDestinos),
        ativo: data.form.ativo,
      });
      if (ok) {
        data.dialogo = false;
        await carregar();
      }
    }

    async function excluir(uuid: string) {
      if (await $service.excluirPlanoCliente(uuid)) await carregar();
    }

    onMounted(() => void carregar());

    return { ...toRefs(data), colunas: COLUNAS, ehAdmin, abrirDialogo, salvar, excluir };
  },
});
</script>
