<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">Aparência do app</p>
        <p class="text-caption text-grey-6 q-ma-none">Nome nas mensagens e integrações do app de serviços. Cores, logo e ícones são da identidade 7por7</p>
      </div>
    </div>

    <q-card flat bordered style="max-width: 560px">
      <q-form greedy @submit.prevent="salvar">
        <q-card-section class="q-gutter-md">
          <q-input
            v-model="form.nomeApp"
            label="Nome do app *"
            filled
            maxlength="60"
            hint="Aparece nos SMS e e-mails enviados aos clientes e prestadores."
            :rules="[(v) => !!v?.trim() || 'Informe o nome do app']"
            lazy-rules
            no-error-icon
          />
          <q-input
            v-model="form.googleClientId"
            label="Client ID do Google"
            filled
            maxlength="200"
            hint="Ativa o botão Entrar com Google no app. Deixe vazio para usar o padrão do sistema (ou desligar)."
            :rules="[(v) => !v?.trim() || /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(v.trim()) || 'Client ID do Google inválido']"
            lazy-rules
            no-error-icon
          />

          <q-input
            v-model="form.googleMapsKey"
            label="Chave do Google Maps"
            filled
            maxlength="100"
            hint="Mapa do Google para o cliente marcar o local do serviço e preencher o endereço (ative a Maps JavaScript API e a Geocoding API). Deixe vazio para usar o padrão do sistema (ou o OpenStreetMap)."
            :rules="[(v) => !v?.trim() || /^AIza[0-9A-Za-z_-]{35}$/.test(v.trim()) || 'Chave do Google Maps inválida']"
            lazy-rules
            no-error-icon
          />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn unelevated no-caps type="submit" color="primary" label="Salvar" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-page>
</template>

<script lang="ts">
import { defineComponent, onMounted, reactive, toRefs } from "vue";
import { ServicosService } from "./servicos.service";

export default defineComponent({
  name: "AparenciaServicos",
  setup() {
    const $service = new ServicosService();

    const data = reactive({
      // A cor não aparece na tela (o app usa a da 7por7), mas a API exige: volta como veio.
      form: { nomeApp: "", corPrimaria: "#1976D2", googleClientId: "", googleMapsKey: "" },
    });

    async function carregar() {
      const a = await $service.buscarAparencia();
      if (!a) return;
      data.form = { nomeApp: a.nomeApp, corPrimaria: a.corPrimaria, googleClientId: a.googleClientId ?? "", googleMapsKey: a.googleMapsKey ?? "" };
    }

    async function salvar() {
      const salvo = await $service.salvarAparencia({
        nomeApp: data.form.nomeApp.trim(),
        corPrimaria: data.form.corPrimaria,
        googleClientId: data.form.googleClientId.trim() || null,
        googleMapsKey: data.form.googleMapsKey.trim() || null,
      });
      if (salvo) {
        data.form = { nomeApp: salvo.nomeApp, corPrimaria: salvo.corPrimaria, googleClientId: salvo.googleClientId ?? "", googleMapsKey: salvo.googleMapsKey ?? "" };
      }
    }

    onMounted(() => void carregar());

    return { ...toRefs(data), salvar };
  },
});
</script>
