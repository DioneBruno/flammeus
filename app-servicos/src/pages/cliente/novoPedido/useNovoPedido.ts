import {
  computed,
  inject,
  onBeforeUnmount,
  provide,
  ref,
  type InjectionKey,
} from "vue";
import { Notify } from "quasar";
import { useRouter } from "vue-router";
import {
  enviarArquivo,
  type MidiaPendente,
} from "src/@modules/servicos/arquivo.http";
import { liberarMidia } from "src/@modules/servicos/midia";
import { paraEnvio } from "src/@modules/servicos/paradas";
import { pedidoHttp } from "src/@modules/servicos/pedido.http";
import { useCatalogoStore } from "src/stores/catalogo";
import { useMarcaStore } from "src/stores/marca";
import { useSessaoStore } from "src/stores/sessao";
import { useLocalDoPedido } from "./useLocalDoPedido";

// Mesma regra e mensagem do backend: vídeo sozinho não explica o pedido.
const MSG_SEM_CONTEUDO = "Conte o que precisa por texto, áudio ou foto";

type NovoPedido = ReturnType<typeof montar>;
const CHAVE: InjectionKey<NovoPedido> = Symbol("novoPedido");

/**
 * Cria o estado do novo pedido e o deixa disponível para os passos. Fica na página, e não nos passos, porque o
 * q-stepper desmonta o passo ao sair dele: o que foi preenchido se perderia.
 */
export function criarNovoPedido(): NovoPedido {
  const pedido = montar();
  provide(CHAVE, pedido);
  return pedido;
}

/** Estado do novo pedido, para usar dentro de um passo. */
export function useNovoPedido(): NovoPedido {
  const pedido = inject(CHAVE);
  if (!pedido) throw new Error("useNovoPedido fora da página de novo pedido");
  return pedido;
}

function montar() {
  const router = useRouter();
  const marca = useMarcaStore();
  const sessao = useSessaoStore();
  const catalogo = useCatalogoStore();

  const passo = ref(1);

  const categorias = computed(() => catalogo.categorias);
  const carregandoCategorias = ref(!catalogo.arvore);
  const carregandoLimites = ref(false);
  const servicoUuid = ref("");
  /** Categoria aberta no passo 1 (mostra os grupos e serviços dela sem sair da página). */
  const categoriaAbertaUuid = ref("");
  /** O "x" de limpar do campo deixa o valor null. */
  const descricao = ref<string | null>("");
  const textoDescricao = computed(() => descricao.value?.trim() ?? "");
  const midias = ref<MidiaPendente[]>([]);
  const quando = ref("");
  const enviando = ref(false);

  const limites = computed(() => marca.limites);

  /** Serviço escolhido com a categoria de origem; `null` se não está (ou deixou de estar) na árvore visível. */
  const servicoEscolhido = computed(() => {
    for (const c of categorias.value) {
      for (const g of c.grupos) {
        const sv = g.servicos.find((x) => x.uuid === servicoUuid.value);
        if (sv)
          return {
            categoriaUuid: c.uuid,
            caminho: `${c.nome} › ${sv.nome}`,
            pedeTrajeto: sv.pedeTrajeto,
            variosDestinos: sv.variosDestinos,
            aceitaMidia: sv.aceitaMidia,
          };
      }
    }
    return null;
  });

  /** Parâmetros do serviço escolhido (cadastrados no painel). */
  const pedeTrajeto = computed(() => !!servicoEscolhido.value?.pedeTrajeto);
  const aceitaMidia = computed(
    () => servicoEscolhido.value?.aceitaMidia ?? true,
  );
  const variosDestinos = computed(
    () => !!servicoEscolhido.value?.variosDestinos,
  );

  /** Serviço sem mídia: a etapa de detalhes some e o pedido vai direto para o local (o texto fica nessa etapa). */
  const pulaDetalhes = computed(() => !aceitaMidia.value);
  const passoAntesDoLocal = computed(() => (pulaDetalhes.value ? 1 : 2));

  const localDoPedido = useLocalDoPedido(pedeTrajeto, variosDestinos);
  const { conferirLocal, enderecoParaEnvio, maximoDestinos, paradasDoPedido } =
    localDoPedido;

  const rotuloDescricao = computed(() => {
    if (pedeTrajeto.value) return "O que levar, quantas pessoas, observações";
    if (!aceitaMidia.value) return "Descreva o serviço";
    return "Descreva o serviço (opcional se enviar áudio ou foto)";
  });

  async function carregarLimites() {
    carregandoLimites.value = true;
    await marca.garantirLimites();
    carregandoLimites.value = false;
  }

  onBeforeUnmount(() => midias.value.forEach(liberarMidia));

  function escolherServico(uuid: string) {
    servicoUuid.value = uuid;
    categoriaAbertaUuid.value = servicoEscolhido.value?.categoriaUuid ?? "";
    passo.value = pulaDetalhes.value ? 3 : 2;
  }

  /** Mídias que vão no pedido: nenhuma se o serviço não aceita (podem ter ficado de outro serviço escolhido antes). */
  function midiasDoPedido() {
    return aceitaMidia.value ? midias.value : [];
  }

  // Mesmas regras do backend: o trajeto basta; sem mídia, só o texto conta.
  function temConteudo() {
    if (pedeTrajeto.value || textoDescricao.value) return true;
    return midiasDoPedido().some(
      (m) => m.midia === "foto" || m.midia === "audio",
    );
  }

  function avisarSemConteudo() {
    Notify.create({
      type: "warning",
      message: aceitaMidia.value
        ? MSG_SEM_CONTEUDO
        : "Descreva o que você precisa",
      position: "bottom",
    });
  }

  async function enviar() {
    if (!servicoUuid.value) return;
    const { ok, local } = conferirLocal();
    if (!ok) {
      passo.value = 3;
      return;
    }
    // Confere antes de subir qualquer mídia, para não enviar arquivos de um pedido que o backend vai recusar.
    if (!temConteudo()) {
      // Sem a etapa de detalhes, o campo de texto está na etapa 3.
      passo.value = pulaDetalhes.value ? 3 : 2;
      return avisarSemConteudo();
    }
    enviando.value = true;
    try {
      // Os arquivos vão antes: o pedido leva só os uuids já confirmados. Quem já foi enviado não é reenviado numa nova tentativa.
      const paraEnviar = midiasDoPedido();
      for (const m of paraEnviar) {
        if (m.estado === "enviado") continue;
        m.estado = "enviando";
        m.erro = undefined;
        try {
          m.uuid = await enviarArquivo(m, "pedido", null);
          m.estado = "enviado";
        } catch (e: any) {
          m.estado = "erro";
          m.erro =
            e?.response?.data?.message ||
            e?.message ||
            "Não foi possível enviar.";
          throw e;
        }
      }
      const { uuid } = await pedidoHttp.criar({
        servicoUuid: servicoUuid.value,
        ...(textoDescricao.value ? { descricao: textoDescricao.value } : {}),
        ...(quando.value.trim() ? { quando: quando.value.trim() } : {}),
        endereco: enderecoParaEnvio(local),
        ...(pedeTrajeto.value
          ? { paradas: paradasDoPedido.value.map(paraEnvio) }
          : {}),
        arquivosUuids: paraEnviar.map((m) => m.uuid as string),
      });
      Notify.create({
        type: "positive",
        message: "Pedido enviado! Os prestadores já foram avisados.",
        position: "bottom",
      });
      await router.replace({ name: "pedido", params: { uuid } });
    } catch (e: any) {
      // Falha de API já mostrou a mensagem; falha de rede no envio do arquivo vem como Error simples.
      if (!e?.isAxiosError)
        Notify.create({
          type: "negative",
          message: e?.message || "Não foi possível enviar o pedido.",
          position: "bottom",
        });
      // O plano pode ter mudado com a tela aberta: relê, e volta aos destinos se agora passam do limite.
      if (e?.response?.status === 400 && paradasDoPedido.value.length > 1) {
        await sessao.carregarEu();
        if (paradasDoPedido.value.length > maximoDestinos.value)
          passo.value = 3;
      }
    } finally {
      enviando.value = false;
    }
  }

  return {
    passo,
    passoAntesDoLocal,
    carregandoCategorias,
    categorias,
    categoriaAbertaUuid,
    servicoUuid,
    servicoEscolhido,
    escolherServico,
    pedeTrajeto,
    aceitaMidia,
    variosDestinos,
    pulaDetalhes,
    descricao,
    rotuloDescricao,
    midias,
    limites,
    carregandoLimites,
    carregarLimites,
    quando,
    localDoPedido,
    temConteudo,
    avisarSemConteudo,
    enviando,
    enviar,
  };
}
