"""Range la carte mondiale des roches dans une petite image grise.

Source : Hartmann, J. et Moosdorf, N. (2012), Global Lithological Map Database v1.0 (grille de 0,5°),
PANGAEA, https://doi.org/10.1594/PANGAEA.788537 — licence CC BY 3.0. Archive : https://epic.awi.de/31092
Modification : le code de chaque case est réécrit dans une image, 0 là où la carte ne dit rien.

  python3 -I outils/roches.py glim_wgs84_0point5deg.txt.asc     (numpy, pillow)

Sortie : public/relief/roches.png (720 × 360, le nord en haut, 180° O à gauche ; un code de 0 à 16 par case).
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

a = np.loadtxt(sys.argv[1], skiprows=6)
assert a.shape == (360, 720)
a = np.where(a < 0, 0, a).astype('u1')
assert a.max() <= 16
Image.fromarray(a).save(Path(__file__).parent.parent / 'public' / 'relief' / 'roches.png', optimize=True)
print({int(k): int(n) for k, n in zip(*np.unique(a, return_counts=True))})
