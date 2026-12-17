"""Train occupation retrieval, never an applicant or hiring score.
Run with Python 3.12 + NumPy and the official 31.1 CSV archive.
"""
from pathlib import Path
import csv, io, json, sys, zipfile, hashlib
import numpy as np

base=Path(__file__).resolve().parent
catalog=json.loads((base/'data/map.json').read_text())['occupations']
archive=zipfile.ZipFile(sys.argv[1])
def records(key):
    with archive.open("db_31_1_csv/"+key+".csv") as f:
        yield from csv.reader(io.TextIOWrapper(f,encoding="utf-8-sig"))

# No pair touching an evaluation occupation may participate in fitting.
blind={"15","29","41","53"}
rng=np.random.default_rng(316)
names={}
parts=["essential_skills","transferable_skills","knowledge","work_activities","abilities"]
raw={}
for part in parts:
    for row in records(part):
        if row[4]!="IM" or row[11]=="Y": continue
        code,_,element,name=row[:4]
        names[element]=name
        raw.setdefault(code,{}).setdefault(part,{})[element]=float(row[6])
zones={r[0]:int(r[2]) for r in records('job_zones') if r[2].isdigit()}
keys=sorted(c for c in raw if c in zones and catalog.get(c,{}).get("tasks") and len(raw[c])==len(parts))
idx={k:i for i,k in enumerate(keys)}
n=len(keys)
families=np.array([k[:2] for k in keys])
hold=np.array([f in blind for f in families])
train=np.where(~hold)[0]
test=np.where(hold)[0]
relation=np.zeros((n,n),bool)
for r in records('related_occupations'):
    if r[0] in idx and r[2] in idx and r[0]!=r[2]:
        relation[idx[r[0]],idx[r[2]]]=True
def unit(a):return a/np.maximum(np.linalg.norm(a,axis=1,keepdims=True),1e-6)
def matrix(part):
    ids=sorted(set().union(*(raw[k][part] for k in keys)))
    return np.array([[raw[k][part].get(id,1) for id in ids] for k in keys],np.float32),ids
matrices=[matrix(t) for t in parts]
z=np.array([zones[k] for k in keys],np.float32)
# Four repeatable evidence regimes per source occupation. Use masking rather
# than changing the underlying label when simulating a shorter work history.
scenarios=[("complete",1.0),("detailed",.85),("partial",.65),("sparse",.45)]
def features(keep):
    values=[]
    for m,ids in matrices:
        mean=m[train].mean(axis=0)
        src=np.where(rng.random(m.shape)<keep,m,mean) if keep<1 else m
        values.extend([unit(src-mean)@unit(m-mean).T,unit(src-1)@unit(m-1).T,
                       np.abs(src.mean(axis=1)[:,None]-m.mean(axis=1)[None,:])])
    values.extend([np.abs(z[:,None]-z[None,:]),(families[:,None]==families[None,:]).astype(np.float32)])
    return np.stack(values,axis=2)

def design():
    batches=[];evaluations=[];leaks=0
    for name,keep in scenarios:
        feats=features(keep)
        for i in train:
            positive=train[relation[i,train]]
            if not len(positive):continue
            # Match each labeled relation with a plausible within-group
            # alternative and two across the whole training catalog.
            pool=train[(~relation[i,train])&(i!=train)]
            near=pool[families[pool]==families[i]]
            neg=np.concatenate([rng.choice(near if len(near) else pool,len(positive)),rng.choice(pool,2*len(positive))])
            pos=np.tile(positive,3)
            leaks+=int(hold[i])+int(hold[neg].sum()+hold[pos].sum())
            batches.append(feats[i,pos]-feats[i,neg])
        evaluations.append((name,feats[test]))
        if keep==1:full=feats
    return np.concatenate(batches),evaluations,full,leaks

X,views,full,leaks=design()
assert leaks==0
scale=np.maximum(X.std(axis=0),.025)
X=(X/scale).astype(np.float64)
# Pairwise Bradley-Terry logistic loss with L2 regularization.
w=np.zeros(X.shape[1])
for step in range(90):
    p=1/(1+np.exp(np.clip(X@w,-40,40)))
    w+=.24*((p@X)/len(X)-.012*w)
w=w/scale
def evaluate(scores):
    scores=scores.copy()
    scores[np.arange(len(test)),test]=-np.inf
    ranks=np.argsort(-scores,axis=1)[:,:10]
    y=relation[test]
    hits=np.take_along_axis(y,ranks,axis=1)
    return dict(hits10=int(hits.sum()),recall10=round(float(hits.sum()/y.sum()),4),
                atLeastOne5=round(float(hits[:,:5].any(axis=1).mean()),4),
                precision5=round(float(hits[:,:5].mean()),4))
experiments={k:{"trained":evaluate(f@w),"cosine":evaluate(f[:,:,1:15:3].mean(axis=2))} for k,f in views}
report={"trainingPairs":len(X),"occupations":n,"trainingOccupations":len(train),"heldOut":len(test),
        "blind":sorted(blind),"leakage":leaks,"syntheticUsers":n*len(views),"evaluatedUsers":len(test)*len(views),
        "families":len(set(families)),"cases":experiments,**experiments["complete"]["trained"]}
# Avoid inferring personal
# mastery from a title. Skill differences are hypotheses to confirm.
# The held-out results support cosine for complete profiles. Keep the
# learned coefficients offline pending validation with applicant outcomes.
scores=full[:,:,1:15:3].mean(axis=2)
special={"53-7062.00":["43-5071.00","43-5032.00"],"41-2011.00":["43-3071.00"]}
np.fill_diagonal(scores,-np.inf)
skills=np.concatenate([m for m,_ in matrices[:3]],axis=1)
labels=[name for _,ids in matrices[:3] for name in ids]
prior=skills[train].mean(axis=0)
links={}
for i,code in enumerate(keys):
    rows=[]
    curated=[idx[k] for k in special.get(code,[]) if k in idx]
    supported=set(catalog[code]["related"])
    for j in curated+[k for k in np.argsort(-scores[i]) if keys[k] in supported and k not in curated]:
        if keys[j][:7]==code[:7] or z[j]>z[i]+1:continue
        shared=int(np.argmax(np.minimum(skills[i],skills[j])-.73*prior))
        targets=skills[j]-skills[i]+.28*skills[j]
        targets[shared]=-np.inf
        gap=int(np.argmax(targets))
        rows.append([keys[j],shared,gap,int(z[j]-z[i])])
        if len(rows)==6:break
    links[code]=rows
out=dict(source="O*NET 31.1",archiveSha256=hashlib.sha256(Path(sys.argv[1]).read_bytes()).hexdigest(),
         evaluation=report,weights=np.round(w,7).tolist(),skills=[names[x] for x in labels],links=links)
(base/'data/atlas.json').write_text(json.dumps(out,separators=(',',':'))+'\n')
print(json.dumps(report,indent=2))
