"""Packs models for the web page: assets/<name>.glb -> assets/<name>.json + its textures as image files.

Some hosts serve .glb and .bin only as downloads, and visitors of a public link do not get those.
Usage: python3 tools/pack.py <folder with .glb and _body.bin files> assets
"""
import base64, glob, hashlib, json, os, struct, sys
src, out = sys.argv[1:3]
b64 = lambda b: base64.b64encode(b).decode()
save = lambda n, o: open(os.path.join(out, n + '.json'), 'w').write(json.dumps(o, separators=(',', ':'), ensure_ascii=False))
for f in sorted(glob.glob(src + '/*.glb')):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); B = b[28 + n:]; drop = set()
    for im in g.get('images', []):
        i = im.pop('bufferView'); v = g['bufferViews'][i]; o = v.get('byteOffset', 0); d = B[o:o + v['byteLength']]; drop.add(i)
        im['uri'] = 't_' + hashlib.md5(d).hexdigest()[:8] + '.' + im['mimeType'][6:].replace('jpeg', 'jpg'); open(os.path.join(out, im['uri']), 'wb').write(d)
    new, ren, views = bytearray(), {}, []
    for i, v in enumerate(g['bufferViews']):
        if i in drop: continue
        ren[i] = len(views); o = v.get('byteOffset', 0); new += b'\0' * (-len(new) % 4); d = B[o:o + v['byteLength']]; v['byteOffset'] = len(new); new += d; views.append(v)
    g['bufferViews'] = views
    for a in g['accessors']:
        if 'bufferView' in a: a['bufferView'] = ren[a['bufferView']]
        assert 'sparse' not in a
    new += b'\0' * (-len(new) % 4); g['buffers'] = [{'byteLength': len(new)}]
    save(os.path.basename(f)[:-4], {'gltf': g, 'bin': b64(new)})
for f in sorted(glob.glob(src + '/*_body.bin')): save(os.path.basename(f)[:-4], {'bin': b64(open(f, 'rb').read())})
