/* v33.82 打孔几何 + 点选打孔 + 动作捕捉回归： node tests/drill82.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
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
const doc = app.__doc, originalGet = doc.getElementById.bind(doc);
doc.getElementById = function (id) {
  const found = originalGet(id); if (found) return found;
  function walk(e) { if (e.id === id) return e; for (const c of e.children || []) { const r = walk(c); if (r) return r; } return null; }
  return walk(doc.body);
};
const html = fs.readFileSync(path.join(__dirname, "../src/index.html"), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
vm.runInContext(scripts[1], app.__ctx);
const cad = scripts[2], end = cad.lastIndexOf("})();");
vm.runInContext(cad.slice(0, end) + ";globalThis.__CAD_RUN=function(c){return eval(c)};\n" + cad.slice(end), app.__ctx);
const R = code => app.__ctx.__CAD_RUN(code);
const api = app.__window.CADLab;
api.open();
let passed = 0;
function test(name, fn) {
  try { fn(); }
  catch (e) { console.log("失败 " + name + " :: " + (e && e.message)); throw e; }
  passed++; console.log("通过 " + name);
}
function near(a, b, tol, msg) {
  assert(Math.abs(a - b) <= tol, (msg || "") + " " + a + " 与 " + b + " 差 " + Math.abs(a - b) + " > " + tol);
}
const AREA64 = r => 32 * r * r * Math.sin(2 * Math.PI / 64);
function vol() { return R("csgVolume(S.solid)"); }
function solidAt(p) { return R("csgContainsPoint(S.solid, new CL_T.Vector3(" + p[0] + "," + p[1] + "," + p[2] + "))"); }
function world(plId, x, y, z) {
  return R('(function(){var p=toWorldOn(planeById("' + plId + '"),' + x + "," + y + "," + z + ');return [+p.x.toFixed(4),+p.y.toFixed(4),+p.z.toFixed(4)];})()');
}
function reset() {
  R('cancelDraw(); S.pointers={}; S.entities=[]; S.features=[]; S.solid=null; S.regionSel=[];'
    + ' S.history=[]; S.future=[]; S.drill=null; S.dlg=null; S.tool="select";'
    + ' S.planes=basePlanes(); S.planeId="front"; S.infer=true; S.sequence=0;');
  R('if ($("clDlg")) { $("clDlg").hidden = true; }');
  R('drillPrevClear();');
}
function box(w, h, t, plane) {
  R('S.planeId="' + (plane || "front") + '"; addEntity("rect",{x0:' + (-w / 2) + ',y0:' + (-h / 2)
    + ',x1:' + (w / 2) + ',y1:' + (h / 2) + '},true);');
  api.extrude({ start: 0, end: t, dir: 1 });
  assert(api.state().solid, "拉伸失败");
}

/* ============================ A. 打孔几何 ============================ */
test("通孔：Φ6 深度超板厚 → 贯穿（旧版任何深度都只钻 2mm）", () => {
  reset(); box(40, 40, 10);
  const v0 = vol();
  near(v0, 16000, 1, "板体积");
  assert.strictEqual(api.hole({ x: 0, y: 0, d: 6, depth: 12 }), true);
  near(v0 - vol(), AREA64(3) * 10, 0.5, "贯穿孔去掉体积");
  /* 孔心整根轴都是空的；孔外 r=3.4 在 5mm 深处仍是料 */
  for (const z of [1.5, 5, 8.5]) assert(!solidAt(world("front", 0, 0, z)), "z=" + z + " 应已钻空");
  assert(solidAt(world("front", 3.4, 0, 5)), "孔壁外应仍是材料");
});

test("盲孔：深度 4 就是 4mm（旧版多钻 1mm / 或恒为 2mm）", () => {
  reset(); box(40, 40, 10);
  const v0 = vol();
  assert(api.hole({ x: 0, y: 0, d: 6, depth: 4 }));
  near(v0 - vol(), AREA64(3) * 4, 0.3, "4mm 盲孔去掉体积");
  assert(!solidAt(world("front", 0, 0, 3.6)), "3.6mm 深应为空");
  assert(solidAt(world("front", 0, 0, 4.6)), "4.6mm 深应仍是材料");
  /* 同一块料上换深度，结果必须不同（旧版恒等于 2mm） */
  reset(); box(40, 40, 10);
  const a = vol(); api.hole({ x: 0, y: 0, d: 6, depth: 2 });
  const cut2 = a - vol();
  reset(); box(40, 40, 10);
  const b = vol(); api.hole({ x: 0, y: 0, d: 6, depth: 8 });
  const cut8 = b - vol();
  near(cut2, AREA64(3) * 2, 0.3, "2mm");
  near(cut8, AREA64(3) * 8, 0.4, "8mm");
});

test("拾取面基准面（材料在 -n）：深度 4 = 4mm，不是 5mm", () => {
  reset(); box(40, 40, 10);
  R('S.planes.push({id:"fz",name:"面",tag:"面",type:"face",origin:[0,-10,0],u:[1,0,0],v:[0,0,1],n:[0,-1,0],color:"#d8667e"});'
    + ' S.planeId="fz";');
  const v0 = vol();
  assert(api.hole({ x: 0, y: 0, d: 6, depth: 4 }));
  near(v0 - vol(), AREA64(3) * 4, 0.3, "面基准面盲孔");
  /* 面在 y=-10、法向 -Y（材料在 y∈[-10,0]）→ 孔从 y=-10 往 +Y 钻 4mm，孔底 y=-6 */
  assert(!solidAt([0, -6.4, 0]), "y=-6.4（3.6mm 深）应为空");
  assert(solidAt([0, -5.4, 0]), "y=-5.4（4.6mm 深）应仍是材料");
});

test("通孔勾选：深度参数被忽略，直接钻穿", () => {
  reset(); box(40, 40, 10);
  const v0 = vol();
  assert(api.hole({ x: 0, y: 0, d: 6, depth: 3, through: true }));
  near(v0 - vol(), AREA64(3) * 10, 0.5, "通孔（深度 3 被忽略）");
  R('S.features.pop(); rebuildFeatures();');       // 撤掉这颗孔，下面用别的类型
});

test("沉孔：Φ6 通孔 + Φ10 沉孔深 3（旧版去掉 156 vs 期望 431）", () => {
  reset(); box(40, 40, 10);
  const v0 = vol();
  assert(api.hole({ x: 0, y: 0, d: 6, through: true, type: "counterbore", cbD: 10, cbDepth: 3 }));
  near(v0 - vol(), AREA64(3) * 10 + (AREA64(5) - AREA64(3)) * 3, 0.8, "沉孔总体积");
  assert(!solidAt(world("front", 4, 0, 2)), "沉孔内 r=4 @2mm 应为空");
  assert(solidAt(world("front", 4, 0, 5)), "沉孔底下面 r=4 @5mm 应仍是材料");
});

test("沉头孔：90° 沉头，锥深按角度解析，口部比孔径宽", () => {
  reset(); box(40, 40, 10);
  const v0 = vol();
  assert(api.hole({ x: 0, y: 0, d: 6, through: true, type: "countersink", cbD: 10, csAngle: 90 }));
  const cut = v0 - vol();
  assert(cut > AREA64(3) * 10 + 10, "沉头应比通孔多切一圈，实测 " + cut.toFixed(2));
  /* 锥面半径 R(z) = 3 + (2 - z)，z 是钻进深度：z=0.5 → 4.5；z=1.5 → 3.5 */
  assert(!solidAt(world("front", 4, 0, 0.5)), "0.5mm 深处 r=4 已在锥内（应为空）");
  assert(solidAt(world("front", 4, 0, 1.5)), "1.5mm 深处 r=4 已是材料（锥半径只剩 3.5）");
  assert(solidAt(world("front", 5.6, 0, 0.5)), "0.5mm 深处 r=5.6 应仍是材料（锥口半径 4.5）");
});

test("孔心偏移按基准面 U/V 生效", () => {
  reset(); box(40, 40, 10);
  assert(api.hole({ x: 8, y: 6, d: 6, depth: 5 }));
  const p = world("front", 8, 6, 2.5);
  assert(!solidAt(p), "偏移孔心处应为空");
  assert(solidAt(world("front", 0, 0, 2.5)), "原点处仍应是材料");
});

test("非法参数不落特征、不动模型", () => {
  reset(); box(40, 40, 10);
  const v0 = vol(), n0 = api.state().features;
  assert.strictEqual(api.hole({ x: 0, y: 0, d: 0, depth: 5 }), false);
  assert.strictEqual(api.hole({ x: 0, y: 0, d: 6, depth: 0 }), false);   // 既不是通孔也没深度
  assert.strictEqual(api.state().features, n0, "特征数不能变");
  near(vol(), v0, 1e-6, "体积不能变");
});

test("打孔进撤销/重做，参数原样恢复", () => {
  reset(); box(40, 40, 10);
  const v0 = vol();
  assert(api.hole({ x: 0, y: 0, d: 6, depth: 5, type: "counterbore", cbD: 10, cbDepth: 3 }));
  const v1 = vol();
  assert(v1 < v0 - 50);
  api.undo();
  near(vol(), v0, 1e-6, "撤销后应回到打孔前");
  assert.strictEqual(api.state().features, 1, "特征应撤掉");
  api.redo();
  near(vol(), v1, 1e-6, "重做后应回到打孔后");
  assert.strictEqual(api.state().features, 2);
});

test("孔特征进存盘记录（点选面基准面快照原样带回）", () => {
  reset(); box(40, 40, 10);
  assert(api.holeAt({ point: [0, 0, 0], normal: [0, -1, 0], d: 6, through: true }));
  const rec = JSON.parse(JSON.stringify(api.recordState()));
  const hole = rec.features.filter(f => f.t === "hole")[0];
  assert(hole, "记录里应有 hole 特征");
  near(hole.pl.n[1], 1, 1e-6, "孔轴应朝材料内(+Y)");
  const v = vol();
  reset(); box(40, 40, 10);
  assert(api.restoreRecord(rec), "恢复记录应成功");
  near(vol(), v, 1e-6, "恢复后孔应还在");
});

/* ============================ B. 点选打孔 ============================ */
test("点选打孔：屏幕点中表面 → 卡片打开 + 孔轴指向材料内", () => {
  reset(); box(40, 40, 10);
  const v0 = vol();
  assert(api.drillAtScreen(450, 300), "屏幕中心应能点中实体表面");
  const d = api.drill();
  assert(d.open && d.pending, "卡片应打开且有待打孔位");
  assert.strictEqual(api.state().drill, "drill");
  assert(d.span > 5, "通孔预览厚度应实测出来，实测 " + d.span);
  /* 卡片里改成 Φ8 通孔后确定 */
  R('$("hdThru").checked=true; $("hdD").value=8; readDrillCfg();');
  assert.strictEqual(R("drillCommit()"), true, "提交应成功");
  const ft = R('JSON.stringify(S.features.map(function(f){return f.t;}))');
  assert(ft.indexOf('"hole"') >= 0, "应生成 hole 特征：" + ft);
  near(v0 - vol(), AREA64(4) * 10, 0.6, "Φ8 贯穿孔体积");
  const n = R('JSON.stringify(S.features[S.features.length-1].pl.n)');
  assert(n === "[0,1,0]", "孔轴应指向材料内(+Y)，实测 " + n);
  assert.strictEqual(api.drill().pending, false, "提交后待打孔位清空");
});

test("点选打孔：曲面（圆柱侧面）按切平面法向钻，深度从表面起算", () => {
  reset();
  R('S.planeId="front"; addEntity("circle",{cx:0,cy:0,r:15},true);');
  api.extrude({ start: 0, end: 30, dir: 1 });
  assert(api.state().solid);
  const v0 = vol();
  assert(api.holeAt({ point: [15, -15, 0], normal: [1, 0, 0], d: 6, depth: 8 }));
  assert(vol() < v0 - 50, "曲面打孔应挖掉材料，实测 " + (v0 - vol()).toFixed(2));
  assert(!solidAt([11, -15, 0]), "4mm 深处（x=11）应为空");
  assert(solidAt([6, -15, 0]), "9mm 深处（x=6）应仍是材料");
});

/* ============================ C. 动作捕捉 ============================ */
function infer(x, y, x0, y0) {
  return R('(function(){var r=inferLinePoint(point(' + (x0 || 0) + "," + (y0 || 0) + '), point(' + x + "," + y
    + '));return r?{x:+r.x.toFixed(4),y:+r.y.toFixed(4),tag:r.tag,key:r.key}:null;})()');
}
function dp(x, y, kind, x0, y0) {
  return R('(function(){var r=drawPointAt(point(' + x + "," + y + '),{start:point(' + (x0 || 0) + "," + (y0 || 0)
    + '),kind:"' + kind + '"});return {x:+r.p.x.toFixed(4),y:+r.p.y.toFixed(4),tag:r.tag,infer:r.infer||null,hard:!!r.hard};})()');
}
test("动作捕捉：近水平/近垂直吸成精确水平/垂直", () => {
  reset();
  const wpp = R("worldPerPixel()");
  const h = infer(30, wpp * 3);                    // 偏 3px
  assert(h && h.key === "h", "应识别水平：" + JSON.stringify(h));
  assert.strictEqual(h.y, 0);
  const v = infer(wpp * 3, 30);
  assert(v && v.key === "v", "应识别垂直：" + JSON.stringify(v));
  assert.strictEqual(v.x, 0);
  assert.strictEqual(infer(30, wpp * 40), null, "偏太远不能硬吸");
});

test("动作捕捉：画圆的切线（切点在圆上且 ⊥ 半径）", () => {
  reset();
  R('addEntity("circle",{cx:60,cy:0,r:10},true);');
  /* 解析切点：圆心(60,0) R10，起点(0,0) → 切点 x=60-10*cos(80.4°)≈58.334, y≈±9.885 */
  const T0 = 60 - 10 * (10 / 60), half = Math.sqrt(1 - (10 / 60) * (10 / 60));
  const ty = 10 * half;
  const r = infer(T0 + 0.6, ty - 0.5);
  assert(r && r.key === "tan", "应识别相切：" + JSON.stringify(r));
  near(Math.hypot(r.x - 60, r.y - 0), 10, 1e-3, "切点必须落在圆上");
  const dot = (r.x - 0) * (r.x - 60) + (r.y - 0) * (r.y - 0);
  near(dot, 0, 1e-2, "切线方向必须 ⊥ 半径");
});

test("动作捕捉：平行 / 垂直(⊥) / 等长", () => {
  reset();
  /* 45° 参考线 (-20,-20)→(20,20)，长度 56.5685 —— 用斜线才能把"平行"与"水平"分开 */
  R('addEntity("line",{ax:-20,ay:-20,bx:20,by:20},true);');
  const para = infer(30, 30.6);
  assert(para && para.key === "para", "应识别平行：" + JSON.stringify(para));
  near(para.x, para.y, 1e-6, "平行线必须落在 y=x 上");
  const perp = infer(-30.6, 30);
  assert(perp && perp.key === "perp", "应识别垂直：" + JSON.stringify(perp));
  near(perp.x, -perp.y, 1e-6, "垂线必须落在 y=-x 上");
  const len = Math.hypot(40, 40);
  const ux = 0.990, uy = Math.sqrt(1 - 0.99 * 0.99);         // 避开平行方向
  const eq = infer(56 * ux, 56 * uy);
  assert(eq && eq.key === "eq", "应识别等长：" + JSON.stringify(eq));
  near(Math.hypot(eq.x, eq.y), len, 0.03, "等长长度应等于斜线长度");
});

test("动作捕捉：圆等半径（且不被象限/圆上吸附吃掉）", () => {
  reset();
  R('addEntity("circle",{cx:-60,cy:0,r:12},true);');
  /* 光标在以 (-60,0) 为心、半径 11.8 的 30° 方向 —— 差 0.2mm，且离象限点很远 */
  const cx = -60 + 11.8 * Math.cos(Math.PI / 6), cy = 11.8 * Math.sin(Math.PI / 6);
  const r = R('(function(){var r=drawPointAt(point(' + cx.toFixed(3) + ',' + cy.toFixed(3) + '),'
    + '{start:point(-60,0),kind:"circle"});'
    + 'return {tag:r.tag,infer:r.infer||null,rad:+Math.hypot(r.p.x+60,r.p.y).toFixed(3)};})()');
  assert(r.infer === "rad", "应命中等半径：" + JSON.stringify(r));
  near(r.rad, 12, 1e-3, "半径应吸成 12");
});

test("动作捕捉：硬吸附（端点）优先于方向捕捉", () => {
  reset();
  R('addEntity("line",{ax:20,ay:-0.4,bx:20,by:20},true);');   // 端点 (20,-0.4)
  R('addEntity("line",{ax:-20,ay:10,bx:20,by:10},true);');
  const r = dp(20.25, 0.3, "line");
  assert(r.hard, "端点应优先：" + JSON.stringify(r));
  near(r.x, 20, 1e-6); near(r.y, -0.4, 1e-6);
});

test("动作捕捉可关闭：S.infer=false 后只保留原有吸附", () => {
  reset();
  R("S.infer=false;");
  const r = dp(30, 0.3, "line");
  assert(!r.infer, "关闭后不该再有捕捉标记：" + JSON.stringify(r));
  R("S.infer=true;");
  const r2 = dp(30, 0.3, "line");
  assert(r2.infer === "h", "打开后应恢复：" + JSON.stringify(r2));
});

test("引导线：与捕捉结果同向、够长（画布上能看到）", () => {
  reset();
  const g = R('(function(){var r=inferLinePoint(point(0,0),point(30,0.4));return r.guide;})()');
  assert(g && g.a && g.b, "应给出引导线");
  near(g.a.y, g.b.y, 1e-6, "水平引导线必须水平");
  assert(Math.abs(g.b.x - g.a.x) > 20, "引导线要够长：" + (g.b.x - g.a.x));
});

test("真实指针流程：拖画一条近水平线，落笔是精确水平并带特征", () => {
  reset();
  R('setTool("line");');
  const r = R('(function(){'
    + 'var p0=point(0,0), p1=point(30, 0.4);'
    + 'var d=drawPointAt(p1,{start:p0,kind:"line"});'
    + 'var pr=previewFrom("line", p0, d.p);'
    + 'return {kind:pr.kind, ax:pr.def.ax, ay:+pr.def.ay.toFixed(6), by:+pr.def.by.toFixed(6)};})()');
  assert.strictEqual(r.kind, "line");
  near(r.by, 0, 1e-6, "终点 V 应为 0（水平）");
  assert.strictEqual(r.ay, 0);
});

console.log("结果：" + passed + " 组通过");
