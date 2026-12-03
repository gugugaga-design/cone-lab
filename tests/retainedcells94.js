'use strict';
// Independent Euclidean edge audit and analytic solid/ray checks for retained-cell saving.
const assert=require('assert'),fs=require('fs'),path=require('path'),zlib=require('zlib');
const {app}=require('./precision-boot').bootPrecision(),R=s=>app.run(s);
const O=path.join(process.env.CONELAB_EVIDENCE_DIR||path.join(__dirname,'../out/qa-v33.94'),'retained-cells');fs.mkdirSync(O,{recursive:true});
app.__ctx.Blob=Blob;const store={};app.__window.localStorage.getItem=k=>store[k]||null;app.__window.localStorage.setItem=(k,v)=>store[k]=String(v);
const original=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'fixtures/original-bracket25861.json.gz')))).models[0];
const legacy=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'fixtures/legacy-tutorial-bracket33672.json.gz'))));
let checks=0;function ok(value,msg){assert(value,msg);checks++;}
function world(rec){return rec.geo.p.map((v,i)=>v+rec.geo.c[i%3]);}
function topology(p,tol){
 const points=[],buckets=new Map(),ids=[],tol2=tol*tol,edges=new Map();let collapsed=0,zeroArea=0,volume6=0;
 for(let i=0;i<p.length;i+=3){const q=p.slice(i,i+3),b=q.map(v=>Math.floor(v/tol));let id=-1;
  search:for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
   for(const j of buckets.get([b[0]+x,b[1]+y,b[2]+z].join(','))||[]){if(points[j].reduce((s,v,k)=>s+(v-q[k])**2,0)<=tol2){id=j;break search;}}
  }
  if(id<0){id=points.length;points.push(q);const key=b.join(',');if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(id);}ids.push(id);
 }
 for(let i=0;i<ids.length;i+=3){const a=ids.slice(i,i+3);if(new Set(a).size<3)collapsed++;
  for(let k=0;k<3;k++){const u=a[k],v=a[(k+1)%3],key=Math.min(u,v)+','+Math.max(u,v);if(!edges.has(key))edges.set(key,[]);edges.get(key).push(u<v?1:-1);}
  const n=i*3,A=p.slice(n,n+3),B=p.slice(n+3,n+6),C=p.slice(n+6,n+9),e=B.map((v,k)=>v-A[k]),f=C.map((v,k)=>v-A[k]);
  const cross=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];
  if(Math.hypot(...cross)<2e-12)zeroArea++;volume6+=A.reduce((s,v,k)=>s+v*cross[k],0);
 }
 const uses=[...edges.values()];return {tol,triangles:p.length/9,vertices:points.length,open:uses.filter(e=>e.length===1).length,nonmanifold:uses.filter(e=>e.length>2).length,orientation:uses.filter(e=>e.length===2&&e[0]===e[1]).length,collapsed,zeroArea,volume:volume6/6};
}
function audit(rec){return [1e-9,1e-8,1e-7].map(t=>{const r=topology(world(rec),t);ok(r.open+r.nonmanifold+r.orientation+r.collapsed+r.zeroArea===0,rec.name+' closed oriented manifold '+t+' '+JSON.stringify(r));return r;});}
// Independent projected triangle intersection. No product weld, clip, drawing, or CSG calls.
function prepare(p,ax){const uv=[0,1,2].filter(k=>k!==ax),ts=[];for(let i=0;i<p.length;i+=9){const a=p.slice(i,i+3),e=p.slice(i+3,i+6).map((v,k)=>v-a[k]),f=p.slice(i+6,i+9).map((v,k)=>v-a[k]),det=e[uv[0]]*f[uv[1]]-e[uv[1]]*f[uv[0]];if(Math.abs(det)>1e-10)ts.push({a,e,f,det});}return {ts,uv,ax};}
function intervals(pre,q){const {uv,ax}=pre,z=[];for(const {a,e,f,det} of pre.ts){const dx=q[0]-a[uv[0]],dy=q[1]-a[uv[1]],u=(dx*f[uv[1]]-dy*f[uv[0]])/det,v=(e[uv[0]]*dy-e[uv[1]]*dx)/det;if(u>=-1e-10&&v>=-1e-10&&u+v<=1+1e-10)z.push(a[ax]+u*e[ax]+v*f[ax]);}z.sort((a,b)=>a-b);const zs=z.filter((v,i)=>!i||v-z[i-1]>1e-6);assert.equal(zs.length%2,0,'Ray enters/exits solid');const out=[];for(let i=0;i<zs.length;i+=2)out.push([zs[i],zs[i+1]]);return out;}
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const f30=[{type:'lv',ang:30,x:0,y:9.187689782956397,z:-7.397190752751113,on:true,_id:1},{type:'pv',ang:30,x:-0.033548865373130565,y:0,z:21.980630553545826,on:true,_id:2}];
const f45=[{type:'lv',ang:45,x:0,y:7,z:2,on:true,_id:1}];
function removed(q,ax){const uv=[0,1,2].filter(k=>k!==ax),base=[0,0,0];uv.forEach((k,i)=>base[k]=q[i]);let lo=-1e9,hi=1e9;for(const f of f30){const a=f.ang*Math.PI/180,n=f.type==='lv'?[0,Math.cos(a),Math.sin(a)]:[Math.cos(a),0,Math.sin(a)],A=n[ax],B=dot(n,base)-dot(n,[f.x,f.y,f.z]);if(Math.abs(A)<1e-12){if(B<0)return null;}else if(A>0)lo=Math.max(lo,-B/A);else hi=Math.min(hi,-B/A);}return lo<hi?[lo,hi]:null;}
function subtract(xs,c){if(!c)return xs;const out=[];for(const [a,b] of xs){if(a<c[0])out.push([a,Math.min(b,c[0])]);if(b>c[1])out.push([Math.max(a,c[1]),b]);}return out.filter(([a,b])=>b-a>1e-8);}
function delta(a,b){const cuts=[...new Set(a.concat(b).flat())].sort((a,b)=>a-b);let d=0;for(let i=1;i<cuts.length;i++){const l=cuts[i-1],h=cuts[i],m=(l+h)/2;if(a.some(([x,y])=>x<m&&m<y)!==b.some(([x,y])=>x<m&&m<y))d+=h-l;}return d;}
let seed=20261203;function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
const sourceRays=[0,1,2].map(ax=>prepare(original.geo.p,ax));
function compare(rec,second){let maxMM=0,mismatches=0,count=0;const p=world(rec),bounds=[[-40,40],[-26,26],[-25,25]],local=[[-10,-6],[5,10],[-.5,4]];
 for(let ax=0;ax<3;ax++){const actual=prepare(p,ax),uv=[0,1,2].filter(k=>k!==ax);
  for(let i=0;i<480;i++){const b=i<240?bounds:local,q=uv.map(k=>b[k][0]+random()*(b[k][1]-b[k][0]));let expected=subtract(intervals(sourceRays[ax],q),removed(q,ax));
   if(second){if(ax===0){if(q[0]+q[1]>9)expected=[];}else{const limit=9-q[uv.indexOf(ax===1?2:1)];expected=expected.map(([a,b])=>[a,Math.min(b,limit)]).filter(([a,b])=>b>a+1e-8);}}
   const mm=delta(expected,intervals(actual,q));count++;maxMM=Math.max(maxMM,mm);if(mm>1e-5)mismatches++;
  }
 }
 return {rays:count,mismatches,maxMM};
}
function importRec(rec){app.__window.input=JSON.stringify({version:1,models:[rec]});return R('window.ConeLabCustom.importJSON(window.input)[0]');}
function save(id,faces,expr,name){app.__window.spec={id,faces,name};R(`cmClearPlaced();applyShape('lab');parts.length=0;cyls.length=0;faces=[];mode='all';pickSel={};cmPlace(window.spec.id,[0,0,0]);faces=window.spec.faces;mode='pick';refresh();cells.forEach(c=>{var pk=parseCellKey(c.key);c.sel=${expr};pickSel[c.key]=c.sel;});buildCellVis();window.scene94=JSON.parse(snapState());window.saved94=window.ConeLabCustom.saveVisible('perm',window.spec.name);`);
 ok(R('!!window.saved94'),name+' save');const rec=JSON.parse(R('JSON.stringify(window.saved94)'));const exact=JSON.stringify(rec.geo);R('cmLoad()');ok(R('JSON.stringify(customModels.find(m=>m.id===window.saved94.id).geo)')===exact,name+' reload exact');return rec;}
const first=save(importRec(original),f30,'!(pk.fm[1]===true&&pk.fm[2]===true)','修复模型-双30度去角-v33.94');
const firstAudit=audit(first),firstRays=compare(first,false);ok(firstRays.mismatches===0,'First save equals original minus analytic wedge');ok(first.geo.c.every(v=>Math.abs(v)<1e-10),'Second cut uses unchanged origin');
fs.writeFileSync(path.join(O,'双30度-修复模型-可导入.json'),JSON.stringify({format:'ConeLabCustom',version:1,models:[first]}));fs.writeFileSync(path.join(O,'dual30-scene.json'),R('JSON.stringify(window.scene94)'));
const second=save(importRec(first),f45,'pk.fm[1]!==true','修复模型-双30度后侧垂45度-v33.94');
const secondAudit=audit(second),secondRays=compare(second,true);ok(secondRays.mismatches===0,'Second save equals original and all three analytic planes');
fs.writeFileSync(path.join(O,'双30度后45度-修复模型-可导入.json'),JSON.stringify({format:'ConeLabCustom',version:1,models:[second]}));fs.writeFileSync(path.join(O,'dual30-45-scene.json'),R('JSON.stringify(window.scene94)'));
// Three real cut planes meet at the oblique edge tip. The 30° and 45°
// cutting faces share a visible 15° crease from there to the outer arc.
const drawing=JSON.parse(R('JSON.stringify(window.ConeLabCustom.drawing(window.saved94.id,{front:"front",hidden:true}))'));
const cutNormalY=Math.cos(Math.PI/6),cutNormalZ=0.5;
const foldY=(cutNormalY*f30[0].y+cutNormalZ*(f30[0].z-f45[0].y-f45[0].z))/(cutNormalY-cutNormalZ);
const foldZ=f45[0].y+f45[0].z-foldY;
const tipX=f30[1].x+Math.tan(Math.PI/6)*(f30[1].z-foldZ);
const outerX=11.920239627035256;
function pointToLine(p,line){
 const dx=line.b[0]-line.a[0],dy=line.b[1]-line.a[1];
 const u=Math.max(0,Math.min(1,((p[0]-line.a[0])*dx+(p[1]-line.a[1])*dy)/(dx*dx+dy*dy)));
 return Math.hypot(p[0]-line.a[0]-u*dx,p[1]-line.a[1]-u*dy);
}
for(const [kind,ordinate] of [['front',foldY-second.geo.c[1]],['top',second.geo.c[2]-foldZ]]){
 const lines=drawing.views.find(view=>view.kind===kind).lines.filter(line=>line.visible);
 const a=[tipX,ordinate],b=[outerX,ordinate];
 const crease=lines.find(line=>Math.max(pointToLine(a,line),pointToLine(b,line))<1e-5 &&
  Math.abs(Math.hypot(line.b[0]-line.a[0],line.b[1]-line.a[1])-(outerX-tipX))<1e-5);
 ok(crease,kind+' entire 15 degree cut junction drawn as a solid line');
 const others=lines.filter(line=>line!==crease);
 ok([a,b].every(point=>others.some(line=>pointToLine(point,line)<1e-5)),kind+' crease meets both existing drawing boundaries');
}
// The laboratory attaches LineSegments to the placed model. Check the real render geometry.
const placedEdges=JSON.parse(R(`cmClearPlaced();faces=[];mode='all';cmPlace(window.saved94.id,[0,0,0]);
 JSON.stringify(Array.from(placedCustom[0].mesh.children.find(child=>child.userData.cmEdge).geometry.attributes.position.array))`));
const yLocal=foldY-second.geo.c[1],zLocal=foldZ-second.geo.c[2],previewTol=1e-5;
const spans=[];
for(let i=0;i<placedEdges.length;i+=6){
 const [ax,ay,az,bx,by,bz]=placedEdges.slice(i,i+6);
 if(Math.max(Math.abs(ay-yLocal),Math.abs(by-yLocal),Math.abs(az-zLocal),Math.abs(bz-zLocal))<previewTol){
  spans.push([Math.min(ax,bx),Math.max(ax,bx)]);
 }
}
const tipLocal=tipX-second.geo.c[0],outerLocal=outerX-second.geo.c[0];
let covered=tipLocal;
for(const [a,b] of spans.sort((left,right)=>left[0]-right[0])){
 if(a<=covered+previewTol)covered=Math.max(covered,b);
}
ok(covered>=outerLocal-previewTol,'Laboratory placed-model edges cover the entire 15 degree cut junction');
// A genuine blade surface in old input must not be silently deleted or described as repaired.
const oldNegative=compare(legacy,false);ok(oldNegative.mismatches>10,'Legacy geometry is not the dual-30 recipe');
// Disconnected selections keep separate groups; adjacent selections form one boundary.
R('window.box94=cmSaveGeometry(cmGeomData(cmTriList(new THREE.BoxGeometry(20,20,20))),"temp","box94","lab")');
const boxId=R('window.box94.id'),boxFaces=[{type:'lv',ang:0,x:0,y:0,z:0,on:true,_id:1},{type:'pv',ang:0,x:0,y:0,z:0,on:true,_id:2}];
let boxes=[];for(const spec of [{name:'three quarters',expr:'!(pk.fm[1]&&pk.fm[2])',groups:1,volume:6000},{name:'opposite quarters',expr:'!!pk.fm[1]===!!pk.fm[2]',groups:2,volume:4000},{name:'all quarters',expr:'true',groups:1,volume:8000}]){
 app.__window.bs={id:boxId,faces:boxFaces};R(`cmClearPlaced();faces=[];mode='all';cmPlace(window.bs.id,[0,0,0]);faces=window.bs.faces;mode='pick';refresh();cells.forEach(c=>{var pk=parseCellKey(c.key);c.sel=${spec.expr};});window.baked94=cmPickBakeSolids();`);
 const ps=JSON.parse(R('JSON.stringify(window.baked94.map(s=>s.tris.reduce((out,t)=>out.concat(t.reduce((a,v)=>a.concat(v.p.toArray()),[])),[])))'));
 ok(ps.length===spec.groups,spec.name+' grouping');const audits=ps.map(p=>topology(p,1e-8));ok(audits.every(r=>r.open+r.nonmanifold+r.orientation+r.collapsed+r.zeroArea===0),spec.name+' shells closed');ok(Math.abs(audits.reduce((s,r)=>s+r.volume,0)-spec.volume)<1e-5,spec.name+' analytic volume');boxes.push({name:spec.name,audits});
}
const result={checks,parameters:{placement:[0,0,0],firstPlanes:f30,firstRemoveBits:[true,true],secondPlanes:f45,secondRemoveBits:[true]},first:{triangles:first.tris,audits:firstAudit,...firstRays},second:{triangles:second.tris,audits:secondAudit,...secondRays},legacyNegative:oldNegative,boxes};
fs.writeFileSync(path.join(O,'results.json'),JSON.stringify(result,null,2));console.log('连续保存专项 '+checks+' 项通过；'+(firstRays.rays+secondRays.rays)+' 条独立射线一致；三档欧氏拓扑均0异常');
