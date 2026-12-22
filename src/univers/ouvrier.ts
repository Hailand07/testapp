import { tailler } from './carreaux';
import { Eaux, type Carnet } from './eaux';
import { Relief, type Usure } from './relief';

/** Taille les carreaux du globe à part, pour que l'image ne s'arrête jamais. Les altitudes lui sont envoyées par la page. */
const relief = new Relief(() => Promise.resolve(null));

export type Demande = { cle: string; age: number; f: number; l: number; i: number; j: number } | { usure: Usure | null } | { gris: Uint8Array; carnet: Carnet } | { nom: 'globe' | number; donnees: Float32Array };

const moi = self as unknown as { onmessage: (e: MessageEvent<Demande>) => void; postMessage(m: unknown, t?: Transferable[]): void };
moi.onmessage = ({ data }) => {
  if ('gris' in data) {
    const eaux = new Eaux(data.gris, data.carnet);
    relief.creuser = (d, h, lit) => eaux.creuser(d, h, lit);
    return;
  }
  if ('usure' in data) return relief.user(data.usure);
  if ('nom' in data) {
    if (data.nom === 'globe') relief.poser(data.donnees);
    else relief.recevoir(data.nom, data.donnees);
    return;
  }
  const t = tailler(relief, data.f, data.l, data.i, data.j);
  moi.postMessage({ cle: data.cle, age: data.age, taille: t }, [t.ici.buffer, t.dessus.buffer]);
};
