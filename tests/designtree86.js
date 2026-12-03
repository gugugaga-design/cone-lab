/* 参数化草图验证回归：node tests/parametric81.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const { boot } = require("./boot");
const { FakeEl } = require("./dom");
const app = boot(), T = app.__ctx.THREE;
const baseControls = T.OrbitControls;
T.OrbitControls = function (object, dom) {
  baseControls.call(this, object, dom);
  this.touches = { ONE: T.TOUCH.ROTATE, TWO: T.TOUCH.DOLLY_PAN };
  this.mouseButtons = { LEFT: T.MOUSE.ROTATE, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.PAN };
  this.minZoom = 0.25; this.maxZoom = 12;
};
T.OrbitControls.prototype = baseControls.prototype;
app.__window.THREE = T;
app.__window.OrbitControls = T.OrbitControls;
const doc = app.__doc, originalGet = doc.getElementById.bind(doc);
doc.getElementById = function (id) {
  const found = originalGet(id); if (found) return found;
  function walk(e) {
    if (e.id === id) return e;
    for (const child of e.children || []) { const result = walk(child); if (result) return result; }
    return null;
  }
  return walk(doc.body);
};
const html = fs.readFileSync(path.join(__dirname, "../src/index.html"), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
vm.runInContext(scripts[1], app.__ctx);
const cad = scripts[2], end = cad.lastIndexOf("})();");
vm.runInContext(cad.slice(0, end) + ';globalThis.__CAD_RUN=function(code){return eval(code)};\n' + cad.slice(end), app.__ctx);
const run = code => app.__ctx.__CAD_RUN(code);
const api = app.__window.CADLab;
api.open();

const outDir=path.resolve(process.env.CONELAB_EVIDENCE_DIR||path.join(__dirname,'../out/qa-v33.86'));fs.mkdirSync(outDir,{recursive:true});
let passed=0;function test(n,fn){fn();passed++;console.log('PASS '+n);}function near(a,b,e=1e-5){assert(Math.abs(a-b)<e,a+' != '+b);}function vol(){return run('S.solid?csgVolume(S.solid):0');}
api.clear();api.plane('front');const rect=api.add('rect',{x0:-20,y0:-15,x1:20,y1:15});api.select([rect]);api.extrude({end:10});
let id=api.designTree().features[0].id;
test('tree hierarchy and stable references',()=>{const d=api.designTree();assert(d.planes.length>=3);assert.equal(d.sketches[0].usedBy[0],id);assert.equal(d.features[0].sketches[0],rect);});
test('rename persists, undo and redo',()=>{assert(api.treeChange(id,'rename','底板'));assert.equal(api.designTree().features[0].name,'底板');api.undo();assert.notEqual(api.designTree().features[0].name,'底板');api.redo();assert.equal(api.designTree().features[0].name,'底板');});
test('feature parameter rebuild volume and undo',()=>{const v=vol();assert(api.treeChange(id,'parameter',{key:'end',value:20}));near(vol(),2*v);api.undo();near(vol(),v);api.redo();near(vol(),2*v);});
test('invalid thickness is transactional',()=>{const d=JSON.stringify(api.recordState()),v=vol();assert.equal(api.treeChange(id,'parameter',{key:'end',value:0}),false);assert.equal(JSON.stringify(api.recordState()),d);near(vol(),v);});
test('suppress and resume, persistence roundtrip',()=>{assert(api.treeChange(id,'suppress',true));assert(!run('!!S.solid'));const rec=JSON.parse(JSON.stringify(api.recordState()));api.restoreRecord(rec);assert(api.designTree().features[0].suppressed);assert(!run('!!S.solid'));assert(api.treeChange(id,'suppress',false));assert(run('!!S.solid'));});
test('select feature selects source sketch',()=>{assert(api.treeSelect('feature',id));assert.equal(run('selectedEntities().length'),1);assert(api.treeSelect('sketch',rect));});
api.hole({x:0,y:0,d:8,through:true});
const hId=api.designTree().features[1].id;
test('missing prerequisite suppression rolls back',()=>{const v=vol();assert.equal(api.treeChange(id,'suppress',true),false);near(vol(),v);assert(!api.designTree().features[0].suppressed);});
test('hole diameter edit updates geometry',()=>{const v=vol();assert(api.treeChange(hId,'parameter',{key:'d',value:12}));assert(vol()<v);api.undo();near(vol(),v);});
test('delete suffix preserves sketches, undo restores features',()=>{const e=api.recordState().entities.length,v=vol();assert(api.treeChange(id,'delete'));assert.equal(api.designTree().features.length,0);assert.equal(api.recordState().entities.length,e);api.undo();assert.equal(api.designTree().features.length,2);near(vol(),v);});
const custom=app.__window.ConeLabCustom;
function saveCad(name){const data=run('window.ConeLabCustom.geomData(S.mesh.geometry,new CL_T.Matrix4().makeRotationX(-Math.PI/2).multiply(S.mesh.matrixWorld))');return custom.save(data,'perm',name,'cad');}
let rec=saveCad('测试孔板');
let drawing;
test('three views and first-angle layout, unified scale',()=>{drawing=custom.drawing(rec.id);assert.equal(drawing.views.length,3);const [f,t,l]=drawing.views,b=v=>v.bounds;near(b(f)[2]-b(f)[0],b(t)[2]-b(t)[0]);near(b(f)[3]-b(f)[1],b(l)[3]-b(l)[1]);near(b(t)[3]-b(t)[1],b(l)[2]-b(l)[0]);assert(drawing.svg.includes('width="297mm"'));assert(drawing.svg.includes('stroke-dasharray="3 1.5"'));assert(drawing.svg.includes('GB/T 4457.4-2002'));fs.writeFileSync(path.join(outDir,'hole-plate.svg'),drawing.svg);});
test('hole visible in front and hidden in top',()=>{assert(drawing.views[1].lines.some(l=>l.visible));assert(drawing.views[0].lines.filter(l=>l.visible).length>30);assert.equal(drawing.views[1].lines.filter(l=>!l.visible).length,2);});
test('hidden-line switch and selected orientation',()=>{assert(!custom.drawing(rec.id,{hidden:false}).svg.includes('data-line="hidden"'));const r=custom.drawing(rec.id,{front:'left'});near(r.size[0],drawing.size[2]);near(r.size[2],drawing.size[0]);});
test('oversized manual scale rejected, A3 selected',()=>{assert.throws(()=>custom.drawing(rec.id,{scale:100}),/图幅/);assert.equal(custom.drawing(rec.id,{paper:'A3'}).width,420);});
test('XML names escaped',()=>{custom.rename(rec.id,'孔板 <A> & B');assert(custom.drawing(rec.id).svg.includes('&lt;A&gt; &amp; B'));});
// Analytic edge visibility: rear edge is only hidden where a foreground plate covers it.
test('exact partial occlusion intervals',()=>{const T=app.__ctx.THREE;const back=new T.BoxGeometry(40,20,5).toNonIndexed();const front=new T.BoxGeometry(10,30,5).toNonIndexed();front.translate(5,0,12);const pa=[...back.getAttribute('position').array,...front.getAttribute('position').array];const d=app.run('cmDrawingBuild')({p:pa},'局部遮挡',{hidden:true});const edges=d.views[0].lines;assert(edges.some(e=>!e.visible&&Math.abs(e.a[1]-10)<1e-5&&Math.abs(e.b[1]-10)<1e-5&&Math.min(e.a[0],e.b[0])<9.9&&Math.max(e.a[0],e.b[0])>0.1));assert(edges.some(e=>e.visible&&Math.abs(e.a[1]-10)<1e-5&&Math.abs(e.b[1]-10)<1e-5&&Math.min(e.a[0],e.b[0])<-10));fs.writeFileSync(path.join(outDir,'partial-occlusion.svg'),d.svg);});
test('cylinder silhouette and no triangulation diagonals',()=>{const T=app.__ctx.THREE,g=new T.CylinderGeometry(10,10,25,64).toNonIndexed();const d=app.run('cmDrawingBuild')({p:[...g.getAttribute('position').array]},'圆柱');const f=d.views[0].lines.filter(l=>l.visible);assert(f.some(l=>Math.abs(Math.abs(l.a[0])-10)<0.03&&Math.abs(l.b[1]-l.a[1])>20));assert(f.every(l=>Math.abs(l.a[0]-l.b[0])<0.03||Math.abs(l.a[1]-l.b[1])<0.03));fs.writeFileSync(path.join(outDir,'cylinder.svg'),d.svg);});
const zlib=require('zlib');const fixture=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'fixtures/bracket15335.json.gz'))));
test('actual 15335 triangle bracket projection',()=>{const T=app.__ctx.THREE,g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(fixture,3));g.rotateX(-Math.PI/2);const t=Date.now(),d=app.run('cmDrawingBuild')(custom.geomData(g),'带筋轴承支架');near(d.size[0],80);near(d.size[1],52);near(d.size[2],50);assert.equal(d.views.length,3);assert(d.views.every(v=>v.lines.some(l=>l.visible)));fs.writeFileSync(path.join(outDir,'bracket.svg'),d.svg);fs.writeFileSync(path.join(outDir,'bracket-metrics.json'),JSON.stringify({elapsedMs:Date.now()-t,size:d.size,views:d.views.map(v=>({kind:v.kind,visible:v.lines.filter(l=>l.visible).length,hidden:v.lines.filter(l=>!l.visible).length}))},null,2));});
test('mirror and fillet require an active base',()=>{api.clear();api.plane('front');const e=api.add('rect',{x0:-20,y0:-15,x1:20,y1:15});api.select([e]);api.extrude({end:10});const fid=api.designTree().features[0].id;api.mirror('feature',{plane:'front'});assert.equal(api.treeChange(fid,'suppress',true),false);assert(api.state().solid);run('S.features.pop();S.features.push({t:"fillet",radius:2,seg:{a:[0,0,0],b:[1,0,0]}})');assert.equal(api.treeChange(fid,'suppress',true),false);assert(api.state().solid);});
test('negative drawing scale rejected',()=>{assert.throws(()=>custom.drawing(rec.id,{scale:-1}),/图幅/);});
console.log('design tree / drawings '+passed+' checks passed');