# usage: python3 -I fields-pack.py <prefix of fields.cpp's output> <out folder>
# fieldsd.webp: the two distance pictures and the one of the roads (roads.py) side by side; fieldsr.webp: direction of the rows, exact
import sys, os, numpy as np
from PIL import Image
q = lambda n: np.fromfile(f'{sys.argv[1]}_{n}.raw', 'u1').reshape(2048, 2048); out = sys.argv[2]
d = np.concatenate([q('s0'), q('s1'), q('road')], 1); Image.fromarray(d).save(out + '/fieldsd.webp', quality=78, method=6); r = q('dir'); Image.fromarray(np.stack([r] * 3, -1)).save(out + '/fieldsr.webp', lossless=True, quality=100, method=6)
b = np.asarray(Image.open(out + '/fieldsd.webp').convert('L')).astype(int); e = np.abs(b - d); n = np.abs(d.astype(int) - 128) < 60; n[:, 4096:] = d[:, 4096:] < 90; print('distance error, metres: mean %.3f, 99%% %.2f' % (e[n].mean() / 8, np.percentile(e[n], 99) / 8)); assert (np.asarray(Image.open(out + '/fieldsr.webp').convert('RGB'))[..., 0] == r).all()
for f in ('fieldsd', 'fieldsr'): print(f, os.path.getsize(f'{out}/{f}.webp'))
