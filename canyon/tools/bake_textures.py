#!/usr/bin/env python3
"""Downloads USGS aerial imagery (public domain) and packs an ambientCG rock scan (CC0) for the terrain.
Writes assets/aerial.jpg, assets/aerial_far.jpg and assets/rock.jpg."""
import io, os, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets')
URL = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{}/{}/{}'
UA = {'User-Agent': 'canyon-game-bake'}

def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read()

def mosaic(z, x0, y0, n):
    img = Image.new('RGB', (n * 256, n * 256))
    cells = [(i, j) for j in range(n) for i in range(n)]
    with ThreadPoolExecutor(6) as ex:
        for (i, j), d in zip(cells, ex.map(lambda c: get(URL.format(z, y0 + c[1], x0 + c[0])), cells)):
            img.paste(Image.open(io.BytesIO(d)).convert('RGB'), (i * 256, j * 256))
    return img

# same footprint as bake_terrain.py (z13 tiles 1542..1547 x 3210..3215), one level sharper
mosaic(14, 1542 * 2, 3210 * 2, 12).save(f'{OUT}/aerial.jpg', quality=80)
# far field: the z10 5x5 block, fetched at z11
cx, cy = (1542 + 3) / 8, (3210 + 3) / 8
fx0, fy0 = int(cx) - 2, int(cy) - 2
mosaic(11, fx0 * 2, fy0 * 2, 10).resize((2048, 2048), Image.LANCZOS).save(f'{OUT}/aerial_far.jpg', quality=78)

z = zipfile.ZipFile(io.BytesIO(get('https://ambientcg.com/get?file=Rock029_1K-JPG.zip')))
nrm = np.asarray(Image.open(z.open('Rock029_1K-JPG_NormalGL.jpg')).convert('RGB'), np.float32)
col = np.asarray(Image.open(z.open('Rock029_1K-JPG_Color.jpg')).convert('L'), np.float32)
lum = np.clip((col - col.mean()) / col.std() * 46 + 128, 0, 255)
Image.fromarray(np.dstack([nrm[..., 0], nrm[..., 1], lum]).astype(np.uint8), 'RGB').save(f'{OUT}/rock.jpg', quality=88)
