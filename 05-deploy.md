# Deploy na VPS

Segue o padrão de `C:\prog\vps-infra` (`README.md`, `docs/novo-app.md`, `docs/manifesto-schema.md`). Em caso de divergência, aquele repositório manda. Acesso à VPS pelo alias SSH `hostinger`.

| Item | Valor |
|---|---|
| App-id | `truco` |
| Repositório | `Arthur-Queiroz/truco` |
| Imagem | `ghcr.io/arthur-queiroz/truco` |
| Endereço | `https://truco.devarthur.com.br` |
| Porta interna | 8080 |

## Requisitos da imagem

- Dockerfile multi-stage, `linux/amd64`.
- Roda como `65534:65534`.
- Rootfs somente leitura: não escrever fora de `/tmp`.
- `GET /healthz` com status 200.
- Um processo Node serve estáticos e WebSocket na porta 8080.
- Sem volumes, banco ou secrets.
- **Uma única instância:** as salas vivem na memória do processo.

## Manifesto: `vps-infra/apps/truco.yaml`

```yaml
apiVersion: vps.devarthur.com.br/v1
kind: AppManifest
metadata:
  id: truco
  name: "Truco"
  owner: Arthur-Queiroz/truco
  createdAt: "2026-12-04"
spec:
  image:
    registry: ghcr.io
    repository: arthur-queiroz/truco
  runtime:
    type: container
    user: "65534:65534"
    readOnlyRootFilesystem: true
    noNewPrivileges: true
  resources:
    memory: "256m"
    cpus: "0.25"
  network:
    edgeNetwork: true
    internalPort: 8080
  ingress:
    host: truco.devarthur.com.br
    path: /
    tls: true
  healthcheck:
    path: /healthz
    port: 8080
    interval: "5s"
    timeout: "3s"
    retries: 6
    startPeriod: "5s"
  volumes: []
  env: []
  deployment:
    strategy: rolling
    rollbackOnFailure: true
    keepRevisions: 5
```

## CI: `.github/workflows/ci.yml` no repo do app

```yaml
name: ci
on:
  push: { branches: [main] }
  pull_request:

permissions:
  contents: read
  packages: write

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      # instalar dependências, checar tipos, testar, buildar e rodar o e2e
  release:
    if: github.ref == 'refs/heads/main' && vars.DEPLOY_ENABLED == 'true'
    needs: test
    uses: Arthur-Queiroz/vps-deploy/.github/workflows/app-deploy.yml@main
    with:
      app-id: truco
      image-repo: arthur-queiroz/truco # o GHCR exige minúsculas
    secrets:
      DEPLOY_SSH_KEY: ${{ secrets.DEPLOY_SSH_KEY }}
      VPS_HOST: ${{ secrets.VPS_HOST }}
```

O workflow `app-deploy.yml` faz o build com contexto `.` e `Dockerfile` na raiz do repositório, que é onde ele está. O arquivo real é [.github/workflows/ci.yml](.github/workflows/ci.yml).

## Passos do primeiro deploy

1. ~~Criar o repositório `Arthur-Queiroz/truco`.~~ Feito (público).
2. Criar `apps/truco.yaml` no `vps-infra`.
3. Na raiz do `vps-infra`: `scripts/new-app.sh truco Arthur-Queiroz/truco`. O script altera a VPS, o DNS e o tunnel, e reinicia o `cloudflared`, o que afeta brevemente os outros apps.
4. Commitar no `vps-infra` o manifesto e `ssh-keys/truco.pub`.
5. Fazer o primeiro push da imagem e tornar o pacote GHCR público.
6. Ativar o deploy: variable `DEPLOY_ENABLED=true` no repo do app, e rodar o workflow de novo.

## Efeito dos deploys

Cada release troca o container e encerra as partidas em andamento. Isso é aceito; evite publicar durante o jogo.

## Critérios de aceite

- `deployctl status truco` mostra o serviço saudável.
- O site abre em HTTPS e o WebSocket conecta através do Cloudflare Tunnel e do Caddy, sem cair em uma partida longa ou com a sala parada por alguns minutos.
- Nenhuma porta publicada no host.
- Um deploy com healthcheck quebrado não derruba a versão anterior.
