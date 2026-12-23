import * as THREE from "three";
import { LOOK } from "../look";
import { Pass } from "./screen";

const DEPTH = /* glsl */ `
  uniform sampler2D tDepth; uniform float uNear, uFar;
  float away(vec2 uv) {
    float d = texture2D(tDepth, uv).x;
    return uNear * uFar / (uFar - d * (uFar - uNear));
  }
  float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;

/** Darkens creases and contact lines, which is most of what makes a set look small and solid. */
const CREASES = /* glsl */ `
  varying vec2 vUv; uniform vec2 uPixel; uniform vec2 uLens, uShift;
  ${DEPTH}
  vec3 place(vec2 uv) { float z = away(uv); return vec3((uv * 2. - 1. + uShift) * uLens * z, -z); }
  void main() {
    vec3 p = place(vUv);
    vec3 r = place(vUv + vec2(uPixel.x, 0.)) - p, l = p - place(vUv - vec2(uPixel.x, 0.));
    vec3 u = place(vUv + vec2(0., uPixel.y)) - p, d = p - place(vUv - vec2(0., uPixel.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
    float turn = grain(gl_FragCoord.xy) * 6.283, tight = 0., wide = 0.;
    for (int i = 0; i < 20; i++) {
      float k = (float(i) + .5) / 20.;
      float a = turn + float(i) * 2.39996;
      vec2 dir = vec2(cos(a), sin(a)) / uLens / (2. * -p.z);
      vec3 q = place(vUv + dir * sqrt(k) * .8) - p;
      float far = length(q);
      wide += max(0., dot(n, q) / far - .08) * smoothstep(1.5, .4, far);
      q = place(vUv + dir * sqrt(k) * .2) - p;
      far = length(q);
      tight += max(0., dot(n, q) / far - .12) * smoothstep(.45, .1, far);
    }
    gl_FragColor = vec4(clamp(1. - wide / 20. * 1.5, 0., 1.) * clamp(1. - tight / 20. * 1.3, 0., 1.), 0., 0., 1.);
  }
`;

/** Averages out the creases' sampling noise without crossing the edges of things. */
const SMOOTH = /* glsl */ `
  varying vec2 vUv; uniform sampler2D tRough; uniform vec2 uPixel;
  ${DEPTH}
  void main() {
    float z = away(vUv), sum = 0., total = 1e-4;
    for (int y = -2; y < 3; y++) for (int x = -2; x < 3; x++) {
      vec2 at = vUv + vec2(x, y) * 2. * uPixel;
      float w = smoothstep(.35, .05, abs(away(at) - z));
      sum += texture2D(tRough, at).x * w; total += w;
    }
    gl_FragColor = vec4(total > .5 ? sum / total : 1., 0., 0., 1.);
  }
`;

const LENS = /* glsl */ `
  varying vec2 vUv; uniform sampler2D tScene, tCreases; uniform vec2 uPixel; uniform float uFocus, uAspect;
  ${DEPTH}
  float blur(vec2 uv) {
    return clamp(abs(away(uv) - uFocus) - 1.6, 0., ${(LOOK.maxBlur / LOOK.blurPerUnit).toFixed(3)}) * ${LOOK.blurPerUnit};
  }
  vec3 lit(vec2 uv) {
    float c = texture2D(tCreases, uv).x;
    // creases go deep and warm, not grey
    return texture2D(tScene, uv).rgb * pow(vec3(c), vec3(.9, 1.1, 1.2));
  }
  void main() {
    vec3 sum = lit(vUv); float total = 1.;
    float own = blur(vUv), turn = grain(gl_FragCoord.xy) * 6.283;
    for (int i = 0; i < 28; i++) {
      float a = turn + float(i) * 2.39996, r = sqrt((float(i) + .5) / 28.) * ${LOOK.maxBlur};
      vec2 uv = vUv + vec2(cos(a) / uAspect, sin(a)) * r;
      float reach = away(uv) > away(vUv) ? min(blur(uv), own) : blur(uv);
      float w = smoothstep(r - .0008, r + .0008, reach);
      if (w > 0.) { sum += min(lit(uv), vec3(6.)) * w; total += w; }
    }
    gl_FragColor = vec4(sum / total, 1.);
  }
`;

const FILM = /* glsl */ `
  varying vec2 vUv; uniform sampler2D tLens; uniform float uAspect, uPose;
  float grain(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec3 curve(vec3 x) { return clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); }
  void main() {
    vec3 c = max(texture2D(tLens, vUv).rgb, 0.) * ${LOOK.exposure.toFixed(3)};
    // bright light spills a little in the lens
    vec3 spill = vec3(0.);
    for (int i = 0; i < 24; i++) {
      float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 24.) * .09;
      spill += max(textureLod(tLens, vUv + vec2(cos(a) / uAspect, sin(a)) * r, 4.).rgb - .9, 0.) * exp(-r * 22.);
    }
    c += min(spill / 24., 2.) * .5;
    vec2 d = (vUv - .5) * vec2(uAspect, 1.);
    c *= 1. - ${LOOK.vignette} * smoothstep(.35, 1.15, length(d));
    // half per channel and half by peak, so bright clay keeps its colour
    float peak = max(max(c.r, c.g), max(c.b, 1e-4));
    c = mix(curve(c), c / peak * curve(vec3(peak)), .5);
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb += (grain(gl_FragCoord.xy + uPose * 61.7) - .5) * ${LOOK.grain};
  }
`;

export interface Framing {
  target: THREE.Vector3;
  /** Where the camera stands, seen from the target. */
  from: THREE.Vector3;
  wide: number;
  covered: number;
}

/** Owns the renderer, camera and the picture's finishing passes. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(27, 1, 4, 60);
  /** The point the lens is focused on. */
  readonly focus = new THREE.Vector3(0, 2, -1);

  private readonly raw = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  private readonly rough = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly shade = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly lens = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  private readonly depth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  private readonly shared = {
    tDepth: { value: this.depth },
    uNear: { value: this.camera.near },
    uFar: { value: this.camera.far },
    uPixel: { value: new THREE.Vector2() },
    uLens: { value: new THREE.Vector2() },
    uShift: { value: new THREE.Vector2() },
    uAspect: { value: 1 },
    uFocus: { value: 1 },
    uPose: { value: 0 },
  };
  private readonly creases = new Pass(CREASES, this.shared);
  private readonly smooth = new Pass(SMOOTH, { ...this.shared, tRough: { value: this.rough.texture } });
  private readonly blur = new Pass(LENS, {
    ...this.shared,
    tScene: { value: this.raw.texture },
    tCreases: { value: this.shade.texture },
  });
  private readonly film = new Pass(FILM, { ...this.shared, tLens: { value: this.lens.texture } });

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance",
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.raw.depthTexture = this.depth;
  }

  /**
   * Fits the picture to the page. `wide` is how many units across have to fit at the point the camera looks
   * at, and `covered` is how many pixels at the bottom are hidden by controls.
   */
  frame(width: number, height: number, { target, from, wide, covered }: Framing) {
    const ratio = Math.min(devicePixelRatio, LOOK.maxPixelRatio);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
    this.raw.setSize(w, h);
    this.lens.setSize(w, h);
    this.rough.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.shade.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.camera.aspect = width / height;
    const tall = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const near = wide / 2 / (tall * this.camera.aspect);
    this.camera.position
      .copy(from)
      .multiplyScalar(Math.max(1, near / from.length()))
      .add(target);
    this.camera.lookAt(target);
    this.camera.setViewOffset(width, height, 0, covered / 2, width, height);
    const lens = this.camera.projectionMatrix.elements;
    this.shared.uLens.value.set(1 / lens[0], 1 / lens[5]);
    this.shared.uShift.value.set(lens[8], lens[9]);
    this.shared.uAspect.value = this.camera.aspect;
    this.shared.uPixel.value.set(1 / w, 1 / h);
  }

  render(pose: number) {
    this.shared.uPose.value = pose;
    const ahead = this.camera.getWorldDirection(new THREE.Vector3());
    this.shared.uFocus.value = this.focus.clone().sub(this.camera.position).dot(ahead);
    this.renderer.setRenderTarget(this.raw);
    this.renderer.render(this.scene, this.camera);
    this.creases.draw(this.renderer, this.rough);
    this.smooth.draw(this.renderer, this.shade);
    this.blur.draw(this.renderer, this.lens);
    this.film.draw(this.renderer, null);
  }
}
