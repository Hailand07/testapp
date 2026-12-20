import * as THREE from 'three';
import type { Ambiance, RVB } from '../monde/ambiance';
import { aleatoire } from '../monde/ville';

/**
 * Le ciel et la lumière : dôme en dégradé avec halo de l'astre, brume qui fond le sol
 * dans l'horizon, soleil ou lune qui projette des ombres douces, lumière d'ambiance,
 * étoiles la nuit et poussière lumineuse qui flotte autour de la caméra.
 */

const srgb = (c: RVB, cible = new THREE.Color()) => cible.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);

export class Ciel {
  readonly lumiere: THREE.DirectionalLight;
  private readonly ambiante: THREE.HemisphereLight;
  private readonly dome: THREE.Mesh;
  private readonly uniformes: Record<string, THREE.IUniform>;
  private readonly etoiles: THREE.Points;
  private readonly poussiere: THREE.Points;
  private readonly positionsPoussiere: Float32Array;
  private readonly brume: THREE.FogExp2;
  private readonly tmp = new THREE.Color();
  private t = 0;

  constructor(scene: THREE.Scene) {
    // --- Dôme ---
    this.uniformes = {
      uZenith: { value: new THREE.Vector3() },
      uHorizon: { value: new THREE.Vector3() },
      uAstre: { value: new THREE.Vector3() },
      uDir: { value: new THREE.Vector3(0, 1, 0) },
      uHalo: { value: 1 },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(900, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: this.uniformes,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_Position = p.xyww;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uZenith, uHorizon, uAstre, uDir;
          uniform float uHalo;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float y = max(d.y, 0.0);
            vec3 c = mix(uHorizon, uZenith, pow(y, 0.5));
            float s = max(dot(d, uDir), 0.0);
            c += uAstre * (pow(s, 6.0) * 0.22 + pow(s, 48.0) * 0.35) * uHalo;
            c = mix(c, uAstre, smoothstep(0.99955, 0.99975, s) * 0.9);
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    scene.add(this.dome);

    // --- Brume ---
    this.brume = new THREE.FogExp2(0x1c1c1c, 0.015);
    scene.fog = this.brume;

    // --- Lumières ---
    this.ambiante = new THREE.HemisphereLight(0xffffff, 0x202020, 0.5);
    scene.add(this.ambiante);
    this.lumiere = new THREE.DirectionalLight(0xffffff, 1);
    this.lumiere.castShadow = true;
    this.lumiere.shadow.mapSize.set(2048, 2048);
    const c = this.lumiere.shadow.camera;
    c.left = -45; c.right = 45; c.top = 45; c.bottom = -45; c.near = 1; c.far = 220;
    this.lumiere.shadow.bias = -0.0004;
    this.lumiere.shadow.normalBias = 0.04;
    this.lumiere.shadow.radius = 4;
    scene.add(this.lumiere, this.lumiere.target);

    // --- Étoiles ---
    const r = aleatoire(11);
    const nb = 1400;
    const pe = new Float32Array(nb * 3);
    for (let i = 0; i < nb; i++) {
      const u = r() * Math.PI * 2;
      const v = Math.acos(1 - r() * 0.95); // surtout au-dessus de l'horizon
      pe.set([Math.sin(v) * Math.cos(u) * 850, Math.cos(v) * 850, Math.sin(v) * Math.sin(u) * 850], i * 3);
    }
    const ge = new THREE.BufferGeometry();
    ge.setAttribute('position', new THREE.BufferAttribute(pe, 3));
    this.etoiles = new THREE.Points(
      ge,
      new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }),
    );
    this.etoiles.frustumCulled = false;
    scene.add(this.etoiles);

    // --- Poussière lumineuse ---
    const np = 380;
    this.positionsPoussiere = new Float32Array(np * 3);
    for (let i = 0; i < np; i++) this.positionsPoussiere.set([(r() - 0.5) * 60, r() * 9, (r() - 0.5) * 60], i * 3);
    const gp = new THREE.BufferGeometry();
    gp.setAttribute('position', new THREE.BufferAttribute(this.positionsPoussiere, 3));
    this.poussiere = new THREE.Points(
      gp,
      new THREE.PointsMaterial({
        size: 0.09,
        map: texturePoint(),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.poussiere.frustumCulled = false;
    scene.add(this.poussiere);
  }

  /** Applique l'ambiance de l'heure. `centre` = point regardé, pour cadrer les ombres. */
  appliquer(a: Ambiance, centre: THREE.Vector3): void {
    const u = this.uniformes;
    (u.uZenith.value as THREE.Vector3).set(...a.zenith);
    (u.uHorizon.value as THREE.Vector3).set(...a.horizon);
    const halo = a.eclaire === 'soleil' ? 1 : 0.35;
    (u.uAstre.value as THREE.Vector3).set(...a.astre).multiplyScalar(Math.min(1, 0.25 + a.intensite * 0.4));
    (u.uDir.value as THREE.Vector3).set(...a.direction);
    u.uHalo.value = halo;

    srgb(a.horizon, this.brume.color);
    this.brume.density = a.brume;

    srgb(a.astre, this.lumiere.color);
    this.lumiere.intensity = a.intensite;
    this.lumiere.target.position.copy(centre).setY(0);
    this.lumiere.position.copy(centre).setY(0).addScaledVector(new THREE.Vector3(...a.direction), 110);
    this.lumiere.castShadow = a.intensite > 0.02;

    srgb(a.ambiant, this.ambiante.color);
    srgb(a.horizon, this.tmp).multiplyScalar(0.35);
    this.ambiante.groundColor.copy(this.tmp);
    this.ambiante.intensity = a.ambiantInt;

    const me = this.etoiles.material as THREE.PointsMaterial;
    me.opacity = a.etoiles;
    this.etoiles.visible = a.etoiles > 0.01;

    const mp = this.poussiere.material as THREE.PointsMaterial;
    srgb(a.astre, mp.color);
    mp.opacity = 0.55 * a.poussiere;
  }

  /** Mouvement lent de la poussière, qui reste autour de la caméra. */
  avancer(dt: number, camera: THREE.Camera): void {
    this.t += dt;
    const p = this.positionsPoussiere;
    const cx = camera.position.x;
    const cz = camera.position.z;
    for (let i = 0; i < p.length; i += 3) {
      p[i] += Math.sin(this.t * 0.3 + i) * 0.004;
      p[i + 1] += 0.06 * dt * (0.5 + ((i * 7) % 5) / 5);
      p[i + 2] += Math.cos(this.t * 0.25 + i * 0.7) * 0.004;
      if (p[i + 1] > 9) p[i + 1] = 0;
      p[i] = cx + ((((p[i] - cx + 30) % 60) + 60) % 60) - 30;
      p[i + 2] = cz + ((((p[i + 2] - cz + 30) % 60) + 60) % 60) - 30;
    }
    (this.poussiere.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.dome.position.copy(camera.position);
    this.etoiles.position.copy(camera.position);
  }
}

function texturePoint(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const d = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  d.addColorStop(0, 'rgba(255,255,255,1)');
  d.addColorStop(0.35, 'rgba(255,255,255,.35)');
  d.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = d;
  g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

