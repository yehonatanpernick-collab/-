"""python3 pack_twigs.py <dir from bake_twigs.cjs> <assets dir> <layers> : downsample, add inter-leaf occlusion, pack into the strips the game loads."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
src, dst, n = sys.argv[1], sys.argv[2], int(sys.argv[3]); S = 512
C = np.zeros((S * n, S, 4), np.uint8); N = np.zeros((S * n, S, 3), np.uint8); rep = []
for i in range(n):
    c, m, d = (np.asarray(Image.open(f'{src}/{i}_{k}.png').convert('RGBA')).astype(np.float32) / 255 for k in 'cnd')
    a = c[..., 3]; z = np.where(a > .5, d[..., 0], 0)
    occ = np.zeros_like(z)                                          # how much foliage stands in front of / around each texel
    for r, w in ((10, .5), (32, .5)):
        w0 = nd.uniform_filter((a > .5).astype(np.float32), r); zm = nd.uniform_filter(z, r) / np.maximum(w0, 1e-3); occ += w * np.clip((zm - z) * (14 if r == 10 else 9), 0, 1) * w0
    ao = 1 - .62 * np.clip(occ, 0, 1); L = np.clip(c[..., :3], 0, 1) ** 2.2 * (.58 + .42 * ao)[..., None] * 1.08
    q = lambda x: x.reshape(S, 4, S, 4, -1).mean((1, 3)); A = q(a)[..., 0]; w = np.maximum(A, 1e-3)[..., None]
    col = q(L * a[..., None]) / w; nm = q(m[..., :3] * a[..., None]) / w
    ii = nd.distance_transform_edt(A < .12, return_distances=False, return_indices=True); col = nd.uniform_filter(col[ii[0], ii[1]], (1, 1, 1)); nm = nm[ii[0], ii[1]]   # bleed colour outwards, clean mips
    y = slice(i * S, i * S + S); C[y] = np.dstack([np.clip(col, 0, 1) ** (1 / 2.2), A]) * 255 + .5; N[y] = np.clip(nm, 0, 1) * 255 + .5; rep.append(round(float(A.mean()), 2))
for k in range(0, n, 16):                                           # webp is limited to 16383 px: several strips
    e = min(n, k + 16); q = k // 16
    Image.fromarray(C[k * S:e * S, :, :3]).save(f'{dst}/twig_c{q}.webp', quality=82, method=6)
    Image.fromarray(C[k * S:e * S, :, 3]).save(f'{dst}/twig_a{q}.webp', quality=78, method=6)
    Image.fromarray(N[k * S:e * S]).resize((S // 2, (e - k) * S // 2), Image.LANCZOS).save(f'{dst}/twig_n{q}.webp', quality=82, method=6)
print('coverage', rep)
