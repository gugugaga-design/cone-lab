'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),zlib=require('zlib');
const {app}=require('./precision-boot').bootPrecision(),R=c=>app.run(c);let checks=0,report=[];
function ok(n,v,d){assert(v,n+' '+JSON.stringify(d||''));checks++;console.log('PASS '+n);}
function draw(d){app.__window.__d88=d;return JSON.parse(R('JSON.stringify(cmDrawingBuild(window.__d88,"正平面圆柱回归",{hidden:true}))'));}
function inner(out,c){return out.views.find(v=>v.kind==='left').lines.filter(s=>Math.max(Math.abs(s.a[0]),Math.abs(s.b[0]))<13.01&&Math.min(s.a[1],s.b[1])+c[1]>24.01&&Math.max(s.a[1],s.b[1])+c[1]<31);}
function verify(d,title){const o=draw(d),curve=inner(o,d.c);let error=0;for(const s of curve)for(const u of [0,.25,.5,.75,1]){const z=s.a[0]+u*(s.b[0]-s.a[0]),y=s.a[1]+u*(s.b[1]-s.a[1])+d.c[1];error=Math.max(error,Math.abs(y-(40-Math.sqrt(87+z*z))));}
 ok(title+' 内孔交线无偏离曲线的旁支',curve.length>20&&error<.02,{error});
 ok(title+' 内孔交线完整保持隐藏线',curve.every(s=>!s.visible));
 const ranges=curve.map(s=>[Math.min(s.a[0],s.b[0]),Math.max(s.a[0],s.b[0])]).sort((a,b)=>a[0]-b[0]);let end=ranges[0][1],gap=0;for(const p of ranges){gap=Math.max(gap,p[0]-end);end=Math.max(end,p[1]);}
 ok(title+' 弧线两端与峰顶连续',ranges[0][0]<-12.9&&end>12.9&&gap<1e-4,{gap});
 const left=o.views.find(v=>v.kind==='left').lines;ok(title+' 保留真实切面底边与孔壁',left.some(s=>Math.abs(s.a[1]+d.c[1]-24)<1e-4&&Math.abs(s.b[1]+d.c[1]-24)<1e-4&&Math.abs(s.b[0]-s.a[0])>20)&&[-13,13].every(z=>left.some(s=>Math.abs(s.a[0]-z)<1e-4&&Math.abs(s.b[0]-z)<1e-4&&Math.abs(s.b[1]-s.a[1])>50)));
 ok(title+' 三视图外形尺寸正确',o.size.every((v,i)=>Math.abs(v-[26,91,100][i])<1e-6));report.push({title,tris:d.p.length/9,curveError:error,curveSegments:curve.length});return o;}
const legacy=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'fixtures/frontal-half87.json.gz'))));const untouched=JSON.stringify(legacy);verify(legacy.geo,'旧模型直接出图');ok('旧记录原始坐标不被出图改写',JSON.stringify(legacy)===untouched);
for(const side of [false,true]){R("cmClearPlaced();applyShape('hcyl');parts.length=0;cyls.length=0;faces.length=0;pickSel={};addPart('cyl');Object.assign(parts[0],{type:'frontal',r:16,h:100,x:0,y:40,z:0});buildParts();faces=[{type:'lat',ang:0,x:0,y:0,z:0,on:true}];mode='pick';refresh();cells.forEach(c=>c.sel=Object.values(parseCellKey(c.key).fm)[0]==="+side+");buildCellVis();");
 const rec=JSON.parse(R('JSON.stringify(cmSaveGeometry(cmBakeData(),"perm","正平面圆柱88","hcyl"))'));verify(rec.geo,'新保存保留'+side);
 app.__window.__rec88=rec;ok('保留'+side+' 保存重载保留全部坐标',R('JSON.stringify(cmUnpackedRecord(JSON.parse(JSON.stringify(cmPackedRecord(window.__rec88)))).geo.p)===JSON.stringify(window.__rec88.geo.p)'));
 const occ=R('(function(){var d=window.__rec88.geo,pe={x:d.c[0],y:d.c[1],z:d.c[2],mesh:new THREE.Mesh(cmGeomFromData(d))};for(var x=-24;x<24;x+=7)for(var y=-33;y<55;y+=9)for(var z=-48;z<49;z+=11){var r=x*x+z*z,s=x*x+(y-40)*(y-40);if(Math.abs(r-169)<4||Math.abs(r-676)<4||Math.abs(s-256)<4)continue;var want=(x'+(side?'>':'<')+'0)&&((y>-35&&y<35&&r>169&&r<676)||(z>-50&&z<50&&s<256));if(cmInsideBody(pe,new THREE.Vector3(x,y,z))!==want)return false;}return true;})()');ok('保留'+side+' 实体材料与解析定义一致且空腔未填',occ);
}
const tiny=R('(function(){var V=THREE.Vector3,t=[[{p:new V(0,0,0)},{p:new V(1,0,0)},{p:new V(1,.001,0)}]],out=cmConformTris(t);return out.length===1&&Math.abs(cmTriArea2(out[0])-.001)<1e-12;})()');ok('真实0.001毫米薄细节保留',tiny);
const dir=process.env.CONELAB_EVIDENCE_DIR||path.join(__dirname,'../out/qa-v33.88');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'frontal88-results.json'),JSON.stringify({checks,report},null,2));console.log('正平面圆柱 '+checks+' 项检查通过');
