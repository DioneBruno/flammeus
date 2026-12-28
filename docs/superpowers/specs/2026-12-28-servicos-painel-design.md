# Painel do módulo de Serviços

Situação: aprovado em 2026-12-28.

## Por quê

Empresa que só tem o módulo de Serviços abre o Início da Igreja (Eventos, Membros, Apriscos): `pages/home.vue` só
redireciona quem tem Imóveis ou Admin. A equipe precisa abrir no que exige ação nos serviços.

## O que muda

- Tela **Painel** (`servicos.painel`, `/servicos`), no visual do painel de Imóveis.
- **Precisa de atenção**, quatro cartões que trocam a lista abaixo: prestadores para aprovar, pedidos abertos sem
  interessado, ocorrências abertas, mensagens não lidas (de clientes e prestadores para a equipe). Abre no primeiro com
  pendência. Lista com até 10 itens, dos mais antigos para os mais novos; cada item abre o detalhe.
- **Últimos 30 dias**: pedidos criados, contratados, concluídos e nota média das avaliações, cada um pela sua data.
- **Pedidos recentes**: os 5 últimos, com status.
- Menu: "Painel" no topo da seção SERVIÇOS. Barra inferior do celular: Painel, Pedidos e Prestadores.
- Início: só Serviços vai para o Painel de Serviços. Com Igreja, o Início não muda. Com Imóveis, continua no de Imóveis.

Fora do escopo: gráficos, escolha de período, atualização em tempo real, migration.

## Abordagens

1. **Rota única `GET /servicos/painel/resumo` (escolhida):** uma chamada, contagens exatas, testável.
2. Reaproveitar as listagens: não mexe no backend, mas exige várias chamadas, e elas não filtram pedidos sem interessado
   nem somam as mensagens não lidas.
