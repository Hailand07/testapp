import { all, create, type MathNode } from 'mathjs';

/**
 * Lecture sûre des équations tapées par l'utilisateur.
 * Rien n'est exécuté comme du code : mathjs analyse la formule, puis on vérifie
 * qu'elle n'utilise que les variables permises et des fonctions mathématiques.
 * Les fonctions dangereuses de mathjs (import, évaluation imbriquée…) sont désactivées.
 */

const math = create(all, {});
const parse = math.parse;
const desactivee = () => {
  throw new Error('Fonction désactivée dans AXIOME.');
};
math.import(
  {
    import: desactivee,
    createUnit: desactivee,
    evaluate: desactivee,
    parse: desactivee,
    simplify: desactivee,
    derivative: desactivee,
    resolve: desactivee,
    compile: desactivee,
  },
  { override: true },
);

const CONSTANTES = new Set(['pi', 'e', 'tau', 'phi', 'PI', 'E']);
const INTERDITS = new Set(['import', 'createUnit', 'evaluate', 'parse', 'simplify', 'derivative', 'resolve', 'compile', 'config', 'chain', 'typed']);

export type Resultat<F> = { ok: true; f: F; texte: string } | { ok: false; message: string };

/**
 * Compile une expression de variables données, par exemple `sin(x) * cos(z)` avec ['x', 'z'].
 * La fonction obtenue renvoie un nombre (NaN si la formule n'a pas de valeur réelle en ce point).
 */
export function compilerExpression(source: string, variables: string[]): Resultat<(...v: number[]) => number> {
  const texte = source.trim().replace(/,(?=\d)/g, '.').replace(/×/g, '*').replace(/÷/g, '/').replace(/²/g, '^2').replace(/³/g, '^3');
  if (!texte) return { ok: false, message: 'Écris une formule, par exemple sin(x) * cos(z).' };
  if (texte.length > 200) return { ok: false, message: 'Formule trop longue (200 caractères au plus).' };

  let arbre: MathNode;
  try {
    arbre = parse(texte);
  } catch (e) {
    return { ok: false, message: `Formule illisible : ${(e as Error).message}` };
  }

  const permis = new Set(variables);
  let erreur: string | null = null;
  arbre.traverse((n, chemin, parent) => {
    if (erreur) return;
    const type = n.type;
    if (type === 'AssignmentNode' || type === 'FunctionAssignmentNode' || type === 'BlockNode') {
      erreur = 'Pas d’affectation ici : écris seulement une expression.';
    } else if (type === 'AccessorNode' || type === 'ObjectNode' || type === 'IndexNode' || type === 'ArrayNode' || type === 'RangeNode') {
      erreur = 'Seules les opérations mathématiques sont permises.';
    } else if (type === 'FunctionNode') {
      const nom = (n as unknown as { fn: { name?: string } }).fn.name ?? '';
      const fn = (math as unknown as Record<string, unknown>)[nom];
      if (INTERDITS.has(nom) || typeof fn !== 'function') erreur = `Fonction inconnue : ${nom}`;
    } else if (type === 'SymbolNode') {
      const nom = (n as unknown as { name: string }).name;
      const estNomDeFonction = parent?.type === 'FunctionNode' && chemin === 'fn';
      if (!estNomDeFonction && !permis.has(nom) && !CONSTANTES.has(nom)) {
        erreur = `Variable inconnue : ${nom}. Utilise ${variables.join(' et ')}.`;
      }
    }
  });
  if (erreur) return { ok: false, message: erreur };

  const code = arbre.compile();
  const f = (...v: number[]) => {
    const portee: Record<string, number> = {};
    variables.forEach((nom, i) => (portee[nom] = v[i]));
    try {
      const r = code.evaluate(portee);
      return typeof r === 'number' ? r : Number.NaN;
    } catch {
      return Number.NaN;
    }
  };

  // Un essai pour détecter tout de suite une formule qui ne rend pas un nombre (vecteur, unité…).
  const essai = code.evaluate(Object.fromEntries(variables.map((n) => [n, 0.37])));
  if (typeof essai !== 'number' && !(typeof essai === 'object' && essai !== null && 'im' in essai)) {
    return { ok: false, message: 'La formule doit donner un nombre.' };
  }
  return { ok: true, f, texte };
}
