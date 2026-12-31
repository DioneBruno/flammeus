<template>
  <q-dialog v-model="aberto" :maximized="$q.screen.lt.sm" @hide="desistir">
    <q-card class="locais-card column no-wrap">
      <q-card-section class="row items-center q-pb-sm">
        <div class="text-h6 col">Locais salvos</div>
        <q-btn v-close-popup flat round dense icon="close" aria-label="Fechar" />
      </q-card-section>
      <q-card-section v-if="locais.length >= MINIMO_PARA_BUSCA" class="q-pt-none">
        <q-input v-model="busca" outlined dense clearable label="Buscar local">
          <template #prepend><q-icon name="search" /></template>
        </q-input>
      </q-card-section>

      <q-card-section v-if="falhou" class="q-pt-none">
        <div class="text-negative q-mb-sm">Não foi possível carregar seus locais.</div>
        <q-btn outline no-caps color="primary" icon="refresh" label="Tentar de novo" :loading="carregando" @click="carregar" />
      </q-card-section>
      <q-card-section v-else-if="!store.locais" class="text-center"><q-spinner size="32px" color="primary" /></q-card-section>
      <q-card-section v-else-if="!locais.length" class="q-pt-none text-body2 text-grey-8">
        Você ainda não salvou nenhum local. Informe um local e toque em <b>Salvar este local</b
        ><template v-if="recentes.length">, ou toque na estrela de um dos usados recentemente</template>.
      </q-card-section>

      <q-list v-if="locais.length || recentes.length" separator class="col scroll q-pb-sm">
        <q-item v-for="l in achados" :key="l.uuid" v-ripple clickable @click="usar({ ponto: { latitude: l.latitude, longitude: l.longitude }, endereco: l.endereco })">
          <q-item-section avatar class="icone"><q-icon name="star" color="primary" /></q-item-section>
          <q-item-section class="texto">
            <q-item-label class="text-weight-bold">{{ l.nome }}</q-item-label>
            <q-item-label caption>{{ descricao(l) }}</q-item-label>
          </q-item-section>
          <q-item-section side>
            <q-btn flat round icon="more_vert" :aria-label="`Opções de ${l.nome}`" @click.stop>
              <q-menu auto-close anchor="bottom right" self="top right">
                <q-list>
                  <q-item clickable @click="renomear(l)"><q-item-section>Renomear</q-item-section></q-item>
                  <q-item clickable @click="excluir(l)"><q-item-section class="text-negative">Excluir</q-item-section></q-item>
                </q-list>
              </q-menu>
            </q-btn>
          </q-item-section>
        </q-item>
        <q-item v-if="locais.length && !achados.length && !recentes.length"
          ><q-item-section class="text-grey-8">Nenhum local com esse nome ou endereço.</q-item-section></q-item
        >
        <template v-if="recentes.length">
          <q-item-label header class="text-weight-bold text-grey-8">Usados recentemente</q-item-label>
          <q-item v-for="(r, i) in recentes" :key="`recente-${i}`" v-ripple clickable @click="usar(r)">
            <q-item-section avatar class="icone"><q-icon name="history" color="grey-8" /></q-item-section>
            <q-item-section class="texto">{{ descricaoRecente(r) }}</q-item-section>
            <q-item-section side>
              <q-btn flat round color="primary" icon="star_border" :aria-label="`Salvar ${descricaoRecente(r)}`" @click.stop="salvar(r)" />
            </q-item-section>
          </q-item>
        </template>
      </q-list>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { Dialog, Notify, useQuasar } from "quasar";
import { confirmar } from "src/@modules/servicos/confirmar";
import { textoEndereco, type LocalEscolhido } from "src/@modules/servicos/geocodificar";
import { MSG_NOME_REPETIDO, type LocalRecente, type LocalSalvo } from "src/@modules/servicos/localSalvo.http";
import { useLocaisSalvosStore } from "src/stores/locaisSalvos";

/** Lista dos locais salvos (escolher, renomear e excluir) e dos últimos usados em pedidos; também pede o nome e salva um local novo. */
const NOME_MAXIMO = 40;
const MINIMO_PARA_BUSCA = 8;

const $q = useQuasar();
const store = useLocaisSalvosStore();
const aberto = ref(false);
const busca = ref<string | null>("");
const carregando = ref(false);
const falhou = ref(false);
let resolver: ((l: LocalEscolhido | null) => void) | null = null;

const locais = computed(() => store.locais ?? []);
// Com poucos locais o campo some: um texto que ficou nele não pode esconder nada.
const termo = computed(() => (locais.value.length < MINIMO_PARA_BUSCA ? "" : semAcento(busca.value ?? "")));
const achados = computed(() => locais.value.filter((l) => semAcento(`${l.nome} ${descricao(l)}`).includes(termo.value)));
const recentes = computed(() => store.recentes.filter((r) => semAcento(descricaoRecente(r)).includes(termo.value)));

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

function descricao(l: LocalSalvo): string {
  return l.endereco ? textoEndereco(l.endereco) : "Ponto marcado no mapa";
}

function descricaoRecente(r: LocalRecente): string {
  if (r.endereco) return textoEndereco(r.endereco);
  return ["Ponto marcado no mapa", r.cidade && `${r.cidade.nome} - ${r.cidade.uf}`].filter(Boolean).join(" · ");
}

async function carregar() {
  carregando.value = true;
  try {
    await store.carregar();
    falhou.value = false;
  } catch {
    falhou.value = true;
  } finally {
    carregando.value = false;
  }
}

/** Abre a lista; resolve com o local escolhido, ou null se a pessoa fechou. */
function escolher(): Promise<LocalEscolhido | null> {
  busca.value = "";
  falhou.value = false;
  aberto.value = true;
  void carregar();
  return new Promise((resolve) => {
    resolver = resolve;
  });
}

function usar({ ponto, endereco }: LocalEscolhido) {
  resolver?.({ ponto: { ...ponto }, endereco: endereco && { ...endereco } });
  resolver = null;
  aberto.value = false;
}

function desistir() {
  resolver?.(null);
  resolver = null;
}

/** null se a pessoa desistiu. */
function pedirNome(titulo: string, inicial: string): Promise<string | null> {
  return new Promise((resolve) => {
    Dialog.create({
      title: titulo,
      prompt: {
        model: inicial,
        type: "text",
        label: "Nome (Casa, Trabalho, Loja...)",
        maxlength: NOME_MAXIMO,
        isValid: (v: string) => !!v?.trim(),
      },
      ok: { label: "Salvar", color: "primary", noCaps: true, unelevated: true },
      cancel: { label: "Voltar", flat: true, noCaps: true },
    })
      .onOk((nome: string) => resolve(nome.trim()))
      .onDismiss(() => resolve(null));
  });
}

function mensagemDe(e: any): string {
  const mensagem = e?.response?.data?.message;
  if (typeof mensagem === "string" && mensagem) return mensagem;
  return e?.response ? "Não foi possível concluir. Tente novamente." : "Sem conexão com o servidor.";
}

function avisar(type: "positive" | "negative", message: string) {
  Notify.create({ type, message, position: "bottom" });
}

/** Pede o nome e salva; resolve com false se a pessoa desistiu. */
async function salvar(local: LocalEscolhido): Promise<boolean> {
  let nome: string | null = "";
  for (;;) {
    nome = await pedirNome("Salvar este local", nome);
    if (nome === null) return false;
    const chave = nome.toLowerCase();
    let repetido = locais.value.some((l) => l.nome.toLowerCase() === chave);
    // A segunda volta é para o nome repetido que só o servidor sabia (salvo em outro aparelho).
    for (;;) {
      if (repetido && !(await confirmar("Substituir local?", `Você já tem um local chamado ${nome}. Substituir?`, "Substituir"))) break;
      try {
        await store.salvar(nome, local, repetido);
        avisar("positive", "Local salvo");
        return true;
      } catch (e: any) {
        if (!repetido && mensagemDe(e) === MSG_NOME_REPETIDO) {
          repetido = true;
          continue;
        }
        avisar("negative", mensagemDe(e));
        break;
      }
    }
  }
}

async function renomear(l: LocalSalvo) {
  const nome = await pedirNome("Renomear local", l.nome);
  if (nome === null || nome === l.nome) return;
  try {
    await store.renomear(l.uuid, nome);
  } catch (e) {
    avisar("negative", mensagemDe(e));
  }
}

async function excluir(l: LocalSalvo) {
  if (!(await confirmar("Excluir este local?", `${l.nome} sai da sua lista. Seus pedidos não mudam.`, "Excluir"))) return;
  try {
    await store.excluir(l.uuid);
  } catch (e) {
    avisar("negative", mensagemDe(e));
  }
}

defineExpose({ escolher, salvar });
</script>

<style scoped>
.locais-card {
  width: 520px;
  max-width: 100vw;
}
.icone {
  min-width: 40px;
}
.texto {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
