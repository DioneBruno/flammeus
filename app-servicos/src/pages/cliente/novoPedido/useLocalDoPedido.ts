import { computed, reactive, ref, watch, type Ref } from "vue";
import { Notify } from "quasar";
import type { EnderecoDoCep } from "src/@modules/servicos/cep";
import type { Cidade } from "src/@modules/servicos/cidade.http";
import type {
  EnderecoDigitado,
  LocalEscolhido,
} from "src/@modules/servicos/geocodificar";
import {
  distanciaPercursoKm,
  latitudeValida,
  lerCoordenada,
  longitudeValida,
  type Coordenadas,
} from "src/@modules/servicos/localizacao";
import {
  novaParada,
  telefoneInvalido,
  type ParadaForm,
} from "src/@modules/servicos/paradas";
import { pedidoHttp } from "src/@modules/servicos/pedido.http";
import { useSessaoStore } from "src/stores/sessao";

/** Onde o serviço acontece: o ponto no mapa, o endereço digitado ou o trajeto (partida e destinos). */
export function useLocalDoPedido(
  pedeTrajeto: Readonly<Ref<boolean>>,
  variosDestinos: Readonly<Ref<boolean>>,
) {
  const sessao = useSessaoStore();

  // Texto dos campos (aceita vírgula); só vira número no envio.
  const local = reactive({ latitude: "", longitude: "" });
  /** Como o cliente informa o local; só o que está na aba aberta vai no pedido. */
  const abaLocal = ref<"mapa" | "endereco">("mapa");
  // Cidade atendida cujo perímetro contém o ponto: undefined = ainda não consultado; null = fora da área.
  const cidadeDoLocal = ref<Cidade | null | undefined>(undefined);
  const buscandoCidade = ref(false);
  const coordenadas = computed(() => coordenadasDoForm());
  let consulta = 0;
  watch(coordenadas, async (c) => {
    const minha = ++consulta;
    cidadeDoLocal.value = undefined;
    if (!c) return;
    buscandoCidade.value = true;
    try {
      const { cidade: achada } = await pedidoHttp.cidadeDoLocal(c);
      if (minha === consulta) cidadeDoLocal.value = achada;
    } catch {
      // Sem resposta, o envio confere de novo no backend.
    } finally {
      if (minha === consulta) buscandoCidade.value = false;
    }
  });

  /** Sem plano (ou com o plano desativado), um destino por pedido. */
  const maximoDestinos = computed(() => sessao.planoCliente?.maxDestinos ?? 1);
  /** Destinos (só em serviço com trajeto), em ordem; a partida é o local marcado no mapa. */
  const paradas = ref<ParadaForm[]>([]);
  /** O que vai no pedido: em serviço de um destino só, o primeiro (os outros podem ter ficado de outro serviço). */
  const paradasDoPedido = computed(() =>
    variosDestinos.value ? paradas.value : paradas.value.slice(0, 1),
  );
  /** Endereço digitado da partida (ou do local do serviço, sem trajeto); null quando o ponto foi marcado direto no mapa. */
  const enderecoPartida = ref<EnderecoDigitado | null>(null);
  /** Serviço de um destino só: o cartão de chegada mostra e altera a primeira parada. */
  const destino = computed(() => paradas.value[0]?.ponto ?? null);
  const enderecoChegada = computed(() => paradas.value[0]?.endereco ?? null);
  const distancia = computed(() =>
    coordenadas.value && paradasDoPedido.value.length
      ? distanciaPercursoKm([
          coordenadas.value,
          ...paradasDoPedido.value.map((x) => x.ponto),
        ])
      : null,
  );
  // O trajeto tem os próprios botões (Endereço e No mapa) em cada ponto: sem as abas.
  watch(pedeTrajeto, (sim) => {
    if (sim) abaLocal.value = "mapa";
  });

  // Cidade da chegada, só para mostrar (undefined = não consultado; null = fora das cidades atendidas).
  const cidadeDoDestino = ref<Cidade | null | undefined>(undefined);
  const buscandoCidadeDestino = ref(false);
  let consultaDestino = 0;
  watch(destino, async (c) => {
    const minha = ++consultaDestino;
    cidadeDoDestino.value = undefined;
    if (!c) return;
    buscandoCidadeDestino.value = true;
    try {
      const { cidade: achada } = await pedidoHttp.cidadeDoLocal(c);
      if (minha === consultaDestino) cidadeDoDestino.value = achada;
    } catch {
      // Só informativo: sem resposta, não mostra a cidade.
    } finally {
      if (minha === consultaDestino) buscandoCidadeDestino.value = false;
    }
  });

  // Endereço pré-preenchido com o do perfil.
  const p = sessao.pessoa;
  const endereco = reactive({
    cep: p?.cep ?? "",
    logradouro: p?.logradouro ?? "",
    numero: p?.numero ?? "",
    complemento: p?.complemento ?? "",
    bairro: p?.bairro ?? "",
  });
  const cidade = ref<Cidade | null>(
    p?.cidadeIbge && p.cidade && p.uf
      ? { ibge: Number(p.cidadeIbge), nome: p.cidade, uf: p.uf }
      : null,
  );

  /** Preenche com o endereço do CEP; número e complemento eram da rua anterior. */
  function preencherPeloCep(achado: EnderecoDoCep) {
    cidade.value = achado.cidade;
    Object.assign(endereco, {
      logradouro: achado.logradouro,
      bairro: achado.bairro,
      numero: "",
      complemento: "",
    });
  }

  function coordenadasDoForm(): Coordenadas | null {
    const latitude = lerCoordenada(local.latitude);
    const longitude = lerCoordenada(local.longitude);
    return latitudeValida(latitude) && longitudeValida(longitude)
      ? { latitude: latitude!, longitude: longitude! }
      : null;
  }

  function aplicarLocal(c: Coordenadas) {
    local.latitude = String(c.latitude);
    local.longitude = String(c.longitude);
  }

  function limparLocal() {
    local.latitude = "";
    local.longitude = "";
    enderecoPartida.value = null;
  }

  /** Sugestão para o formulário de endereço da partida (ou do serviço): o já digitado ou o do perfil. */
  function sugestaoPartida(): Partial<EnderecoDigitado> {
    return (
      enderecoPartida.value ?? {
        ...endereco,
        ...(cidade.value ? { cidade: cidade.value } : {}),
      }
    );
  }

  function aplicarPartida(escolhido: LocalEscolhido | null | undefined) {
    if (!escolhido) return;
    aplicarLocal(escolhido.ponto);
    // Sem endereço, o ponto novo pode ser em outro lugar: o digitado antes deixa de valer.
    enderecoPartida.value = escolhido.endereco;
  }

  function aplicarChegada(escolhido: LocalEscolhido | null | undefined) {
    if (!escolhido) return;
    const [primeira, ...outras] = paradas.value;
    paradas.value = [
      primeira
        ? { ...primeira, ...escolhido }
        : novaParada(escolhido.ponto, escolhido.endereco),
      ...outras,
    ];
  }

  /** Endereço digitado que acompanha o ponto (a cidade vem do perímetro no backend). */
  function textosDoLocal() {
    const e = enderecoPartida.value;
    if (!e) return {};
    return {
      ...(e.cep ? { cep: e.cep } : {}),
      logradouro: e.logradouro,
      ...(e.numero ? { numero: e.numero } : {}),
      ...(e.complemento ? { complemento: e.complemento } : {}),
      ...(e.bairro ? { bairro: e.bairro } : {}),
    };
  }

  /** O que impede de seguir com os destinos informados; null se está tudo certo. */
  function problemaNosDestinos(): string | null {
    const lista = paradasDoPedido.value;
    if (!lista.length) return "Informe o local de chegada.";
    if (!variosDestinos.value) return null;
    // O plano pode ter mudado com a lista pronta: a pessoa escolhe quais tirar.
    if (lista.length > maximoDestinos.value)
      return maximoDestinos.value === 1
        ? "Este pedido aceita só um destino. Remova os outros."
        : `Seu plano permite até ${maximoDestinos.value} destinos por pedido.`;
    const i = lista.findIndex((x) => telefoneInvalido(x.recebedorTelefone));
    return i < 0
      ? null
      : `Confira o telefone de quem recebe no destino ${i + 1}.`;
  }

  /**
   * Confere o local (ou o trajeto) da etapa 3: avisa o que falta e devolve se dá para seguir, com o ponto marcado
   * (null quando o local veio pela aba Endereço).
   */
  function conferirLocal(): { ok: boolean; local: Coordenadas | null } {
    const recusa = { ok: false, local: null };
    const noMapa = abaLocal.value === "mapa" || pedeTrajeto.value;
    const local = noMapa ? coordenadasDoForm() : null;
    if (noMapa && !local) {
      Notify.create({
        type: "warning",
        message: pedeTrajeto.value
          ? "Informe o local de partida."
          : "Use sua localização, marque no mapa ou informe o endereço.",
        position: "bottom",
      });
      return recusa;
    }
    const problema = pedeTrajeto.value ? problemaNosDestinos() : null;
    if (problema) {
      Notify.create({ type: "warning", message: problema, position: "bottom" });
      return recusa;
    }
    if (!local && !cidade.value) return recusa;
    if (local && cidadeDoLocal.value === null) {
      Notify.create({
        type: "negative",
        message: pedeTrajeto.value
          ? "O local de partida fica fora da área atendida."
          : "O local marcado fica fora da área atendida.",
        position: "bottom",
      });
      return recusa;
    }
    return { ok: true, local };
  }

  /** O `endereco` que vai no pedido, a partir do ponto devolvido por `conferirLocal`. */
  function enderecoParaEnvio(local: Coordenadas | null) {
    // No mapa vai só o ponto (a cidade vem do perímetro no backend): o endereço preenchido pelo perfil pode ser de
    // outro lugar. Vai junto o endereço digitado para esse ponto, se houver.
    return local
      ? { ...local, ...textosDoLocal() }
      : {
          cidadeIbge: cidade.value!.ibge,
          bairro: endereco.bairro.trim(),
          ...(endereco.cep ? { cep: endereco.cep } : {}),
          ...(endereco.logradouro.trim()
            ? { logradouro: endereco.logradouro.trim() }
            : {}),
          ...(endereco.numero.trim() ? { numero: endereco.numero.trim() } : {}),
          ...(endereco.complemento.trim()
            ? { complemento: endereco.complemento.trim() }
            : {}),
        };
  }

  return {
    local,
    abaLocal,
    coordenadas,
    cidadeDoLocal,
    buscandoCidade,
    enderecoPartida,
    endereco,
    cidade,
    preencherPeloCep,
    maximoDestinos,
    paradas,
    paradasDoPedido,
    destino,
    enderecoChegada,
    cidadeDoDestino,
    buscandoCidadeDestino,
    distancia,
    limparLocal,
    sugestaoPartida,
    aplicarPartida,
    aplicarChegada,
    conferirLocal,
    enderecoParaEnvio,
  };
}
