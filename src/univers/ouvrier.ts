import { tailler } from './carreaux';
import { Relief } from './relief';

/** Taille les carreaux du globe à part, pour que l'image ne s'arrête jamais. Les altitudes lui sont envoyées par la page. */
const relief = new Relief(() => Promise.resolve(null));

export type Demande = { cle: string; f: number; l: number; i: number; j: number } | { nom: 'globe' | number; donnees: Float32Array };

const moi = self as unknown as { onmessage: (e: MessageEvent<Demande>) => void; postMessage(m: unknown, t?: Transferable[]): void };
moi.onmessage = ({ data }) => {
  if ('nom' in data) {
    if (data.nom === 'globe') relief.poser(data.donnees);
    else relief.recevoir(data.nom, data.donnees);
    return;
  }
  const t = tailler(relief, data.f, data.l, data.i, data.j);
  moi.postMessage({ cle: data.cle, taille: t }, [t.ici.buffer, t.dessus.buffer]);
};
