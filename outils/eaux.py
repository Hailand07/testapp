"""Les chemins de l'eau : suit la pente sur le vrai relief (ETOPO 2022, le même fichier que relief.py) jusqu'à la mer ou au fond d'un creux.

  python3 outils/eaux.py ETOPO_2022_v1_60s_N90W180_surface.tif dossier_de_travail     (numpy, scipy, tifffile, pillow, gcc)

Sorties : public/relief/eaux.png (les rivières : une maille de 5,5 km par octet de direction, puis altitude du lit, terre qui y verse,
et départ de chaque affluent), public/relief/eaux.json (les lacs : seuil, sortie, surface selon le niveau, cases) et
dossier/lacs.npy (le relief avec le fond des grands lacs, que relief.py reprend).
Méthode : « priority-flood » depuis l'océan profond, donc un seul réseau pour tous les niveaux de la mer. Le Bosphore, les Dardanelles et
le détroit de Kertch, plus étroits que la maille, sont ouverts à la main ; la profondeur des grands lacs, absente d'ETOPO, vient de valeurs connues.
"""
import json,os,subprocess,sys
from collections import deque
from pathlib import Path
import numpy as np,tifffile
from PIL import Image
from scipy import ndimage as nd
ICI=Path(__file__).resolve().parent;SORTIE=ICI.parent/'public'/'relief'
a=tifffile.imread(sys.argv[1]).astype('f4')
os.chdir(sys.argv[2]);subprocess.run(['gcc','-O2','-o','eaux',str(ICI/'eaux.c'),'-lm'],check=True)

# --- Le fond des vallées : la deuxième plus basse des neuf minutes d'arc ---
b=a.reshape(3600,3,7200,3).swapaxes(1,2).reshape(3600,7200,9); b.sort(-1)
m=b[:,:,1].copy()   # deuxième plus bas : le fond de vallée, sans point isolé
def ouvrir(la0,la1,lo0,lo1,h=-40):
    j0,j1=int((90-la1)*20),int((90-la0)*20); i0,i1=int((lo0+180)*20),int((lo1+180)*20)
    m[j0:j1+1,i0:i1+1]=np.minimum(m[j0:j1+1,i0:i1+1],h)
ouvrir(40.95,41.3,29.0,29.1); ouvrir(40.0,40.45,26.2,26.25); ouvrir(40.4,40.45,26.25,26.8); ouvrir(45.1,45.5,36.5,36.55)
f=a.reshape(3600,3,7200,3).mean((1,3))
np.zeros(0,'i4').tofile('rien.bin');m.tofile('m.bin')
subprocess.run(['./eaux','m.bin','rien.bin','1e9'],check=True);w=np.fromfile('w2.bin','f4').reshape(3600,7200)

# --- Les lacs ---
# Lacs que les données montrent plats (leur surface) : profondeur réelle maximale (m)
PLATS="Victoria -1 33 80;Tanganyika -6 29.5 1470;Malawi -12 34.5 700;Ladoga 61 31.5 230;Onega 61.7 35.5 120;Grand lac de l’Ours 66 -121 440;Grand lac des Esclaves 61.5 -114 610;Winnipeg 52.5 -98 36;Athabasca 59.2 -109.5 120;Lac des Rennes 57.2 -102.3 200;Nicaragua 11.5 -85.4 26;Titicaca -15.8 -69.4 280;Albert 1.7 31 58;Édouard -0.35 29.6 110;Vänern 58.9 13.3 100;Vättern 58.4 14.6 128;Tana 12 37.3 14;Khanka 45 132.4 10;Manitoba 51 -98.8 7;Nipigon 49.8 -88.5 165;Khövsgöl 51 100.5 260;Peïpous 58.6 27.5 13;Kivu -2 29.1 480;Mweru -9 28.7 27;Turkana 3.6 36 109;Balkhach 46.2 74 26;Issyk-Koul 42.4 77.3 668;Qinghai 36.9 100.2 32;Tonlé Sap 12.8 104 5;Van 38.6 42.9 450"
AUTRES="Supérieur 47.5 -88;Huron 44 -87;Érié 42.2 -81.2;Ontario 43.6 -78;Baïkal 53.5 108.2;mer Caspienne 40 51;mer d’Aral 45 59;Tchad 13 14;Eyre -28.6 137.3;Tarim 40 89;Qaidam 37.5 94;Grand Lac Salé 41.2 -112.5;mer Morte 31.5 35.5;Qattara 29.6 27;Vallée de la Mort 36.2 -116.8;Tourfan 42.7 89.2;Assal 11.65 42.4;Danakil 14.2 40.3;Salton 33.3 -115.9;Melrhir 34.2 6.3;Etosha -18.8 16.3;Makgadikgadi -20.7 25.5;Uyuni -20.2 -67.4;Ourmia 37.7 45.4;Uvs 50.3 92.7;Rukwa -8 32.2;Lout 30.4 58.6"
# Ceux-là n'ont pas de sortie : leur niveau vient de ce qu'ils reçoivent et perdent.
FERMES={'Turkana','Balkhach','Issyk-Koul','Qinghai','Van'}
def ici(la,lo): return int((90-la)*20),int((lo+180)*20)
lacs=[];ouverts={}
for q in PLATS.split(';'):
    nom,la,lo,p=q.rsplit(' ',3);j,i=ici(float(la),float(lo));p=float(p)
    ja,ia=j-130,i-130;M=m[ja:j+131,ia:i+131];F=f[ja:j+131,ia:i+131]
    # la surface : la valeur la plus fréquente autour du point
    b=M[118:143,118:143];h=np.round(b[b<=np.percentile(b,60)]*2)/2;v,c=np.unique(h,return_counts=True);s=v[c.argmax()]
    l,_=nd.label(np.abs(M-s)<1.2,np.ones((3,3)));ids=l[118:143,118:143];ids=ids[ids>0];k=np.bincount(ids).argmax();g=l==k
    d=nd.distance_transform_edt(np.pad(g,1))[1:-1,1:-1]*5000
    prof=np.minimum(p,3+d*min(.03,p/9000))*g
    F[g]=np.minimum(F[g],s+.3)-prof[g];M[g]=s-prof[g]
    k=np.unravel_index((prof+(g*1e-3)).argmax(),g.shape);lacs.append((nom,int((ja+k[0])*7200+ia+k[1])))
    if nom not in FERMES: ouverts[nom]=s+.5
for q in AUTRES.split(';'):
    nom,la,lo=q.rsplit(' ',2);j,i=ici(float(la),float(lo));r=6
    d=w[j-r:j+r+1,i-r:i+r+1]-m[j-r:j+r+1,i-r:i+r+1];k=np.unravel_index(d.argmax(),d.shape);W=w[j-r+k[0],i-r+k[1]]
    R=700;ja,ia=max(0,j-R),max(0,i-R);ww=w[ja:j+R,ia:i+R];mm=m[ja:j+R,ia:i+R]
    l,_=nd.label((ww==W)&(ww>mm),np.ones((3,3)));g=l==l[j-r+k[0]-ja,i-r+k[1]-ia]
    k=np.unravel_index(np.where(g,mm,9e9).argmin(),g.shape);lacs.append((nom,int((ja+k[0])*7200+ia+k[1])))
m.tofile('m2.bin');np.save('lacs.npy',f);np.array([c for _,c in lacs],'i4').tofile('puits.bin');noms=[x for x,_ in lacs]
subprocess.run(['./eaux','m2.bin','puits.bin','1000'],check=True)

# --- Le réseau ---
L,H=7200,3600
A=np.fromfile('aire.bin','f4');av=np.fromfile('av2.bin','i4');riv=np.fromfile('riv.bin','u1').astype(bool);b=np.fromfile('bas.bin','f4');w=np.fromfile('w2.bin','f4');z=np.fromfile('m2.bin','f4');rac=np.fromfile('rac.bin','i4');so=np.fromfile('sortie.bin','i4');sp=np.fromfile('trop.bin','f4');pu=np.fromfile('puits.bin','i4')
y=np.arange(H*L)//L
SEUIL=2500
garde=riv&(A>=SEUIL)&(z>-130)&(y<int(145*20))
# le chemin des trop-pleins reste, même petit
for c in so:
    while c>=0 and not garde[c] and z[c]>-130: garde[c]=True;c=av[c]
# sans Groenland (glace)
la=90-(y+.5)/20;lo=(np.arange(H*L)%L+.5)/20-180
garde&=~((la>60)&(lo>-73)&(lo<-12)&(la>59.5)&(z>-130)&((la>78)|(lo>-58)))
print('noeuds',garde.sum())
lit=.85*b+.15*w
# un estuaire est plus profond que la mer, mais son eau est à son niveau
estuaire=(nd.uniform_filter((np.load('lacs.npy')>0).astype('f4'),5,mode='wrap')>.4).ravel()&(rac<0)
lit=np.where((z>0)|estuaire,np.maximum(lit,.5),lit)
idx=np.nonzero(garde)[0]
kids={}
for c in idx.tolist():
    a=int(av[c])
    if a>=0 and garde[a]: kids.setdefault(a,[]).append(c)
racines=[c for c in idx.tolist() if not(av[c]>=0 and garde[av[c]])]
racines.sort(key=lambda c:-A[c])
num={};ordre=[];dirs=[];debuts=[]
file=[(c,-1) for c in racines]
file=deque(file)
while file:
    c,a=file.popleft()
    lac=int(rac[c]) if a<0 and rac[c]>=0 else -1
    debuts.append((c%L,c//L,a+1 if a>=0 else 0,lac+1));d=8;prec=None
    while True:
        if prec is not None:
            dx=(c%L-prec%L+L//2)%L-L//2;dy=c//L-prec//L;d=(dy+1)*3+dx+1;d=d if d<4 else d-1
        num[c]=len(ordre);ordre.append(c);dirs.append(d)
        k=sorted(kids.get(c,[]),key=lambda q:-A[q])
        for q in k[1:]: file.append((q,num[c]))
        if not k: break
        prec=c;c=k[0]
        d=0
o=np.array(ordre);n=len(o);print(n,len(debuts))
inc=A[o].copy()
for a,ks in kids.items(): inc[num[a]]-=sum(A[q] for q in ks)
inc=np.maximum(inc,0)
h=lit[o];q=np.rint((-2+np.sqrt(4+.06*np.abs(h)))/.03).astype(int);code=np.where(h<0,-q,q)+2048
deb=np.array(debuts)
def u(v,k): return ((v>>(8*k))&255).astype('u1')
plans=[np.array(dirs,'u1'),u(code,1),u(code,0),np.minimum(255,np.rint(8*np.log2(1+inc))).astype('u1')]
for v,kk in ((deb[:,0],2),(deb[:,1],2),(deb[:,2],3),(deb[:,3],1)):
    for k in range(kk): plans.append(u(v,k))
tout=np.concatenate(plans);W=2048;tout=np.pad(tout,(0,-len(tout)%W)).reshape(-1,W)
im=SORTIE/'eaux.png';Image.fromarray(tout).save(im,optimize=True)
print('png',os.path.getsize(im))
cos=np.repeat(np.cos(np.radians(90-(np.arange(H)+.5)/20)),L)*30.86
def autour(i,n):
    # un lac ouvert : ce qui est plus bas que son seuil et le touche
    y0,x0=divmod(int(pu[i]),L);r=160;l,_=nd.label((z.reshape(H,L)[y0-r:y0+r,x0-r:x0+r]<=n)&(rac.reshape(H,L)[y0-r:y0+r,x0-r:x0+r]==i),np.ones((3,3)))
    a,b=np.nonzero(l==l[r,r]);return (y0-r+a)*L+x0-r+b
lacs=[]
for i,x in enumerate(noms):
    if x in ouverts: sp[i]=min(sp[i],ouverts[x])
    g=np.nonzero((rac==i)&(w<=sp[i]))[0] if x not in ouverts else autour(i,sp[i]);zz=np.maximum(z[g],w[g]);t=np.argsort(zz);cum=np.cumsum(cos[g][t]);zz=zz[t]
    fr=np.linspace(0,1,13);k=np.searchsorted(cum,fr*cum[-1]).clip(0,len(cum)-1)
    masque=np.zeros((H,L),bool);masque.flat[g]=True
    ys=np.nonzero(masque.any(1))[0];large=masque.copy()
    for dy in(-1,0,1):
        for dx in(-1,0,1): large|=np.roll(np.roll(masque,dy,0),dx,1)
    runs=[]
    for j in np.nonzero(large.any(1))[0]:
        r=np.nonzero(np.diff(np.concatenate([[0],large[j].astype('i1'),[0]])))[0]
        for s,e in r.reshape(-1,2): runs+= [int(j),int(s),int(e-s)]
    c=int(so[i])
    lacs.append(dict(nom=x,x=int(pu[i]%L),y=int(pu[i]//L),trop=round(float(sp[i]),1),sortie=num.get(c,-1),bassin=round(float(A[pu[i]])),niveaux=[round(float(v),1) for v in zz[k]],aires=[round(float(v)) for v in cum[k]],cases=runs))
txt=json.dumps(dict(noeuds=n,debuts=len(debuts),lacs=lacs),ensure_ascii=False,separators=(',',':'))
open(SORTIE/'eaux.json','w').write(txt);print('json',len(txt),[l['nom'] for l in lacs if l['sortie']<0])
