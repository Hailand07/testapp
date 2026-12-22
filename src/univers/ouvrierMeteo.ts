import { Calculs, type Question } from './meteo';

/** Le second ouvrier : la pluie, les rivières et l'érosion. */
const calculs = new Calculs();
const moi = self as unknown as { onmessage: (e: MessageEvent<Question>) => void; postMessage(m: unknown): void };
moi.onmessage = ({ data }) => {
  const r = calculs.repondre(data);
  if (r) moi.postMessage(r);
};
