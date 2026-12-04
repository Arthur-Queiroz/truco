# Lobby e salas

Itens marcados com **(assumido)** não foram discutidos explicitamente.

## Identidade

- Sem cadastro: apelido (2 a 16 caracteres) e avatar.
- Apelidos repetidos na mesma sala ganham sufixo numérico. **(assumido)**
- O navegador guarda um token aleatório que identifica o jogador para reconectar. Apelido e avatar também ficam salvos.
- O mesmo token em duas abas: a mais recente assume e a anterior é avisada. **(assumido)**

## Home

- Escolha de apelido e avatar.
- **Criar sala**.
- **Entrar com código**.
- Lista de salas públicas, atualizada em tempo real, com busca por nome ou código. Cada item mostra nome, formato, baralho, ocupação e estado (no lobby ou jogando).

## Sala

| Configuração | Opções | Padrão |
|---|---|---|
| Nome | até 30 caracteres | "Mesa de {apelido}" |
| Formato | 1x1, 2x2, 3x3 | 2x2 |
| Baralho | sujo, limpo | sujo |
| Visibilidade | pública, privada | pública |
| Tempo limite | ligado, desligado | ligado |

- Código aleatório de 5 caracteres, sem os ambíguos (`0 O 1 I`).
- Link de convite: `https://truco.devarthur.com.br/s/{codigo}`, com botão de copiar e compartilhar.
- Abrir o link sem apelido pede apelido e avatar e entra direto na sala.
- Só o criador altera as configurações, e só no lobby.

## Lobby e times

- Cada jogador clica na cadeira livre que quiser. A mesa mostra os times alternados.
- Quem ainda não sentou fica na plateia.
- O criador pode mover jogadores, expulsar e embaralhar os times. Quem foi expulso não volta àquela sala.
- Ao reduzir o formato, os jogadores das cadeiras removidas vão para a plateia.
- **Bots no lobby:** o criador pode pôr um bot em qualquer cadeira livre ("+ Bot"). Cada bot ganha um nome e um avatar fixos.
  - Qualquer pessoa pode sentar no lugar de um bot, e o bot sai da cadeira. O criador também pode tirá-lo.
  - Bots do lobby ficam na mesa para a revanche e ao voltar ao lobby. Já o bot que só cobria quem caiu ou saiu deixa a cadeira vazia na volta ao lobby.
  - Durante a partida, um bot do lobby se troca como qualquer bot: o espectador pede a cadeira e o criador aprova.
- **Iniciar** só fica habilitado para o criador, com todas as cadeiras ocupadas por jogadores conectados ou por bots, e com pelo menos uma pessoa na mesa. Não há início automático.

## Ciclo de vida

- Estados: `lobby → jogando → fim → lobby`.
- Se o criador sair (ou ficar desconectado por mais de 60s), o jogador mais antigo na sala vira o criador.
- Na tela de fim há **Revanche** (mesmas cadeiras) e **Voltar ao lobby**. Só o criador aciona; os demais veem que estão aguardando.
- Quem entra com a sala cheia ou com partida em andamento vira **espectador**: vê a mesa e o placar, nunca uma mão.
- Sala sem nenhum humano conectado é apagada após 5 minutos.
- Nada é gravado em disco.

## Controle do criador durante a partida

- **Encerrar partida:** com confirmação, cancela a partida sem vencedor e leva todos ao lobby.
- **Expulsar:** o bot assume a cadeira na hora; o expulso não volta àquela sala.
- **Substituir bot:** um espectador pede uma cadeira ocupada por bot e o criador aprova ou recusa. Ele assume no próximo momento de decisão. Se o dono anterior tinha apenas caído, perde a vaga e, ao voltar, entra como espectador.

## Desconexão e bot

1. Jogador sentado cai durante a partida: o jogo **pausa** por até 60s, com contagem visível. Os cronômetros de jogada congelam.
2. Se voltar a tempo, retoma de onde parou.
3. Se não, um **bot** assume a cadeira, identificado na mesa.
4. Ao voltar depois, o jogador retoma a cadeira no próximo momento de decisão, se ela não tiver sido dada a outra pessoa.

- Sair de propósito (botão "Sair") passa a cadeira ao bot na hora. **(assumido)**
- Várias quedas têm contagens independentes; o jogo segue quando todas se resolvem.

### Comportamento do bot

- Para vencer a rodada, joga a menor carta que ganha; se o parceiro já está ganhando ou não dá para ganhar, joga a menor.
- Nunca pede truco, não joga carta encoberta e não usa sinais.
- Aceita truco ou mão de onze se tiver uma manilha ou ao menos duas cartas de valor 2 ou 3; senão corre.
- Se o time tem algum humano conectado, o bot **não** responde truco nem vota: a decisão é dos humanos.
- Não usa informação que um humano na mesma cadeira não teria.

## Chat, reações e sinais

- **Chat** de texto, visível a toda a sala, inclusive adversários e espectadores. Até 200 caracteres.
- **Reações**: emotes e frases prontas ("TRUCO, ladrão!", "Vem de zap!", "Boa, parceiro", "Chora").
- **Sinais** (só 2x2 e 3x3): enviados apenas aos parceiros; animam o avatar de quem enviou somente na tela deles. O servidor não envia nada a adversários nem espectadores.

| Sinal | Gesto do avatar (varia entre grupos) |
|---|---|
| Zap | Piscar um olho |
| Copas | Levantar as sobrancelhas |
| Espadilha | Inflar a bochecha |
| Pica-fumo | Mostrar a língua |
| Três | Fazer bico |
| Nada | Fechar os olhos |
| Vai / Corre | Joinha / abanar a cabeça (resposta a truco) |

O sinal é livre: pode ser blefe, e o jogo não confere com a mão.

## Critérios de aceite

- Duas pessoas em aparelhos diferentes entram pelo link e jogam uma partida completa.
- Sala pública aparece na home sem recarregar; sala privada nunca aparece.
- Iniciar fica desabilitado com cadeira vazia, e o servidor rejeita o pedido de quem não é o criador.
- Recarregar a página no meio da partida devolve a mesma cadeira e as mesmas cartas.
- Após 60s fora, o bot joga; ao voltar, o jogador reassume.
- Só o criador consegue encerrar a partida, expulsar ou aprovar a substituição de um bot.
- Espectadores e adversários não recebem cartas alheias nem sinais (verificado no tráfego, não só na tela).
