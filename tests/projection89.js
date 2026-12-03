'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),zlib=require('zlib');
const {app}=require('./precision-boot').bootPrecision(),R=c=>app.run(c);let checks=0;const report=[];
function ok(name,v){assert(v,name);checks++;console.log('PASS '+name);}
function merge(s){app.__window.__lines89=s;return JSON.parse(R('JSON.stringify(cmDrawingMergeNear(window.__lines89,0.0001))'));}
const seg=(a,b,visible=false)=>({a,b,visible}),len=s=>Math.hypot(s.a[0]-s.b[0],s.a[1]-s.b[1]);
let s=merge([seg([0,0],[10,0]),seg([0,0],[.0027,.000073])]);ok('同一边的微小重叠旁支被合并',s.length===1&&len(s[0])===10);
s=merge([seg([0,0],[10,0]),seg([10,0],[10.0027,.000073])]);ok('仅端点相接的微小真折角保留',s.length===2);
s=merge([seg([0,0],[10,0]),seg([0,.001],[10,.001])]);ok('间距0.001mm的独立平行细边保留',s.length===2);
s=merge([seg([0,0],[10,0]),seg([10.00005,0],[12,0])]);ok('微小真实缺口不被填平',s.length===2&&Math.abs(s.reduce((a,s)=>a+len(s),0)-11.99995)<1e-8);
s=merge([seg([0,0],[10,0]),seg([8,.00002],[12,.00002])]);ok('部分重叠仅删除覆盖区间',Math.abs(s.reduce((a,s)=>a+len(s),0)-12)<1e-8);
for(const rev of [false,true]){s=merge([seg([0,0],[10,0]),seg(rev?[7,.00002]:[3,.00002],rev?[3,.00002]:[7,.00002],true)]);ok('短实线优先于长虚线 '+rev,s.length===3&&Math.abs(s.filter(s=>s.visible).reduce((a,s)=>a+len(s),0)-4)<1e-8&&Math.abs(s.filter(s=>!s.visible).reduce((a,s)=>a+len(s),0)-6)<1e-8);}
s=merge([seg([0,0],[10,0],true),seg([3,.00002],[7,.00002])]);ok('长实线覆盖短虚线',s.length===1&&s[0].visible);
function verify(rec,label){const original=JSON.stringify(rec);app.__window.__geo89=rec.geo;for(const front of ['front','back','left','right','top','bottom']){const out=JSON.parse(R('JSON.stringify(cmDrawingBuild(cmDrawingOriented(window.__geo89,'+JSON.stringify(front)+'),"投影回归",{hidden:true}))'));ok(label+' '+front+' 六向出图坐标有效',out.views.length===3&&out.views.every(v=>v.lines.length&&v.lines.every(s=>s.a.concat(s.b).every(Number.isFinite))));if(front==='left'){const top=out.views.find(v=>v.kind==='top'),world=p=>[p[0]+rec.geo.c[2],p[1]+rec.geo.c[0]],hidden=top.lines.filter(s=>!s.visible),h=hidden.filter(s=>Math.abs(s.a[1]-s.b[1])<1e-7&&len(s)>40);ok(label+' 融合交界水平隐线保留',h.length===1&&Math.abs(Math.abs(world(h[0].a)[1])-Math.sqrt(231))<.02);const arc=hidden.filter(s=>!h.includes(s));ok(label+' 其余隐线来自内外圆边',arc.every(s=>[s.a,s.b].every(p=>Math.min(Math.abs(Math.hypot(...world(p))-13),Math.abs(Math.hypot(...world(p))-26))<.02)));ok(label+' 内孔圆弧未被删除',arc.filter(s=>Math.abs(Math.hypot(...world(s.a))-13)<.02).reduce((n,s)=>n+len(s),0)>40);ok(label+' 俯视图重复短支线消失',!hidden.some(s=>len(s)<.01));report.push({label,front,lines:top.lines.length,hidden:hidden.length});}}
ok(label+' 出图不修改保存坐标',JSON.stringify(rec)===original);}
const legacy=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'fixtures/frontal-half87.json.gz'))));verify(legacy,'旧保存记录');
for(const side of [false,true]){R("cmClearPlaced();applyShape('hcyl');parts.length=0;cyls.length=0;faces.length=0;pickSel={};addPart('cyl');Object.assign(parts[0],{type:'frontal',r:16,h:100,x:0,y:40,z:0});buildParts();faces=[{type:'lat',ang:0,x:0,y:0,z:0,on:true}];mode='pick';refresh();cells.forEach(c=>c.sel=Object.values(parseCellKey(c.key).fm)[0]==="+side+");buildCellVis();");verify(JSON.parse(R('JSON.stringify(cmSaveGeometry(cmBakeData(),"perm","投影89","hcyl"))')),'新保存半边'+side);}
const dir=process.env.CONELAB_EVIDENCE_DIR||path.join(__dirname,'../out/qa-v33.89');fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'projection89-results.json'),JSON.stringify({checks,report},null,2));console.log('投影重叠线 '+checks+' 项检查通过');
