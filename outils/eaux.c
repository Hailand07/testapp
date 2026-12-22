// Suit la pente depuis la mer et depuis le fond des creux (voir eaux.py) : gcc -O2 -o eaux eaux.c -lm
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define L 7200
#define H 3600
#define N (L*H)
typedef struct{float z;unsigned o;int c;}E; static E*t;static long n;static unsigned ordre;
static int inf(E a,E b){return a.z<b.z||(a.z==b.z&&a.o<b.o);}
static void push(float z,int c){long i=n++;E e={z,ordre++,c};while(i){long p=(i-1)/2;if(!inf(e,t[p]))break;t[i]=t[p];i=p;}t[i]=e;}
static E pop(){E r=t[0],e=t[--n];long i=0;for(;;){long c=2*i+1;if(c>=n)break;if(c+1<n&&inf(t[c+1],t[c]))c++;if(!inf(t[c],e))break;t[i]=t[c];i=c;}t[i]=e;return r;}
static float*z;
static void remplir(float*w,int*av,int*ord,int*rac,int np,int*puits){unsigned char*v=calloc(N,1);n=0;ordre=0;
for(int c=0;c<N;c++)if(z[c]<-3000){v[c]=1;w[c]=z[c];av[c]=-1;rac[c]=-1;push(z[c],c);}
for(int i=0;i<np;i++){int c=puits[i];v[c]=1;w[c]=z[c];av[c]=-2-i;rac[c]=i;push(z[c],c);}
long k=0;while(n){E e=pop();int c=e.c,x=c%L,y=c/L;ord[k++]=c;for(int dy=-1;dy<=1;dy++)for(int dx=-1;dx<=1;dx++){int yy=y+dy;if((!dx&&!dy)||yy<0||yy>=H)continue;int d=yy*L+(x+dx+L)%L;if(v[d])continue;v[d]=1;av[d]=c;rac[d]=rac[c];w[d]=fmaxf(z[d],w[c]);push(w[d],d);}}free(v);}
static void ec(const char*nom,void*p,long o){FILE*f=fopen(nom,"wb");fwrite(p,1,o,f);fclose(f);}
int main(int ac,char**a){ // m.bin puits.bin seuil(km2)
z=malloc(4L*N);t=malloc(sizeof(E)*(long)N);FILE*f=fopen(a[1],"rb");if(fread(z,4,N,f)!=N)return 1;fclose(f);
int puits[4096],np=0;f=fopen(a[2],"rb");np=fread(puits,4,4096,f);fclose(f);double seuil=atof(a[3]);
float*w1=malloc(4L*N),*w=malloc(4L*N);int*a1=malloc(4L*N),*av=malloc(4L*N),*o=malloc(4L*N),*r1=malloc(4L*N),*rac=malloc(4L*N);
remplir(w1,a1,o,r1,0,puits);
remplir(w,av,o,rac,np,puits);
double*A=calloc(N,8);float*b=malloc(4L*N);memcpy(b,z,4L*N);
for(long k=N-1;k>=0;k--){int c=o[k];A[c]+=30.86*cos((90-(c/L+.5)/20)*M_PI/180);if(av[c]>=0)A[av[c]]+=A[c];}
unsigned char*riv=calloc(N,1);for(int c=0;c<N;c++)riv[c]=A[c]>=seuil&&z[c]>-200;
// Sortie de chaque lac : là où le trop-plein quitte son bassin, puis le chemin jusqu'à une rivière.
int*so=malloc(4*np);float*sp=malloc(4*np);
for(int i=0;i<np;i++){int c=puits[i];sp[i]=w1[c];while(c>=0&&rac[c]==i)c=a1[c];so[i]=c;while(c>=0&&!riv[c]&&z[c]>-200){riv[c]=1;c=av[c];}}
for(long k=N-1;k>=0;k--){int c=o[k];if(riv[c]&&av[c]>=0)b[av[c]]=fminf(b[av[c]],b[c]);}
long nb=0;for(int c=0;c<N;c++)nb+=riv[c];printf("rivières %ld, puits %d\n",nb,np);
ec("w2.bin",w,4L*N);ec("av2.bin",av,4L*N);ec("rac.bin",rac,4L*N);ec("riv.bin",riv,N);ec("bas.bin",b,4L*N);ec("ordre2.bin",o,4L*N);ec("sortie.bin",so,4*np);ec("trop.bin",sp,4*np);
float*Af=malloc(4L*N);for(int c=0;c<N;c++)Af[c]=A[c];ec("aire.bin",Af,4L*N);}
