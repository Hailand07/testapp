import type { Humanite } from './squelette';

/**
 * Les dessins des boutons. Un geste se dessine tout seul : on prend la vraie pose du corps à cet instant, vue sous un angle, et on trace ses membres.
 * Le reste (l'œil, la lune…) est dessiné ici à la main. Aucune image à charger, aucune police.
 */
interface Vue { clip: string; f: number; /** Angle de vue (rad) : 0 de face, −π/2 de profil, tourné vers la droite. */ a: number; /** Tracé ajouté, dans la boîte 0–48. */ plus?: string; /** Place du corps dans la boîte : marge, décalage. */ marge?: number; dx?: number; dy?: number; tete?: number; jupe?: boolean; /** Cadré sur le haut du corps : ce sont les bras qui parlent. */ buste?: boolean; /** Bascule du corps (degrés). */ tourne?: number; /** Ce que tient sa main, dessiné avec lui. */ tient?: 'couteau' | 'lance' | 'arc' | 'javelot' }
const P = -Math.PI / 2;
const fleche = (x: number, y: number, bas = false) => `<path d="M${x - 4} ${y}l4 ${bas ? 4 : -4} 4 ${bas ? -4 : 4}" stroke-width="2.6"/>`;
const CORPS = {
  saut: { clip: 'saut_course', f: 0.48, a: P + 0.25, dy: -3, marge: 6, plus: '<path d="M13 45h22" stroke-width="2.4" opacity=".55"/>' },
  vol: { clip: 'file', f: 0.2, a: P + 0.25, marge: 2, tourne: -28, plus: '<path d="M20 41h12M27 35h12" stroke-width="2.4" opacity=".55"/>' },
  debout: { clip: 'repos', f: 0, a: 0.35, marge: 4, dx: -5, plus: fleche(39, 24) },
  accroupi: { clip: 'bas', f: 0, a: P + 0.35, marge: 8, dy: 4, plus: fleche(24, 4, true) },
  rampe: { clip: 'rampe', f: 0.3, a: P + 0.3, marge: 3, dy: 3, plus: '<path d="M8 43h32" stroke-width="2.4" opacity=".55"/>' },
  cueille: { clip: 'cueille', f: 0.42, a: P + 0.25, marge: 6 }, mange: { clip: 'mange', f: 0.24, a: P + 0.35, buste: true, marge: 6 },
  court: { clip: 'course', f: 0.1, a: P + 0.15, marge: 4 },
  frappe: { clip: 'coup_g', f: 0.46, a: P + 0.2, buste: true, marge: 5 },
  lance: { clip: 'lance', f: 0.42, a: P + 0.1, marge: 6, dy: 2, plus: '<path d="M37 5l5-1 3 4-3 4-5-1-2-3z" fill="currentColor" stroke="none"/>' },
  poignarde: { clip: 'poignarde', f: 0.21, a: P + 0.2, buste: true, marge: 7, dx: -3, tient: 'couteau' }, pique: { clip: 'pique', f: 0.31, a: P + 0.15, marge: 9, dx: -5, tient: 'lance' },
  tire: { clip: 'arc', f: 0.5, a: P + 0.1, buste: true, marge: 9, tient: 'arc' }, javelot: { clip: 'lance', f: 0.24, a: P + 0.15, marge: 7, dy: 2, tient: 'javelot' },
  garde: { clip: 'garde', f: 0, a: P + 0.45, buste: true, marge: 5, dx: -3, plus: '<path d="M41 10q6 14 0 28" stroke-width="2.6"/>' },
  ramasse: { clip: 'ramasse', f: 0.42, a: P + 0.25, marge: 7, dy: 1, plus: '<path d="M38 38l4-2 4 3-1 4h-7l-2-3z" fill="currentColor" stroke="none"/>' },
  taille: { clip: 'taille', f: 0.5, a: P + 0.35, buste: true, marge: 6, plus: '<path d="M40 9l3 5M45 17l-5 1M34 8l1 5" stroke-width="2.4"/>' }, noue: { clip: 'noue', f: 0.45, a: P + 0.5, buste: true, marge: 6 },
  dort: { clip: 'couche', f: 0, a: P + 0.2, marge: 3, dy: 9, plus: '<path d="M24 25V9" stroke-width="2.6"/><path d="M20 12l4-4 4 4" stroke-width="2.6"/>' },
  reveil: { clip: 'releve', f: 0.45, a: P + 0.3, marge: 6, dy: 3, plus: fleche(38, 12) },
  siege: { clip: 'siege', f: 0, a: P + 0.3, marge: 5, plus: '<path d="M9 31h17M12 31v12M23 31v12" stroke-width="2.600"/>' }, assis: { clip: 'assis', f: 0, a: P + 0.35, marge: 5 }, prie: { clip: 'prie', f: 0, a: P + 0.3, marge: 6 },
  couche: { clip: 'couche', f: 0, a: P + 0.3, marge: 3 }, salue: { clip: 'salue', f: 0.3, a: 0.1, buste: true, marge: 5, dx: 3, plus: '<path d="M7 9q-3 5 0 10M12 12q-1.500 3 0 5" stroke-width="2.2"/>' }, applaudit: { clip: 'applaudit', f: 0.25, a: P + 0.4, buste: true, marge: 6, dx: -3, plus: '<path d="M40 14l4-3M42 21h5M40 28l4 3" stroke-width="2.2"/>' },
  danse: { clip: 'danse', f: 0.6, a: 0.5, marge: 4 }, bras_croises: { clip: 'bras_croises', f: 0, a: 0.2, buste: true, marge: 5 }, refuse: { clip: 'refuse', f: 0.4, a: 0.2, buste: true, marge: 6, dx: -4, plus: '<path d="M36 7l7 7M43 7l-7 7" stroke-width="3"/>' }, perplexe: { clip: 'perplexe', f: 0.45, a: 0.2, buste: true, marge: 6, dx: -3, plus: '<path d="M35 9q0-4 4-4t4 4q0 2-2.500 3.500-1.500 1-1.500 3M39 20v.1" stroke-width="2.6"/>' },
  pouvoir: { clip: 'pouvoir', f: 0.3, a: P + 0.35, buste: true, marge: 5, dx: -3, plus: '<path d="M43 8v7M39.5 11.500h7M41 26v4M39 28h4" stroke-width="2"/>' },
  homme: { clip: 'repos', f: 0, a: 0, marge: 4 }, femme: { clip: 'repos', f: 0, a: 0, marge: 5, jupe: true }, enfant: { clip: 'repos', f: 0, a: 0, marge: 9, dy: 5, tete: 1.35 },
} satisfies Record<string, Vue>;
const DESSINS = {
  monter: '<path d="M24 39V11M12 22l12-12 12 12"/>', descendre: '<path d="M24 9v28M12 26l12 12 12-12"/>',
  autour: '<path d="M12 25q12-14 24 0-12 14-24 0z" stroke-width="3"/><circle cx="24" cy="25" r="3.500" fill="currentColor" stroke="none"/><path d="M9 14Q24 2 39 14M39 6v8.500h-8.500M39 36Q24 47 9 36M9 44v-8.500h8.500" stroke-width="3" fill="none"/>',
  oeil: '<path d="M5 24q19-24 38 0-19 24-38 0z" stroke-width="3"/><circle cx="24" cy="24" r="5.500" fill="currentColor" stroke="none"/>',
  epaule: '<circle cx="17" cy="16" r="6.500" fill="currentColor" stroke="none"/><path d="M6 40q0-14 11-14t11 14z" fill="currentColor" stroke="none"/><path d="M34 13h9v9M43 13l-9 9" stroke-width="2.800"/>',
  aide: '<path d="M16 17q0-9 8.500-9t8.500 8q0 5-5 7.500-3.500 2-3.500 6"/><circle cx="24.500" cy="38" r="2.800" fill="currentColor" stroke="none"/>',
  pierre: '<path d="M11 31l5-13 13-5 10 9-2 12-13 4z" fill="currentColor" stroke-width="2"/>',
  couteau: '<path d="M9 39l11-11" stroke-width="7"/><path d="M19 23l6 6Q38 19 40 8 28 11 19 23z" fill="currentColor" stroke-width="2"/>',
  epieu: '<path d="M7 41l25-25" stroke-width="3.500"/><path d="M29 14l5 5 9-14z" fill="currentColor" stroke-width="2"/>',
  arc: '<path d="M13 6Q42 10 42 35" stroke-width="4"/><path d="M13 6l29 29" stroke-width="1.600"/><path d="M10 38l22-22M32 23v-7h-7" stroke-width="2.600"/>',
  fleche: '<path d="M9 39l28-28M39 19V9H29M9 32v7h7M14 27v7h7" stroke-width="3"/>',
  pose: '<path d="M24 6v18M16 17l8 8 8-8M9 40h30" stroke-width="4"/>',
  menu: '<circle cx="11" cy="24" r="3.800" fill="currentColor" stroke="none"/><circle cx="24" cy="24" r="3.800" fill="currentColor" stroke="none"/><circle cx="37" cy="24" r="3.800" fill="currentColor" stroke="none"/>',
  fermer: '<path d="M13 13l22 22M35 13L13 35"/>',
  sac: '<path d="M10 19q14-9 28 0l3 17q-17 9-34 0z" fill="currentColor" stroke-width="2"/><path d="M15 17Q17 5 24 5t9 12" stroke-width="3"/><path d="M11 26q13 7 26 0" stroke="var(--fond, #14161f)" stroke-width="2.200"/>',
  branche: '<path d="M7 37L39 13" stroke-width="5"/><path d="M22 26l-3-12M29 20l11 5" stroke-width="3"/>',
  fruit: '<path d="M24 17q-4-4-9-2-7 3-5 13 3 13 10 13 2 0 4-1 2 1 4 1 7 0 10-13 2-10-5-13-5-2-9 2z" fill="currentColor" stroke-width="2"/><path d="M24 16q0-6 4-10" stroke-width="3"/>',
  fibre: '<path d="M24 42Q20 22 9 9M24 42Q24 20 24 6M24 42Q28 22 39 9" stroke-width="3.400"/><path d="M16 33h16" stroke-width="3.400"/>',
  flamme: '<path d="M24 4q3 9 9 15 6 7 3 15-4 10-13 10T11 34q-2-9 5-15 0 5 4 7-1-12 4-22z" fill="currentColor" stroke-width="2"/><path d="M24 41q-7-2-5-9 3-3 5-8 6 6 6 11 0 5-6 6z" fill="var(--fond, #14161f)" stroke="none"/>',
  pioche: '<path d="M12 42L29 13" stroke-width="4.500"/><path d="M7 17Q20 2 43 14l-3 5Q27 10 11 21z" fill="currentColor" stroke-width="2"/>',
  motte: '<path d="M4 38Q12 21 20 18q8-4 14 5 6 6 10 15z" fill="currentColor" stroke-width="2"/><path d="M16 29l3 3M27 26l3 3M24 34l2 2" stroke="var(--fond, #14161f)" stroke-width="2.600"/>',
  sable: '<path d="M4 38L24 15l20 23z" fill="currentColor" stroke-width="2"/><path d="M21 25h.1M27 30h.1M18 32h.1M31 35h.1M24 36h.1" stroke="var(--fond, #14161f)" stroke-width="3.200"/>',
  argile: '<path d="M8 27Q8 11 25 10q16 1 15 17-2 12-17 12Q9 39 8 27z" fill="currentColor" stroke-width="2"/><path d="M15 25q5-6 9 0t9-1" stroke="var(--fond, #14161f)" stroke-width="2.600"/>',
  hache: '<path d="M10 42L31 12" stroke-width="4.500"/><path d="M22 10l15 10q7-4 6-14Q32 0 22 10z" fill="currentColor" stroke-width="2"/>',
  baton: '<path d="M7 41L37 11" stroke-width="5"/><path d="M34 9l5 5 4-9z" fill="currentColor" stroke-width="2"/>',
  buche: '<path d="M9 21h25v15H9z" fill="currentColor" stroke-width="3"/><ellipse cx="35" cy="28.500" rx="5" ry="8" fill="var(--fond, #14161f)" stroke-width="3"/><path d="M18 21l-4-9" stroke-width="4"/>',
  vert: '<path d="M7 41L38 9" stroke-width="3.600"/><path d="M17 31Q7 29 6 18q11 1 11 13zM27 21Q18 17 19 7q10 3 8 14zM22 27q11 1 14 10-11 3-14-10z" fill="currentColor" stroke-width="2"/>',
  eclat: '<path d="M10 39L19 11 33 6l5 14-12 18z" fill="currentColor" stroke-width="2"/><path d="M19 12l5 14-13 12M24 26l13-6" stroke="var(--fond, #14161f)" stroke-width="2.200"/>',
  taillant: '<path d="M8 25Q12 9 26 8t14 13L31 40 14 37z" fill="currentColor" stroke-width="2"/><path d="M9 26l13-2 9 15M22 24l8-15" stroke="var(--fond, #14161f)" stroke-width="2.200"/>',
  viande: '<path d="M8 24Q8 11 22 10q17-1 18 12 1 8-8 9-6 1-9 6-15 2-15-13z" fill="currentColor" stroke-width="2"/><circle cx="19" cy="22" r="4.500" fill="var(--fond, #14161f)" stroke="none"/><path d="M30 31l8 8" stroke-width="5"/>',
  cuite: '<path d="M9 19Q9 8 22 8q16 0 17 10 0 7-8 8-6 0-9 4-13 1-13-11z" fill="currentColor" stroke-width="2"/><path d="M16 14l4 9M25 12l4 10" stroke="var(--fond, #14161f)" stroke-width="2.600"/><path d="M11 42q4-4 0-8M24 43q4-4 0-8M37 42q4-4 0-8" stroke-width="3"/>',
  peau: '<path d="M24 5q4 0 5 6l11-3-4 11q-2 5 0 10l4 11-11-3q-5 8-10 0L8 40l4-11q2-5 0-10L8 8l11 3q1-6 5-6z" fill="currentColor" stroke-width="2"/>',
  panse: '<path d="M10 32L32 10a7 7 0 0 1 9 9L19 41a7 7 0 0 1-9-9z" fill="currentColor" stroke-width="2"/><path d="M19 23l9 9M24 18l9 9" stroke="var(--fond, #14161f)" stroke-width="3"/>',
  globe: '<circle cx="24" cy="24" r="17" stroke-width="3"/><path d="M7 24h34M24 7q-11 17 0 34M24 7q11 17 0 34" stroke-width="2.400"/><path d="M33 4q-7 0-7 7 0 5 7 12 7-7 7-12 0-7-7-7z" fill="currentColor" stroke="var(--fond, #14161f)" stroke-width="2"/>',
  planche: '<path d="M6 31L30 8l12 9-24 23z" fill="currentColor" stroke-width="2"/><path d="M15 31l19-17M21 34l10-10" stroke="var(--fond, #14161f)" stroke-width="2"/>',
  polie: '<path d="M9 30Q9 12 27 8q13 2 12 15-3 15-17 17Q9 39 9 30z" fill="currentColor" stroke-width="2"/><path d="M17 29q2-11 12-13" stroke="var(--fond, #14161f)" stroke-width="2.600"/>',
  four: '<path d="M13 42Q14 20 19 8h10q5 12 6 34z" fill="currentColor" stroke-width="2"/><path d="M20 42v-6q0-4 4-4t4 4v6" fill="var(--fond, #14161f)" stroke="none"/><path d="M21 5q3-3 1-5M27 5q3-2 1-5" stroke-width="2.400"/>',
  forge: '<path d="M8 15h22q4 0 11 2-3 7-12 8l2 7h-14l2-7Q9 24 8 15z" fill="currentColor" stroke-width="2"/><path d="M12 36h26v6H12z" fill="currentColor" stroke-width="2"/><path d="M30 9l5-5M37 11l5-3M25 7V2" stroke-width="2.600"/>',
  soufflet: '<path d="M4 17l22-7q8 8 8 14t-8 14L4 31z" fill="currentColor" stroke-width="2"/><path d="M34 24h11M4 24h22" stroke-width="3.600"/><path d="M11 24h18" stroke="var(--fond, #14161f)" stroke-width="2.600"/>',
  minerai: '<path d="M8 33l5-15 14-6 12 9-1 14-15 6z" fill="currentColor" stroke-width="2"/><path d="M19 21l6 2-2 6-6-1zM29 27l5 1-2 5z" fill="var(--fond, #14161f)" stroke="none"/>',
  charbon: '<path d="M7 34l9-15 12 3-6 17zM24 20l8-10 9 9-6 14-7 1z" fill="currentColor" stroke-width="2"/>',
  brique: '<path d="M5 21l12-7h26v13l-11 8H5z" fill="currentColor" stroke-width="2"/><path d="M6 21h26v13M32 21l10-7" stroke="var(--fond, #14161f)" stroke-width="2.200"/>',
  pot: '<path d="M16 7h16l-2 6q10 5 10 15 0 12-10 14H18Q8 40 8 28q0-10 10-15z" fill="currentColor" stroke-width="2"/>',
  potplein: '<path d="M16 7h16l-2 6q10 5 10 15 0 12-10 14H18Q8 40 8 28q0-10 10-15z" fill="currentColor" stroke-width="2"/><path d="M12 25q4-3 8 0t8 0 8 0" stroke="var(--fond, #14161f)" stroke-width="2.800"/>',
  laboratoire: '<path d="M18 5h12M20 5v13L8 39q-1 4 3 4h26q4 0 3-4L28 18V5" stroke-width="3.200"/><path d="M14.500 30h19l5 9q0 2-2 2h-25q-2 0-2-2z" fill="currentColor" stroke="none"/>',
  armurerie: '<path d="M10 38L36 12l5-6-1 9-25 28z" fill="currentColor" stroke-width="2"/><path d="M8 30l11 11M12 36l-7 7" stroke-width="4"/>',
  pistolet: '<path d="M8 15h31v8H22l-2 5h-4l-3 12H6l4-17z" fill="currentColor" stroke-width="2"/><path d="M22 23v5h-5" stroke-width="2.400"/>',
  fusil: '<path d="M4 34l12-9 6-1 20-15 2 3-19 15-3 6-4 1-1-3-9 9z" fill="currentColor" stroke-width="2"/>',
  mitraillette: '<path d="M3 20l11-3h21v6h-9l1 12h-6l-2-12h-3l-2 8h-5l2-8-8 4z" fill="currentColor" stroke-width="2"/><path d="M35 20h9" stroke-width="3.500"/>',
  tromblon: '<path d="M4 36l11-11 17-12 8-8 5 9-10 4-16 11-4 1-7 9z" fill="currentColor" stroke-width="2"/>',
  charge: '<path d="M13 20l9-5 9 5 2 12-6 9H16l-6-9z" fill="currentColor" stroke-width="2"/><path d="M22 15c0-7 6-9 10-6" stroke-width="3"/><path d="M36 4l1 4 4 1-4 2-1 4-1-4-4-1" stroke-width="2"/>',
  feu: '<path d="M4 20h22v8H4z" fill="currentColor" stroke-width="2"/><path d="M31 24h13M30 17l9-7M30 31l9 7" stroke-width="3.500"/>',
  vise: '<circle cx="24" cy="24" r="12" stroke-width="3"/><path d="M24 5v11M24 32v11M5 24h11M32 24h11" stroke-width="3"/>',
  son: '<path d="M7 18h8l11-9v30l-11-9H7z" fill="currentColor" stroke-width="2"/><path d="M32 17q5 7 0 14M37 12q9 12 0 24" stroke-width="3"/>',
  muet: '<path d="M7 18h8l11-9v30l-11-9H7z" fill="currentColor" stroke-width="2"/><path d="M32 19l10 10M42 19L32 29" stroke-width="3"/>',
  recharge: '<path d="M38 19A15 15 0 1 0 39 27" stroke-width="3.500"/><path d="M40 9v11H29" stroke-width="3.500"/><path d="M21 31V20l3-4 3 4v11z" fill="currentColor" stroke-width="1.500"/>',
  orage: '<path d="M10 28l8-16 9-5 10 9 2 14-9 11H17z" stroke-width="2.800"/><path d="M27 12l-9 13h7l-4 12 11-15h-7z" fill="currentColor" stroke-width="1.500"/>',
  balles: '<path d="M8 40V22q0-7 4-11 4 4 4 11v18zM20 40V22q0-7 4-11 4 4 4 11v18zM32 40V22q0-7 4-11 4 4 4 11v18z" fill="currentColor" stroke-width="2"/>',
  masse: '<path d="M8 41L27 20" stroke-width="4.500"/><path d="M24 13l9-7 9 9-7 9-9-1z" fill="currentColor" stroke-width="2"/>',
  cendre: '<path d="M5 38q9-3 13-11 6-6 12 1 4 8 13 10z" fill="currentColor" stroke-width="2"/><path d="M22 18q-5-5 0-9 4-3 1-6" stroke-width="2.800"/>',
  vider: '<path d="M8 12l9-6 5 8 13 3a3 3 0 0 1 1 5L20 34a3 3 0 0 1-5-2l1-13z"/><path d="M8 21v5M6 32v5M11 38v4"/>',
  allumette: '<path d="M6 42L25 23" stroke-width="4"/><path d="M31 4q1 6 6 10 4 5 1 10-4 5-9 4-6-2-6-8 0-4 4-7 0 3 2 4 0-7 2-13z" fill="currentColor" stroke-width="2"/>',
  verre: '<path d="M9 30L16 11l17-4 7 16-8 17-15 1z" stroke-width="3"/><path d="M16 11l8 13 16-1M24 24l-7 17M24 24l9-17" stroke-width="2"/>',
  sel: '<path d="M10 20l10-5 10 5v11l-10 5-10-5zM10 20l10 5 10-5M20 25v11" stroke-width="2.800"/><path d="M32 33l5-2.500 5 2.500v5.500l-5 2.500-5-2.500z" fill="currentColor" stroke-width="2"/>',
  fil: '<path d="M7 41L41 7l-6 15L17 39z" fill="currentColor" stroke-width="2"/><path d="M28 6l-4 4M20 13l-4 4M12 21l-4 4" stroke-width="2.800"/>',
  points: '<path d="M10 36L20 12l18 10z" stroke-width="2.600"/><circle cx="10" cy="36" r="5" fill="currentColor" stroke="none"/><circle cx="20" cy="12" r="5" fill="currentColor" stroke="none"/><circle cx="38" cy="22" r="5" fill="currentColor" stroke="none"/>',
  courant: '<path d="M27 4L11 27h11l-3 17 18-25H25z" fill="currentColor" stroke-width="2"/>',
  cahier: '<path d="M10 7h26v34H10zM16 7v34" stroke-width="3"/><path d="M21 16h10M21 23h10M21 30h6" stroke-width="2.600"/>',
  lingot: '<path d="M4 35l6-13h28l6 13z" fill="currentColor" stroke-width="2"/><path d="M14 17h20" stroke-width="3.200"/>',
  etabli: '<path d="M5 13h38v7H5z" fill="currentColor" stroke-width="2"/><path d="M11 21L8 41M37 21l3 20M11 31h26" stroke-width="4"/>',
  lit: '<path d="M8 26q0-6 7-6 6 0 7 5h13q6 0 6 6v2H8z" fill="currentColor" stroke-width="2"/><path d="M7 13v26M41 27v12M7 34h34" stroke-width="3.4"/>',
  coffre: '<path d="M7 20h34v20H7z" fill="currentColor" stroke-width="2"/><path d="M8 18l4-9h24l4 9z" fill="currentColor" stroke-width="2"/><path d="M8 20h32M24 17v9" stroke="var(--fond, #14161f)" stroke-width="2.600"/>',
  affute: '<path d="M6 36h36" stroke-width="6"/><path d="M12 28L36 8l5 6-20 15z" fill="currentColor" stroke-width="2"/>',
  volume: '<path d="M24 5L41 14V33L24 43L7 33V14zM7 14L24 23L41 14M24 23V43" stroke-width="2.6"/>',
  face: '<path d="M24 5L41 14V33L24 43L7 33V14zM7 14L24 23L41 14M24 23V43" stroke-width="2.6"/><path d="M7 14L24 23V43L7 33z" fill="currentColor" stroke="none"/>', profil: '<path d="M24 5L41 14V33L24 43L7 33V14zM7 14L24 23L41 14M24 23V43" stroke-width="2.6"/><path d="M41 14L24 23V43L41 33z" fill="currentColor" stroke="none"/>', dessus: '<path d="M24 5L41 14V33L24 43L7 33V14zM7 14L24 23L41 14M24 23V43" stroke-width="2.6"/><path d="M24 5L41 14L24 23L7 14z" fill="currentColor" stroke="none"/>',
  gomme: '<path d="M7 30L27 9L41 22L24 40H16z" stroke-width="3"/><path d="M17 20L31 33L24 40H16L7 30z" fill="currentColor" stroke="none"/>', miroir: '<path d="M24 6v36" stroke-width="2.4" stroke-dasharray="4 4"/><path d="M18 14v20L5 34z" fill="currentColor" stroke-width="2"/><path d="M30 14v20L43 34z" stroke-width="2.6"/>',
  moins: '<path d="M11 24h26" stroke-width="4"/>', plus: '<path d="M11 24h26M24 11v26" stroke-width="4"/>', annuler: '<path d="M16 9L7 18l9 9M8 18h20q12 0 12 11t-12 11H18" stroke-width="3.4"/>', cadrer: '<path d="M7 17V7h10M31 7h10v10M41 31v10H31M17 41H7V31" stroke-width="3.4"/><path d="M17 17h14v14H17z" fill="currentColor" stroke="none"/>',
  modeles: '<path d="M6 7h15v15H6zM27 7h15v15H27zM6 27h15v15H6z" stroke-width="3"/><path d="M34.500 28v13M28 34.500h13" stroke-width="3"/>', poids: '<path d="M12 20h24l6 21H6z" fill="currentColor" stroke-width="2"/><circle cx="24" cy="12" r="5.500" stroke-width="3.400"/>',
  equerre: '<path d="M8 7v33h33z" stroke-width="3.400"/><path d="M16 27v5h5z" stroke-width="2.600"/><path d="M27 9l12 12-4 1-9-9z" fill="currentColor" stroke-width="2"/>',
  vent: '<path d="M5 17h23a6 6 0 1 0-6-6M5 25h32a6 6 0 1 1-6 6M5 33h15a5 5 0 1 1-5 5" stroke-width="3.6"/>', salle: '<path d="M8 8h32v32H28M20 40H8V8" stroke-width="4.6"/><path d="M20 40a9 9 0 0 1 8-8" stroke-width="2.4"/>', mur: '<path d="M5 13h38v22H5z" stroke-width="3"/><path d="M5 24h38M18 13v11M31 13v11M12 24v11M25 24v11M37 24v11" stroke-width="2.4"/>', porte: '<path d="M11 42V6h26v36" stroke-width="3.4"/><path d="M17 42V12h14v30z" fill="currentColor" stroke="none"/><path d="M27 27v3" stroke="var(--fond, #14161f)" stroke-width="3"/>',
  fenetre: '<path d="M8 9h32v28H8z" stroke-width="3.4"/><path d="M24 9v28M8 23h32M5 41h38" stroke-width="2.8"/>', toit: '<path d="M4 26L24 9l20 17" stroke-width="4"/><path d="M11 26v14h26V26" stroke-width="2.8"/>', escalier: '<path d="M6 40h9v-9h9v-9h9v-9h9v27z" fill="currentColor" stroke-width="2"/>',
  plan: '<path d="M7 8h34v32H7z" stroke-width="3.4"/><path d="M7 24h14M27 24h14M24 8v10" stroke-width="3"/>', reglages: '<path d="M7 14h34M7 24h34M7 34h34" stroke-width="2.8"/><path d="M15 9v10M31 19v10M20 29v10" stroke-width="5"/>', maison: '<path d="M5 24L24 7l19 17" stroke-width="3.6"/><path d="M10 23v18h28V23L24 11z" fill="currentColor" stroke="none"/><path d="M20 41V29h8v12z" fill="var(--fond, #14161f)" stroke="none"/>',
  corde: '<ellipse cx="24" cy="26" rx="15" ry="11" stroke-width="5"/><ellipse cx="24" cy="24" rx="7" ry="4.500" stroke-width="3"/><path d="M37 32q7 2 5 10" stroke-width="4"/>',
  ranger: '<path d="M8 24q16-6 32 0l2 17q-18 5-36 0z" fill="currentColor" stroke-width="2"/><path d="M24 4v13M17 11l7 7 7-7" stroke-width="3.600"/>',
  coeur: '<path d="M24 40Q7 28 7 17q0-9 8-9 6 0 9 6 3-6 9-6 8 0 8 9 0 11-17 23z" fill="currentColor" stroke-width="2"/>',
  thermo: '<path d="M20 28V10a4 4 0 0 1 8 0v18a8 8 0 1 1-8 0z" stroke-width="3"/><circle cx="24" cy="34" r="4" fill="currentColor" stroke="none"/><path d="M24 32V18" stroke-width="3.400"/>',
  souffle: '<path d="M6 18h22q6 0 6-5t-5-5q-4 0-5 4M6 26h31q6 0 6 6t-6 6q-5 0-6-5M6 34h16" stroke-width="3.400"/>',
  sommeil: '<path d="M31 7a18 18 0 1 0 10 26A16 16 0 0 1 31 7z" fill="currentColor" stroke="none"/>',
  goutte: '<path d="M24 6q13 16 13 24a13 13 0 0 1-26 0q0-8 13-24z" fill="currentColor" stroke-width="2"/>',
  lune: '<path d="M31 7a18 18 0 1 0 10 26A16 16 0 0 1 31 7z" fill="currentColor" stroke="none"/>', terre: '<circle cx="24" cy="24" r="16" stroke-width="3"/><path d="M24 14v17M17.500 25l6.500 6.500 6.500-6.500" stroke-width="3"/>',
  soleil: '<circle cx="24" cy="24" r="8" fill="currentColor" stroke="none"/><path d="M24 5v5M24 38v5M5 24h5M38 24h5M10.500 10.500l3.500 3.500M34 34l3.500 3.500M37.500 10.500L34 14M14 34l-3.500 3.500" stroke-width="3"/>',
  axiome: '<path d="M24 6L42 38H6zM24 6v32M15 22l27 16M33 22L6 38" stroke-width="2"/>',
  apparence: '<circle cx="18" cy="15" r="6" fill="currentColor" stroke="none"/><path d="M8 40q0-15 10-15t10 15z" fill="currentColor" stroke="none"/><circle cx="33" cy="12" r="5.500" stroke-width="2.400"/><path d="M31 22.500q10-1 10 15.500h-8" stroke-width="2.400"/>',
};
export type Picto = keyof typeof CORPS | keyof typeof DESSINS;

const boite = (s: string) => `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${s}</svg>`;
/** Rend de quoi dessiner n'importe quel bouton. */
export function pictos(m: Humanite): (n: Picto) => string {
  const faits = new Map<Picto, string>();
  return (n) => {
    let s = faits.get(n);
    if (!s) { s = boite(n in DESSINS ? DESSINS[n as keyof typeof DESSINS] : tracer(m, CORPS[n as keyof typeof CORPS])); faits.set(n, s); }
    return s;
  };
}
function tracer(m: Humanite, v: Vue): string {
  const c = m.corps.homme;
  c.prendre(m.mv.lire(v.clip, v.f, m.mv.pose()));
  const [k, s] = [Math.cos(v.a), Math.sin(v.a)];
  /** À l'écran (y vers le bas), et la profondeur. */
  const J = (nom: string): [number, number, number] => { const [x, y, z] = c.joint(nom); return [-z * k - x * s, -y, x * k - z * s]; };
  const milieu = (a: number[], b: number[]) => a.map((x, i) => (x + b[i]) / 2);
  const cou = J('neck_01'), tete = J('head');
  const crane = tete.map((x, i) => x + (tete[i] - cou[i]) * 0.75);
  const R = 0.135 * (v.tete ?? 1);
  const [eg, ed, hg, hd] = [J('upperarm_l'), J('upperarm_r'), J('thigh_l'), J('thigh_r')];
  const membres = (['l', 'r'] as const).flatMap((q) => [
    { p: [J(`upperarm_${q}`), J(`lowerarm_${q}`), J(`hand_${q}`)], e: 0.105 }, { p: [J(`thigh_${q}`), J(`calf_${q}`), J(`foot_${q}`), J(`ball_${q}`)], e: 0.135 },
  ]).sort((a, b) => a.p[1][2] - b.p[1][2]);
  const tout = [...membres.flatMap((x) => (v.buste && x.e > 0.11 ? [milieu(x.p[0], x.p[1])] : x.p)), [crane[0] - R, crane[1] - R], [crane[0] + R, crane[1] + R]];
  const [x0, x1, y0, y1] = [Math.min(...tout.map((q) => q[0])), Math.max(...tout.map((q) => q[0])), Math.min(...tout.map((q) => q[1])), Math.max(...tout.map((q) => q[1]))];
  const g = (48 - 2 * (v.marge ?? 4)) / Math.max(x1 - x0, y1 - y0, v.buste ? 0.7 : 0.9);
  const X = (q: number[]) => `${(24 + (v.dx ?? 0) + (q[0] - (x0 + x1) / 2) * g).toFixed(1)} ${(24 + (v.dy ?? 0) + (q[1] - (y0 + y1) / 2) * g).toFixed(1)}`;
  const ligne = (p: number[][], e: number, o = 1) => `<path d="M${p.map(X).join('L')}" stroke-width="${(e * g).toFixed(1)}"${o < 1 ? ` opacity="${o}"` : ''}/>`;
  // Les membres du fond sont plus pâles : la pose se lit d'un coup d'œil.
  if (v.buste) for (const x of membres) if (x.e > 0.11) x.p = [x.p[0], milieu(x.p[0], x.p[1]) as [number, number, number]];
  const fond = membres.slice(0, 2), devant = membres.slice(2);
  const bas = milieu(hg, hd);
  const jupe = v.jupe ? `<path d="M${X([bas[0], bas[1] - 0.12])}L${X([bas[0] - 0.27, bas[1] + 0.36])}L${X([bas[0] + 0.27, bas[1] + 0.36])}z" fill="currentColor" stroke-width="2"/>` : '';
  const profil = Math.abs(k) < 0.8;
  // Un bras devant le corps se détache par un liseré de la couleur du bouton.
  const lisere = (x: { p: number[][]; e: number }) => (v.buste && x.e < 0.11 ? ligne(x.p, x.e + 0.09).replace('<path', '<path style="stroke:var(--fond, #ece8dc)"') : '');
  const corps = fond.map((x) => ligne(x.p, x.e, profil ? 0.5 : 1)).join('')
    + `<path d="M${[eg, ed, hd, hg].map(X).join('L')}z" fill="currentColor" stroke-width="${(0.13 * g).toFixed(1)}"/>` + ligne([milieu(eg, ed), bas], 0.2) + jupe
    + devant.map((x) => lisere(x) + ligne(x.p, x.e)).join('')
    + `<circle cx="${X(crane).split(' ')[0]}" cy="${X(crane).split(' ')[1]}" r="${(R * g).toFixed(1)}" fill="currentColor" stroke="none"/>`;
  const arme = v.tient ? tenir(v.tient, J, X, g) : '';
  return arme + (v.tourne ? `<g transform="rotate(${v.tourne} 24 24)">${corps}</g>` : corps) + (v.plus ?? '');
}
/** Ce qu'il tient, là où sont vraiment ses mains. */
function tenir(quoi: NonNullable<Vue['tient']>, J: (n: string) => number[], X: (q: number[]) => string, g: number): string {
  const [d, l] = [J('middle_01_r'), J('middle_01_l')], trait = (a: number[], b: number[], e: number) => `<path d="M${X(a)}L${X(b)}" stroke-width="${(e * g).toFixed(1)}"/>`;
  const u = [l[0] - d[0], l[1] - d[1]], n = Math.hypot(...u) || 1, x = [u[0] / n, u[1] / n], va = (a: number[], k: number, h = 0) => [a[0] + x[0] * k - x[1] * h, a[1] + x[1] * k + x[0] * h];
  const pointe = (a: number[], w: number, h: number) => `<path d="M${X([a[0], a[1] - h])}L${X([a[0] + w, a[1]])}L${X([a[0], a[1] + h])}z" fill="currentColor" stroke-width="1"/>`;
  if (quoi === 'couteau') return trait(d, [d[0] + 0.1, d[1]], 0.05) + pointe([d[0] + 0.1, d[1]], 0.26, 0.05);
  if (quoi === 'lance') { const a = va(d, -0.35), b = va(l, 0.4); return trait(a, b, 0.045) + pointe(b, 0.2, 0.06); }
  if (quoi === 'javelot') { const a = [d[0] - 0.55, d[1] + 0.04], b = [d[0] + 0.6, d[1] - 0.1]; return trait(a, b, 0.045) + pointe(b, 0.2, 0.06); }
  const [h, b, m] = [va(l, -0.2, -0.62), va(l, -0.2, 0.62), va(l, 0.17)];
  return `<path d="M${X(h)}Q${X(m)} ${X(b)}" stroke-width="${(0.06 * g).toFixed(1)}"/><path d="M${X(h)}L${X(d)}L${X(b)}" stroke-width="1.300"/>` + trait(d, va(l, 0.1), 0.03);
}
export const NOMS_PICTOS = [...Object.keys(CORPS), ...Object.keys(DESSINS)] as Picto[];
