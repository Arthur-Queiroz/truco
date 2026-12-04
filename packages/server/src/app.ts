import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync } from 'node:fs';
import sirv from 'sirv';
import { Server } from 'socket.io';
import { LIMITES } from './config';
import { Gerente, type OpcoesGerente } from './gerente';

export interface OpcoesApp extends OpcoesGerente {
  /** Pasta com o build do cliente; sem ela, só API/WebSocket. */
  estaticos?: string;
  /** Origens extras permitidas no WebSocket (além do próprio host). */
  origens?: string[];
}

/** Aceita requisições sem Origin (clientes não-navegador) ou do próprio host. */
export function origemPermitida(req: IncomingMessage, extras: string[] = []) {
  const origem = req.headers.origin;
  if (!origem) return true;
  if (extras.includes(origem)) return true;
  try {
    return new URL(origem).host === req.headers.host;
  } catch {
    return false;
  }
}

export function criarApp(opcoes: OpcoesApp = {}) {
  const estaticos =
    opcoes.estaticos && existsSync(opcoes.estaticos)
      ? sirv(opcoes.estaticos, {
          single: true,
          etag: true,
          setHeaders: (res, caminho) => {
            if (caminho.startsWith('/assets/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            else res.setHeader('Cache-Control', 'no-cache');
          },
        })
      : null;

  const http = createServer((req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.url === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
      return;
    }
    if (!estaticos) {
      res.writeHead(404).end();
      return;
    }
    estaticos(req, res, () => {
      res.writeHead(404).end();
    });
  });

  const io = new Server(http, {
    maxHttpBufferSize: LIMITES.tamanhoMensagem,
    allowRequest: (req, cb) => cb(null, origemPermitida(req, opcoes.origens)),
    serveClient: false,
  });

  const gerente = new Gerente(io, opcoes);
  return { http, io, gerente };
}
