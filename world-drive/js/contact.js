// Soft dark patch where a vehicle meets the road, so it sits on the ground at every quality level.
import * as T from 'three';
let geo, mat;
export function contactParts() {
  geo ??= new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, .025, 0);
  mat ??= new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: `varying vec2 u;varying float d;void main(){u=position.xz*2.;vec4 p=vec4(position,1.);
      #ifdef USE_INSTANCING
      p=instanceMatrix*p;
      #endif
      p=modelViewMatrix*p;d=-p.z;gl_Position=projectionMatrix*p;}`,
    fragmentShader: 'varying vec2 u;varying float d;void main(){vec2 q=abs(u);float a=smoothstep(1.,.62,q.x)*smoothstep(1.,.8,q.y);gl_FragColor=vec4(0.,0.,0.,a*.74*(1.-smoothstep(90.,220.,d)));}' });
  return [geo, mat];
}
export function contact(w, l) { const m = new T.Mesh(...contactParts()); m.scale.set(w, 1, l); m.renderOrder = 1; return m; }
export function contacts(n) { const m = new T.InstancedMesh(...contactParts(), n); m.count = 0; m.frustumCulled = false; m.renderOrder = 1; return m; }
