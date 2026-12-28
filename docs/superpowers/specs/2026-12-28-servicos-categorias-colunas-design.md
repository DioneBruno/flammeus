# Categorias, grupos e serviços em colunas

Situação: aprovado em 2026-12-28.

## Por quê

A tela usa sanfona e modal: mudar um campo exige abrir a categoria, achar o item, abrir a modal, salvar e esperar a
árvore recarregar. Reordenar é digitar número item por item. É ruim e demorado.

## O que muda

- Três colunas: categorias, grupos da categoria e serviços do grupo. Em espaço estreito, uma por vez, com voltar.
- Tudo é editado na própria tela, sem modal, e cada mudança já salva só o campo alterado.
- Nome: clique (em categoria e grupo, com o item já selecionado) ou lápis; Enter salva, Esc cancela.
- Ativo, início do app, trajeto e mídia: um clique. Ordem: arrastar (ou setas do teclado na alça).
- Cadastro em sequência no fim da coluna: Enter inclui e o campo continua aberto.
- Ícone e imagem: menu ao clicar na figura do item.
- Busca por nome nos três níveis, que leva ao item.
- Se salvar falhar, o campo volta ao valor anterior; se a ordem falhar, a tela recarrega.

Fora do escopo: backend e mover item para outro pai (a API não permite).

## Abordagens

1. **Três colunas (escolhida):** os três níveis à vista, sem abrir e fechar.
2. Sanfona com edição na linha: muda menos, mas continua abrindo e rolando.
3. Tabela única: boa para edição em massa, ruim no celular e confusa com três níveis.
