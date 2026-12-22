"""Fabrique les altitudes d'AXIOME à partir d'ETOPO 2022 (NOAA, domaine public CC0).

Source : ETOPO_2022_v1_60s_N90W180_surface.tif (une minute d'arc, surface de la glace)
https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/60s_surface_elev_gtif/
Citation : NOAA NCEI, 2022, ETOPO 2022 15 Arc-Second Global Relief Model, doi:10.25921/fd45-gt74.

  python3 outils/relief.py ETOPO_2022_v1_60s_N90W180_surface.tif [lacs.npy]     (numpy, tifffile, imagecodecs, pillow)

Sorties : public/relief/globe.png (20', 1080 × 540) et 16 × 8 carreaux de 22,5° (3', 450 × 450, plus un point de bord).
Une altitude h (m) s'écrit |h| = 2 n + 0,015 n² : pas de 2 m au bord de la mer, de 20 m environ au sommet de l'Everest.
Le code n + 2048 est rangé dans une image grise : octets hauts en haut, octets bas en bas.
"""
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
import tifffile
from PIL import Image

SORTIE = Path(__file__).parent.parent / 'public' / 'relief'


def moyenner(a, k):
    h, w = a.shape
    return a.reshape(h // k, k, w // k, k).mean((1, 3))


def ecrire(h, nom):
    n = np.rint((-2 + np.sqrt(4 + 0.06 * np.abs(h))) / 0.03).astype(int)
    c = np.where(h < 0, -n, n) + 2048
    assert 0 <= c.min() and c.max() < 4096
    Image.fromarray(np.concatenate([(c >> 8).astype('u1'), (c & 255).astype('u1')])).save(SORTIE / nom, optimize=True)


def adoucir(a):
    """Moyenne 3 × 3 : au large, le fond n'a pas besoin de plus de détail."""
    b = np.pad(a, ((1, 1), (0, 0)), 'edge')
    b = np.concatenate([b[:, -1:], b, b[:, :1]], 1)
    return sum(b[i:i + a.shape[0], j:j + a.shape[1]] for i in range(3) for j in range(3)) / 9


def main():
    SORTIE.mkdir(parents=True, exist_ok=True)
    brut = tifffile.imread(sys.argv[1]).astype('f4')
    ecrire(moyenner(brut, 20), 'globe.png')
    # Le relief avec le fond des grands lacs, si eaux.py l'a fait (ETOPO ne donne que leur surface).
    f = np.load(sys.argv[2]) if len(sys.argv) > 2 else moyenner(brut, 3)
    d = f
    for _ in range(2):
        d = adoucir(d)
    f = np.where(d < -150, d, f)
    # Un point de bord partout, pour passer d'un carreau à l'autre sans couture ; la carte fait le tour.
    f = np.pad(f, ((1, 1), (0, 0)), 'edge')
    f = np.concatenate([f[:, -1:], f, f[:, :1]], 1)
    with ThreadPoolExecutor() as ex:
        list(ex.map(lambda k: ecrire(f[k[1] * 450:k[1] * 450 + 452, k[0] * 450:k[0] * 450 + 452], f'{k[0]}-{k[1]}.png'), [(i, j) for i in range(16) for j in range(8)]))


main()
