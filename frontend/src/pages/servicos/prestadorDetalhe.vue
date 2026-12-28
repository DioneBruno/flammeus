<template>
  <q-page padding>
    <div class="row items-center page-header q-mb-md">
      <q-btn flat round dense icon="arrow_back" :to="{ name: 'servicos.prestadores' }" class="q-mr-sm" />
      <div class="col">
        <p class="text-h5 text-weight-bold q-ma-none text-primary">{{ prestador?.pessoa.nome ?? "Prestador" }}</p>
        <p class="text-caption text-grey-6 q-ma-none">{{ prestador?.pessoa.nomeFantasia ?? "" }}</p>
      </div>
      <div v-if="prestador" class="col-auto q-gutter-sm">
        <q-badge :color="corDe(PRESTADOR_STATUS, prestador.status)" :label="labelDe(PRESTADOR_STATUS, prestador.status)" />
      </div>
    </div>

    <div v-if="prestador" class="q-mb-md q-gutter-sm">
      <template v-if="prestador.status === 'pendente'">
        <q-btn unelevated no-caps color="positive" icon="check" label="Aprovar" @click="abrirAprovar" />
        <q-btn unelevated no-caps color="negative" icon="close" label="Recusar" @click="abrirMotivo('recusar')" />
      </template>
      <q-btn v-if="prestador.status === 'aprovado'" unelevated no-caps color="negative" icon="block" label="Suspender" @click="abrirMotivo('suspender')" />
      <q-btn v-if="prestador.status === 'suspenso'" unelevated no-caps color="positive" icon="restart_alt" label="Reativar" @click="reativar" />
      <q-btn v-if="prestador.status === 'aprovado' || prestador.status === 'suspenso'" outline no-caps color="primary" icon="workspace_premium" label="Trocar plano" @click="abrirTrocarPlano" />
    </div>

    <template v-if="prestador">
      <q-tabs v-model="aba" dense outside-arrows no-caps align="left" class="text-grey-7" active-color="primary">
        <q-tab name="cadastro" label="Cadastro" />
        <q-tab name="servicos" :label="prestador.servicos.length ? `Serviços (${prestador.servicos.length})` : 'Serviços'" />
        <q-tab name="cidades" label="Cidades atendidas" />
        <q-tab name="fotos" label="Foto e portfólio" />
        <q-tab name="avaliacoes" label="Avaliações" />
      </q-tabs>
      <q-separator class="q-mb-md" />

      <q-card v-show="aba === 'cadastro'" flat bordered>
        <q-card-section>
          <q-btn outline dense no-caps color="primary" icon="edit" label="Editar" class="float-right q-px-sm q-ml-sm" @click="editando = 'cadastro'" />
          <div class="text-caption text-grey-7">{{ prestador.pessoa.tipo === "PF" ? "CPF" : "CNPJ" }}</div>
          <div class="q-mb-sm">{{ formatarDocumento(prestador.pessoa.documento) }}</div>
          <div class="text-caption text-grey-7">Contato</div>
          <div class="q-mb-sm">{{ formatarTelefone(prestador.pessoa.telefone) }} {{ prestador.pessoa.email ?? "" }}</div>
          <div class="text-caption text-grey-7">Descrição</div>
          <div class="q-mb-sm" style="white-space: pre-wrap">{{ prestador.descricao ?? "-" }}</div>
          <div class="text-caption text-grey-7">Plano</div>
          <div class="q-mb-sm">{{ prestador.plano?.nome ?? "-" }}</div>
          <div v-if="prestador.motivoStatus">
            <div class="text-caption text-grey-7">Motivo</div>
            <div class="q-mb-sm">{{ prestador.motivoStatus }}</div>
          </div>
          <div class="text-caption text-grey-7">Nota</div>
          <div>{{ prestador.notaMedia === null ? "Sem avaliações" : `${prestador.notaMedia.toFixed(1)} (${prestador.avaliacoesQtd})` }}</div>
        </q-card-section>
      </q-card>
      <q-card v-show="aba === 'servicos'" flat bordered>
        <q-card-section>
          <q-btn outline dense no-caps color="primary" icon="edit" label="Editar" class="float-right q-px-sm q-ml-sm" @click="editando = 'servicos'" />
          <q-chip v-for="s in prestador.servicos" :key="s.uuid" dense :label="s.nome" />
          <div v-if="!prestador.servicos.length" class="text-grey-6">Nenhum</div>
        </q-card-section>
      </q-card>
      <q-card v-show="aba === 'cidades'" flat bordered>
        <q-card-section>
          <q-btn outline dense no-caps color="primary" icon="edit" label="Editar" class="float-right q-px-sm q-ml-sm" @click="editando = 'cidades'" />
          <q-chip v-for="c in prestador.cidades" :key="c.ibge" dense :label="`${c.nome}/${c.uf}`" />
          <div v-if="!prestador.cidades.length" class="text-grey-6">Nenhuma</div>
        </q-card-section>
      </q-card>
      <q-card v-show="aba === 'fotos'" flat bordered>
        <q-card-section>
          <div class="row q-gutter-sm">
            <q-img v-for="f in fotos" :key="f.uuid" :src="f.url" style="width: 140px; height: 140px" fit="cover" />
          </div>
          <div v-if="!fotos.length" class="text-grey-6">Sem fotos</div>
        </q-card-section>
      </q-card>
      <q-card v-show="aba === 'avaliacoes'" flat bordered>
        <q-card-section>
          <div v-if="!prestador.avaliacoes.length" class="text-grey-6">Nenhuma avaliação</div>
          <div v-for="a in prestador.avaliacoes" :key="a.uuid" class="q-mb-sm">
            <q-rating :model-value="a.nota" readonly size="1em" color="amber" :max="5" />
            <span class="text-caption text-grey-7 q-ml-sm">{{ a.cliente ?? "-" }} · {{ formatarDataHora(a.createdAt) }}</span>
            <div v-if="a.comentario" :class="{ 'text-grey-6 text-strike': a.comentarioOculto }">{{ a.comentario }}</div>
          </div>
        </q-card-section>
      </q-card>

      <editar-cadastro-prestador-dialog
        :model-value="editando === 'cadastro'"
        :prestador="prestador"
        @update:model-value="editando = null"
        @salvo="carregar"
      />
      <editar-servicos-prestador-dialog
        :model-value="editando === 'servicos'"
        :prestador="prestador"
        @update:model-value="editando = null"
        @salvo="carregar"
      />
      <editar-cidades-prestador-dialog
        :model-value="editando === 'cidades'"
        :prestador="prestador"
        @update:model-value="editando = null"
        @salvo="carregar"
      />
    </template>

    <q-dialog v-model="dialogoPlano" persistent>
      <q-card style="width: 420px; max-width: 95vw">
        <q-form greedy @submit.prevent="confirmarPlano">
          <q-card-section>
            <p class="text-h6 q-ma-none">{{ aprovando ? "Aprovar prestador" : "Trocar plano" }}</p>
          </q-card-section>
          <q-card-section>
            <q-select
              v-model="planoUuid"
              filled
              emit-value
              map-options
              label="Plano *"
              :options="planoOpcoes"
              :rules="[(v) => !!v || 'Escolha o plano']"
              lazy-rules
              no-error-icon
            />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn flat no-caps label="Cancelar" color="grey-7" @click="dialogoPlano = false" />
            <q-btn unelevated no-caps type="submit" :label="aprovando ? 'Aprovar' : 'Salvar'" color="primary" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <q-dialog v-model="dialogoMotivo" persistent>
      <q-card style="width: 420px; max-width: 95vw">
        <q-form greedy @submit.prevent="confirmarMotivo">
          <q-card-section>
            <p class="text-h6 q-ma-none">{{ acaoMotivo === "recusar" ? "Recusar prestador" : "Suspender prestador" }}</p>
          </q-card-section>
          <q-card-section>
            <q-input
              v-model="motivo"
              type="textarea"
              autogrow
              filled
              maxlength="500"
              label="Motivo *"
              :rules="[(v) => !!v?.trim() || 'O motivo é obrigatório']"
              lazy-rules
              no-error-icon
            />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn flat no-caps label="Cancelar" color="grey-7" @click="dialogoMotivo = false" />
            <q-btn unelevated no-caps type="submit" :label="acaoMotivo === 'recusar' ? 'Recusar' : 'Suspender'" color="negative" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script lang="ts">
import { computed, defineComponent, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import type { Plano } from "src/@modules/servicos/plano.http";
import type { PrestadorDetalhe } from "src/@modules/servicos/prestador.http";
import EditarCadastroPrestadorDialog from "src/components/servicos/EditarCadastroPrestadorDialog.vue";
import EditarCidadesPrestadorDialog from "src/components/servicos/EditarCidadesPrestadorDialog.vue";
import EditarServicosPrestadorDialog from "src/components/servicos/EditarServicosPrestadorDialog.vue";
import {
  PRESTADOR_STATUS,
  ServicosService,
  corDe,
  formatarDataHora,
  formatarDocumento,
  formatarTelefone,
  labelDe,
} from "./servicos.service";

export default defineComponent({
  name: "PrestadorDetalhe",
  components: { EditarCadastroPrestadorDialog, EditarCidadesPrestadorDialog, EditarServicosPrestadorDialog },
  setup() {
    const $route = useRoute();
    const $service = new ServicosService();
    const uuid = $route.params.uuid as string;

    const aba = ref<"cadastro" | "servicos" | "cidades" | "fotos" | "avaliacoes">("cadastro");
    const editando = ref<"cadastro" | "servicos" | "cidades" | null>(null);
    const prestador = ref<PrestadorDetalhe | null>(null);
    const planos = ref<Plano[]>([]);
    const fotos = ref<{ uuid: string; url: string }[]>([]);

    const dialogoPlano = ref(false);
    const aprovando = ref(false);
    const planoUuid = ref<string | null>(null);

    const dialogoMotivo = ref(false);
    const acaoMotivo = ref<"recusar" | "suspender">("recusar");
    const motivo = ref("");

    const planoOpcoes = computed(() =>
      planos.value.filter((p) => p.ativo).map((p) => ({ label: p.nome, value: p.uuid })),
    );

    async function carregar() {
      prestador.value = await $service.buscarPrestador(uuid);
      const p = prestador.value;
      if (!p) return;
      // Portfólio e foto vêm por URL temporária de leitura.
      const uuids = [...(p.pessoa.fotoArquivoUuid ? [p.pessoa.fotoArquivoUuid] : []), ...p.portfolioUuids];
      fotos.value = await $service.urlsDeArquivos(uuids);
    }

    async function garantirPlanos() {
      if (!planos.value.length) planos.value = (await $service.listarPlanos()) ?? [];
    }

    async function abrirAprovar() {
      await garantirPlanos();
      aprovando.value = true;
      planoUuid.value = null;
      dialogoPlano.value = true;
    }

    async function abrirTrocarPlano() {
      await garantirPlanos();
      aprovando.value = false;
      planoUuid.value = prestador.value?.plano?.uuid ?? null;
      dialogoPlano.value = true;
    }

    async function confirmarPlano() {
      if (!planoUuid.value) return;
      const ok = aprovando.value
        ? await $service.aprovarPrestador(uuid, planoUuid.value)
        : await $service.alterarPlanoPrestador(uuid, planoUuid.value);
      if (ok) {
        dialogoPlano.value = false;
        await carregar();
      }
    }

    function abrirMotivo(acao: "recusar" | "suspender") {
      acaoMotivo.value = acao;
      motivo.value = "";
      dialogoMotivo.value = true;
    }

    async function confirmarMotivo() {
      const texto = motivo.value.trim();
      const ok =
        acaoMotivo.value === "recusar"
          ? await $service.recusarPrestador(uuid, texto)
          : await $service.suspenderPrestador(uuid, texto);
      if (ok) {
        dialogoMotivo.value = false;
        await carregar();
      }
    }

    async function reativar() {
      if (await $service.reativarPrestador(uuid)) await carregar();
    }

    onMounted(() => void carregar());

    return {
      aba,
      editando,
      carregar,
      prestador,
      fotos,
      dialogoPlano,
      aprovando,
      planoUuid,
      planoOpcoes,
      dialogoMotivo,
      acaoMotivo,
      motivo,
      abrirAprovar,
      abrirTrocarPlano,
      confirmarPlano,
      abrirMotivo,
      confirmarMotivo,
      reativar,
      PRESTADOR_STATUS,
      corDe,
      labelDe,
      formatarDataHora,
      formatarDocumento,
      formatarTelefone,
    };
  },
});
</script>
