// What the player's vehicle reflects: its real surroundings, drawn from its own position into a cube, one side per frame.
import * as T from 'three';
const GL = `uniform samplerCube mrT;uniform vec4 mrP; // size, strength, ground shade, on
vec3 mirrorAt(vec3 n,vec3 v,float ro,out float k){vec3 r=(vec4(reflect(-v,n),0.)*viewMatrix).xyz;k=(1.-smoothstep(.5,.72,ro))*mrP.w;float l=max(.35,log2(mrP.x)+.3+2.*log2(max(ro,.02)));vec3 c=min(textureLod(mrT,r,l).rgb,vec3(14.));return c*mix(1.,mrP.z,smoothstep(-.05,-.6,r.y));}`;
export class Mirror {
  constructor(r, scene, size) {
    this.r = r; this.scene = scene; this.i = 0; this.n = 0; this.u = { mrT: { value: null }, mrP: { value: new T.Vector4(size, 1, .8, 0) } }; if (!size) return;
    this.rt = new T.WebGLCubeRenderTarget(size, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); this.cube = new T.CubeCamera(.4, 9000, this.rt); this.cube.coordinateSystem = r.coordinateSystem; this.cube.updateCoordinateSystem(); this.u.mrT.value = this.rt.texture;
  }
  // paint, glass, chrome: everything smooth enough to mirror
  apply(mats) {
    if (!this.rt) return; for (const m of mats) { if (!m.isMeshStandardMaterial || m.userData.mr) continue; m.userData.mr = 1; const old = m.onBeforeCompile; m.defines = { ...m.defines, LOCAL_ENV: '' };
      m.onBeforeCompile = (s, r) => { old?.call(m, s, r); Object.assign(s.uniforms, this.u); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + GL).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
        {float k9;vec3 c9=mirrorAt(geometryNormal,geometryViewDir,material.roughness,k9);radiance=mix(radiance,c9*mrP.y,k9);
        #ifdef USE_CLEARCOAT
        c9=mirrorAt(geometryClearcoatNormal,geometryViewDir,material.clearcoatRoughness,k9);clearcoatRadiance=mix(clearcoatRadiance,c9*mrP.y,k9);
        #endif
        }
        #endif`); };
      const key = m.customProgramCacheKey?.bind(m); m.customProgramCacheKey = () => 'mir1' + (old && old !== T.Material.prototype.onBeforeCompile ? key?.() ?? '' : ''); m.needsUpdate = true; }
  }
  // hide: objects that must not appear (the vehicle itself, smoke); trees are drawn as pictures at every distance
  update(pos, hide, o) {
    if (!this.rt) return; const r = this.r, t = r.getRenderTarget(), sh = r.shadowMap.autoUpdate, was = hide.map(h => h && h.visible), nr = o.trees?.nr.value, kx = nr?.x, ky = nr?.y, near = o.trees?.L.map(e => e.near.visible), sc = o.sky.U.sunC.value, sr = sc.r, sg = sc.g, sb = sc.b, first = this.n < 6;
    hide.forEach(h => { if (h) h.visible = false; }); if (nr) { nr.x = .01; nr.y = .005; o.trees.L.forEach(e => { e.near.visible = false; }); } sc.setRGB(0, 0, 0); r.shadowMap.autoUpdate = false;
    this.cube.position.copy(pos); this.cube.updateMatrixWorld(); for (let q = 0; q < (first ? 6 : 1); q++) { this.i = (this.i + 1) % 6; r.setRenderTarget(this.rt, [0, 4, 2, 1, 5, 3][this.i]); r.render(this.scene, this.cube.children[[0, 4, 2, 1, 5, 3][this.i]]); this.n++; }
    r.setRenderTarget(t); r.shadowMap.autoUpdate = sh; sc.setRGB(sr, sg, sb); if (nr) { nr.x = kx; nr.y = ky; o.trees.L.forEach((e, i) => { e.near.visible = near[i]; }); } hide.forEach((h, i) => { if (h) h.visible = was[i]; }); this.u.mrP.value.w = 1;
  }
  reset() { this.n = 0; }
}
