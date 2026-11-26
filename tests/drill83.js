/* v33.83 孔的面引用（端面/侧壁 + UV）回归： node tests/drill83.js
   用户需求：孔特征原来锚在世界坐标 —— 改草图让实体变形后孔的位置不跟着面走。
   现在孔除了世界快照，还存 att（面引用 + 参数），重建时按当前几何换算回世界坐标。 */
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
const AREA32 = r => 16 * r * r * Math.sin(2 * Math.PI / 32);
const vol = () => R("csgVolume(S.solid)");
const at = p => R("csgContainsPoint(S.solid, new CL_T.Vector3(" + p.join(",") + "))");
const att = i => R("JSON.stringify(S.features[" + i + "].att || null)");
function reset() {
  R('cancelDraw(); S.pointers={}; S.entities=[]; S.features=[]; S.solid=null; S.regionSel=[];'
    + ' S.history=[]; S.future=[]; S.drill=null; S.dlg=null; S.tool="select";'
    + ' S.planes=basePlanes(); S.planeId="front"; S.infer=true;');
  R('if ($("clDlg")) { $("clDlg").hidden = true; } drillPrevClear();');
}
/* 正视基准面（u=x, v=z, n=-y）上画矩形再往 -y 拉 t 厚：实体 y∈[-t,0] */
function box(w, h, t) {
  reset();
  R('S.planeId="front"; addEntity("rect",{x0:' + (-w / 2) + ',y0:' + (-h / 2) + ',x1:' + (w / 2) + ',y1:' + (h / 2) + '},true);');
  api.extrude({ start: 0, end: (t === undefined ? 10 : t), dir: 1 });
  assert(api.state().solid, "拉伸失败");
}
function thick(t) { R("S.features[0].p.end=" + t + "; rebuildFeatures();"); }
function rect(w, h, cx, cy) {
  cx = cx || 0; cy = cy || 0;
  /* 真机上改草图是"改动前捕获快照"（v33.54 bug4），这里照做，撤销/重做才有东西可比 */
  R("snapshot();");
  R("S.entities[0].def={x0:" + (cx - w / 2) + ",y0:" + (cy - h / 2) + ",x1:" + (cx + w / 2) + ",y1:" + (cy + h / 2) + "}; resample(S.entities[0]); rebuildFeatures();");
}

/* ======================= A. 端面（cap）：厚度 / 草图平移 ======================= */
test("端面打孔：存的是面引用（不是裸世界坐标），打孔瞬间几何与旧口径逐位一致", () => {
  box(40, 40, 10);
  const v0 = vol();
  /* 远端面 y=-10，外法向 -y；深度 5 朝材料内（+y） */
  assert.strictEqual(api.holeAt({ point: [0, -10, 0], normal: [0, -1, 0], d: 6, depth: 5 }), true);
  const a = JSON.parse(att(1));
  assert(a && a.k === "cap", "应挂到端面：" + att(1));
  assert.strictEqual(a.side, 1, "应是拉伸终点那侧（局部 z1）");
  near(v0 - vol(), AREA32(3) * 5, 0.3, "5mm 盲孔去掉体积");
  assert(!at([0, -8, 0]), "孔内应为空");
  assert(at([0, -4.5, 0]), "孔底外应仍是材料");
});

test("端面打孔：改厚度 10→20，孔跟着端面搬到 y=-20（旧位置不留残料）", () => {
  box(40, 40, 10);
  api.holeAt({ point: [0, -10, 0], normal: [0, -1, 0], d: 6, depth: 5 });
  thick(20);
  assert(!at([0, -19.6, 0]), "新端面附近应已空（孔跟过来了）");
  assert(at([0, -15, 0]), "旧孔位（y=-15）不能留孔洞：应为材料");
  assert(at([0, -20.4, 0]) === false, "新端面外仍是空气");
  near(vol(), 16000 * 2 - AREA32(3) * 5, 2, "总体积");
});

test("端面打孔：厚度改到比孔还浅（3 < 5）→ 自然贯穿", () => {
  box(40, 40, 10);
  api.holeAt({ point: [2, -10, 0], normal: [0, -1, 0], d: 6, depth: 5 });
  thick(3);
  assert(!at([2, -1.5, 0]), "厚度只剩 3 时应贯穿");
  assert(at([2, -3.4, 0]) === false, "板外还是空气");
  near(vol(), 16000 * 3 / 10 - AREA32(3) * 3, 1.5, "贯穿后体积");
});

test("端面打孔：草图整体平移 +10mm，孔跟着剖面中心一起走", () => {
  box(40, 40, 10);
  api.holeAt({ point: [0, 0, 0], normal: [0, 1, 0], d: 6, depth: 5 });
  assert(!at([0, -2.5, 0]), "孔应打在原点");
  rect(40, 40, 10, 0);
  assert(!at([10, -2.5, 0]), "草图右移 10 后孔应在 x=10");
  assert(at([0, -2.5, 0]), "原位置应回归材料（孔跟着面走了）");
});

/* ======================= B. 侧壁（wall）：随草图变形 ======================= */
test("侧壁打孔：存的是「草图实体 + 段号 + 段内比例」，而不是世界坐标", () => {
  box(40, 40, 10);
  const v0 = vol();
  assert.strictEqual(api.holeAt({ point: [20, -5, 0], normal: [1, 0, 0], d: 6, depth: 8 }), true);
  const a = JSON.parse(att(1));
  assert(a && a.k === "wall", "应挂到侧壁：" + att(1));
  assert.strictEqual(a.eid, R("S.entities[0].id"), "应记住草图实体 id");
  near(a.s, 0.5, 1e-6, "段内比例（-20..20 中点）");
  near(a.tz, 0.5, 1e-6, "厚度中点");
  near(v0 - vol(), AREA32(3) * 8, 0.4, "8mm 盲孔去掉体积");
  assert(!at([16, -5, 0]), "壁内 4mm 应为空");
  assert(!at([12.1, -5, 0]), "8mm 深（x=12.1）刚到孔底，仍是空");
  assert(at([11.5, -5, 0]), "孔底外应是材料");
});

test("侧壁打孔：矩形加宽 40→60（右壁 20→30），孔跟着右壁走", () => {
  box(40, 40, 10);
  api.holeAt({ point: [20, -5, 0], normal: [1, 0, 0], d: 6, depth: 8 });
  assert(!at([16, -5, 0]), "原先 x=16 是空");
  rect(60, 40);
  assert(at([16, -5, 0]), "加宽后 x=16 应是材料（孔已跟到新壁）");
  assert(!at([26, -5, 0]), "新壁内侧 4mm（x=26）应为空");
  assert(at([21.5, -5, 0]), "新壁孔底外应是材料");
});

test("侧壁打孔：矩形缩窄 40→20（右壁 20→10），孔跟着缩到 x=10", () => {
  box(40, 40, 10);
  api.holeAt({ point: [20, -5, 0], normal: [1, 0, 0], d: 6, depth: 4 });
  rect(20, 40);
  assert(!at([6.5, -5, 0]), "新壁（x=10）内 3.5mm 应为空");
  assert(at([2, -5, 0]), "旧孔位 x=2 已是材料");
});

test("侧壁打孔：圆柱面 R15→R25，孔跟着曲面走（法向按顶点法向取径向）", () => {
  reset();
  R('S.planeId="front"; addEntity("circle",{cx:0,cy:0,r:15},true);');
  api.extrude({ start: 0, end: 30, dir: 1 });
  api.holeAt({ point: [15, -15, 0], normal: [1, 0, 0], d: 6, depth: 8 });
  assert(!at([11, -15, 0]), "R15 时 4mm 深处应为空");
  assert(at([6, -15, 0]), "R15 时 9mm 深处应是材料");
  R("S.entities[0].def.r=25; resample(S.entities[0]); rebuildFeatures();");
  assert(!at([21, -15, 0]), "R25 时新壁内 4mm 应为空");
  assert(at([16, -15, 0]), "旧孔位 x=16 已是材料");
});

/* ======================= C. 兼容 / 兜底 / 存盘 ======================= */
test("老记录（无 att）走世界坐标快照：行为与 v33.82 完全一致", () => {
  box(40, 40, 10);
  api.hole({ x: 8, y: 6, d: 6, depth: 5 });
  assert(att(1) !== "null", "面板打孔也会自动挂面");
  const v1 = vol();
  R("delete S.features[1].att; rebuildFeatures();");
  assert.strictEqual(att(1), "null", "删掉 att 应变成纯世界快照");
  near(vol(), v1, 1e-6, "几何必须一模一样（不许因为挂不挂面而变位置）");
  assert(!at([8, -2.5, 6]), "孔仍在原位");
});

test("挂点解析不出来时退回世界快照：旋转体上打孔不炸、照样切", () => {
  reset();
  R('S.planeId="front"; addEntity("rect",{x0:6,y0:0,x1:14,y1:20},true);');
  api.revolve({ axis: "u", angle: 360 });
  assert(api.state().solid, "旋转体应生成");
  const v0 = vol();
  assert(api.holeAt({ point: [14, -10, 0], normal: [1, 0, 0], d: 6, depth: 6 }) === true, "应能打孔");
  assert.strictEqual(att("S.features.length-1"), "null", "旋转体不是 ext → 不挂面");
  assert(vol() < v0 - 20, "仍应挖掉材料，实测 " + (v0 - vol()).toFixed(2));
});

test("撤销/重做：att 一起回退，孔位置跟着回到当时的面", () => {
  box(40, 40, 10);
  api.holeAt({ point: [20, -5, 0], normal: [1, 0, 0], d: 6, depth: 8 });
  const v1 = vol();
  rect(60, 40);
  const v2 = vol();
  api.undo();                                  /* 退回加宽前 */
  near(vol(), v1, 1e-6, "撤销应回到 40 宽（孔贴在旧壁）");
  assert(!at([16, -5, 0]), "撤销后孔仍应在旧壁内侧");
  api.redo();
  near(vol(), v2, 1e-6, "重做回到 60 宽且孔跟到新壁");
  assert(at([16, -5, 0]), "重做后孔跟到新壁，旧位是材料");
});


test("存盘记录：features 里的 att 原样带回，恢复后仍跟着面走", () => {
  box(40, 40, 10);
  api.holeAt({ point: [20, -5, 0], normal: [1, 0, 0], d: 6, depth: 8 });
  const rec = JSON.parse(JSON.stringify(api.recordState()));
  const hole = rec.features.filter(f => f.t === "hole")[0];
  assert(hole && hole.att && hole.att.k === "wall", "记录里要带面引用");
  assert.strictEqual(hole.att.eid, R("S.entities[0].id"), "面引用指向同一个草图实体");
  const v1 = vol();
  box(40, 40, 10);
  assert(api.restoreRecord(rec), "恢复记录应成功");
  near(vol(), v1, 1e-6, "恢复后几何一致");
  rect(60, 40);                                /* 恢复出来的孔必须仍然是"活的" */
  assert(!at([26, -5, 0]), "恢复后改草图，孔仍跟着新壁走");
});

test("通孔 + 改厚度：通孔长度每次按当前实体重算（不会被固定长度掐断）", () => {
  box(40, 40, 10);
  api.holeAt({ point: [0, 0, 0], normal: [0, 1, 0], d: 6, through: true });
  thick(30);
  assert(!at([0, -25, 0]), "30 厚时应贯穿到 y=-25");
  assert(!at([0, -29.5, 0]), "一直到新底面都应空");
  near(vol(), 16000 * 3 - AREA32(3) * 30, 2, "通孔去掉体积");
});

test("多个孔各挂各的面：一个在端面、一个在侧壁，改草图后互不串位", () => {
  box(40, 40, 10);
  api.holeAt({ point: [0, 0, 0], normal: [0, 1, 0], d: 6, depth: 4 });       /* 端面 */
  api.holeAt({ point: [20, -5, 0], normal: [1, 0, 0], d: 6, depth: 6 });      /* 侧壁 */
  assert(JSON.parse(att(1)).k === "cap" && JSON.parse(att(2)).k === "wall", "两类挂点各就各位");
  rect(60, 40);
  assert(!at([26, -5, 0]), "侧壁孔跟到新壁");
  assert(!at([0, -2, 0]), "端面孔还在原点");
  assert(at([0, -14, 0]) === false, "板外");
});

console.log("结果：" + passed + " 组通过");
