# Truco Online: especificação

Jogo de truco paulista multiplayer, no navegador, para jogar com amigos. Salas no estilo Gartic Phone: o criador manda um link ou os amigos acham a sala pela home, e a partida começa quando ele clica em **Iniciar**.

## Desenvolvimento

Requer Node 22 ou mais novo.

```sh
npm install
npm run dev          # servidor (8080) + Vite (5173): abra http://localhost:5173
npm test             # motor de regras e servidor (Vitest)
npm run typecheck
npm run build        # gera dist/server.cjs e dist/public
npm run e2e          # Playwright contra o build (rode o build antes)
```

Para testar sozinho uma sala de 2x2 ou 3x3, crie a sala no navegador e chame jogadores simulados:

```sh
npx tsx packages/server/scripts/simular.ts <CODIGO> 3
```

| Pacote | Conteúdo |
|---|---|
| [packages/engine](packages/engine) | Regras puras: cartas, partida, bot |
| [packages/shared](packages/shared) | Protocolo (Zod) e visão filtrada de cada jogador |
| [packages/server](packages/server) | Salas, cronômetros, Socket.IO e arquivos estáticos |
| [packages/web](packages/web) | Cliente React |

## Documentos

| Arquivo | Conteúdo |
|---|---|
| [01-regras.md](01-regras.md) | Regras do truco paulista e casos de teste |
| [02-lobby-e-salas.md](02-lobby-e-salas.md) | Home, salas, times, espectadores, conexão, bots, chat e sinais |
| [03-arquitetura-e-protocolo.md](03-arquitetura-e-protocolo.md) | Stack, motor de regras, protocolo, segurança e testes |
| [04-ui-e-animacoes.md](04-ui-e-animacoes.md) | Direção visual, telas, animações, som e acessibilidade |
| [05-deploy.md](05-deploy.md) | Publicação na VPS (padrão `vps-infra`) |

## Escopo da primeira versão

- Formatos 1x1, 2x2 e 3x3.
- Sem cadastro: apelido e avatar.
- Salas públicas (listadas na home) e privadas (só por link ou código).
- Baralho sujo (padrão) ou limpo.
- Reconexão na mesma cadeira e bot substituto.
- Chat, reações e sinais para o parceiro.
- Web responsiva (celular e PC), em português do Brasil.
- Publicado em `https://truco.devarthur.com.br`.

## Fora do escopo

Contas, ranking, histórico, banco de dados, voz, app nativo, outros idiomas, bots adicionados no lobby, senha de sala, música e persistência de partidas entre reinícios do servidor.

## Ordem sugerida de implementação

1. Motor de regras puro, com os testes de `01-regras.md`.
2. Servidor de salas e protocolo, testado com clientes simulados.
3. Cliente funcional, sem acabamento: home, lobby e mesa.
4. Reconexão, bot, chat e sinais.
5. Arte, animações e som.
6. Deploy.

Cada etapa termina quando os critérios de aceite correspondentes passam.

## Glossário

| Termo | Significado |
|---|---|
| Partida | Disputa até 12 pontos |
| Mão | Uma distribuição de cartas, disputada em até 3 rodadas |
| Rodada | Cada jogador joga uma carta |
| Vira | Carta aberta que define a manilha |
| Manilha | As quatro cartas mais fortes da mão |
| Mão (jogador) | Quem joga primeiro na mão |
| Pé | Quem distribui e joga por último |
