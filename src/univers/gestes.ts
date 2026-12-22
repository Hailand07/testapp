/**
 * Les gestes d'AXIOME : aucun bouton, les mêmes partout (VISION.md §8).
 * Toucher, double toucher, appui long, glisser ; à deux doigts : pincer (échelle), tourner (temps) ou glisser de haut en bas (regard).
 * À la souris : clic, double-clic, clic droit ou appui long, glisser, molette (échelle), Maj + molette (temps), Alt + molette (regard).
 * Au clavier : flèches (vue), + et − (échelle), virgule et point (temps), Espace (pause), A (regard Axiome), Entrée (œil des lois), Échap.
 */
export interface Reactions {
  toucher(x: number, y: number): void;
  double(x: number, y: number): void;
  appuiLong(x: number, y: number): void;
  glisser(dx: number, dy: number): void;
  /** k > 1 : on s'éloigne. */
  echelle(k: number): void;
  /** k > 1 : le temps passe plus vite. */
  temps(k: number): void;
  /** Du monde habillé (−) aux seuls traits (+), part de 0 à 1. */
  regard(d: number): void;
  /** Bascule d'un regard à l'autre. */
  basculer(): void;
  pause(): void;
  oeil(): void;
  fermer(): void;
}

const BOUGE = 9;
const DOUBLE = 300;
const LONG = 520;

export function brancherGestes(zone: HTMLElement, r: Reactions): void {
  const doigts = new Map<number, { x: number; y: number }>();
  let depart = { x: 0, y: 0 };
  let bouge = false;
  let long: number | undefined;
  let faitLong = false;
  let attente: { id: number; x: number; y: number } | null = null;
  let paire: { d: number; a: number; d0: number; tourne: number; y: number; y0: number; mode: 'libre' | 'echelle' | 'temps' | 'regard' } | null = null;
  let deuxDoigts = false;

  const mesurer = () => {
    const [p, q] = [...doigts.values()];
    return { d: Math.max(1, Math.hypot(q.x - p.x, q.y - p.y)), a: Math.atan2(q.y - p.y, q.x - p.x), y: (p.y + q.y) / 2 };
  };
  const oublierToucher = () => {
    if (attente) clearTimeout(attente.id);
    attente = null;
  };

  zone.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return;
    try { zone.setPointerCapture(e.pointerId); } catch { /* doigt déjà levé */ }
    if (doigts.size >= 2) return;
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    clearTimeout(long);
    if (doigts.size === 1) {
      depart = { x: e.clientX, y: e.clientY };
      bouge = faitLong = deuxDoigts = false;
      long = window.setTimeout(() => {
        faitLong = true;
        oublierToucher();
        r.appuiLong(depart.x, depart.y);
      }, LONG);
    } else {
      deuxDoigts = true;
      const m = mesurer();
      paire = { ...m, d0: m.d, y0: m.y, tourne: 0, mode: 'libre' };
    }
  });

  zone.addEventListener('pointermove', (e) => {
    const p = doigts.get(e.pointerId);
    if (!p) return;
    const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
    p.x = e.clientX;
    p.y = e.clientY;
    if (paire && doigts.size === 2) {
      const m = mesurer();
      let da = m.a - paire.a;
      if (da > Math.PI) da -= 2 * Math.PI;
      if (da < -Math.PI) da += 2 * Math.PI;
      paire.tourne += da;
      // Le premier mouvement franc décide : pincer, tourner ou glisser, jamais deux à la fois.
      if (paire.mode === 'libre') {
        if (Math.abs(Math.log(m.d / paire.d0)) > 0.12) paire.mode = 'echelle';
        else if (Math.abs(paire.tourne) > 0.2) paire.mode = 'temps';
        else if (Math.abs(m.y - paire.y0) > 34) paire.mode = 'regard';
      } else if (paire.mode === 'echelle') r.echelle(paire.d / m.d);
      else if (paire.mode === 'temps') r.temps(Math.exp(da * 1.5));
      else r.regard((m.y - paire.y) / 170);
      paire.d = m.d;
      paire.a = m.a;
      paire.y = m.y;
      return;
    }
    if (deuxDoigts || faitLong) return;
    if (!bouge && Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > BOUGE) {
      bouge = true;
      clearTimeout(long);
    }
    if (bouge) r.glisser(dx, dy);
  });

  const lever = (e: PointerEvent, annule: boolean) => {
    if (!doigts.delete(e.pointerId)) return;
    clearTimeout(long);
    paire = null;
    if (annule || doigts.size > 0 || bouge || faitLong || deuxDoigts) return;
    const [x, y] = [e.clientX, e.clientY];
    if (attente && Math.hypot(attente.x - x, attente.y - y) < 40) {
      oublierToucher();
      r.double(x, y);
      return;
    }
    oublierToucher();
    attente = { x, y, id: window.setTimeout(() => { attente = null; r.toucher(x, y); }, DOUBLE) };
  };
  zone.addEventListener('pointerup', (e) => lever(e, false));
  zone.addEventListener('pointercancel', (e) => lever(e, true));

  zone.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (e.button === 2) r.appuiLong(e.clientX, e.clientY);
  });
  zone.addEventListener('wheel', (e) => {
    e.preventDefault();
    const d = (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 30 : 1);
    const pas = Math.max(-120, Math.min(120, d));
    if (e.altKey) r.regard(pas * 0.0025);
    else if (e.shiftKey) r.temps(Math.exp(-pas * 0.004));
    else r.echelle(Math.exp(pas * 0.0032));
  }, { passive: false });

  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).closest?.('[role=slider], button')) {
      if (e.key === 'Escape') r.fermer();
      return;
    }
    const actions: Record<string, () => void> = {
      ArrowLeft: () => r.glisser(30, 0), ArrowRight: () => r.glisser(-30, 0), ArrowUp: () => r.glisser(0, 30), ArrowDown: () => r.glisser(0, -30),
      '+': () => r.echelle(0.7), '=': () => r.echelle(0.7), '-': () => r.echelle(1.43), ',': () => r.temps(0.5), '.': () => r.temps(2), ';': () => r.temps(2),
      ' ': r.pause, a: r.basculer, A: r.basculer, Enter: r.oeil, Escape: r.fermer,
    };
    const f = actions[e.key];
    if (!f || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    f.call(r);
  });
}
