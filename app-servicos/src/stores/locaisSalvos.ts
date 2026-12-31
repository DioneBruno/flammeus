import { defineStore } from "pinia";
import type { LocalEscolhido } from "src/@modules/servicos/geocodificar";
import { localSalvoHttp, type LocalRecente, type LocalSalvo } from "src/@modules/servicos/localSalvo.http";

/** Muda ao sair da conta: a resposta pedida por uma conta não entra na lista de outra. */
let conta = 0;
/** Muda a cada alteração: uma lista pedida antes dela chegaria desatualizada. */
let versao = 0;

function mesmoLocal(salvo: LocalSalvo, { ponto, endereco }: LocalEscolhido): boolean {
  if (salvo.latitude !== ponto.latitude || salvo.longitude !== ponto.longitude) return false;
  const a = salvo.endereco;
  if (!a || !endereco) return !a && !endereco;
  return (
    a.cidade.ibge === endereco.cidade.ibge &&
    (["cep", "logradouro", "numero", "complemento", "bairro"] as const).every((campo) => a[campo] === endereco[campo])
  );
}

const emOrdem = (locais: LocalSalvo[]) => [...locais].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

/** Locais salvos do cliente, compartilhados pelas etapas do novo pedido. */
export const useLocaisSalvosStore = defineStore("locaisSalvos", {
  state: () => ({
    /** null enquanto não carregou. */
    locais: null as LocalSalvo[] | null,
    /** Últimos locais usados em pedidos, sem os que já estavam salvos. */
    usados: [] as LocalRecente[],
  }),

  getters: {
    /** Some da lista o que a pessoa acabou de salvar. */
    recentes(): LocalRecente[] {
      return this.usados.filter((x) => !this.jaSalvo(x));
    },
    jaSalvo:
      (s) =>
      (local: LocalEscolhido): boolean =>
        !!s.locais?.some((x) => mesmoLocal(x, local)),
  },

  actions: {
    /** Busca a lista atual; rejeita se não conseguiu (a tela mostra). */
    async carregar(): Promise<void> {
      const minha = versao;
      const minhaConta = conta;
      const { locais, recentes } = await localSalvoHttp.listar();
      if (minha === versao) {
        this.locais = emOrdem(locais);
        this.usados = recentes;
      }
      // Algo mudou durante a busca e ainda não há lista: busca de novo, para não ficar esperando à toa.
      else if (minhaConta === conta && !this.locais) await this.carregar();
    },

    async salvar(nome: string, local: LocalEscolhido, substituir: boolean): Promise<void> {
      const minha = conta;
      this.trocar(minha, await localSalvoHttp.salvar(nome, local, substituir));
    },

    async renomear(uuid: string, nome: string): Promise<void> {
      const minha = conta;
      this.trocar(minha, await localSalvoHttp.renomear(uuid, nome));
    },

    async excluir(uuid: string): Promise<void> {
      const minha = conta;
      await localSalvoHttp.excluir(uuid);
      if (minha !== conta) return;
      versao++;
      this.locais = this.locais?.filter((x) => x.uuid !== uuid) ?? null;
    },

    /** Põe o local gravado na lista, no lugar do que tinha o mesmo uuid. */
    trocar(minha: number, local: LocalSalvo) {
      if (minha !== conta) return;
      versao++;
      if (this.locais) this.locais = emOrdem([...this.locais.filter((x) => x.uuid !== local.uuid), local]);
      else void this.carregar().catch(() => undefined);
    },

    limpar() {
      conta++;
      versao++;
      this.locais = null;
      this.usados = [];
    },
  },
});
