#!/usr/bin/env python3
"""Pack a photo-scanned ground material into two small pictures for the game.

  python3 -I tools/ground.py <colour> <normal, OpenGL style> <height> <ao or -> <roughness or -> <assets/g_name> [flatten .7] [quality 80] [picture size 1024]

  g_name.webp    colour, with slow light and dark patches evened out so that the repeats do not show
  g_name_n.webp  grey strip, top to bottom: normal x, normal y, height, then ambient occlusion | roughness at half size

Grey pictures keep every pixel sharp where a colour picture would blur two of its three channels.
Prints the mean colour (linear) and how much the slopes were stretched to fill the 8 bits.
"""
import sys, os, json, zipfile, io
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

def rd(p, S, mode='RGB'):  # a file, or file.zip:part-of-the-name
    if '.zip:' in p:
        z, k = p.split('.zip:'); Z = zipfile.ZipFile(z + '.zip'); p = io.BytesIO(Z.read([n for n in Z.namelist() if k in n][0]))
    im = Image.open(p)
    if im.mode.startswith('I'): a = np.asarray(im).astype(np.float32); im = Image.fromarray(a / max(a.max(), 1) * 255.).convert('F')
    else: im = im.convert(mode).convert('RGB' if mode == 'RGB' else 'L')
    return np.asarray(im.resize((S, S), Image.LANCZOS)).astype(np.float32) / 255

def main(col, nor, hei, ao, rough, out, flat='.7', q='80', S='1024'):
    flat, q, S = float(flat), int(q), int(S); lin = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4); srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-6, None) ** (1 / 2.4) - .055)
    c = lin(rd(col, S)); lum = c @ np.array([.2126, .7152, .0722]); b = gaussian_filter(lum, S * .11, mode='wrap'); c *= ((lum.mean() / b) ** flat)[..., None]; c = np.clip(c, 0, 1); mean = c.mean((0, 1))
    Image.fromarray((np.clip(srgb(c), 0, 1) * 255 + .5).astype(np.uint8)).save(out + '.webp', quality=q, method=6)
    n = rd(nor, S) * 2 - 1; n = n[..., :2] / np.clip(n[..., 2:], .15, None); n -= n.mean((0, 1)); k = np.percentile(np.abs(n), 99.6); n = np.clip(n / k, -1, 1) * .5 + .5
    h = rd(hei, S, 'L'); h = h - gaussian_filter(h, S * .16, mode='wrap') * flat; lo, hi = np.percentile(h, [.5, 99.5]); h = np.clip((h - lo) / (hi - lo), 0, 1)
    H = S // 2; cav = np.clip(.75 + (h - gaussian_filter(h, S * .012, mode='wrap')) * 2.2, 0, 1); a = rd(ao, S, 'RGB')[..., 0] * cav ** .5 if ao != '-' else cav; r = rd(rough, S, 'RGB')[..., 1] if rough != '-' else np.full((S, S), .85, np.float32)
    half = lambda a: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((H, H), Image.BOX)).astype(np.float32) / 255
    st = np.concatenate([n[..., 0], n[..., 1], h, np.concatenate([half(a), half(r)], 1)], 0); Image.fromarray((st * 255 + .5).astype(np.uint8)).save(out + '_n.webp', quality=q - 8, method=6)
    print(os.path.basename(out), json.dumps({'mean': [round(float(x), 3) for x in mean], 'slope': round(float(k), 2), 'kb': [os.path.getsize(out + s) // 1024 for s in ('.webp', '_n.webp')]}))

if __name__ == '__main__': main(*sys.argv[1:])
