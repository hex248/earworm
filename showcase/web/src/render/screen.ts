import * as THREE from "three";

const camera = new THREE.OrthographicCamera();
const triangle = new THREE.BufferGeometry();
triangle.setAttribute(
  "position",
  new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
);

/** A shader that fills a whole target, drawn as one triangle so there is no seam. */
export class Pass {
  private readonly mesh: THREE.Mesh;
  constructor(
    fragmentShader: string,
    readonly uniforms: Record<string, THREE.IUniform>,
  ) {
    const vertexShader =
      "varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }";
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(triangle, material);
    this.mesh.frustumCulled = false;
  }

  draw(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null) {
    renderer.setRenderTarget(target);
    renderer.render(this.mesh, camera);
  }
}
