import { io } from "socket.io-client";
import { onMounted, onUnmounted } from "vue";
import { AuthCookiesQuasar } from "src/@modules/auth/authCookies.quasar";
import { urlApi } from "src/boot/axios";

/** Mensagem nova num pedido da empresa. Só ids: o conteúdo vem das rotas do painel. */
export type MensagemNoPedido = { pedidoUuid: string } & ({ conversaUuid: string } | { atendimentoUuid: string });

type Ouvintes = {
  aoReceber: (m: MensagemNoPedido) => void;
  /** Pode ter perdido algo: reconectou, a aba voltou a ficar visível ou está sem socket. */
  aoAtualizar: () => void;
};

const SEM_SOCKET_ATUALIZA_MS = 10_000;

/** Tempo real de um pedido enquanto a tela estiver aberta. Sem conexão, volta a consultar a cada 10 s. */
export function useMensagensDoPedido(pedidoUuid: string, { aoReceber, aoAtualizar }: Ouvintes) {
  const cookies = new AuthCookiesQuasar();
  // O token é lido a cada tentativa: a sessão pode ter sido renovada enquanto estava fora.
  const socket = io(`${String(urlApi).replace(/\/+$/, "")}/servicos`, {
    autoConnect: false,
    auth: (enviar) => enviar({ token: cookies.getToken(), painel: true }),
  });
  socket.on("connect", aoAtualizar);
  socket.on("painel:mensagem", (m: MensagemNoPedido) => {
    if (m.pedidoUuid === pedidoUuid) aoReceber(m);
  });

  let relogio: ReturnType<typeof setInterval> | null = null;
  function aoVoltar() {
    if (!document.hidden) aoAtualizar();
  }

  onMounted(() => {
    socket.connect();
    document.addEventListener("visibilitychange", aoVoltar);
    relogio = setInterval(() => {
      if (socket.connected) return;
      // Recusado pelo servidor, o socket.io não tenta de novo sozinho.
      if (!socket.active) socket.connect();
      aoVoltar();
    }, SEM_SOCKET_ATUALIZA_MS);
  });
  onUnmounted(() => {
    if (relogio) clearInterval(relogio);
    document.removeEventListener("visibilitychange", aoVoltar);
    socket.disconnect();
  });
}
