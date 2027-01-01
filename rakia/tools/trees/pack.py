import sys,json
from PIL import Image
src,dst=sys.argv[1:3]; info=[]
for i in range(8):
    m=json.load(open(f'{src}/{i}.json')); info.append({'n':m['name'],'k':round(2*m['rad']/m['h'],4)})
    for k in range(2):
        im=Image.frombytes('RGBA',(1024,1024),open(f'{src}/{i}_{k}.raw','rb').read())
        if k: im.convert('RGB').save(f'{dst}/tree{i}n.webp',quality=72,method=6)
        else: im.save(f'{dst}/tree{i}c.webp',quality=80,method=6,alpha_quality=80,exact=True)
json.dump(info,open(f'{dst}/trees.json','w'))
