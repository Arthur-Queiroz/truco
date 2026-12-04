import { AVATAR, type Perfil } from '@truco/shared';

const CHAVE_TOKEN = 'truco.token';
const CHAVE_PERFIL = 'truco.perfil';
const CHAVE_MUDO = 'truco.mudo';

function ler(chave: string) {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}
function gravar(chave: string, valor: string) {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    /* modo privado: segue sem salvar */
  }
}

export function token(): string {
  let t = ler(CHAVE_TOKEN);
  if (!t || !/^[A-Za-z0-9_-]{16,64}$/.test(t)) {
    t = crypto.randomUUID();
    gravar(CHAVE_TOKEN, t);
  }
  return t;
}

export function perfilSalvo(): Perfil | null {
  try {
    const p = JSON.parse(ler(CHAVE_PERFIL) ?? 'null');
    if (p && typeof p.apelido === 'string' && p.avatar) return p;
  } catch {
    /* ignora */
  }
  return null;
}

export function salvarPerfil(p: Perfil) {
  gravar(CHAVE_PERFIL, JSON.stringify(p));
}

export function avatarAleatorio(): Perfil['avatar'] {
  const r = (n: number) => Math.floor(Math.random() * n);
  return { rosto: r(AVATAR.rostos), chapeu: r(AVATAR.chapeus), cor: r(AVATAR.cores) };
}

export function mudoSalvo() {
  return ler(CHAVE_MUDO) === '1';
}
export function salvarMudo(m: boolean) {
  gravar(CHAVE_MUDO, m ? '1' : '0');
}
