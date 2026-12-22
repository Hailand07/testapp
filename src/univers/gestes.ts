/**
 * Les gestes d'AXIOME : aucun bouton, les mêmes partout (VISION.md §8).
 * Toucher, double toucher, appui long, glisser (déplace le sol, ou tourne autour) ; à deux doigts : pincer (échelle, là où sont les doigts), tourner (temps), glisser de haut en bas (regard) ou de côté (tourner autour).
 * À la souris : clic, double-clic, clic droit ou appui long, glisser, glisser avec le bouton droit (tourner autour), molette (échelle, là où est la souris), Maj + molette (temps), Alt + molette (regard).
 * Au clavier : flèches (se déplacer ; avec Maj, tourner autour), + et − (échelle), virgule et point (temps), Espace (pause), A (regard Axiome), M (retrouver le Marcheur ; avec Maj, le faire venir ici), Entrée (œil des lois), Échap.
 */
export interface Reactions {
  toucher(x: number, y: number): void;
  double(x: number, y: number): void;
  appuiLong(x: number, y: number): void;
  /** Du point (x − dx, y − dy) au point (x, y). */
  glisser(dx: number, dy: number, x: number, y: number): void;
  /** Un glissé commence au point (x, y) ; puis on le lâche, à cette vitesse (px/s). `tourne` : c'était une orbite. */
  saisir(x: number, y: number): void;
  lancer(vx: number, vy: number, tourne: boolean): void;
  /** Aller au Marcheur ; ou le faire venir ici. */
  marcheur(ici: boolean): void;
  /** Tourner autour de ce qu'on regarde, à toute hauteur. */
  orbite(dx: number, dy: number): void;
  /** k > 1 : on s'éloigne. Autour du point (x, y). */
  echelle(k: number, x: number, y: number): void;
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
  let paire: { d: number; a: number; d0: number; tourne: number; y: number; y0: number; x: number; x0: number; mode: 'libre' | 'echelle' | 'temps' | 'regard' | 'orbite' } | null = null;
  let deuxDoigts = false;
  /** Les derniers instants du glissé, pour savoir à quelle vitesse on le lâche. */
  let pas: { x: number; y: number; t: number }[] = [];
  const suivre = (e: PointerEvent) => {
    pas.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    if (pas.length > 12) pas.shift();
  };
  const lacher = (tourne: boolean) => {
    const t = performance.now();
    const q = pas.filter((p) => t - p.t < 110);
    pas = [];
    if (q.length < 2 || q[q.length - 1].t - q[0].t < 8) return;
    const [a, b] = [q[0], q[q.length - 1]];
    const s = (t - a.t) / 1000;
    if (Math.hypot(b.x - a.x, b.y - a.y) / s > 60) r.lancer((b.x - a.x) / s, (b.y - a.y) / s, tourne);
  };
  let droit: { x: number; y: number; bouge: boolean } | null = null;

  const mesurer = () => {
    const [p, q] = [...doigts.values()];
    return { d: Math.max(1, Math.hypot(q.x - p.x, q.y - p.y)), a: Math.atan2(q.y - p.y, q.x - p.x), x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  };
  const oublierToucher = () => {
    if (attente) clearTimeout(attente.id);
    attente = null;
  };

  zone.addEventListener('pointerdown', (e) => {
    pas = [];
    if (e.button === 2) {
      droit = { x: e.clientX, y: e.clientY, bouge: false };
      try { zone.setPointerCapture(e.pointerId); } catch { /* déjà relâché */ }
      return;
    }
    try { zone.setPointerCapture(e.pointerId); } catch { /* doigt déjà levé */ }
    if (doigts.size >= 2) return;
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    clearTimeout(long);
    if (doigts.size === 1) {
      depart = { x: e.clientX, y: e.clientY };
      bouge = faitLong = deuxDoigts = false;
      const debut = performance.now();
      const appuyer = () => {
        // L'image a pris du retard : un glissé attend peut-être son tour, on le laisse passer d'abord.
        if (performance.now() - debut > LONG + 50 && !relance) {
          relance = true;
          long = window.setTimeout(appuyer, 90);
          return;
        }
        faitLong = true;
        oublierToucher();
        r.appuiLong(depart.x, depart.y);
      };
      let relance = false;
      long = window.setTimeout(appuyer, LONG);
    } else {
      deuxDoigts = true;
      const m = mesurer();
      paire = { ...m, d0: m.d, y0: m.y, x0: m.x, tourne: 0, mode: 'libre' };
    }
  });

  zone.addEventListener('pointermove', (e) => {
    if (droit && e.buttons & 2) {
      const [dx, dy] = [e.clientX - droit.x, e.clientY - droit.y];
      if (!droit.bouge && Math.hypot(dx, dy) <= BOUGE) return;
      droit = { x: e.clientX, y: e.clientY, bouge: true };
      suivre(e);
      return r.orbite(dx, dy);
    }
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
        else if (Math.abs(m.x - paire.x0) > 34) paire.mode = 'orbite';
      } else if (paire.mode === 'echelle') r.echelle(paire.d / m.d, m.x, m.y);
      else if (paire.mode === 'orbite') r.orbite(m.x - paire.x, m.y - paire.y);
      else if (paire.mode === 'temps') r.temps(Math.exp(da * 1.5));
      else r.regard((m.y - paire.y) / 170);
      paire.d = m.d;
      paire.a = m.a;
      paire.y = m.y;
      paire.x = m.x;
      return;
    }
    if (deuxDoigts || faitLong) return;
    if (!bouge && Math.hypot(e.clientX - depart.x, e.clientY - depart.y) > BOUGE) {
      bouge = true;
      clearTimeout(long);
      r.saisir(e.clientX - dx, e.clientY - dy);
    }
    if (!bouge) return;
    suivre(e);
    r.glisser(dx, dy, e.clientX, e.clientY);
  });

  const lever = (e: PointerEvent, annule: boolean) => {
    if (!doigts.delete(e.pointerId)) return;
    clearTimeout(long);
    paire = null;
    if (bouge && !annule && !deuxDoigts && !faitLong) lacher(false);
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
  zone.addEventListener('pointerup', (e) => {
    if (e.button === 2 && droit) {
      const d = droit;
      droit = null;
      if (d.bouge) lacher(true);
      else r.appuiLong(e.clientX, e.clientY);
      return;
    }
    lever(e, false);
  });
  zone.addEventListener('pointercancel', (e) => lever(e, true));

  zone.addEventListener('contextmenu', (e) => e.preventDefault());
  zone.addEventListener('wheel', (e) => {
    e.preventDefault();
    const d = (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 30 : 1);
    const pas = Math.max(-120, Math.min(120, d));
    if (e.altKey) r.regard(pas * 0.0025);
    else if (e.shiftKey) r.temps(Math.exp(-pas * 0.004));
    else r.echelle(Math.exp(pas * 0.0032), e.clientX, e.clientY);
  }, { passive: false });

  addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).closest?.('[role=slider], button')) {
      if (e.key === 'Escape') r.fermer();
      return;
    }
    const [cx, cy] = [innerWidth / 2, innerHeight / 2];
    const aller = (dx: number, dy: number) => {
      if (e.shiftKey) return r.orbite(dx, dy);
      r.saisir(cx, cy);
      r.glisser(dx, dy, cx + dx, cy + dy);
    };
    const actions: Record<string, () => void> = {
      ArrowLeft: () => aller(40, 0), ArrowRight: () => aller(-40, 0), ArrowUp: () => aller(0, 40), ArrowDown: () => aller(0, -40),
      '+': () => r.echelle(0.7, cx, cy), '=': () => r.echelle(0.7, cx, cy), '-': () => r.echelle(1.43, cx, cy), ',': () => r.temps(0.5), '.': () => r.temps(2), ';': () => r.temps(2),
      ' ': r.pause, a: r.basculer, A: r.basculer, m: () => r.marcheur(false), M: () => r.marcheur(e.shiftKey), Enter: r.oeil, Escape: r.fermer,
    };
    const f = actions[e.key];
    if (!f || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    f.call(r);
  });
}
