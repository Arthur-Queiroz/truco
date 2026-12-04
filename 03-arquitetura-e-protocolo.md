# Arquitetura e protocolo

As escolhas de biblioteca abaixo são propostas; troque se houver motivo.

## Stack

- TypeScript de ponta a ponta, monorepo com workspaces.
- Cliente: React, Vite, Motion (animações).
- Servidor: Node LTS, Socket.IO, que também serve o build estático.
- Validação de mensagens: Zod.
- Testes: Vitest e Playwright.
- Estado em memória; sem banco.

```
truco/
  packages/
    engine/   regras puras, sem rede, relógio ou DOM
    shared/   tipos e esquemas do protocolo
    server/   salas, cronômetros, bot, Socket.IO, estáticos
    web/      cliente React
  Dockerfile
```

## Princípios

1. **O servidor decide tudo.** O cliente envia intenções e desenha o que recebe.
2. **Cada cliente recebe apenas o que pode ver.** Mãos alheias, baralho restante e cartas encobertas nunca saem do servidor.
3. **O motor é determinístico:** `aplicar(estado, ação) → { estado, eventos } | erro`. A aleatoriedade entra por parâmetro (baralho embaralhado com `crypto` em produção, fixo nos testes).
4. **Cronômetros e pausa ficam no servidor**, fora do motor; ao estourar, geram uma ação comum.

## Estado do jogo (resumo)

- Fase: `mao_de_onze | jogando | aguardando_truco | fim_da_mao | fim_da_partida`.
- Placar, valor da mão, último time a pedir aumento.
- Pé, vez, vira, mãos, cartas na mesa, resultado das rodadas.
- Votos da mão de onze.
- Cartas abertas das rodadas anteriores da mão.

## Protocolo

Conexão Socket.IO autenticada pelo token do jogador. Toda ação tem resposta de confirmação `ok` ou `erro { codigo, mensagem }`.

### Cliente → servidor

| Evento | Dados |
|---|---|
| `home:assinar` / `home:cancelar` | |
| `sala:criar` | perfil, configuração |
| `sala:entrar` | código, perfil |
| `sala:sair` | |
| `sala:sentar` | assento (ou nulo, para a plateia) |
| `sala:configurar` | configuração parcial |
| `sala:mover` / `sala:expulsar` / `sala:embaralhar` | criador |
| `sala:bot` | `assento`, `bot` (criador, lobby: põe ou tira um bot) |
| `sala:iniciar` / `sala:revanche` / `sala:lobby` | criador |
| `sala:encerrarPartida` | criador, durante a partida |
| `sala:pedirCadeira` | assento com bot (espectador) |
| `sala:decidirCadeira` | pedido, aprovar ou recusar (criador) |
| `jogo:jogar` | posição da carta, encoberta, `versao` |
| `jogo:truco` | `versao` |
| `jogo:responder` | aceitar, correr ou aumentar; `versao` |
| `jogo:onze` | jogar ou correr; `versao` |
| `chat:enviar` / `reacao:enviar` / `sinal:enviar` | |

A `versao` é o número do estado que o cliente viu. Ações atrasadas ou duplicadas são rejeitadas, o que também resolve duas respostas simultâneas ao truco.

### Servidor → cliente

| Evento | Conteúdo |
|---|---|
| `home:salas` | lista de salas públicas |
| `sala:estado` | configuração, participantes, cadeiras, estado da sala |
| `jogo:estado` | **visão completa e filtrada** para este jogador, com `versao` e prazos |
| `jogo:eventos` | o que mudou, para animar (distribuição, carta jogada, truco, ponto) |
| `chat:mensagem` / `reacao` / `sinal` | |
| `sala:encerrada` | motivo: expulso, sala apagada ou servidor reiniciando |

O estado é a verdade; os eventos servem só para animação. Na reconexão, o cliente recebe o estado e desenha sem reproduzir animações antigas.

## Segurança e limites

Valores **(assumidos)**, configuráveis por constante:

- No máximo 100 salas simultâneas e 30 pessoas por sala.
- Por conexão: 20 ações por segundo, 5 mensagens de chat a cada 5s, 3 salas criadas por minuto.
- Tamanho máximo de mensagem: 4 KB.
- Todo dado de entrada é validado; texto é sempre renderizado como texto, nunca como HTML.
- O token do jogador nunca é enviado a outros clientes.
- Verificação de `Origin` no WebSocket.
- O app roda atrás de Cloudflare e Caddy: não usar o IP da conexão para limitar usuários.

## Operação

- `GET /healthz` responde 200.
- Em `SIGTERM`, envia `sala:encerrada` (servidor reiniciando) antes de fechar.
- Se, ao reconectar, a sala não existir mais, o cliente mostra "Servidor atualizado, crie uma nova sala" quando tiver havido reinício, ou "Sala não encontrada" nos demais casos, e volta à home. O servidor informa um identificador de inicialização para distinguir os dois.
- Logs em stdout, sem tokens nem conteúdo do chat.

## Testes e critérios de aceite

- Motor: todos os casos de `01-regras.md`.
- Servidor: partida completa com clientes simulados em 1x1, 2x2 e 3x3.
- **Teste de vazamento:** inspecionar todas as mensagens recebidas por cada cliente e confirmar que nenhuma carta oculta aparece.
- Playwright: criar sala, entrar pelo link, iniciar e jogar uma mão. Cada jogador usa um contexto de navegador separado.
