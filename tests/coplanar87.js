'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path');
const {app}=require('./precision-boot').bootPrecision();const R=c=>app.run(c);let checks=0;
function ok(name,value,details){assert(value,name+' '+JSON.stringify(details||''));checks++;console.log('PASS '+name);}
function volume(d){let v=0,p=d.p;for(let i=0;i<p.length;i+=9)v+=(p[i]*(p[i+4]*p[i+8]-p[i+5]*p[i+7])+p[i+1]*(p[i+5]*p[i+6]-p[i+3]*p[i+8])+p[i+2]*(p[i+3]*p[i+7]-p[i+4]*p[i+6]))/6;return v;}
function repair(d){app.__window.__input=d;return JSON.parse(R('JSON.stringify(cmUnionData(window.__input))'));}
function rawBoxes(spec){app.__window.__boxes=spec;return JSON.parse(R('JSON.stringify((function(){var ts=[];window.__boxes.forEach(function(b){var g=new THREE.BoxGeometry(b[0],b[1],b[2]);g.translate(b[3]||0,b[4]||0,b[5]||0);var tt=cmTriList(g);g.dispose();if(b[6])tt.forEach(function(t){t.reverse();});ts=ts.concat(tt);});return cmGeomData(ts);})())'));}
function edges(d){app.__window.__input=d;return JSON.parse(R('JSON.stringify(cmSolidEdges(cmGeomFromData(window.__input),24,window.__input.p).map(v=>v.toArray().map((x,i)=>x+window.__input.c[i])))'));}
function same(a,b,t=1e-6){return Math.abs(a-b)<t;}function between(x,a,b){return x>=a-1e-4&&x<=b+1e-4;}
function boundary(p){let z=Math.abs(p[2]),y=p[1];return same(z,26)&&between(y,-35,35)||same(z,13)&&between(y,-35,-10)||same(z,16)&&between(y,35,90)||same(y,-35)&&between(z,13,26)||same(y,-10)&&between(z,0,13)||same(y,35)&&between(z,16,26)||same(y,90)&&between(z,0,16);}
function badCut(d){const e=edges(d),bad=[];for(let i=0;i<e.length;i+=2){let a=e[i],b=e[i+1];if(same(a[0],0)&&same(b[0],0)&&Array.from({length:7},(_,k)=>(k+1)/8).some(u=>!boundary(a.map((x,j)=>x+(b[j]-x)*u))))bad.push([a,b]);}return bad;}
R("cmClearPlaced();applyShape('hcyl');parts.length=0;cyls.length=0;faces.length=0;pickSel={};addPart('cyl');Object.assign(parts[0],{r:16,h:100,x:0,y:40,z:0});buildParts();faces=[{type:'lat',ang:0,x:0,y:0,z:0,on:true}];mode='pick';refresh();cells.forEach(c=>c.sel=!Object.values(parseCellKey(c.key).fm)[0]);buildCellVis();");
const legacy=JSON.parse(R('JSON.stringify((function(){var gs=[],ts=cmBakeTriangles(gs);return cmGeomData(ts,gs);})())'));delete legacy.g;
ok('历史样本确实存在共面内部竖线',badCut(legacy).length>0);
const fixed=repair(legacy),bad=badCut(fixed);
ok('无分组历史半切模型的共面内部线清零',bad.length===0,{bad:bad.slice(0,4)});
ok('历史半切模型修复后体积等于有分组并集',Math.abs(volume(fixed)-Math.PI/2*57175)<100);
ok('修复保持原始放置原点',fixed.c.every((x,i)=>same(x,legacy.c[i])));
ok('孔口与顶部柱的真实边线保留',edges(fixed).some((a,i,e)=>i%2===0&&same(Math.abs(a[2]),13)&&same(a[1],-35)&&same(e[i+1][1],-10)));
const single=rawBoxes([[20,20,20]]);ok('单一闭合实体坐标逐值不变',JSON.stringify(single)===JSON.stringify(repair(single)));
let old=rawBoxes([[20,20,20],[20,20,20,10]]),united=repair(old);ok('无分组重叠方块成为真实并集',same(volume(united),12000));ok('方块融合共面无内部接缝',edges(united).every((p,i,e)=>i%2||!same(p[0],0)||!same(e[i+1][0],0)));
old.g=Array(old.t).fill(0);ok('无效单一分组也可恢复实体',same(volume(repair(old)),12000));
const hole=rawBoxes([[20,20,20],[12,12,12,0,0,0,true],[4,4,4,8]]),holeFixed=repair(hole);ok('封闭内腔负向壳不被并成实心',same(volume(holeFixed),6272));
const island=rawBoxes([[20,20,20],[12,12,12,0,0,0,true],[4,4,4]]),islandFixed=repair(island);ok('空腔内独立小实体保留，内腔不填充',same(volume(islandFixed),6336));
app.__window.__input=islandFixed;R("var islandRec87=cmSaveGeometry(window.__input,'temp','空腔岛','lab');cmClearPlaced();cmPlace(islandRec87.id,[0,0,0]);");ok('空腔与内部小实体的点内判定正确',R('cmInsideBody(placedCustom[0],new THREE.Vector3(0,0,0))&&!cmInsideBody(placedCustom[0],new THREE.Vector3(4,0,0))&&cmInsideBody(placedCustom[0],new THREE.Vector3(8,0,0))'));
const separated=rawBoxes([[20,20,20],[20,20,20,40]]),separateFixed=repair(separated);ok('分离实体保留两个实体组和体积',same(volume(separateFixed),16000)&&new Set(separateFixed.g).size===2);
const open=JSON.parse(JSON.stringify(old));delete open.g;open.p.splice(0,9);open.n.splice(0,9);open.t--;ok('无法证明闭合的坏壳不被猜测合并',JSON.stringify(open)===JSON.stringify(repair(open)));
// A T junction in an otherwise closed old mesh must be conformed before topology inference.
app.__window.__input=old;const tj=JSON.parse(R('JSON.stringify((function(){var d=window.__input,ts=[];for(var i=0;i<d.p.length;i+=9)ts.push([0,3,6].map(function(j){return {p:new THREE.Vector3().fromArray(d.p,i+j),n:null};}));var t=ts.shift(),m={p:t[0].p.clone().add(t[1].p).multiplyScalar(.5),n:null};ts.unshift([t[0],m,t[2]],[m,t[1],t[2]]);var r=cmGeomData(ts);for(var i=0;i<r.p.length;i++)r.p[i]+=r.c[i%3];r.c=d.c;return r;})())'));ok('旧网格T结点修复后仍可正确融合',same(volume(repair(tj)),12000));
app.__window.__input=legacy;R("customModels.push({id:'coplanar87-place',name:'旧无分组半切',scope:'temp',tris:window.__input.t,geo:window.__input});cmClearPlaced();cmPlace('coplanar87-place',[0,0,0]);");const placed=JSON.parse(R("JSON.stringify(customModels.find(r=>r.id==='coplanar87-place').geo)"));ok('重新放置入口自动清理旧接缝',badCut(placed).length===0);
R("customModels.push({id:'coplanar87-drawing',name:'旧无分组出图',scope:'temp',tris:window.__input.t,geo:window.__input});window.ConeLabCustom.drawing('coplanar87-drawing',{hidden:true});");const drawn=JSON.parse(R("JSON.stringify(customModels.find(r=>r.id==='coplanar87-drawing').geo)"));ok('三视图入口同样修复旧实体',badCut(drawn).length===0);
const saved=JSON.parse(R("JSON.stringify(cmSaveGeometry(window.__input,'temp','旧模型重新保存','hcyl').geo)"));ok('另存入口不带回旧壳边线',badCut(saved).length===0);
// Verify the analytic top projection for the user's exact construction, in both front directions.
app.__window.__top87=fixed;
for(const front of ['front','left']){
 const out=JSON.parse(R('JSON.stringify(cmDrawingBuild(cmDrawingOriented(window.__top87,'+JSON.stringify(front)+'),"俯视核查",{hidden:true}))'));
 const top=out.views.find(v=>v.kind==='top'),center=front==='front'?[-fixed.c[0],fixed.c[2]]:[-fixed.c[2],-fixed.c[0]],lengths={};let extra=0;
 for(const s of top.lines){const a=s.a.map((x,i)=>x-center[i]),b=s.b.map((x,i)=>x-center[i]),ra=Math.hypot(...a),rb=Math.hypot(...b);const diameter=front==='front'?Math.abs(a[0])<1e-5&&Math.abs(b[0])<1e-5:Math.abs(a[1])<1e-5&&Math.abs(b[1])<1e-5;const radius=[13,16,26].find(r=>Math.abs(ra-r)<.025&&Math.abs(rb-r)<.025);const type=diameter?'diameter':radius?'R'+radius:'extra',key=type+' '+(s.visible?'visible':'hidden');lengths[key]=(lengths[key]||0)+Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1]);if(type==='extra')extra++;}
 ok(front+' 俯视外半径26完整可见',Math.abs(lengths['R26 visible']-26*Math.PI)<.04,lengths);
 ok(front+' 俯视柱顶半径16完整可见',Math.abs(lengths['R16 visible']-16*Math.PI)<.04,lengths);
 ok(front+' 俯视下部半径13内孔完整隐藏',Math.abs(lengths['R13 hidden']-13*Math.PI)<.04,lengths);
 ok(front+' 俯视切面直径完整可见',Math.abs(lengths['diameter visible']-52)<.001,lengths);
 ok(front+' 俯视没有额外内部边',extra===0,lengths);
 ok(front+' 俯视没有重复或错误虚实线',Object.keys(lengths).length===4,lengths);
 const topSvg=out.svg.match(/<g data-view="top"[\s\S]*?<\/g>/)[0],hiddenPath=topSvg.match(/<path data-line="hidden" d="([^"]+)"/)[1];
 ok(front+' 内孔虚线整条连续而不逐段重启',(hiddenPath.match(/M/g)||[]).length===1,hiddenPath.slice(0,150));
 ok(front+' 连续隐线路径保留全部原弧段',(hiddenPath.match(/L/g)||[]).length===top.lines.filter(s=>!s.visible).length);

}
const dir=path.resolve(process.env.CONELAB_EVIDENCE_DIR||path.join(__dirname,'../out/qa-v33.87'));fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'coplanar87.json'),JSON.stringify({checks,oldTriangles:legacy.t,newTriangles:fixed.t,oldInternalEdges:badCut(legacy).length,newInternalEdges:bad.length,volume:volume(fixed)},null,2));fs.writeFileSync(path.join(dir,'legacy-half-model.json'),JSON.stringify({format:'ConeLabCustomModels',version:1,models:[{id:'legacy-half87',name:'旧半切圆柱共面修复',scope:'perm',owner:'hcyl',tris:legacy.t,geo:legacy}]}));console.log('共面与历史闭壳兼容：'+checks+' 项通过');
