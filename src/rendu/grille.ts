import * as THREE from 'three';

/**
 * Grille au sol infinie : lignes tous les mètres, lignes fortes tous les 10 m,
 * axe X en rouge et axe Z en bleu. Elle s'efface avec la distance, et le plan
 * suit la caméra pour ne jamais avoir de bord.
 */
export class Grille {
  readonly objet: THREE.Mesh;
  private readonly materiau: THREE.ShaderMaterial;

  constructor() {
    this.materiau = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uCam: { value: new THREE.Vector3() },
        uIntensite: { value: 0.7 },
        uPortee: { value: 40 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vMonde;
        void main() {
          vec4 m = modelMatrix * vec4(position, 1.0);
          vMonde = m.xyz;
          gl_Position = projectionMatrix * viewMatrix * m;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCam;
        uniform float uIntensite;
        uniform float uPortee;
        varying vec3 vMonde;
        float ligne(vec2 p, float pas) {
          vec2 c = p / pas;
          vec2 g = abs(fract(c - 0.5) - 0.5) / fwidth(c);
          return 1.0 - min(min(g.x, g.y), 1.0);
        }
        void main() {
          vec2 p = vMonde.xz;
          float d = length(p - uCam.xz);
          float fin = ligne(p, 1.0) * 0.28 * exp(-d / (uPortee * 0.6));
          float gros = ligne(p, 10.0) * 0.6;
          vec2 w = fwidth(p) * 1.2;
          float ax = 1.0 - min(abs(p.y) / w.y, 1.0);
          float az = 1.0 - min(abs(p.x) / w.x, 1.0);
          vec3 col = vec3(0.55, 0.66, 0.78);
          col = mix(col, vec3(1.0, 0.42, 0.42), ax);
          col = mix(col, vec3(0.42, 0.66, 1.0), az);
          float fondu = exp(-pow(d / uPortee, 2.0));
          float a = max(max(fin, gros), max(ax, az) * 0.9) * fondu * uIntensite;
          if (a < 0.003) discard;
          gl_FragColor = vec4(col, a);
        }`,
    });
    const plan = new THREE.PlaneGeometry(1, 1);
    plan.rotateX(-Math.PI / 2);
    this.objet = new THREE.Mesh(plan, this.materiau);
    this.objet.renderOrder = 0;
    this.objet.frustumCulled = false;
  }

  set intensite(v: number) {
    this.materiau.uniforms.uIntensite.value = v;
    this.objet.visible = v > 0;
  }

  /** À appeler à chaque image : la grille suit la caméra et s'étend quand on recule. */
  suivre(camera: THREE.Camera, distanceAuPivot: number): void {
    const portee = Math.max(30, distanceAuPivot * 3.5);
    this.materiau.uniforms.uCam.value.copy(camera.position);
    this.materiau.uniforms.uPortee.value = portee;
    const taille = portee * 6;
    this.objet.scale.set(taille, 1, taille);
    this.objet.position.set(camera.position.x, 0, camera.position.z);
  }
}
