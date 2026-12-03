'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');
const {app}=require('./precision-boot').bootPrecision();const R=c=>app.run(c);let checks=0;const evidence=[];const store={};app.__window.localStorage.getItem=k=>store[k]||null;app.__window.localStorage.setItem=(k,v)=>store[k]=String(v);
function ok(name,value,detail){assert(value,name+' '+JSON.stringify(detail||''));console.log('PASS '+name);checks++;}
function reset(shape='hcyl'){R("cmClearPlaced();applyShape('"+shape+"');parts.length=0;cyls.length=0;faces.length=0;pickSel={};mode='all';refresh();");}
function sols(){return JSON.parse(R('JSON.stringify(cmPickBakeSolids().map(s=>s.tris.map(t=>t.map(v=>v.p.toArray()))))'));}
function sub(a,b){return a.map((x,i)=>x-b[i]);}function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}function dot(a,b){return a.reduce((s,x,i)=>s+x*b[i],0);}
function stats(s){let volume=0,area=0,deg=0,edges=new Map();for(const t of s){let n=cross(sub(t[1],t[0]),sub(t[2],t[0])),a=Math.hypot(...n)/2;area+=a;if(a<=5e-13)deg++;volume+=dot(t[0],cross(t[1],t[2]))/6;for(let i=0;i<3;i++){let k=[t[i],t[(i+1)%3]].map(p=>p.map(x=>Math.round(x*1e5)).join(',')).sort().join('|');edges.set(k,(edges.get(k)||0)+1);}}return {n:s.length,volume,area,deg,open:[...edges.values()].filter(n=>n===1).length,bad:[...edges.values()].filter(n=>n>2).length};}
function capArea(s,n,d=0){return s.filter(t=>t.every(p=>Math.abs(dot(n,p)-d)<1e-6)).reduce((a,t)=>a+Math.hypot(...cross(sub(t[1],t[0]),sub(t[2],t[0])))/2,0);}
function near(a,b,rel=.002){return Math.abs(a-b)<Math.max(1e-6,Math.abs(b)*rel);}
function setup(type,side,part=true){reset();if(part)R("addPart('cyl');Object.assign(parts[0],{r:16,h:100,x:0,y:40,z:0});buildParts();");R("faces=[{type:'"+type+"',ang:30,x:0,y:0,z:0,on:true,flip:false}];mode='pick';refresh();cells.forEach(c=>{c.sel=Object.values(parseCellKey(c.key).fm)[0]==="+side+";});buildCellVis();");}
let example;
for(const type of ['lat','lv','horiz'])for(const side of [false,true]){
 setup(type,side);const ss=sols(),st=ss.map(stats),title=type+'/'+side;
 ok(title+' 每个保存实体闭合且无退化面',st.length===2&&st.every(v=>v.open===0&&v.bad===0&&v.deg===0),st);
 ok(title+' 空心外壳材料体积为原来一半',near(st[0].volume,Math.PI*(26*26-13*13)*70/2),st);
 const h=type==='lat'?50:(side?90:10);ok(title+' 拼装圆柱保留体积符合切面位置',near(st[1].volume,Math.PI*16*16*h),st);
 const n=JSON.parse(R('JSON.stringify(activeFaceData()[0].nv.toArray())'));const sign=side?1:-1;
 ok(title+' 所有顶点均在选择的半空间内',ss.flat().flat().every(p=>sign*dot(n,p)>-1e-6));
 const ca=capArea(ss[0],n),expected=type==='lat'?2*(26-13)*70:Math.PI*(26*26-13*13)/(type==='lv'?Math.cos(Math.PI/6):1);
 ok(title+' 切口面积包含内孔扣除，无填孔扇片',near(ca,expected),{ca,expected});
 const d=JSON.parse(R('JSON.stringify(cmBakeData())'));app.__window.__savedHollow=d;
 const same=R('(function(){var d=window.__savedHollow,pe={x:d.c[0],y:d.c[1],z:d.c[2],mesh:new THREE.Mesh(cmGeomFromData(d))},src=cmPickBakeSolids().map(function(s){var d=cmGeomData(s.tris);return {x:d.c[0],y:d.c[1],z:d.c[2],mesh:new THREE.Mesh(cmGeomFromData(d))};});for(var x=-30;x<=30;x+=7)for(var y=-40;y<=95;y+=11)for(var z=-30;z<=30;z+=9){var p=new THREE.Vector3(x+.137,y+.239,z+.357);if(cmInsideBody(pe,p)!==src.some(function(q){return cmInsideBody(q,p);}))return false;}return true;})()');
 ok(title+' 最终并集与保留材料一致，孔洞不被恢复',same,{t:d.t});
 evidence.push({title,st,capArea:ca});if(type==='lat'&&!side)example=d;
}
setup('horiz',false,false);let ss=sols();ok('水平切口内孔保持敞开',capArea(ss[0],[0,1,0])<Math.PI*26*26-300);
// 两张工程面依次裁剪，每一步必须闭合。
reset();R("faces=[{type:'lat',ang:30,x:0,y:0,z:0,on:true},{type:'horiz',ang:0,x:0,y:0,z:0,on:true}];mode='pick';refresh();cells.forEach(c=>c.sel=Object.values(parseCellKey(c.key).fm).every(x=>!x));buildCellVis();");ss=sols();let st=ss.map(stats);ok('多平面裁切仍闭合且为四分之一材料',st.length===1&&st[0].open===0&&near(st[0].volume,Math.PI*507*70/4),st);
// 全部隐藏后不能从其它可见辅助层恢复材料。
R('cells.forEach(c=>c.sel=false);buildCellVis();');ok('全部区域隐藏后无任何可保存材料',R('cmBakeTriangles().length===0'));
// 同工程面内只保留一个相贯区域，不能重新恢复未选的区域。
reset('lab');R("addPart('box');Object.assign(parts[0],{w:20,d:20,h:20,x:0,y:0,z:0});addPart('box');Object.assign(parts[1],{w:20,d:20,h:20,x:10,y:0,z:0});buildParts();mode='pick';refresh();cells.forEach(c=>{var p=parseCellKey(c.key);c.sel=p.pm[parts[0]._id]===3&&p.pm[parts[1]._id]===0;});buildCellVis();");ss=sols();st=ss.map(stats);ok('仅保留拼装差集时体积准确、不恢复隐藏材料',near(st.reduce((a,x)=>a+x.volume,0),4000,1e-7),st);ok('差集表面不越过保留界限',ss.flat().flat().every(p=>p[0]<=1e-6));
// 保存、持久重载、重新放置，坐标保持 double；再次裁切不能堵上内孔。
reset('lab');const rec=JSON.parse(R('JSON.stringify(cmSaveGeometry('+JSON.stringify(example)+',"perm","空心圆柱切半修复","hcyl"))'));R('customModels=[];cmLoad();');ok('永久保存重载保留全部坐标',R('JSON.stringify(customModels.find(r=>r.id==="'+rec.id+'").geo.p)===JSON.stringify('+JSON.stringify(example.p)+')'));
R('cmPlace("'+rec.id+'",[0,0,0]);');ok('重新放置使用保存的 double 数据',R('JSON.stringify(placedCustom[0].mesh.geometry.userData.cmPosition64)===JSON.stringify('+JSON.stringify(example.p)+')'));
R("faces=[{type:'horiz',ang:0,x:0,y:0,z:0,on:true}];mode='pick';refresh();cells.forEach(c=>c.sel=!Object.values(parseCellKey(c.key).fm)[0]);buildCellVis();");ss=sols();st=ss.map(stats);ok('重放后再次切割的每个实体仍闭合',st.length>0&&st.every(x=>x.open===0&&x.bad===0),st);
const twice=JSON.parse(R('JSON.stringify(cmBakeData())'));ok('再次保存不生成辅助碎片',twice.t>0&&twice.t<=60000&&near(stats(Array.from({length:twice.t},(_,i)=>Array.from({length:3},(_,j)=>twice.p.slice(i*9+j*3,i*9+j*3+3)))).volume,st.reduce((a,x)=>a+x.volume,0)));
// 完整 App 的 CSG 路径，测试贯穿、盲孔、相交圆孔和方孔。
function holeSetup(shape='cyl',depth=0,two=false){reset('lab');R("addPart('box');Object.assign(parts[0],{w:40,d:40,h:20,x:0,y:0,z:0});buildParts();cutShape='"+shape+"';cutHole=true;addCyl('frontal');Object.assign(cyls[0],{r:3,w:6,h:6,x:0,y:0,z:0,depth:"+depth+"});"+(two?"addCyl('lat');Object.assign(cyls[1],{r:3,x:0,y:0,z:0});":"")+"mode='pick';refresh();");}
for(const shape of ['cyl','sq']){holeSetup(shape);ss=sols();st=ss.map(stats);let expected=32000-(shape==='cyl'?64*Math.sin(2*Math.PI/64)*9/2:36)*40;ok(shape+' 贯穿孔材料体积准确',near(st.reduce((a,x)=>a+x.volume,0),expected,1e-6),st);ok(shape+' 孔内部无残留面',ss.flat().every(t=>{let p=t.reduce((a,p)=>a.map((x,i)=>x+p[i]/3),[0,0,0]);return shape==='cyl'?Math.hypot(p[0],p[1])>2.9:Math.max(Math.abs(p[0]),Math.abs(p[1]))>2.99;}));}
holeSetup('cyl',5);ss=sols();st=ss.map(stats);ok('盲孔材料体积与深度一致',near(st.reduce((a,x)=>a+x.volume,0),32000-64*Math.sin(2*Math.PI/64)*9/2*5,1e-6),st);
holeSetup('cyl',0,true);ss=sols();st=ss.map(stats);ok('相交孔体积处于两个独立孔与一个孔之间',st.reduce((a,x)=>a+x.volume,0)>32000-2*Math.PI*9*40&&st.reduce((a,x)=>a+x.volume,0)<32000-Math.PI*9*40+2,st);
if(process.argv.includes('--evidence')){const dir=path.resolve(process.env.CONELAB_EVIDENCE_DIR||path.join(__dirname,'../out/qa-v33.86'));fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'hollow-qa.json'),JSON.stringify({checks,evidence},null,2));fs.writeFileSync(path.join(dir,'空心圆柱切半-修复模型.json'),R('cmExportJSON()'));}
console.log('空心与保留专项：'+checks+' 项通过');
