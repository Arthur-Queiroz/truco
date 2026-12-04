import { AnimatePresence, motion } from 'motion/react';
import { SpriteNaipes } from './arte/Naipes';
import { useEstado } from './net';
import { Home } from './telas/Home';
import { Lobby } from './telas/Lobby';
import { Mesa } from './telas/Mesa';

export function App() {
  const rota = useEstado((e) => e.rota);
  const sala = useEstado((e) => e.sala);
  const toast = useEstado((e) => e.toast);
  const conectado = useEstado((e) => e.conectado);
  const jaConectou = useEstado((e) => e.jaConectou);
  const desligado = useEstado((e) => e.desligado);

  const naSala = rota.tipo === 'sala' && sala && sala.codigo === rota.codigo;

  return (
    <>
      <SpriteNaipes />
      {!conectado && jaConectou && !desligado && (
        <div className="faixa-conexao" role="status">
          Conexão perdida. Reconectando…
        </div>
      )}
      {naSala ? sala.estado === 'lobby' ? <Lobby /> : <Mesa /> : <Home />}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            className="toast"
            role="status"
            initial={{ opacity: 0, y: 20, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 20, x: '-50%' }}
          >
            {toast.texto}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
