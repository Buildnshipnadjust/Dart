# Rebuilds src/js/06-shapes.js data from Natural Earth 1:50m admin-0 countries (public domain).
# Needs ne_50m_admin_0_countries.geojson from github.com/nvkelso/natural-earth-vector.
# one small outline per destination country, from public-domain Natural Earth 1:50m
import json, math, re
js=open('/home/claude/dart/src/js/00-data.js',encoding='utf8').read().split('\n')
l=[x for x in js if x.startswith('rows("PT|Portugal')][0]
R=[r.split('|') for r in json.loads(l[l.index('"'):l.rindex('"')+1]).strip().split('\n')]
g=json.load(open('/tmp/ne/natural-earth-vector/geojson/ne_50m_admin_0_countries.geojson'))
polys=[]
def area(p): return abs(sum(p[i][0]*p[i-1][1]-p[i-1][0]*p[i][1] for i in range(len(p))))/2
def inside(p,x,y):
    c=False
    for i in range(len(p)):
        a,b=p[i],p[i-1]
        if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]: c=not c
    return c
for f in g['features']:
    geo=f['geometry']; P=geo['coordinates'] if geo['type']=='MultiPolygon' else [geo['coordinates']]
    for p in P:
        r=[(q[0],q[1]) for q in p[0]]
        if len(r)>3: polys.append(dict(f=f['properties']['ADM0_A3'],iso=f['properties']['ISO_A2_EH'],r=r,a=area(r)))
def shift(r,lon): # unwrap around the country's own longitude
    return [ (x-360 if x-lon>180 else x+360 if x-lon<-180 else x, y) for x,y in r]
def dp(pts,eps):
    if len(pts)<3: return pts
    (x1,y1),(x2,y2)=pts[0],pts[-1]; dx,dy=x2-x1,y2-y1; L=math.hypot(dx,dy) or 1e-9
    m,k=0,0
    for i in range(1,len(pts)-1):
        d=abs(dy*(pts[i][0]-x1)-dx*(pts[i][1]-y1))/L if L>1e-6 else math.hypot(pts[i][0]-x1,pts[i][1]-y1)
        if d>m: m,k=d,i
    if m<=eps: return [pts[0],pts[-1]]
    return dp(pts[:k+1],eps)[:-1]+dp(pts[k:],eps)
ALPH=[c for c in map(chr,range(40,127)) if c not in '\\"`$<&|'] ; N=len(ALPH)-1
out={}; miss=[]
for r in R:
    iso,lat,lon=r[0],float(r[3]),float(r[4])
    best=None
    for p in polys:
        q=shift(p['r'],lon); cx=sum(a for a,_ in q)/len(q); cy=sum(b for _,b in q)/len(q)
        d=0 if inside(q,lon,lat) else math.hypot((cx-lon)*math.cos(math.radians(lat)),cy-lat)
        same=p['iso']==iso
        key=(0 if same else 1, d if not same else -p['a'])
        if same or d<1.0:
            if best is None or key<best[0]: best=(key,p)
    if not best: miss.append(iso); continue
    m=best[1]; mq=shift(m['r'],lon); xs=[a for a,_ in mq]; ys=[b for _,b in mq]
    mcx,mcy=(min(xs)+max(xs))/2,(min(ys)+max(ys))/2; diag=math.hypot((max(xs)-min(xs))*math.cos(math.radians(mcy)),max(ys)-min(ys))
    keep=[]
    for p in polys:
        if p['f']!=m['f']: continue
        q=shift(p['r'],lon); cx=sum(a for a,_ in q)/len(q); cy=sum(b for _,b in q)/len(q)
        if iso=='NO' and cy>72: continue
        if iso=='SJ' and cy<74: continue
        if iso!='SJ' and m['f']=='NOR' and iso!='NO': continue
        dd=math.hypot((cx-mcx)*math.cos(math.radians(mcy)),cy-mcy)
        if dd>max(1.5*diag,1.2) and p is not m: continue
        if iso in('ES','PT','EC','CL','AU','NZ','ZA') and dd>0.95*diag and p['a']<m['a']*.2: continue
        if iso not in ('ID','PH','FJ','SB','VU') and p['a']<m['a']*0.004 and p is not m: continue
        keep.append((p['a'],q))
    keep.sort(key=lambda z:-z[0]); keep=keep[:14]
    k=math.cos(math.radians(mcy)); K=[[(x*k,-y) for x,y in q] for _,q in keep]
    X=[a for q in K for a,_ in q]; Y=[b for q in K for _,b in q]
    w,h=max(X)-min(X),max(Y)-min(Y); s=N/max(w,h,1e-6); ox=(N-w*s)/2; oy=(N-h*s)/2
    S=[]
    for q in K:
        z=[((a-min(X))*s+ox,(b-min(Y))*s+oy) for a,b in q]
        half=len(z)//2; z2=dp(z[:half+1],.75)[:-1]+dp(z[half:],.75)
        o=[]; 
        for a,b in z2:
            t=(round(a),round(b))
            if not o or o[-1]!=t: o.append(t)
        if len(o)>=3: S.append(''.join(ALPH[a]+ALPH[b] for a,b in o))
    if not S: miss.append(iso); continue
    out[iso]=' '.join(S)
print(len(out),'shapes; missing',miss,'bytes',sum(len(v)+5 for v in out.values()))
json.dump(dict(alph=''.join(ALPH),s=out),open('/tmp/shapes.json','w'))
from PIL import Image,ImageDraw,ImageFont
im=Image.new('RGB',(22*70,12*84),'white'); d=ImageDraw.Draw(im); f=ImageFont.load_default(11)
for i,(iso,v) in enumerate(out.items()):
    x0,y0=(i%22)*70+3,(i//22)*84+3
    for poly in v.split(' '):
        pts=[(x0+ALPH.index(poly[j])/N*62,y0+ALPH.index(poly[j+1])/N*62) for j in range(0,len(poly),2)]
        d.polygon(pts,fill=(18,184,176))
    d.text((x0+22,y0+66),iso,fill='black',font=f)
im.save('/home/claude/v6/shots/shapes.png')
