# Regras: truco paulista

Itens marcados com **(assumido)** não foram discutidos explicitamente. Revise-os.

## Baralho

- **Sujo (padrão):** 40 cartas. Valores, do mais fraco ao mais forte: `4 5 6 7 Q J K A 2 3`.
- **Limpo (opção da sala):** 24 cartas: `Q J K A 2 3`.
- Naipes, do mais fraco ao mais forte, **só para manilhas**: ouros < espadas < copas < paus.

## Jogadores e ordem

- 2, 4 ou 6 jogadores em dois times, sentados com os times alternados.
- A vez segue no sentido anti-horário.
- O primeiro pé é sorteado. A cada mão, o pé passa ao próximo assento.
- Quem está depois do pé é o mão e começa a primeira rodada.

## Distribuição e manilha

- 3 cartas para cada jogador e 1 vira.
- A manilha é o valor seguinte ao da vira, em ciclo. No sujo, depois do 3 vem o 4. No limpo, depois do 3 vem a Q.
- Manilhas, da mais fraca à mais forte: **pica-fumo** (ouros), **espadilha** (espadas), **copas** e **zap** (paus).
- Cartas comuns de mesmo valor empatam, qualquer que seja o naipe.

## Rodadas e vencedor da mão

- Vence a rodada a carta mais forte. Se as cartas mais fortes forem de **times diferentes** e de mesma força, a rodada empata. Cartas iguais do mesmo time não geram empate.
- Vence a mão quem ganhar 2 rodadas.
- Quem ganha a rodada começa a próxima. Em empate, começa quem jogou primeiro uma das cartas empatadas.

| Situação | Resultado |
|---|---|
| 1ª empatada | Quem ganhar a 2ª leva a mão |
| 1ª e 2ª empatadas | A 3ª decide |
| 2ª empatada | Quem ganhou a 1ª leva a mão |
| 3ª empatada | Quem ganhou a 1ª leva a mão |
| As três empatadas | Ninguém pontua |

## Carta encoberta

- Permitida na 2ª e na 3ª rodada.
- Perde para qualquer carta aberta.
- Se só houver encobertas disputando, empata. **(assumido)**
- Seu valor nunca é revelado a ninguém, nem ao fim da mão.

## Rever rodadas

Até a mão acabar, as cartas abertas das rodadas anteriores ficam consultáveis na mesa.

## Pontuação e truco

- A mão vale 1 ponto. A partida termina quando um time chega a 12.
- Escada: **1 → 3 (truco) → 6 → 9 → 12**.
- O truco só pode ser pedido na própria vez, antes de jogar a carta.
- O adversário pode **aceitar**, **correr** ou **aumentar**.
- Quem corre entrega ao time que pediu o valor que a mão tinha antes do pedido: correr do truco dá 1, do 6 dá 3, do 9 dá 6, do 12 dá 9.
- Só o time que recebeu o último pedido pode fazer o próximo, como resposta imediata ou depois, na vez de um dos seus jogadores.
- Depois de aceito, o jogo volta a quem estava na vez. **(assumido)**
- Em 2x2 e 3x3, a primeira resposta de qualquer adversário vale pelo time.

## Mão de onze

Quando **um só** time tem 11 pontos:

- Os jogadores desse time veem as cartas uns dos outros e votam em **jogar** ou **correr**.
- Decide a maioria. No empate, vale o voto de quem joga primeiro entre eles na ordem da mão.
- Jogando, a mão vale **3**. Correndo, o adversário ganha **1**.
- Ninguém pode pedir truco. A interface desabilita o botão, então não há punição por pedido indevido.
- No 1x1, o próprio jogador decide.

## Mão de ferro (11 a 11)

- Ninguém vê as próprias cartas; cada um escolhe uma posição para jogar.
- Vale 1 ponto, sem truco, e quem vencer a mão vence a partida.
- Se as três rodadas empatarem, há nova distribuição.
- Carta encoberta e sinais ficam desabilitados. **(assumido)**

## Tempo limite

Ligado por padrão; o criador pode desligar.

| Decisão | Tempo | Ao estourar |
|---|---|---|
| Jogar carta | 30s | O servidor joga a carta mais fraca, aberta |
| Responder truco | 20s | O time corre |
| Mão de onze | 20s | Votos que faltam contam como "correr" |

## Casos de teste obrigatórios

Os testes usam baralho em ordem predefinida.

1. Vira 7 (sujo): a manilha é Q. Vira 3: a manilha é 4. Vira 3 (limpo): a manilha é Q.
2. Entre manilhas: zap > copas > espadilha > pica-fumo.
3. 3 de ouros contra 3 de paus (não manilhas): empate.
4. 2x2, em que os dois maiores são do mesmo time: o time vence, sem empate.
5. Cada linha da tabela de empates.
6. Correr em cada degrau da escada dá o valor anterior.
7. O mesmo time não consegue aumentar duas vezes seguidas.
8. Truco fora da vez é rejeitado.
9. Mão de onze: jogar vale 3, correr dá 1, empate de votos no 2x2 resolvido pelo mão do time.
10. Mão de ferro: o jogador não recebe o valor das próprias cartas.
11. Carta encoberta na 1ª rodada é rejeitada.
12. Placar que passaria de 12 encerra a partida em vitória.
13. Limpo em 3x3: 18 cartas e a vira, sem repetição.
