"""Fetch open records for the study area -> raw/*.json.  Usage: fetch_records.py <out dir>"""
import json,sys,os,time,urllib.request,urllib.parse,subprocess
from concurrent.futures import ThreadPoolExecutor
out=sys.argv[1]; os.makedirs(out,exist_ok=True); W,S,E,N=34.96,31.70,35.24,31.86
def get(u,data=None,t=70):
    r=urllib.request.Request(u,data=data,headers={'User-Agent':'jerusalem-wild-research/1.0'})
    for k in range(3):
        try: return json.load(urllib.request.urlopen(r,timeout=t))
        except Exception as e: err=e; time.sleep(3*k+2)
    return {'error':str(err)}
save=lambda n,d:json.dump(d,open(f'{out}/{n}.json','w'),ensure_ascii=False)
here=os.path.dirname(os.path.abspath(__file__))
lat=json.loads(subprocess.check_output(['node','-e',"console.log(JSON.stringify(require('%s/../content.js').GROUPS.flatMap(g=>g[2].map(s=>s[1]))))"%here]))
def sp(l):
    res=[]
    for q in [x.strip() for x in l.split('(')[0].split(',')]:
        q=q.replace(' spp.','')
        if '. ' in q and q.split('.')[0][-1:].isupper() and len(q.split('.')[0])==1: q=l.split()[0]+q[2:]
        m=get('https://api.gbif.org/v1/species/match?name='+urllib.parse.quote(q)); k=m.get('acceptedUsageKey') or m.get('usageKey')
        if not k: res.append(dict(q=q,n=None,m=m.get('matchType') or m.get('error'))); continue
        o=get(f'https://api.gbif.org/v1/occurrence/search?taxonKey={k}&decimalLatitude={S},{N}&decimalLongitude={W},{E}&limit=0&facet=year&facetLimit=300')
        ys=[int(c['name']) for f in o.get('facets',[]) for c in f['counts']]
        res.append(dict(q=q,key=k,rank=m.get('rank'),n=o.get('count'),last=max(ys) if ys else None,first=min(ys) if ys else None,err=o.get('error')))
    return l,res
def gbif():
    with ThreadPoolExecutor(5) as p: save('gbif',dict(p.map(sp,lat)))
def osm():
    b=f'({S},{W},{N},{E})'
    q=f'[out:json][timeout:60];(node[natural=spring]{b};node[natural=peak]{b};way[natural=water]{b};way[waterway]["name"]{b};);out center tags;'
    save('osm',get('https://overpass-api.de/api/interpreter',urllib.parse.urlencode({'data':q}).encode(),90))
def clim():
    save('clim',get('https://archive-api.open-meteo.com/v1/archive?latitude=31.78&longitude=35.15&elevation=750&start_date=1991-01-01&end_date=2020-12-31&daily=precipitation_sum,snowfall_sum,temperature_2m_mean&timezone=Asia%2FJerusalem',t=90))
with ThreadPoolExecutor(3) as p: [f.result() for f in [p.submit(x) for x in(gbif,osm,clim)]]
