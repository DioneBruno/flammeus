<template>
  <q-dialog :model-value="modelValue" persistent @update:model-value="(v: boolean) => $emit('update:modelValue', v)" @before-show="preencher">
    <q-card style="width: 520px; max-width: 95vw">
      <q-form greedy @submit.prevent="salvar">
        <q-card-section class="q-pb-none">
          <p class="text-h6 q-ma-none">Editar cadastro</p>
        </q-card-section>
        <q-card-section class="column q-gutter-y-sm scroll" style="max-height: 65vh">
          <q-option-group v-model="form.tipo" inline :options="TIPOS" />
          <q-input
            :key="form.tipo"
            v-model="form.documento"
            filled
            inputmode="numeric"
            :label="ehPf ? 'CPF *' : 'CNPJ *'"
            :mask="ehPf ? '###.###.###-##' : '##.###.###/####-##'"
            unmasked-value
            :rules="[(v) => soDigitos(v).length === (ehPf ? 11 : 14) || (ehPf ? 'Informe o CPF completo' : 'Informe o CNPJ completo')]"
            lazy-rules
            no-error-icon
          />
          <q-input
            v-model="form.nome"
            filled
            maxlength="150"
            :label="ehPf ? 'Nome *' : 'Razão social *'"
            :rules="[(v) => !!v?.trim() || 'Informe o nome']"
            lazy-rules
            no-error-icon
          />
          <q-input v-model="form.nomeFantasia" filled maxlength="150" label="Nome fantasia" class="q-mb-md" />
          <q-input v-model="form.descricao" filled type="textarea" autogrow maxlength="2000" counter label="Descrição" hint="Os clientes veem este texto" />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn v-close-popup flat no-caps label="Cancelar" color="grey-7" />
          <q-btn unelevated no-caps type="submit" label="Salvar" color="primary" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script lang="ts">
import { computed, defineComponent, reactive, type PropType } from "vue";
import type { PrestadorDetalhe } from "src/@modules/servicos/prestador.http";
import { ServicosService } from "src/pages/servicos/servicos.service";

const TIPOS = [
  { value: "PF", label: "Pessoa física" },
  { value: "PJ", label: "Empresa" },
];

const soDigitos = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");

export default defineComponent({
  name: "EditarCadastroPrestadorDialog",
  props: {
    modelValue: { type: Boolean, required: true },
    prestador: { type: Object as PropType<PrestadorDetalhe>, required: true },
  },
  emits: {
    "update:modelValue": (_v: boolean) => true,
    salvo: () => true,
  },
  setup(props, { emit }) {
    const $service = new ServicosService();
    const form = reactive({ tipo: "PF" as "PF" | "PJ", documento: "", nome: "", nomeFantasia: "", descricao: "" });
    const ehPf = computed(() => form.tipo === "PF");

    function preencher() {
      const { pessoa, descricao } = props.prestador;
      form.tipo = pessoa.tipo;
      form.documento = soDigitos(pessoa.documento);
      form.nome = pessoa.nome;
      form.nomeFantasia = pessoa.nomeFantasia ?? "";
      form.descricao = descricao ?? "";
    }

    async function salvar() {
      const ok = await $service.alterarCadastroPrestador(props.prestador.uuid, {
        tipo: form.tipo,
        documento: soDigitos(form.documento),
        nome: form.nome.trim(),
        nomeFantasia: form.nomeFantasia.trim(),
        descricao: form.descricao.trim(),
      });
      if (!ok) return;
      emit("update:modelValue", false);
      emit("salvo");
    }

    return { TIPOS, form, ehPf, soDigitos, preencher, salvar };
  },
});
</script>
