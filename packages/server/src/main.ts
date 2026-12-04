import path from 'node:path';
import { criarApp } from './app';

const porta = Number(process.env.PORT ?? 8080);
const estaticos = process.env.STATIC_DIR ?? path.resolve(process.cwd(), 'dist/public');
const origens = (process.env.ORIGENS ?? '').split(',').filter(Boolean);

const log = (evento: string, dados: Record<string, unknown> = {}) =>
  console.log(JSON.stringify({ em: new Date().toISOString(), evento, ...dados }));

const { http, io, gerente } = criarApp({ estaticos, origens, log });

http.listen(porta, () => log('iniciado', { porta, bootId: gerente.bootId }));

let encerrando = false;
function encerrar(sinal: string) {
  if (encerrando) return;
  encerrando = true;
  log('encerrando', { sinal });
  gerente.encerrar();
  // dá tempo de as mensagens saírem antes de fechar
  setTimeout(() => {
    io.close();
    http.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  }, 300);
}
process.on('SIGTERM', () => encerrar('SIGTERM'));
process.on('SIGINT', () => encerrar('SIGINT'));
