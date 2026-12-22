import { Registre, type Constante } from '../noyau/registre';
import { ASTRES, G_REEL } from './astres';
import { PLONGE, PRISE } from './courants';
import { HOULE } from './houle';
import { COUVERT } from './pluie';

/** Les lois de l'étage « univers », ce qu'on peut y changer, et la chaîne de leurs conséquences sur la Terre. */
export const SIGMA = 5.670374e-8;
/** Ce qu'un ciel couvert renvoie en plus : avec les nuages d'aujourd'hui, la Terre renvoie 30 % de la lumière. */
export const NUAGE = 0.15 / COUVERT;
/** Puissance du Soleil réel (W) et élan d'un saut humain (m/s). */
export const L_SOLEIL = 3.828e26;

const rapport = (cle: string, nom: string, unite: string, reelle: number, genre: Constante['genre'], k = 100): Constante => ({ cle, nom, unite, reelle, min: reelle / k, max: reelle * k, genre, reglage: 'rapport' });
const ajout = (cle: string, nom: string, unite: string, reelle: number, min: number, max: number, genre: Constante['genre']): Constante => ({ cle, nom, unite, reelle, min, max, genre, reglage: 'ajout' });

export function creerRegistre(): Registre {
  return new Registre(
    [
      rapport('G', 'constante de gravitation', 'N·m²/kg²', G_REEL, 'loi'),
      ...ASTRES.map((a) => rapport(`m_${a.id}`, `masse de ${a.id === 'soleil' ? 'l’astre' : a.nom}`, 'kg', a.masse, 'fait', a.id === 'soleil' ? 20 : 1000)),
      ajout('p', 'exposant masse → lumière', '', 3.5, 1, 6, 'loi'),
      rapport('sigma', 'constante de Stefan-Boltzmann', 'W/m²/K⁴', SIGMA, 'loi', 10),
      ajout('A', 'part de lumière renvoyée sans nuages', '', 0.15, 0, 0.9, 'fait'),
      ajout('nuage', 'part de lumière qu’un nuage renvoie en plus', '%', 100 * NUAGE, 0, 80, 'loi'),
      ajout('tau', 'épaisseur de l’effet de serre', '', 0.85, 0, 20, 'fait'),
      rapport('R', 'rayon de la Terre', 'm', 6.371e6, 'fait', 5),
      rapport('jour', 'un tour sur elle-même', 'h', 23.93447, 'fait', 50),
      ajout('eps', 'inclinaison de l’axe', '°', 23.4393, 0, 90, 'fait'),
      ajout('mer', 'niveau de la mer', 'm', 0, -3000, 3000, 'fait'),
      ajout('gamma', 'refroidissement par km', '°C/km', 6.5, 0, 15, 'loi'),
      ajout('vapeur', 'vapeur en plus par degré', '%', 7, 0, 20, 'loi'),
      ajout('houle', 'part de l’élan du vent que prend la mer', '', HOULE, 0, 1, 'loi'),
      rapport('prise', 'part du vent que la mer retient', '', PRISE, 'loi', 10),
      ajout('plonge', 'eau froide qui plonge', 'millions de m³/s', PLONGE / 1e6, 0, 60, 'loi'),
      ajout('cyclone', 'mer assez chaude pour un cyclone', '°C', 26.5, 15, 40, 'loi'),
      rapport('usure', 'usure des versants, par km de relief', 'mm/an', 0.5, 'loi', 40),
      ajout('remonte', 'part que le sol allégé reprend en remontant', '%', 83, 0, 95, 'loi'),
      ajout('photo', 'part de lumière que la plante garde', '%', 0.6, 0, 5, 'loi'),
      ajout('bois', 'ce que coûte le bois', 'kg/m²/an', 0.25, 0, 3, 'loi'),
      rapport('v0', 'élan du saut', 'm/s', 3, 'fait', 5),
      ajout('mu', 'adhérence des pieds sur le sol', '', 0.7, 0, 2, 'loi'),
      ajout('muGlace', 'adhérence des pieds sur la glace', '', 0.12, 0, 2, 'loi'),
    ],
    [
      { id: 'gravitation', etage: 1, nom: 'Tout attire tout', equation: 'F = {G} · M · m / d²', note: 'Le Soleil retient les planètes ; la Terre retient la Lune, et toi.' },
      { id: 'rayonnement', etage: 1, nom: 'Plus une étoile est massive, plus elle brille', equation: 'L = L☉ · (M / M☉) ^ {p}', note: 'Loi observée sur les étoiles proches du Soleil.' },
      { id: 'eclairement', etage: 1, nom: 'La lumière s’étale en s’éloignant', equation: 'S = L / (4 π d²)', note: 'Deux fois plus loin, quatre fois moins de lumière.' },
      { id: 'rotation', etage: 1, nom: 'La Terre tourne, penchée', equation: 'un tour en {jour} · axe penché de {eps}', note: 'Le tour fait le jour et la nuit ; le penchant fait les saisons.' },
      { id: 'pesanteur', etage: 1, nom: 'Le poids vient de la masse sous tes pieds', equation: 'g = {G} · {m_terre} / ({R})²', note: '' },
      { id: 'saut', etage: 1, nom: 'Jusqu’où monte un saut', equation: 'h = ({v0})² / 2 g', note: 'Même élan, autre pesanteur : autre hauteur.' },
      { id: 'frottement', etage: 1, nom: 'On marche parce que le sol retient le pied', equation: 'frottement ≤ {mu} · N, sur la glace {muGlace} · N', note: 'N est la réaction du sol. Le frottement retient sur une pente jusqu’à tan θ = adhérence ; plus raide, on glisse. Sans lui, impossible de partir ou de s’arrêter.' },
      { id: 'pas', etage: 1, nom: 'Marcher, c’est se balancer d’une jambe sur l’autre', equation: 'allure = ½ √(g · longueur de jambe)', note: 'Moins de pesanteur, pas plus lents. On ralentit en montée. Au-delà de quatre fois la pesanteur réelle, les jambes ne portent plus.' },
      { id: 'chaleur', etage: 2, nom: 'La Terre rend la chaleur qu’elle reçoit', equation: 'S (1 − {A} − part des nuages) / 4 = {sigma} · T⁴ / (1 + ¾ {tau})', note: 'Modèle simplifié : une moyenne par latitude, que les courants marins déplacent ensuite d’un endroit à l’autre.' },
      { id: 'nuages', etage: 2, nom: 'L’air trop plein d’eau se couvre', equation: 'un ciel tout couvert renvoie {nuage} de lumière en plus', note: 'L’air qui monte refroidit : sa vapeur redevient gouttes. Vus d’en haut, les nuages sont blancs : ils rafraîchissent la Terre.' },
      { id: 'vagues', etage: 2, nom: 'Le vent soulève la mer', equation: 'hauteur = {houle} · V² / g', note: 'Il faut un long chemin sur l’eau pour y arriver : un lac reste petit. Les longues vagues vont plus vite : ω² = g k. La houle voyage loin de sa tempête. Près du bord, elle se brise, et l’eau monte et redescend sur la plage.' },
      { id: 'courants', etage: 2, nom: 'Le vent pousse la mer, qui porte la chaleur', equation: 'poussée = {prise} · densité de l’air · V²', note: 'La Terre qui tourne enroule l’eau en grands anneaux, serrés contre l’est des continents : le Gulf Stream, le Kuroshio. Là où le vent chasse l’eau de la côte, celle du fond remonte, froide : le Pérou.' },
      { id: 'boucle', etage: 2, nom: 'L’eau froide et salée plonge', equation: 'il en plonge {plonge}', note: 'La mer s’évapore, le sel reste : l’eau devient lourde. En plongeant, elle tire derrière elle l’eau chaude des tropiques. L’endroit est calculé, la quantité est donnée.' },
      { id: 'tempetes', etage: 2, nom: 'La chaleur de la mer nourrit les cyclones', equation: 'il en naît si la mer dépasse {cyclone}', note: 'Il leur faut aussi une Terre qui tourne, pour s’enrouler. Sur la terre ou sur l’eau froide, ils meurent. Ailleurs, le vent forcit là où le chaud et le froid se touchent.' },
      { id: 'crues', etage: 2, nom: 'La neige garde l’eau, le dégel la rend', equation: 'débit du moment = pluie + neige fondue − ce que l’air reprend', note: 'La rivière gonfle à la saison des pluies ou au dégel, et sort de son lit.' },
      { id: 'mer', etage: 2, nom: 'La mer remplit les creux', equation: 'niveau de la mer = {mer}', note: 'Tout ce qui est plus bas est sous l’eau. 0 : la mer d’aujourd’hui.' },
      { id: 'vents', etage: 2, nom: 'L’air monte où il fait chaud, et retombe plus loin', equation: 'il retombe à 30° × √(g / 9,8) × {jour} / 23,9 h', note: 'Tournés par la rotation, ces courants font les vents. En été, la terre plus chaude que la mer les attire : la mousson.' },
      { id: 'pluie', etage: 2, nom: 'L’air chaud porte plus d’eau', equation: 'vapeur portée : + {vapeur} par degré', note: 'La mer remplit l’air. S’il monte ou grimpe une montagne, il refroidit et lâche sa pluie. S’il retombe, il est sec : d’où les déserts.' },
      { id: 'ecoulement', etage: 2, nom: 'L’eau descend toujours', equation: 'débit = Σ (pluie − évaporation) × terre en amont', note: 'Un creux devient un lac ; il monte jusqu’à perdre autant qu’il reçoit, ou jusqu’à déborder.' },
      { id: 'altitude', etage: 2, nom: 'Plus on monte, plus il fait froid', equation: 'T = T en bas − {gamma} × altitude', note: 'L’air qui monte se détend et se refroidit : d’où la neige des sommets.' },
      { id: 'erosion', etage: 2, nom: 'L’eau emporte les montagnes', equation: 'usure = {usure} × relief (km) × √ruissellement', note: 'Plus c’est haut au-dessus des vallées et mouillé, plus ça s’use. La rivière creuse selon son débit et sa pente. Accélère le temps jusqu’aux millénaires pour le voir.' },
      { id: 'depot', etage: 2, nom: 'La terre emportée se pose où l’eau ralentit', equation: 'terre arrachée = terre posée + terre portée à la mer', note: 'Elle remplit les plaines et les lacs, puis fait avancer les deltas. Rien ne se perd.' },
      { id: 'flottaison', etage: 2, nom: 'La croûte flotte sur le manteau', equation: 'le sol reprend {remonte} de ce qu’il perd', note: 'Roche légère sur roche lourde : 2,75 / 3,3. Allégée, une montagne remonte ; chargée, une plaine s’enfonce. C’est pourquoi les montagnes durent si longtemps.' },
      { id: 'photosynthese', etage: 3, nom: 'La plante est faite de lumière et d’eau', equation: 'pousse = lumière × {photo} × chaleur × eau', note: 'Rien ne pousse sous 5 °C, ni sans eau. L’herbe se contente de peu.' },
      { id: 'arbre', etage: 3, nom: 'L’arbre prend la lumière à l’herbe, s’il peut payer son bois', equation: 'il tient si pousse > {bois}, et s’il boit assez', note: 'Sinon l’herbe garde la place : savane, prairie, toundra. Au froid il devient cône ; au sec, parasol.' },
    ],
    [
      { id: 'orbite', etage: 1, nom: 'Distance au Soleil', loi: 'gravitation', causes: ['G', ...ASTRES.map((a) => `m_${a.id}`)] },
      { id: 'annee', etage: 1, nom: 'Une année', loi: 'gravitation', causes: ['orbite', 'G', 'm_soleil', 'm_terre'] },
      { id: 'lune', etage: 1, nom: 'Distance de la Lune', loi: 'gravitation', causes: ['orbite', 'G', 'm_terre', 'm_lune', 'm_soleil'] },
      { id: 'lumiere', etage: 1, nom: 'Lumière reçue', loi: 'eclairement', causes: ['orbite', 'm_soleil', 'p'] },
      { id: 'jourSolaire', etage: 1, nom: 'De midi à midi', loi: 'rotation', causes: ['jour', 'annee'] },
      { id: 'dureeJour', etage: 1, nom: 'Durée du jour ici', loi: 'rotation', causes: ['jourSolaire', 'eps', 'orbite'] },
      { id: 'g', etage: 1, nom: 'Pesanteur', loi: 'pesanteur', causes: ['G', 'm_terre', 'R'] },
      { id: 'hauteurSaut', etage: 1, nom: 'Hauteur d’un saut', loi: 'saut', causes: ['g', 'v0'] },
      { id: 'allure', etage: 1, nom: 'Allure du Marcheur', loi: 'pas', causes: ['g'] },
      { id: 'altitudeIci', etage: 2, nom: 'Altitude ici', loi: 'mer', causes: ['mer', 'usureIci'] },
      { id: 'emergee', etage: 2, nom: 'Terre ferme', loi: 'mer', causes: ['mer', 'boue'] },
      { id: 'temperature', etage: 2, nom: 'Température de la Terre', loi: 'chaleur', causes: ['lumiere', 'A', 'nuage', 'tau', 'sigma', 'eps'] },
      { id: 'courantIci', etage: 2, nom: 'Courant marin ici', loi: 'courants', causes: ['ventIci', 'jour', 'R', 'prise', 'mer', 'plongeIci'] },
      { id: 'plongeIci', etage: 2, nom: 'Là où l’eau plonge', loi: 'boucle', causes: ['temperature', 'vapeur', 'plonge', 'prise', 'mer'] },
      { id: 'apportMarin', etage: 2, nom: 'Ce que la mer apporte ici', loi: 'courants', causes: ['courantIci'] },
      { id: 'ici', etage: 2, nom: 'Température ici', loi: 'chaleur', causes: ['temperature', 'altitudeIci', 'gamma', 'apportMarin'] },
      { id: 'ventIci', etage: 2, nom: 'Vent ici', loi: 'vents', causes: ['jour', 'R', 'g', 'eps', 'temperature'] },
      { id: 'pluieIci', etage: 2, nom: 'Pluie ici', loi: 'pluie', causes: ['ventIci', 'temperature', 'apportMarin', 'vapeur', 'mer', 'gamma'] },
      { id: 'deserts', etage: 2, nom: 'Terres désertiques', loi: 'pluie', causes: ['pluieIci', 'temperature'] },
      { id: 'riviere', etage: 2, nom: 'Plus grosse rivière proche', loi: 'ecoulement', causes: ['pluieIci', 'temperature'] },
      { id: 'crueIci', etage: 2, nom: 'Cette rivière, en ce moment', loi: 'crues', causes: ['riviere', 'eps', 'temperature'] },
      { id: 'nuagesIci', etage: 2, nom: 'Nuages ici', loi: 'nuages', causes: ['ventIci', 'temperature', 'vapeur', 'mer'] },
      { id: 'couvertTerre', etage: 2, nom: 'Ciel couvert sur la Terre', loi: 'nuages', causes: ['nuagesIci'] },
      { id: 'vaguesIci', etage: 2, nom: 'Vagues ici', loi: 'vagues', causes: ['ventIci', 'g', 'houle', 'mer', 'ici'] },
      { id: 'cyclones', etage: 2, nom: 'Cyclones en ce moment', loi: 'tempetes', causes: ['temperature', 'apportMarin', 'cyclone', 'jour', 'mer'] },
      { id: 'glace', etage: 2, nom: 'Terre prise par la glace', loi: 'chaleur', causes: ['temperature'] },
      { id: 'eau', etage: 2, nom: 'L’eau, là où tu es', loi: 'chaleur', causes: ['ici'] },
      { id: 'usureIci', etage: 2, nom: 'Le sol ici', loi: 'erosion', causes: ['pluieIci', 'riviere', 'g', 'mer', 'usure', 'remonte'] },
      { id: 'boue', etage: 2, nom: 'Terre portée à la mer', loi: 'depot', causes: ['usureIci'] },
      { id: 'penteIci', etage: 2, nom: 'Pente du sol ici', loi: 'erosion', causes: ['usureIci'] },
      { id: 'penteTenue', etage: 2, nom: 'Pente où le pied tient encore', loi: 'frottement', causes: ['mu', 'muGlace', 'eau'] },
      { id: 'pousseIci', etage: 3, nom: 'Ce qui pousse ici', loi: 'photosynthese', causes: ['lumiere', 'ici', 'pluieIci', 'riviere', 'photo'] },
      { id: 'plantesIci', etage: 3, nom: 'Plantes d’ici', loi: 'arbre', causes: ['pousseIci', 'bois'] },
      { id: 'forets', etage: 3, nom: 'Terres boisées', loi: 'arbre', causes: ['lumiere', 'temperature', 'pluieIci', 'photo', 'bois'] },
    ],
  );
}
