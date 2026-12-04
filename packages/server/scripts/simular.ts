/**
 * Ferramenta de desenvolvimento: entra numa sala com jogadores simulados que
 * sentam nas cadeiras livres e jogam sozinhos (pedem truco às vezes).
 *
 *   npx tsx packages/server/scripts/simular.ts <CODIGO> [quantos] [url]
 */
import { randomUUID } from 'node:crypto';
import { io } from 'socket.io-client';

const [codigo, quantosTxt = '3', url = 'http://localhost:8080'] = process.argv.slice(2);
if (!codigo) {
  console.error('uso: simular.ts <CODIGO> [quantos] [url]');
  process.exit(1);
}
const NOMES = ['Tião', 'Dona Cida', 'Zé Mané', 'Juca', 'Marli'];

for (let k = 0; k < Number(quantosTxt); k++) {
  const s = io(url, { auth: { token: randomUUID() }, transports: ['websocket'] });
  const nome = NOMES[k % NOMES.length];
  let jogo: any = null;
  let sala: any = null;
  let pendente = -1;
  const pedir = (e: string, p: unknown) => s.timeout(5000).emitWithAck(e, p).catch(() => ({ ok: false }));

  const agir = async () => {
    if (!jogo?.visao.acoes || jogo.pausado || pendente === jogo.versao) return;
    const a = jogo.visao.acoes;
    const versao = jogo.versao;
    pendente = versao;
    await new Promise((r) => setTimeout(r, 900 + Math.random() * 1200));
    if (jogo?.versao !== versao) return;
    let r: any;
    if (a.onze) r = await pedir('jogo:onze', { decisao: Math.random() < 0.6 ? 'jogar' : 'correr', versao });
    else if (a.responder) {
      const x = Math.random();
      r = await pedir('jogo:responder', { resposta: x < 0.55 ? 'aceitar' : x < 0.8 ? 'correr' : a.aumentar ? 'aumentar' : 'aceitar', versao });
    } else if (a.truco && Math.random() < 0.15) r = await pedir('jogo:truco', { versao });
    else if (a.jogar) {
      const posicao = jogo.visao.mao.minhasCartas.findIndex(Boolean);
      r = await pedir('jogo:jogar', { posicao, encoberta: a.encobrir && Math.random() < 0.1, versao });
    }
    if (r && !r.ok) pendente = -1;
  };

  s.on('connect', async () => {
    const r: any = await pedir('sala:entrar', { codigo, perfil: { apelido: nome, avatar: { rosto: (k * 2) % 6, chapeu: (k + 1) % 6, cor: (k * 3 + 2) % 8 } } });
    if (!r.ok) return console.error(nome, r.erro);
    console.log(`${nome} entrou`);
  });
  s.on('sala:estado', async (msg) => {
    sala = msg;
    const eu = msg.membros.find((m: any) => m.id === msg.euId);
    if (msg.estado === 'lobby' && eu?.assento === null) {
      // espera um pouco para o humano escolher primeiro
      await new Promise((r) => setTimeout(r, 300 + k * 250));
      const livre = sala.assentos.findIndex((a: any, i: number) => !a.membroId && i !== 0);
      if (livre >= 0) await pedir('sala:sentar', { assento: livre });
    }
  });
  s.on('jogo:estado', (msg) => {
    jogo = msg;
    void agir();
  });
  s.on('sala:encerrada', () => process.exit(0));
}
