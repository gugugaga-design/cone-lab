/* 圆角验证版：参数拒绝、失败无副作用、多选与整链。运行 node tests/fillet81.js */
"use strict";
const assert = require("assert");
const fs = require("fs"), path = require("path"), vm = require("vm");
const app = require("./boot").boot();
const html = fs.readFileSync(path.join(__dirname, "../src/index.html"), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
app.__window.THREE = app.__ctx.THREE;
app.__window.OrbitControls = app.__ctx.THREE.OrbitControls;
const T = app.__ctx.THREE, Stub = T.OrbitControls;
function Patched(object, dom) {
  Stub.call(this, object, dom);
  this.touches = { ONE: T.TOUCH.ROTATE, TWO: T.TOUCH.DOLLY_PAN };
  this.mouseButtons = { LEFT: T.MOUSE.ROTATE, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.PAN };
  this.minZoom = 0; this.maxZoom = Infinity;
}
Patched.prototype = Stub.prototype;
T.OrbitControls = Patched;
const doc = app.__sandbox.document, lookup = doc.getElementById.bind(doc);
doc.getElementById = function (id) {
  const found = lookup(id);
  if (found) return found;
  function walk(el) {
    if (!el || !el.children) return null;
    for (const child of el.children) {
      if (child.id === id) return child;
      const match = walk(child);
      if (match) return match;
    }
    return null;
  }
  return walk(doc.body);
};
vm.runInContext(scripts[1], app.__ctx, { filename: "csg-inline.js" });
const cad = scripts[2], end = cad.lastIndexOf("})();");
// __RUN 使用严格模式 eval，跨次调用的故障注入探针需预先声明在共同作用域。
const probeNames = [...new Set(fs.readFileSync(__filename, "utf8").match(/\bfillet81\w+/g))];
vm.runInContext(cad.slice(0, end) + ";var " + probeNames.join(",")
  + ";globalThis.__RUN=function(c){return eval(c)};\n" + cad.slice(end),
  app.__ctx, { filename: "cadlab-inline.js" });
app.__window.CADLab.open();
const R = code => app.run(code.replace(/\bvar (?=fillet81)/g, ""));
R('fillet81Messages=[]; toast=function(m){fillet81Messages.push(m);};');
let checks = 0;
function check(name, fn) {
  fn(); checks++;
  console.log("通过 " + name);
}
function reset(profile = 'addEntity("rect",{x0:-25,y0:-25,x1:25,y1:25},true);') {
  R('cancelDraw(); S.pointers={}; S.entities=[]; S.features=[]; S.solid=null; S.regionSel=[];'
    + 'S.pickedEdge=null; S.pickedEdges=[]; S.planeId="front"; S.history=[]; S.future=[];'
    + 'setTool("select"); updateSketch3D();' + profile
    + 'S.feature.start=0; S.feature.end=25; S.feature.dir=1; featureExtrude("add");');
}
function select(mid, multi = false) {
  R(`(function(){var M=new THREE.Vector3(${mid.join(",")}), best=null, bd=1e9;
    edgeSegments().forEach(function(s){var d=s.a.clone().add(s.b).multiplyScalar(0.5).distanceTo(M);
      if(d<bd){bd=d;best=s;}});
    if(!best) throw new Error("测试没有找到棱");
    ${multi ? "toggleEdgeSel(best);" : "S.pickedEdge={a:best.a.clone(),b:best.b.clone()}; rebuildEdgeHighlight();"}
  })()`);
}
function snapshot() {
  return R(`JSON.stringify({solid:S.solid.toPolygons(), features:S.features, history:S.history,
    future:S.future, edge:S.pickedEdge, edges:S.pickedEdges, entities:S.entities,
    camera:[S.cam3.position,S.cam3.zoom,S.ctrl3.target]})`);
}
function rejects(name, expression, setup = "", cleanup = "") {
  check(name, () => {
    R('S.future.push({fillet81:"保留重做记录"}); var fillet81Solid=S.solid, fillet81Features=S.features, '
      + 'fillet81Mesh=S.mesh, fillet81Highlight=S.hilite; fillet81Messages=[];');
    const before = snapshot();
    try {
      R(setup);
      assert.strictEqual(R(expression), false, "失败必须返回 false");
    } finally { R(cleanup); }
    assert.strictEqual(snapshot(), before, "失败不得修改模型、特征、撤销重做或选边");
    assert.strictEqual(R("S.solid===fillet81Solid && S.features===fillet81Features && S.mesh===fillet81Mesh && S.hilite===fillet81Highlight"), true);
    assert.ok(R("fillet81Messages.length>0 && !fillet81Messages.some(function(m){return m.indexOf('已生成')>=0;})"), "失败需要明确提示");
  });
}
reset(); select([0, -25, 25]);
["NaN", "Infinity", "-Infinity", "0", "-2", "0.19", "20.01", "undefined", "null", "''", "'abc'", "'5mm'"]
  .forEach(value => rejects("拒绝非法半径 " + value, "fillet(" + value + ")"));
rejects("切除体识别失败保留选边", "fillet(5)",
  "var fillet81Cutter=filletCutter; filletCutter=function(){return null;};", "filletCutter=fillet81Cutter;");
rejects("预检异常保留原模型", "fillet(5)",
  "var fillet81Cutter=filletCutter; filletCutter=function(){throw new Error('预检异常');};", "filletCutter=fillet81Cutter;");
rejects("重建捕获 ft.error 后不提交", "fillet(5)",
  "var fillet81Sweep=chainSweepCutter; chainSweepCutter=function(){throw new Error('重建异常');};", "chainSweepCutter=fillet81Sweep;");
rejects("重建直接抛异常不提交", "fillet(5)",
  "var fillet81Rebuild=rebuildFeatures; rebuildFeatures=function(){throw new Error('重建中断');};", "rebuildFeatures=fillet81Rebuild;");
rejects("重建无实际体积变化不提交", "fillet(5)",
  "var fillet81Subtract=CL_CSG.prototype.subtract; CL_CSG.prototype.subtract=function(){return this.clone();};",
  "CL_CSG.prototype.subtract=fillet81Subtract;");
rejects("空多边形实体不提交", "fillet(5)",
  "var fillet81Subtract=CL_CSG.prototype.subtract; CL_CSG.prototype.subtract=function(){return CL_CSG.fromPolygons([]);};",
  "CL_CSG.prototype.subtract=fillet81Subtract;");
rejects("null 实体不提交", "fillet(5)",
  "var fillet81Rebuild=rebuildFeatures; rebuildFeatures=function(){S.solid=null;};", "rebuildFeatures=fillet81Rebuild;");
rejects("非有限体积不提交", "fillet(5)",
  "var fillet81Volume=csgVolume, fillet81VolumeCalls=0; csgVolume=function(s){return ++fillet81VolumeCalls===1 ? fillet81Volume(s) : NaN;};",
  "csgVolume=fillet81Volume;");
check("有效单棱返回 true 并且仅提交一次撤销", () => {
  const history = R("S.history.length"), volume = R("csgVolume(S.solid)");
  assert.strictEqual(R("fillet('5')"), true);
  assert.strictEqual(R("S.features.map(function(f){return f.t;}).join(',')"), "ext,fillet");
  assert.strictEqual(R("S.history.length"), history + 1);
  assert.strictEqual(R("S.future.length"), 0);
  assert.ok(R("csgVolume(S.solid)") < volume);
});
select([25, -25, 0]);
rejects("已有有效圆角时失败保留原圆角", "fillet(5)",
  "var fillet81Sweep=chainSweepCutter; chainSweepCutter=function(){throw new Error('后续圆角失败');};", "chainSweepCutter=fillet81Sweep;");
check("已有有效圆角后继续圆角不会被误拒绝", () => {
  R('S.features[1].error="上次重建的旧错误";');
  assert.strictEqual(R("fillet(5)"), true);
  assert.strictEqual(R("S.features.filter(function(f){return f.t==='fillet';}).length"), 2);
});
reset(); select([0, -25, 25], true); select([25, -25, 0], true);
rejects("多选中一条无法识别时整次不提交", "fillet(5)",
  "var fillet81Cutter=filletCutter, fillet81Calls=0; filletCutter=function(){return ++fillet81Calls===2 ? null : fillet81Cutter.apply(null,arguments);};",
  "filletCutter=fillet81Cutter;");
check("有效多选两棱一次提交并一次撤销", () => {
  const history = R("S.history.length"), volume = R("csgVolume(S.solid)");
  assert.strictEqual(R("fillet(5)"), true);
  assert.strictEqual(R("S.features.map(function(f){return f.t;}).join(',')"), "ext,fillet,fillet");
  assert.strictEqual(R("S.history.length"), history + 1);
  assert.strictEqual(R("S.pickedEdges.length"), 0);
  assert.ok(R("csgVolume(S.solid)") < volume);
  R("undo();");
  assert.strictEqual(R("S.features.map(function(f){return f.t;}).join(',')"), "ext");
  assert.ok(Math.abs(R("csgVolume(S.solid)") - volume) < 1e-6);
});
reset('addEntity("circle",{cx:0,cy:0,r:50},true);');
select([50, 0, 25]);
const chainLength = R("edgeChainFrom(S.pickedEdge).length");
assert.ok(chainLength > 8, "整链测试须实际选中圆周折线");
check("有效圆周整链全部提交并支持撤销重做", () => {
  const volume = R("csgVolume(S.solid)"), history = R("S.history.length");
  assert.strictEqual(R("fillet(2)"), true);
  assert.strictEqual(R("S.features[S.features.length-1].chain.length"), chainLength);
  assert.strictEqual(R("S.history.length"), history + 1);
  const roundedVolume = R("csgVolume(S.solid)");
  assert.ok(roundedVolume > 0 && roundedVolume < volume);
  R("undo();"); assert.ok(Math.abs(R("csgVolume(S.solid)") - volume) < 1e-6);
  R("redo();"); assert.ok(Math.abs(R("csgVolume(S.solid)") - roundedVolume) < 1e-6);
});
[0.2, 20].forEach(radius => {
  reset(); select([0, -25, 25]);
  check("有效边界半径 " + radius + " 保留原值", () => {
    assert.strictEqual(R("fillet(" + radius + ")"), true);
    assert.strictEqual(R("S.features[S.features.length-1].radius"), radius);
  });
});
reset(); select([0, -25, 25]);
check("公开 API fillet 返回实际结果并透传非法值", () => {
  const history = R("S.history.length");
  assert.strictEqual(R("window.CADLab.fillet('2.5')"), true);
  assert.strictEqual(R("S.features[S.features.length-1].radius"), 2.5);
  assert.strictEqual(R("S.history.length"), history + 1);
  const before = snapshot();
  assert.strictEqual(R("window.CADLab.fillet('2mm')"), false);
  assert.strictEqual(R("window.CADLab.fillet(0)"), false);
  assert.strictEqual(snapshot(), before, "API 失败不得改动模型或历史");
});
console.log("圆角验证完成：" + checks + " 项通过");
