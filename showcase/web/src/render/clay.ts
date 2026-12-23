import * as THREE from "three";
import { LOOK } from "../look";
import { Pass } from "./screen";

const SIZE = 2048;

/** Draws one repeating patch of handled clay: its height, and where skin left ridges. */
const PATCH = /* glsl */ `
  varying vec2 vUv;
  vec2 rand2(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.xx + q.yz) * q.zy);
  }
  float smoothNoise(vec2 p, float period) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * f * (f * (f * 6. - 15.) + 10.);
    #define R(o) rand2(mod(i + o, period) + 7.).x
    return mix(mix(R(vec2(0, 0)), R(vec2(1, 0)), f.x), mix(R(vec2(0, 1)), R(vec2(1, 1)), f.x), f.y) * 2. - 1.;
  }
  /** Thumb presses: a shallow dish with a pushed-up rim, and ridges in some of them. */
  vec2 presses(vec2 uv, float cells, float seed, float ridged) {
    vec2 p = uv * cells, cell = floor(p);
    vec2 sum = vec2(0.);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 id = mod(cell + vec2(x, y), cells) + seed;
      vec2 r = rand2(id), s = rand2(id + 51.7);
      vec2 d = p - (cell + vec2(x, y) + .2 + .6 * r);
      float turn = s.x * 6.283;
      d = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * d;
      d.y *= .72;
      float far = length(d) / (.42 + .2 * s.y);
      float dish = -smoothstep(1., .1, far) + .35 * exp(-pow((far - 1.) * 7., 2.));
      sum.x += dish * (.5 + .5 * r.y);
      vec2 core = d + vec2(.05, .16);
      float whorl = length(core * vec2(1., .75)) + .02 * sin(core.x * 17.) + .015 * sin(core.y * 23. + 1.);
      float has = step(1. - ridged, rand2(id + 9.1).y) * smoothstep(.95, .5, far);
      sum.y += has * sin(whorl * cells * 0. + whorl * 165.);
    }
    return sum;
  }
  float height(vec2 uv, out float ridges) {
    vec2 big = presses(uv, 5., 0., .55);
    vec2 small = presses(uv + .37, 11., 90., 0.);
    ridges = big.y;
    float h = big.x * .0065 + small.x * .002;
    h += .004 * smoothNoise(uv * 7., 7.) + .0011 * smoothNoise(uv * 31., 31.);
    h += .00035 * smoothNoise(uv * 140., 140.);
    h += big.y * .00026;
    // short tool scrapes, all roughly one way
    vec2 s = vec2(uv.x * 9. + uv.y * 2., uv.y * 90.);
    h -= .0007 * smoothstep(.62, .95, smoothNoise(s + vec2(0., 0.), 90.)) ;
    // pits where air was trapped
    vec2 cell = floor(uv * 46.), at = fract(uv * 46.);
    vec2 r = rand2(mod(cell, 46.) + 300.);
    h -= .0011 * step(.86, r.x) * smoothstep(.16, .04, length(at - .3 - .4 * r.yx));
    return h;
  }
  void main() {
    float ridges;
    float h = height(vUv, ridges);
    gl_FragColor = vec4(h, abs(ridges), 0., 1.);
  }
`;

/** Turns heights into slopes, which is what lighting needs: slope in red and green, height in blue, ridges in alpha. */
const SLOPES = /* glsl */ `
  varying vec2 vUv; uniform sampler2D tHeight;
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    #define H(x, y) texelFetch(tHeight, (at + ivec2(x, y) + ${SIZE}) % ${SIZE}, 0)
    vec4 here = H(0, 0);
    gl_FragColor = vec4(vec2(H(1, 0).r - H(-1, 0).r, H(0, 1).r - H(0, -1).r) * ${SIZE / 2}., here.r * 60., here.g);
  }
`;

const shared = { uClay: { value: null as THREE.Texture | null }, uPose: { value: 0 } };

/** Draws the clay surface once. Call before the first frame, and again if the GPU resets. */
export function prepareClay(renderer: THREE.WebGLRenderer) {
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, {
    type: THREE.HalfFloatType,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
    anisotropy: 8,
  });
  const height = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.FloatType, depthBuffer: false });
  new Pass(PATCH, {}).draw(renderer, height);
  new Pass(SLOPES, { tHeight: { value: height.texture } }).draw(renderer, target);
  height.dispose();
  renderer.setRenderTarget(null);
  shared.uClay.value = target.texture;
}

/** Tells every puppet which stop-motion pose it is on. */
export function setPose(pose: number) {
  shared.uPose.value = pose;
}

/**
 * An animator touches one spot at a time. Each area of a puppet keeps its prints for a few seconds, then
 * has them pressed afresh over a few poses, while the areas round it stay as they were.
 */
const HANDLED = /* glsl */ `
  vec3 q = vAt * 1.7;
  float area = sin(q.x + 1.3 * sin(q.y * .8)) + sin(q.y * 1.2 + 1.7 * sin(q.z * .7)) + sin(q.z * 1.1 + 1.1 * sin(q.x));
  float age = uPose / ${(LOOK.posesPerSecond * LOOK.handledEvery).toFixed(1)} + area * .37;
  float turn = floor(age), fresh = smoothstep(.86, 1., age - turn);
  vec4 oldHeight, newHeight; vec3 oldSlope, newSlope;
  samplePatch(p + fract(vec3(.137, .311, .553) * turn), w, oldHeight, oldSlope);
  samplePatch(p + fract(vec3(.137, .311, .553) * (turn + 1.)), w, newHeight, newSlope);
  // most of the surface is never touched at all
  clayHeight = mix(clayHeight, mix(oldHeight, newHeight, fresh), .4);
  claySlope = mix(claySlope, mix(oldSlope, newSlope, fresh), .4);
`;

let made = 0;

export interface ClayOptions {
  color: THREE.ColorRepresentation;
  roughness?: number;
  /** How deep the prints and dents are. Zero for polished eyes. */
  worked?: number;
  /** Whether it is handled between shots. The set isn't. */
  puppet?: boolean;
  /** Colours of pressed layers of soil, from the bottom up. `color` is then the inside of the hole. */
  layers?: string[];
  /** How much it shows of its own colour in the dark. Only for the painted sky. */
  glow?: number;
  side?: THREE.Side;
}

/**
 * Light carries a little way into plasticine, so the edge of a shadow on a puppet is soft and warm, never
 * grey. The set is too thick for it.
 */
const DIFFUSE = "reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );";
const LIGHTING = THREE.ShaderChunk.lights_physical_pars_fragment;
const SOAKED = LIGHTING.replace(
  DIFFUSE,
  `vec3 reach = vec3(.12, .05, .035);
  vec3 soak = saturate((dot(geometryNormal, directLight.direction) + reach) / (1. + reach));
  reflectedLight.directDiffuse += soak * directLight.color * diffuseBRDF * ( 1.0 - F );`,
);
if (SOAKED === LIGHTING) throw Error("three.js changed its lighting shader");

/** Which pressed layer of soil a point is in. The fraction is how far up that layer it is. */
export function layerAt(x: number, y: number) {
  return (
    (y + 0.2 * Math.sin(x * 0.55 + 1) + 0.09 * Math.sin(x * 1.7) + 0.04 * Math.sin(x * 4.1 + 2) + 40) / 1.18
  );
}

const LAYERS = /* glsl */ `
  float layer = (vAt.y + .2 * sin(vAt.x * .55 + 1.) + .09 * sin(vAt.x * 1.7) + .04 * sin(vAt.x * 4.1 + 2.) + 40.) / 1.18;
  // inside the hole they give way to the plain clay of its walls
  diffuseColor.rgb = mix(uLayers[int(mod(layer, float(uLayers.length())))], diffuseColor.rgb, smoothstep(.12, -.3, vAt.z));
`;

export function clay({
  color,
  roughness = 0.66,
  worked = 1,
  puppet = false,
  layers,
  glow = 0,
  side,
}: ClayOptions) {
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness,
    emissive: color,
    emissiveIntensity: glow,
    side: side ?? THREE.FrontSide,
  });
  // each piece shows a different part of the patch. Layered soil has to line up with its shape instead
  const rest = layers ? new THREE.Vector3() : new THREE.Vector3(0.71, 1.37, 2.03).multiplyScalar(made++ % 97);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, {
      uWorked: { value: worked },
      uRest: { value: rest },
      uLayers: { value: (layers ?? []).map((c) => new THREE.Color(c)) },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vAt; varying vec3 vFacing; uniform vec3 uRest;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        // fixed to the clay itself, so prints move with it
        vAt = position + uRest;
        vFacing = normal;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vAt; varying vec3 vFacing;
        uniform sampler2D uClay; uniform float uPose, uWorked;
        ${layers ? `uniform vec3 uLayers[${layers.length}];` : ""}
        uniform mat3 normalMatrix;
        vec4 clayHeight; vec3 claySlope;
        void samplePatch(vec3 p, vec3 w, out vec4 height, out vec3 slope) {
          vec4 x = texture2D(uClay, p.zy), y = texture2D(uClay, p.xz + .31), z = texture2D(uClay, p.xy + .67);
          slope = w.x * vec3(0., x.y, x.x) + w.y * vec3(y.x, 0., y.y) + w.z * vec3(z.x, z.y, 0.);
          height = x * w.x + y * w.y + z * w.z;
        }
        void readClay() {
          vec3 n = normalize(vFacing), w = pow(abs(n), vec3(5.));
          w /= w.x + w.y + w.z;
          vec3 p = vAt / ${LOOK.clayTile.toFixed(2)};
          samplePatch(p, w, clayHeight, claySlope);
          ${puppet ? HANDLED : ""}
          claySlope -= n * dot(n, claySlope);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        readClay();
        ${layers ? LAYERS : ""}
        // kneaded colour is never even, and grime settles in the dents
        diffuseColor.rgb *= 1. + uWorked * clamp(clayHeight.b * .32, -.22, .1);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.08, .97, .9), uWorked * .5 * sin(vAt.x * 1.9 + sin(vAt.y * 2.7) * 1.4));`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor - uWorked * (.1 * clayHeight.a + .05 * clayHeight.b), .06, 1.);",
      )
      .replace(
        "#include <normal_fragment_maps>",
        "normal = normalize(normal - uWorked * 1.15 * (normalMatrix * claySlope) * (gl_FrontFacing ? 1. : -1.));",
      )
      .replace("#include <lights_physical_pars_fragment>", puppet ? SOAKED : LIGHTING)
      .replace(
        "#include <opaque_fragment>",
        // one bad pixel would spread through the lens blur
        `#include <opaque_fragment>
        gl_FragColor = vec4(all(lessThan(gl_FragColor.rgb, vec3(1e4))) ? clamp(gl_FragColor.rgb, 0., 12.) : vec3(0.), 1.);`,
      );
  };
  material.customProgramCacheKey = () => `clay-${puppet}-${layers?.length}`;
  return material;
}
