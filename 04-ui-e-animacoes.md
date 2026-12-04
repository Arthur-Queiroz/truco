# UI e animações

## Direção visual: boteco brasileiro

Ilustrado, caloroso e divertido: mesa de madeira, toalha, copos, placar de giz e personagens expressivos. Deve parecer uma roda de amigos, não um cassino.

- Paleta quente (madeira, creme, vermelho, verde-garrafa), definida em variáveis CSS.
- Título com tipografia de letreiro; textos em uma fonte legível. Fontes servidas pelo próprio app.
- Cartas em SVG próprias, com figuras simples; valor e naipe legíveis em tela pequena.
- Avatares montáveis em SVG: rosto, chapéu e cor. Precisam suportar as expressões dos sinais.

## Telas

1. **Home:** perfil, criar sala, entrar com código, lista e busca.
2. **Lobby:** mesa com cadeiras por time, plateia, configurações, link de convite, chat e Iniciar.
3. **Mesa:** assentos, vira, cartas jogadas, sua mão, placar (partida, valor da mão e rodadas), cronômetro, botões de truco e resposta, sinais, reações e chat.
4. **Fim:** vencedores, placar final, Revanche e Voltar ao lobby.

Sobreposições: mão de onze, resposta ao truco, pausa por desconexão e aviso de conexão perdida.

## Layout responsivo

- A partir de 360px de largura. Retrato é o principal no celular.
- Você sempre aparece embaixo; os demais se distribuem em volta conforme a ordem dos assentos.
- No celular, chat e sinais abrem em gaveta; no PC, ficam na lateral.
- Alvos de toque de no mínimo 44px.
- Jogar carta: um toque seleciona, outro confirma, para evitar jogada acidental; no PC também é possível arrastar até a mesa.
- As cartas abertas das rodadas anteriores da mão ficam consultáveis num canto da mesa.
- O criador tem um menu na mesa para encerrar a partida (com confirmação), expulsar e responder pedidos de cadeira.
- "Encobrir" é um botão que aparece com a carta selecionada, a partir da 2ª rodada.

## Animações

| Momento | Animação | Duração aproximada |
|---|---|---|
| Nova mão | Embaralhar e distribuir | até 1,5s |
| Vira | Carta virando | 0,4s |
| Jogada | Carta voa da mão à mesa | 0,3s |
| Fim da rodada | Destaque da vencedora e recolhimento | 0,8s |
| Truco / 6 / 9 / 12 | Grito em letreiro, avatar exaltado, tremor de tela | 1s |
| Ponto | Placar de giz riscando | 0,6s |
| Sinal | Expressão no avatar do parceiro | 1,5s |
| Vitória | Comemoração com confete | 3s, pulável |

- Animações não atrasam o estado: se chegar uma novidade, a anterior é concluída imediatamente.
- Os cronômetros só começam a contar para o jogador depois do tempo das animações. **(assumido)**
- Com `prefers-reduced-motion`, sem tremor, confete ou voos: apenas transições curtas.

## Som

- Efeitos curtos: distribuir, jogar, truco, ponto, sua vez e vitória.
- Sem música. Botão de mudo sempre visível, com preferência salva.
- Sons sintetizados no navegador (Web Audio), sem arquivos de terceiros; fontes e origens registradas em `CREDITS.md`.

## Acessibilidade e textos

- Naipes distinguíveis por forma, não só por cor.
- Navegação por teclado no PC e rótulos para leitores de tela nas cartas.
- Contraste WCAG AA.
- Interface em português do Brasil, com o vocabulário do truco ("Truco!", "Seis!", "Correr", "Aceitar", "Mão de onze").

## Critérios de aceite

- Partida 3x3 jogável em tela de 360×640 sem rolagem e sem sobreposição de controles.
- É sempre óbvio de quem é a vez, quanto vale a mão e qual é a manilha.
- Todas as animações da tabela existem e respeitam a redução de movimento.
- Animações fluidas em um celular intermediário.
