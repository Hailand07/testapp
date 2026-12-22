import { Eaux } from './eaux';
import { calculer, type Question } from './meteo';

/** Le second ouvrier : la pluie et les rivières. */
let eaux: Eaux | null = null;
const moi = self as unknown as { onmessage: (e: MessageEvent<Question>) => void; postMessage(m: unknown): void };
moi.onmessage = ({ data }) => {
  if ('gris' in data) eaux = new Eaux(data.gris, data.carnet);
  else moi.postMessage({ n: data.n, temps: calculer(data.entree, eaux) });
};
