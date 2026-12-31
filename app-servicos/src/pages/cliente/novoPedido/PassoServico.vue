<template>
  <div v-if="carregandoCategorias" class="text-center q-pa-md">
    <q-spinner color="primary" size="28px" />
  </div>
  <div v-else-if="!categorias.length" class="text-grey-7">
    Nenhum serviço disponível no momento.
  </div>
  <template v-else>
    <busca-servicos
      class="q-mb-md"
      @escolher="escolherServico"
      @buscando="buscando = $event"
    />

    <template v-if="!buscando">
      <div v-if="categoriaAberta">
        <q-btn
          flat
          dense
          no-caps
          color="primary"
          icon="arrow_back"
          label="Outras categorias"
          class="q-mb-sm"
          @click="categoriaAbertaUuid = ''"
        />
        <div class="row items-center no-wrap q-gutter-x-md q-mb-md">
          <q-avatar size="56px" rounded class="miniatura">
            <img
              v-if="categoriaAberta.imagemUrl"
              :src="categoriaAberta.imagemUrl"
              :alt="categoriaAberta.nome"
            />
            <q-icon
              v-else
              :name="categoriaAberta.icone || 'build'"
              size="30px"
              color="primary"
            />
          </q-avatar>
          <div class="col">
            <div class="text-subtitle1 text-weight-bold">
              {{ categoriaAberta.nome }}
            </div>
            <div class="text-caption text-grey-7">
              Toque no serviço que você precisa.
            </div>
          </div>
        </div>

        <q-card
          v-for="g in categoriaAberta.grupos"
          :key="g.uuid"
          flat
          bordered
          class="grupo q-mb-md"
        >
          <div class="grupo-titulo row items-center no-wrap">
            <q-icon
              :name="g.icone || categoriaAberta.icone || 'grid_view'"
              color="primary"
              size="20px"
              class="q-mr-sm"
            />
            <div class="col text-subtitle2 text-weight-bold">
              {{ g.nome }}
            </div>
            <q-badge
              rounded
              color="grey-3"
              text-color="grey-8"
              :label="g.servicos.length"
              :aria-label="`${g.servicos.length} serviços`"
            />
          </div>
          <q-separator />
          <div class="chips q-pa-md">
            <q-chip
              v-for="sv in g.servicos"
              :key="sv.uuid"
              clickable
              :outline="servicoUuid !== sv.uuid"
              color="primary"
              :text-color="servicoUuid === sv.uuid ? 'white' : 'primary'"
              class="servico"
              :icon="sv.icone || g.icone || categoriaAberta.icone || 'build'"
              @click="escolherServico(sv.uuid)"
            >
              {{ sv.nome }}
            </q-chip>
          </div>
        </q-card>
      </div>

      <div v-else class="column q-gutter-y-sm">
        <q-card
          v-for="c in categorias"
          :key="c.uuid"
          v-ripple
          flat
          bordered
          tabindex="0"
          role="button"
          class="categoria cursor-pointer"
          :class="{
            'categoria--escolhida': servicoEscolhido?.categoriaUuid === c.uuid,
          }"
          @click="categoriaAbertaUuid = c.uuid"
          @keyup.enter="categoriaAbertaUuid = c.uuid"
        >
          <div class="row items-center no-wrap q-pa-sm q-gutter-x-md">
            <q-avatar size="56px" rounded class="miniatura">
              <img v-if="c.imagemUrl" :src="c.imagemUrl" :alt="c.nome" />
              <q-icon
                v-else
                :name="c.icone || 'build'"
                size="30px"
                color="primary"
              />
            </q-avatar>
            <div class="col">
              <div class="text-body1 text-weight-medium ellipsis-2-lines">
                {{ c.nome }}
              </div>
              <div class="text-caption text-grey-7">
                {{ resumoCategoria(c) }}
              </div>
            </div>
            <q-icon name="chevron_right" size="24px" color="grey-6" />
          </div>
        </q-card>
      </div>
    </template>
  </template>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import BuscaServicos from "components/BuscaServicos.vue";
import type { CategoriaPublica } from "src/@modules/servicos/categoria.http";
import { useNovoPedido } from "./useNovoPedido";

const {
  carregandoCategorias,
  categorias,
  categoriaAbertaUuid,
  servicoUuid,
  servicoEscolhido,
  escolherServico,
} = useNovoPedido();

const buscando = ref(false);

const categoriaAberta = computed(
  () =>
    categorias.value.find((c) => c.uuid === categoriaAbertaUuid.value) ?? null,
);

function resumoCategoria(c: CategoriaPublica) {
  const total = c.grupos.reduce((n, g) => n + g.servicos.length, 0);
  return total === 1 ? "1 serviço" : `${total} serviços`;
}
</script>

<style scoped>
.categoria {
  border-radius: 12px;
  transition: border-color 0.15s;
}
.categoria:hover,
.categoria:focus-visible {
  border-color: var(--q-primary);
}
.categoria--escolhida {
  border-color: var(--q-primary);
  background: color-mix(in srgb, var(--q-primary) 6%, white);
}
.miniatura {
  overflow: hidden;
  border-radius: 10px;
  background: color-mix(in srgb, var(--q-primary) 10%, white);
}
.miniatura img {
  object-fit: cover;
}
.grupo {
  border-radius: 12px;
  overflow: hidden;
}
.grupo-titulo {
  padding: 10px 16px;
  background: color-mix(in srgb, var(--q-primary) 6%, white);
  border-left: 4px solid var(--q-primary);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.servico {
  margin: 0;
  font-size: 15px;
  padding: 16px 12px;
  border-radius: 20px;
}
</style>
