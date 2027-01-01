// One GLB reader for aircraft and props. Pictures inside the file are decoded straight from memory, with no blob: address in between.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { decode } from '../core.js';
import { MeshoptPlain } from './meshopt.js';
const loader = new GLTFLoader(); let dec = null; const decoder = () => dec ||= (MeshoptDecoder.supported ? MeshoptDecoder.ready.then(() => MeshoptDecoder, () => MeshoptPlain) : Promise.resolve(MeshoptPlain)).then(d => loader.setMeshoptDecoder(d));
loader.register(parser => { const seen = {}; parser.loadImageSource = i => seen[i] ? seen[i].then(t => t.clone()) : seen[i] = (async () => { const s = parser.json.images[i], b = await parser.getDependency('bufferView', s.bufferView); const t = new THREE.Texture(await decode(new Blob([b], { type: s.mimeType }), parser.options.path === 'small/' ? 512 : 0)); t.needsUpdate = true; t.userData.mimeType = s.mimeType; return t; })(); return { name: 'LOCAL_PICTURES' }; });
export const parseGLB = async (bytes, small) => { await decoder(); return new Promise((ok, bad) => loader.parse(bytes.buffer, small ? 'small/' : '', ok, bad)); };
