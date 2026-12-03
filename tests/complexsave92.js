/* v33.92 复杂模型连续剖切/完整保存回归：node tests/complexsave92.js */
'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),zlib=require('zlib');
const {app}=require('./precision-boot').bootPrecision(),R=s=>app.run(s);
let checks=0;const evidence=[],store={};app.__ctx.Blob=Blob;
const fixture=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'fixtures/tutorial-bracket25861.json.gz'))));
app.__window.fixture92=fixture;
app.__window.localStorage.getItem=k=>store[k]||null;
app.__window.localStorage.setItem=(k,v)=>store[k]=String(v);
function ok(name,value,detail){assert(value,name+' '+JSON.stringify(detail||''));checks++;console.log('PASS '+name);}
function near(a,b,rel=2e-8){return Math.abs(a-b)<=Math.max(1e-7,Math.abs(b)*rel);}
// 使用比生产焊接小十倍的容差独立数边，同时检查绕向和退化面。
R(`window.stats92=function(ts){var w=cmWeldTris(ts,1e-8),edges={},vol=0,deg=0;
 ts.forEach(function(t){vol+=t[0].p.dot(t[1].p.clone().cross(t[2].p))/6;if(cmTriArea2(t)<=1e-12)deg++;});
 w.idx.forEach(function(a){for(var k=0;k<3;k++){var u=a[k],v=a[(k+1)%3],key=Math.min(u,v)+'|'+Math.max(u,v);if(u===v){deg++;continue;}var e=edges[key]||(edges[key]={n:0,s:0});e.n++;e.s+=u<v?1:-1;}});
 var es=Object.values(edges);return {tris:ts.length,volume:vol,deg:deg,open:es.filter(e=>e.n===1).length,bad:es.filter(e=>e.n>2).length,orientation:es.filter(e=>e.n===2&&e.s!==0).length};};
 window.source92=cmTriList(cmGeomFromData(window.fixture92.geo));`);
function stats(expr){return JSON.parse(R('JSON.stringify(window.stats92('+expr+'))'));}
function closed(s){return s.open===0&&s.bad===0&&s.deg===0&&s.orientation===0&&(s.tris===0||s.volume>0);}
function cut(name,planes,source='window.source92'){
 const start=Date.now();
 R(`window.planes92=${JSON.stringify(planes)}.map(p=>new THREE.Plane(new THREE.Vector3(p[0],p[1],p[2]),p[3]).normalize());window.result92=cmClipClosed(${source},window.planes92);`);
 const s=stats('window.result92');
 ok(name+' 闭合、无重叠共边/反向共边/退化面',closed(s),s);
 ok(name+' 未越过保留边界',R('window.result92.every(t=>t.every(v=>window.planes92.every(p=>p.distanceToPoint(v.p)>=-5e-7)))'));
 evidence.push({name,planes,stats:s,ms:Date.now()-start});return s;
}
const original=stats('window.source92');
// 教程原始按钮流程：原点放置，水平面 y=0，侧平面 x=20，分别保留四块。
R("cmClearPlaced();applyShape('lab');parts.length=0;cyls.length=0;faces.length=0;pickSel={};mode='all';customModels=[window.fixture92];cmPlace(window.fixture92.id,[0,0,0]);");
let sum=0;
for(const y of [false,true])for(const x of [false,true]){
 const title='教程支架 '+y+'/'+x;
 R(`faces=[{type:'horiz',ang:0,x:0,y:0,z:0,on:true},{type:'lat',ang:0,x:20,y:0,z:0,on:true}];mode='pick';refresh();cells.forEach(c=>{var b=Object.values(parseCellKey(c.key).fm);c.sel=b[0]===${y}&&b[1]===${x};});buildCellVis();window.baked92=cmBakeData();window.saved92=window.ConeLabCustom.saveVisible('perm',${JSON.stringify(title)});`);
 ok(title+' 保存成功并且保留全部烘焙面',R('!!window.saved92&&window.saved92.scope==="perm"&&window.saved92.tris===window.baked92.t'));
 const s=stats('cmTriList(cmGeomFromData(window.saved92.geo))');sum+=s.volume;ok(title+' 保存实体闭合',closed(s),s);
 R('window.savedGeo92=JSON.stringify(window.saved92.geo);window.export92=cmExportJSON(window.saved92.id);customModels=[];cmLoad();');
 ok(title+' 永久重载坐标/法向/中心不变',R('JSON.stringify(customModels.find(r=>r.id===window.saved92.id).geo)===window.savedGeo92'));
 R('window.imported92=cmImportJSON(window.export92)[0];');
 ok(title+' 导出再导入无损',R('JSON.stringify(customModels.find(r=>r.id===window.imported92).geo)===window.savedGeo92'));
 // 先保存原场景引用，切换到重放实体，再恢复原教程场景。
 R('cmClearPlaced();faces=[];mode="all";cmPlace(window.imported92,window.saved92.geo.c);window.replay92=cmMeshTris(placedCustom[0].mesh);');
 cut(title+' 重放后再次切割',[[0,0,1,3]],'window.replay92');
 R('window.recutData92=cmGeomData(window.result92);window.recutSaved92=cmSaveGeometry(window.recutData92,"perm","再次剖切","lab");');
 ok(title+' 再次保存成功',R('!!window.recutSaved92&&window.recutSaved92.tris===window.result92.length'));
 R('cmClearPlaced();faces=[];mode="all";cmPlace(window.fixture92.id,[0,0,0]);');
}
ok('四块材料总体积等于原支架，不丢材料不重复填充',near(sum,original.volume),{sum,original});
// 对称半空间的体积守恒，包含恰好经过顶点/侧壁和近顶点的退化情况。
for(const [axis,offset] of [[0,-20],[0,0],[0,20],[1,-18],[1,0],[1,8],[2,-8],[2,0],[2,8],[0,20+1e-8],[1,1e-8]]){
 const p=[0,0,0,-offset];p[axis]=1;
 const a=cut('轴 '+axis+' @'+offset+' 正侧',[p]);
 const b=cut('轴 '+axis+' @'+offset+' 负侧',[p.map(v=>-v)]);
 ok('轴 '+axis+' @'+offset+' 两侧体积守恒',near(a.volume+b.volume,original.volume),{a,b,original});
}
// 固定种子斜切：结果可复现。跨 1/2/3 个平面、两种平面顺序。
let seed=92;function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
for(let i=0;i<12;i++){
 const ps=[];for(let j=0;j<1+i%3;j++)ps.push([2*random()-1,2*random()-1,2*random()-1,16*random()-8]);
 const a=cut('斜切 '+i,ps);if(i%3===1){const b=cut('斜切 '+i+' 逆序',ps.slice().reverse());ok('斜切 '+i+' 顺序不影响材料体积',near(a.volume,b.volume),{a,b});}
}
// 六个平面连续裁切，及移位/旋转/缩放后的复杂实体。
cut('六平面封闭区域',[[1,0,0,30],[-1,0,0,30],[0,1,0,20],[0,-1,0,20],[0,0,1,18],[0,0,-1,18]]);
R('window.transformed92=window.source92.map(t=>t.map(v=>({p:v.p.clone().applyAxisAngle(new THREE.Vector3(0,1,0),.47).applyAxisAngle(new THREE.Vector3(1,0,0),.3).multiplyScalar(1.5).add(new THREE.Vector3(80,-50,60)),n:null})));');
const moved=stats('window.transformed92');
const movedA=cut('旋转缩放移位正侧',[[1,1,1,-90]],'window.transformed92');
const movedB=cut('旋转缩放移位负侧',[[-1,-1,-1,90]],'window.transformed92');
ok('变换后的两侧材料体积守恒',near(movedA.volume+movedB.volume,moved.volume),{moved,movedA,movedB});
// 60,000 面实体直接切割：不走减面抽样，保留圆环内孔。
R('window.dense92=cmTriList(new THREE.TorusGeometry(30,6,100,300));');
const torusOriginal=stats('window.dense92');
const torus=cut('60000 面圆环水平切半',[[0,0,1,0]],'window.dense92');
ok('圆环体积为原来一半且低于保存面数上限',near(torus.volume*2,torusOriginal.volume)&&torus.tris<=60000,{torus,torusOriginal});
ok('圆环截面保留内孔',R('window.result92.filter(t=>t.every(v=>Math.abs(v.p.z)<1e-8)).every(t=>{var c=t[0].p.clone().add(t[1].p).add(t[2].p).multiplyScalar(1/3);return Math.hypot(c.x,c.y)>23.99;})'));
for(const ps of [[[1,0,0,-24]],[[1,0,0,-24],[0,0,1,0]],[[0,0,1,0],[1,0,0,-24]],[[0,0,-1,6]],[[0,0,1,-6]]])cut('圆环切向/连续切割 '+JSON.stringify(ps),ps,'window.dense92');
// 两个彼此独立的实体，不能用封面把中间空隙连起来。
R('window.disjoint92=[-15,15].reduce((out,x)=>{var g=new THREE.BoxGeometry(10,10,10);g.translate(x,0,0);return out.concat(cmTriList(g));},[]);');
const disjoint=cut('多连通组件',[[0,1,0,0]],'window.disjoint92');ok('独立组件体积准确',near(disjoint.volume,1000));
ok('封面没有跨过组件间隙',R('window.result92.every(t=>t.every(v=>v.p.x<=-10+1e-8)||t.every(v=>v.p.x>=10-1e-8))'));
// 缺面模型要明确失败，不能静默补上任意缺口或伪报保存成功。
R('window.invalid92=cmTriList(new THREE.BoxGeometry(10,10,10)).slice(2);');
let rejected=false;try{cut('缺面负例',[[0,1,0,0]],'window.invalid92');}catch(e){rejected=/缺口|未闭合/.test(e.message);}
ok('真正缺面的原模型仍拒绝伪造封口',rejected);
R('cmClearPlaced();faces=[];mode="all";window.invalidData92=cmGeomData(window.invalid92);window.invalidRecord92=cmSaveGeometry(window.invalidData92,"temp","缺面负例","lab");cmPlace(window.invalidRecord92.id,[0,0,0]);faces=[{type:"horiz",ang:0,x:0,y:0,z:0,on:true}];mode="pick";refresh();cells.forEach(c=>c.sel=Object.values(parseCellKey(c.key).fm)[0]);buildCellVis();window.libraryBefore92=customModels.length;window.failed92=window.ConeLabCustom.saveVisible("perm","不应新增");');
ok('封口失败返回空值且不污染模型库',R('window.failed92===null&&customModels.length===window.libraryBefore92'));

if(process.argv.includes('--evidence')){
 const out=path.resolve(process.env.CONELAB_EVIDENCE_DIR||path.join(__dirname,'../out/qa-v33.92'));fs.mkdirSync(out,{recursive:true});
 fs.writeFileSync(path.join(out,'complex-save-qa.json'),JSON.stringify({checks,original,partitionVolume:sum,evidence},null,2));
 fs.writeFileSync(path.join(out,'教程支架-修复后切割模型.json'),R('window.export92'));
}
console.log('复杂模型保存专项：'+checks+' 项通过，'+evidence.length+' 组剖切，最大耗时 '+Math.max(...evidence.map(e=>e.ms))+'ms');
