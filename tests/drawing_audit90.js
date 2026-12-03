"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path");
const { boot } = require("./boot");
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
const vm = require("vm");
const doc = app.__doc, originalGet = doc.getElementById.bind(doc);
doc.getElementById = function (id) {
  const found = originalGet(id); if (found) return found;
  function walk(e) {
    if (e.id === id) return e;
    for (const child of e.children || []) { const r = walk(child); if (r) return r; }
    return null;
  }
  return walk(doc.body);
};
const html = fs.readFileSync(path.join(__dirname, "../src/index.html"), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
vm.runInContext(scripts[0].replace(/\}\)\(\);\s*$/, ";globalThis.__RUN=function(c){return eval(c);};})();"), app.__ctx);
vm.runInContext(scripts[1], app.__ctx);
const cad = scripts[2], end = cad.lastIndexOf("})();");
vm.runInContext(cad.slice(0, end) + ";globalThis.__CAD_RUN=function(c){return eval(c);};" + cad.slice(end), app.__ctx);

const api = app.__window.CADLab, cm = app.__window.ConeLabCustom;
const R = c => app.__ctx.__RUN(c);
let checks = 0;
function ok(name, cond, detail) {
  assert(cond, name + (detail ? " " + JSON.stringify(detail) : ""));
  checks++;
  console.log("PASS " + name);
}

// 1. 4-corner & 1-corner filleted boxes keep all outer silhouette lines as visible
api.open();
api.clear(); api.plane("front");
const r1 = api.add("rect", { x0: -20, y0: -15, x1: 20, y1: 15 });
api.select([r1]); api.extrude({ end: 20 });
app.__ctx.__CAD_RUN("(function(){ var segs = edgeSegments().filter(s => Math.abs(s.a.x-s.b.x)<0.1 && Math.abs(s.a.y-s.b.y)<0.1); S.pickedEdge = {a:segs[0].a.clone(), b:segs[0].b.clone()}; S.pickedEdges = segs.map(s=>({a:s.a.clone(), b:s.b.clone()})); })()");
api.fillet(5);
const rec4 = cm.save(app.__ctx.__CAD_RUN("cadGeometryData(window.ConeLabCustom)"), "temp", "fb4", "cad");
const out4 = cm.drawing(rec4.id, { front: "front", hidden: true });
ok("四角圆角盒主视图4条外轮廓完整且全部可见", out4.views[0].lines.length === 4 && out4.views[0].lines.every(s => s.visible), out4.views[0].lines);
ok("四角圆角盒左视图4条外轮廓完整且全部可见", out4.views[2].lines.length === 4 && out4.views[2].lines.every(s => s.visible), out4.views[2].lines);

api.clear(); api.plane("front");
const r2 = api.add("rect", { x0: -20, y0: -15, x1: 20, y1: 15 });
api.select([r2]); api.extrude({ end: 20 });
app.__ctx.__CAD_RUN("(function(){ var segs = edgeSegments(); S.pickedEdge = {a:segs[0].a.clone(), b:segs[0].b.clone()}; S.pickedEdges = [S.pickedEdge]; })()");
api.fillet(5);
const rec1 = cm.save(app.__ctx.__CAD_RUN("cadGeometryData(window.ConeLabCustom)"), "temp", "fb1", "cad");
const out1 = cm.drawing(rec1.id, { front: "front", hidden: true });
ok("单角圆角盒左视图无错误虚线外轮廓", out1.views[2].lines.length === 4 && out1.views[2].lines.every(s => s.visible), out1.views[2].lines);

// 1b. Thin extruded square with 4 depth corners filleted: all 3 views closed rectangles/rounded square
api.clear(); api.plane("front");
const rt = api.add("rect", { x0: -20, y0: -20, x1: 20, y1: 20 });
api.select([rt]); api.extrude({ end: 8 });
app.__ctx.__CAD_RUN("(function(){ var segs = edgeSegments().filter(s => Math.abs(s.a.x-s.b.x)<0.1 && Math.abs(s.a.z-s.b.z)<0.1); S.pickedEdge = {a:segs[0].a.clone(), b:segs[0].b.clone()}; S.pickedEdges = segs.map(s=>({a:s.a.clone(), b:s.b.clone()})); })()");
api.fillet(3);
const recThin = cm.save(app.__ctx.__CAD_RUN("cadGeometryData(window.ConeLabCustom)"), "temp", "thin_4depth", "cad");
const outThin = cm.drawing(recThin.id, { front: "front", hidden: true });
ok("方板四角圆角俯视图4条封闭外轮廓", outThin.views[1].lines.length === 4 && outThin.views[1].lines.every(s => s.visible), outThin.views[1].lines);
ok("方板四角圆角左视图4条封闭外轮廓", outThin.views[2].lines.length === 4 && outThin.views[2].lines.every(s => s.visible), outThin.views[2].lines);

// 1c. All-12-edges filleted cube: no corner sliver dots or false hidden lines in any view
api.clear(); api.plane("front");
const rc = api.add("rect", { x0: -20, y0: -20, x1: 20, y1: 20 });
api.select([rc]); api.extrude({ end: 40 });
app.__ctx.__CAD_RUN("(function(){ var segs = edgeSegments(); S.pickedEdge = {a:segs[0].a.clone(), b:segs[0].b.clone()}; S.pickedEdges = segs.map(s=>({a:s.a.clone(), b:s.b.clone()})); })()");
api.fillet(4);
const recCube12 = cm.save(app.__ctx.__CAD_RUN("cadGeometryData(window.ConeLabCustom)"), "temp", "cube12", "cad");
const outCube12 = cm.drawing(recCube12.id, { front: "front", hidden: true });
ok("12棱全圆角正方体三视图无角部碎点虚线", outCube12.views.every(v => v.lines.length === 68 && v.lines.every(s => s.visible)), outCube12.views.map(v => ({ k: v.kind, n: v.lines.length, h: v.lines.filter(s => !s.visible).length })));

// 2. Hollow half-cut left view has zero micro-dust and zero duplicate segments
R("cmClearPlaced();applyShape('hcyl');parts.length=0;cyls.length=0;faces.length=0;pickSel={};addPart('cyl');Object.assign(parts[0],{type:'frontal',r:16,h:100,x:0,y:40,z:0});buildParts();faces=[{type:'lat',ang:0,x:0,y:0,z:0,on:true}];mode='pick';refresh();cells.forEach(c=>c.sel=Object.values(parseCellKey(c.key).fm)[0]===false);buildCellVis();");
const hRec = JSON.parse(R("JSON.stringify(cmSaveGeometry(cmBakeData(),'temp','hcyl_audit','hcyl'))"));
app.__window.__hGeo = hRec.geo;
const hOut = JSON.parse(R("JSON.stringify(cmDrawingBuild(cmDrawingOriented(window.__hGeo,'left'),'hcyl_audit',{hidden:true}))"));
const hLeft = hOut.views.find(v => v.kind === "left");
ok("空心圆柱切半左视图无零长/微尘线段", hLeft.lines.every(s => Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) > 1e-4), { count: hLeft.lines.length });
ok("空心圆柱切半左视图仅1条内孔竖直隐线", hLeft.lines.filter(s => !s.visible).length === 1, hLeft.lines.filter(s => !s.visible));

// 3. Large model (>1000mm) auto-scale works without throwing
R("cmClearPlaced();applyShape('lab');parts.length=0;cyls.length=0;faces.length=0;addPart('box');Object.assign(parts[0],{w:5000,d:2000,h:1000,x:0,y:0,z:0});buildParts();");
const bigRec = JSON.parse(R("JSON.stringify(cmSaveGeometry(cmBakeData(),'temp','big','lab'))"));
app.__window.__bigGeo = bigRec.geo;
const bigOut = JSON.parse(R("JSON.stringify(cmDrawingBuild(window.__bigGeo,'big',{hidden:true}))"));
ok("超大尺寸模型自动比例不报错", bigOut.scale > 0 && bigOut.views.length === 3, { scale: bigOut.scale });

// 4. Local date in title block
const now = new Date();
const localDate = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
ok("标题栏使用本地日期而非UTC", bigOut.svg.includes(localDate), { localDate });

// 5. Angled segment (45 deg) within tol doesn't cut crossing segment in cmDrawingMergeNear
const mergeTest = JSON.parse(R("JSON.stringify(cmDrawingMergeNear([{a:[0,0],b:[10,0],visible:false},{a:[5,0],b:[5.00005,0.00005],visible:true}],0.0001))"));
ok("斜交微线段不误切水平线", mergeTest.some(s => !s.visible && Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 9.9), mergeTest);

// 6. cmSolidEdges outTopo matches welded geometry
const topoCheck = R("(function(){ var g=cmGeomFromData(window.__hGeo),t={},e=cmSolidEdges(g,24,window.__hGeo.p,t); g.dispose(); return !!(t.reps && t.triIds && t.adj && t.adj.length>1000 && e.length>0); })()");
ok("cmSolidEdges 共享拓扑返回有效 reps/triIds/adj", topoCheck);

console.log("三视图审计与圆角轮廓 " + checks + " 项检查通过");
