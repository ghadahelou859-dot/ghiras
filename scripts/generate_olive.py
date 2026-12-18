"""Original deterministic olive models and PBR surface maps for Ghiras.
No third-party images, meshes, fonts or paid assets. Coordinates are metres, Y up.
"""
import json, struct, math, random, pathlib
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

OUT=pathlib.Path("assets/orchard"); OUT.mkdir(parents=True,exist_ok=True)
rng=random.Random(476231)
def unit(v):
    v=np.array(v,dtype=float); return v/max(np.linalg.norm(v),1e-8)
def basis(d):
    d=unit(d); a=unit(np.cross(d,[0,1,0] if abs(d[1])<.9 else [1,0,0])); return a,unit(np.cross(d,a))
def add(v,w): return np.array(v)+np.array(w)
def blend(a,b,t): return np.array(a)*(1-t)+np.array(b)*t
class Mesh:
    def __init__(self): self.p=[]; self.n=[]; self.c=[]; self.uv=[]; self.i=[]
    def vert(self,p,n,c,uv=(0,0)):
        self.p.append(p);self.n.append(n);self.uv.append(uv)
        def linear(x):
            x=max(0,min(1,x))
            return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
        self.c.append(tuple(int(linear(i)*255) for i in c));return len(self.p)-1
    def tri(self,a,b,c):self.i.extend((a,b,c))

def tube(m,pts,rs,rnd,sides=12,rough=.12):
    """Catmull-Rom sampled sculptural stems, stable ring frame, bark UV."""
    pts=[np.array(p,dtype=float) for p in pts]; samples=[]; radii=[]
    detail=5 if max(rs)>.08 else 3 if max(rs)>.025 else 1
    for j in range(len(pts)-1):
        a,b,c,d=pts[max(j-1,0)],pts[j],pts[j+1],pts[min(j+2,len(pts)-1)]
        for k in range(detail):
            t=k/detail
            q=.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t)
            samples.append(q);radii.append(rs[j]*(1-t)+rs[j+1]*t)
    samples.append(pts[-1]);radii.append(rs[-1])
    start=len(m.p); length=0.0; prev_a=None
    # Same crease channels down the full length, with axial undulation.
    phase=rnd.random()*math.tau; fissures=[rnd.uniform(.65,1.25) for _ in range(sides+1)]
    for j,(p,r) in enumerate(zip(samples,radii)):
        d=unit(samples[min(j+1,len(samples)-1)]-samples[max(0,j-1)])
        if j: length+=np.linalg.norm(samples[j]-samples[j-1])
        if prev_a is None:a,b=basis(d)
        else:
            a=unit(prev_a-d*np.dot(prev_a,d)); b=unit(np.cross(d,a))
        prev_a=a
        for i in range(sides+1):
            t=2*math.pi*i/sides
            ridge=1+rough*(math.sin(5*t+phase+j*.1)+.5*math.sin(3*t-phase+j*.065))+.035*math.sin(11*t+j*.4)
            v=math.cos(t)*a+math.sin(t)*b
            x=p+v*r*ridge
            tone=.78+.18*math.sin(5*t+phase+j*.1)+.08*math.sin(11*t+j*.4)
            m.vert(x,v,(.64*tone,.57*tone,.48*tone),(i/sides,length*.85))
    k=sides+1
    for j in range(len(samples)-1):
        for i in range(sides):
            a=start+j*k+i;b=a+1
            m.tri(a,b,a+k);m.tri(b,b+k,a+k)
    cap=m.vert(samples[-1],unit(samples[-1]-samples[-2]),(.48,.4,.31),(.5,.5))
    for i in range(sides):m.tri(cap,start+(len(samples)-1)*k+i,start+(len(samples)-1)*k+i+1)

def leaf(m,p,d,l,w,rnd):
    # Olive leaf: lanceolate pointed ends, folded central vein, subtle curl.
    d=unit(d); a,b=basis(d)
    if b[1]<0: a,b=-a,-b
    q=np.array(p); lean=b*w*.18
    # narrow curving six-vertex blade; central ridge catches silver-green light
    positions=[q, q+d*l*.38+a*w*.50, q+d*l*.38+lean,
               q+d*l*.38-a*w*.50,q+d*l,q+d*l*.76+lean*.6]
    col=rnd.choice([(.29,.39,.22),(.37,.46,.28),(.46,.53,.34),(.50,.56,.39),(.25,.34,.18),(.63,.68,.51)])
    # Each half is a different green, olive-silver vein part.
    colors=[col,tuple(x*.83 for x in col),tuple(min(1,x*1.12) for x in col),tuple(x*.92 for x in col),col,col]
    st=len(m.p)
    for pos,c in zip(positions,colors):m.vert(pos,b,c)
    for t in [(0,1,2),(0,2,3),(1,4,5),(1,5,2),(2,5,3),(3,5,4)]:m.tri(*(st+i for i in t))

def ellipsoid(m,p,scale,c,rnd,sides=8,rings=5):
    st=len(m.p);p=np.array(p);sc=np.array(scale)
    for j in range(rings+1):
        v=math.pi*j/rings
        for i in range(sides):
            t=2*math.pi*i/sides; normal=np.array([math.sin(v)*math.cos(t),math.cos(v),math.sin(v)*math.sin(t)])
            m.vert(p+normal*sc,unit(normal/sc),tuple(x*rnd.uniform(.92,1.08) for x in c))
    for j in range(rings):
        for i in range(sides):
            a=st+j*sides+i;b=st+j*sides+(i+1)%sides;m.tri(a,a+sides,b);m.tri(b,a+sides,b+sides)

def build(stage,quality):
    rnd=random.Random(7321+stage*31); bark,leaves,fruit=Mesh(),Mesh(),Mesh()
    if stage==0:
        ellipsoid(fruit,[0,.028,0],[.048,.045,.032],(.48,.34,.18),rnd,12,8)
    elif stage==1:
        path=[[0,0,0],[.005,.12,.008],[-.012,.25,.008],[.01,.38,-.013]]
        tube(bark,path,[.012,.009,.006,.002],rnd,8,.08)
        for i in range(7):
            t=i*2.39;p=[0,.12+i*.037,0];d=[math.cos(t),.35,math.sin(t)]
            leaf(leaves,p,d,.13,.031,rnd)
    elif stage==2:
        tube(bark,[[0,0,0],[.03,.24,0],[-.045,.51,.025],[.01,.86,0],[.04,1.22,.03]],[.045,.032,.027,.019,.006],rnd,12)
        for k in range(7):
            theta=2.399*k; h=.37+k*.102
            p=np.array([.0,h,0]);end=p+np.array([math.cos(theta)*(.25+.06*rnd.random()),.18,math.sin(theta)*(.25+.06*rnd.random())])
            tube(bark,[p,blend(p,end,.45),end],[.016,.01,.003],rnd,6)
            for i in range(24):
                t=i/23;base=blend(p,end,t)+np.array([rnd.uniform(-.025,.025),rnd.uniform(-.018,.018),rnd.uniform(-.025,.025)])
                a=theta+rnd.uniform(-1.6,1.6);leaf(leaves,base,[math.cos(a),rnd.uniform(-.35,.65),math.sin(a)],rnd.uniform(.095,.15),rnd.uniform(.018,.026),rnd)
    else:
        mult=.68 if stage==3 else 1
        # Olive trees have short sculptural twisted trunks and open umbrella canopies.
        base=np.array([0,0,0]); h=3.7*mult
        primary=[[0,0,0],[-.14,.37,0],[.05,.78,.05],[-.12,1.16,-.06],[.08,1.52,.03],[.02,1.88,-.11]]
        tube(bark,np.array(primary)*mult,np.array([.38,.34,.29,.26,.21,.14])*mult,rnd,24 if quality=='high' else 16,.24)
        for i in range(5):
            theta=i*math.tau/5+.16
            start=np.array([math.cos(theta)*.2,.08,math.sin(theta)*.2])*mult
            end=np.array([math.cos(theta)*(.63+rnd.random()*.18),.015,math.sin(theta)*(.58+rnd.random()*.18)])*mult
            tube(bark,[start,blend(start,end,.55)+[0,.02,0],end],[.14*mult,.075*mult,.008],rnd,10,.25)
        # Several crooked scaffold limbs, each with divergent secondary and fine shoots.
        endpoints=[]
        for k in range(7 if stage==4 else 5):
            theta=k*math.tau/(7 if stage==4 else 5)+rnd.uniform(-.3,.3)
            direction=np.array([math.cos(theta),0,math.sin(theta)])
            side=np.array([-direction[2],0,direction[0]])
            p0=np.array([0,1.25+rnd.uniform(-.13,.4),0])*mult
            p1=p0+(direction*.70+[0,.52,0]+side*.16)*mult
            p2=p0+(direction*1.38+[0,.98+rnd.random()*.21,0]-side*.13)*mult
            p3=p0+(direction*1.78+[0,1.44+rnd.random()*.16,0]+side*.24)*mult
            tube(bark,[p0,p1,p2,p3],np.array([.19,.13,.073,.019])*mult,rnd,12,.20)
            for j in range(7):
                t=.28+.10*j
                start=blend(p1,p2,t*2) if t<.5 else blend(p2,p3,(t-.5)*2)
                a=theta+(1 if j%2 else -1)*rnd.uniform(.35,1.12)
                d=np.array([math.cos(a),0,math.sin(a)])
                e=start+(d*rnd.uniform(.46,.77)+[0,rnd.uniform(.29,.72),0])*mult
                mid=blend(start,e,.51)+[0,.10*mult,0]
                tube(bark,[start,mid,e],np.array([.035,.021,.006])*mult,rnd,7,.10)
                for k2 in range(4):
                    newstart=blend(mid,e,k2*.25)
                    a2=a+(1 if k2%2 else -1)*rnd.uniform(.22,1.4)
                    d2=np.array([math.cos(a2),rnd.uniform(.18,.85),math.sin(a2)])
                    e2=newstart+unit(d2)*rnd.uniform(.26,.46)*mult
                    tube(bark,[newstart,blend(newstart,e2,.48),e2],[.009,.005,.002],rnd,5,.04)
                    endpoints.append((newstart,e2))
        # Separate irregular slender leaves at the branches, rather than faceted green balls.
        n={'low':23,'medium':54,'high':96}[quality]
        for k,(a,b) in enumerate(endpoints):
            for j in range(n):
                t=rnd.random()
                radial=rnd.uniform(.035,.29 if quality=='low' else .35)*mult
                angle=rnd.random()*math.tau
                center=blend(a,b,t)+[math.cos(angle)*radial,rnd.uniform(-.16,.26)*mult,math.sin(angle)*radial]
                ang=angle+rnd.uniform(-.7,.7)
                direction=[math.cos(ang),rnd.uniform(-.55,.70),math.sin(ang)]
                # Fewer but slightly larger foliage leaves at low detail.
                l=rnd.uniform(.155,.24)*mult*(1.18 if quality=='low' else 1)
                leaf(leaves,center,direction,l,l*rnd.uniform(.22,.32),rnd)
            if stage==4 and (k%3==0 or quality=='high'):
                for j in range(2 if quality=='low' else 3):
                    pos=blend(a,b,rnd.uniform(.4,1))+[rnd.uniform(-.065,.065),-.08*mult,rnd.uniform(-.065,.065)]
                    ellipsoid(fruit,pos,np.array([.022,.035,.022])*mult,rnd.choice([(.31,.36,.095),(.24,.29,.08),(.16,.13,.12),(.29,.21,.11)]),rnd,7,4)
    return [('Bark',bark,.90),('Leaves',leaves,.68),('Fruit',fruit,.36)]

def glb(path, groups):
    data=bytearray();views=[];access=[];primitives=[];mats=[]
    def push(x,target):
        while len(data)%4:data.append(0)
        off=len(data); raw=x.tobytes();data.extend(raw)
        views.append(dict(buffer=0,byteOffset=off,byteLength=len(raw),target=target));return len(views)-1
    def attr(arr,typ,comp,normalized=False,bounds=False,target=34962):
        v=push(arr,target);a=dict(bufferView=v,componentType=comp,count=len(arr),type=typ)
        if normalized:a['normalized']=True
        if bounds:a.update(min=arr.min(axis=0).tolist(),max=arr.max(axis=0).tolist())
        access.append(a);return len(access)-1
    for name,m,r in groups:
        if not m.i:continue
        p=np.asarray(m.p,dtype='<f4');n=np.asarray(m.n,dtype='<f4');c=np.asarray(m.c,dtype='u1')
        inds=np.asarray(m.i,dtype='<u2' if len(p)<65536 else '<u4')
        at=dict(POSITION=attr(p,'VEC3',5126,bounds=True),NORMAL=attr(n,'VEC3',5126),COLOR_0=attr(c,'VEC3',5121,True))
        if name=='Bark':at['TEXCOORD_0']=attr(np.asarray(m.uv,dtype='<f4'),'VEC2',5126)
        idx=attr(inds,'SCALAR',5123 if inds.dtype.itemsize==2 else 5125,target=34963)
        mats.append(dict(name=name,pbrMetallicRoughness=dict(baseColorFactor=[1,1,1,1],metallicFactor=0,roughnessFactor=r),doubleSided=name=='Leaves'))
        primitives.append(dict(attributes=at,indices=idx,material=len(mats)-1))
    # One named mesh per material keeps foliage sway and fruit harvesting independent.
    meshes=[dict(name=mats[i]['name'],primitives=[pr]) for i,pr in enumerate(primitives)]
    nodes=[dict(name=m['name'],mesh=i) for i,m in enumerate(meshes)]
    doc=dict(asset=dict(version='2.0',generator='Ghiras original procedural olive assets'),scene=0,scenes=[dict(nodes=list(range(len(nodes))))],nodes=nodes,meshes=meshes,materials=mats,accessors=access,bufferViews=views,buffers=[dict(byteLength=len(data))])
    js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*((-len(js))%4);data+=b'\0'*((-len(data))%4)
    path.write_bytes(struct.pack('<4sII',b'glTF',2,12+8+len(js)+8+len(data))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(data),b'BIN\0')+data)
    print(path,round(path.stat().st_size/1024),'KiB',sum(len(m.i)//3 for _,m,_ in groups),'triangles')

def maps():
    N=512; rnd=np.random.default_rng(503)
    def noise(size):
        x=rnd.random((size,size)); return np.asarray(Image.fromarray((x*255).astype('uint8')).resize((N,N),Image.Resampling.BICUBIC),dtype=float)/255
    fine=rnd.random((N,N)); n0=noise(8);n1=noise(32);n2=noise(128)
    # Bark: lengthwise winding cracks mixed with irregular transverse grain.
    X,Y=np.meshgrid(np.arange(N),np.arange(N))
    grain=noise(16)*10+noise(64)*3
    ridges=np.abs(np.sin(X*.12+grain+np.sin(Y*.026)*1.1))**.53
    height=.37*ridges+.18*n1+.22*n2+.10*fine+.13*n0
    color=np.clip(np.array([161,147,124])[None,None,:]+(height-.5)[:,:,None]*200,30,230)
    # Add slim deep fissures (not a repeating grid).
    color-=((ridges<.16)*28)[:,:,None]
    Image.fromarray(np.clip(color,0,255).astype('uint8')).save(OUT/'bark.jpg',quality=90,optimize=True)
    gy,gx=np.gradient(height);norm=np.stack([-gx*8,-gy*8,np.ones_like(height)],axis=-1);norm/=np.linalg.norm(norm,axis=-1)[:,:,None]
    Image.fromarray(((norm*.5+.5)*255).astype('uint8')).save(OUT/'bark-normal.jpg',quality=89,optimize=True)
    for kind,base in [('soil',(120,98,71)),('grass',(112,118,72)),('stone',(190,175,147)),('wood',(130,97,62))]:
        if kind=='grass':
            h=(n0*.36+n1*.34+n2*.18+fine*.12);baseV=np.array(base)
            color=np.clip(baseV[None,None,:]+(h-.5)[:,:,None]*np.array([82,103,58]),0,255)
            im=Image.fromarray(color.astype('uint8'));d=ImageDraw.Draw(im)
            for i in range(14000):
                x,y=rng.randrange(N),rng.randrange(N);leng=rng.randrange(1,5)
                d.line((x,y,x+rng.randrange(-1,2),y-leng),fill=rng.choice([(104,118,62),(140,149,85),(72,94,48),(155,146,93)]),width=1)
        else:
            h=n0*.28+n1*.36+n2*.22+fine*.14
            if kind=='wood':
                grain=noise(64); h=.5*h+.5*np.sin(np.arange(N)[None,:]*.11+grain*5)*.17+.25
            if kind=='stone':h=.4*n0+.28*n1+.12*n2+.2*fine
            a=np.clip(np.array(base)[None,None,:]+(h-.5)[:,:,None]*(105 if kind=='soil' else 70),0,255)
            im=Image.fromarray(a.astype('uint8'));d=ImageDraw.Draw(im)
            if kind=='soil':
                for i in range(1000):
                    x,y=rng.randrange(N),rng.randrange(N);sz=rng.randrange(1,4)
                    d.ellipse((x,y,x+sz,y+sz*.6),fill=rng.choice([(90,72,51),(143,121,90),(169,154,120)]))
        im.save(OUT/f'{kind}.jpg',quality=85,optimize=True)
        gy,gx=np.gradient(h); norm=np.stack([-gx*3,-gy*3,np.ones_like(h)],axis=-1);norm/=np.linalg.norm(norm,axis=-1)[:,:,None]
        Image.fromarray(((norm*.5+.5)*255).astype('uint8')).save(OUT/f'{kind}-normal.jpg',quality=86,optimize=True)

if __name__=='__main__':
    for s in range(5):
        for q in (('low','medium','high') if s>=3 else ('medium',)):
            glb(OUT/f'olive-{s}-{q}.glb',build(s,q))
    maps()
