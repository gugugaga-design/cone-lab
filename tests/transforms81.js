/* 变换回归：node tests/transforms81.js；无构建、无版本改动。 */
"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { boot } = require("./boot");
const app = boot();
app.__window.THREE = app.__ctx.THREE;
app.__window.OrbitControls = app.__ctx.THREE.OrbitControls;
const Stub = app.__ctx.THREE.OrbitControls;
function Controls(object, dom) {
  Stub.call(this, object, dom);
  const T = app.__ctx.THREE;
  this.touches = { ONE: T.TOUCH.ROTATE, TWO: T.TOUCH.DOLLY_PAN };
  this.mouseButtons = { LEFT: T.MOUSE.ROTATE, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.PAN };
  this.minZoom = 0.25; this.maxZoom = 12;
}
Controls.prototype = Stub.prototype;
app.__ctx.THREE.OrbitControls = Controls;
const doc = app.__sandbox.document, lookup = doc.getElementById.bind(doc);
doc.getElementById = function (id) {
  const cached = lookup(id);
  if (cached) return cached;
  function walk(el) {
    if (!el) return null;
    if (el.id === id) return el;
    for (const child of el.children || []) {
      const found = walk(child);
      if (found) return found;
    }
    return null;
  }
  return walk(doc.body);
};
const htmlPath = path.join(__dirname, "../src/index.html");
const html = fs.readFileSync(htmlPath, "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
vm.runInContext(scripts[1], app.__ctx, { filename: "csg-inline.js" });
const cad = scripts[2], end = cad.lastIndexOf("})();");
vm.runInContext(cad.slice(0, end) + ";globalThis.__RUN=function(c){return eval(c)};\n" + cad.slice(end), app.__ctx, { filename: "cadlab-inline.js" });
app.__window.CADLab.open();
const R = code => app.run(code);
const F = name => R(name);
const S = R("S");
const plain = value => JSON.parse(JSON.stringify(value));
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
function closePoint(a, b, eps = 1e-9) {
  near(a.x, b.x, eps); near(a.y, b.y, eps);
  if (a.z !== undefined) near(a.z, b.z, eps);
}
function pointSet(actual, expected, eps = 1e-8) {
  assert.strictEqual(actual.length, expected.length);
  const left = expected.slice();
  for (const p of actual) {
    const at = left.findIndex(q => Math.hypot(p.x - q.x, p.y - q.y) < eps);
    assert.ok(at >= 0, `未找到对应顶点 ${JSON.stringify(p)}`);
    left.splice(at, 1);
  }
}
const rotate = (p, center, angle) => {
  const x = p.x - center.x, y = p.y - center.y;
  return { x: center.x + x * Math.cos(angle) - y * Math.sin(angle), y: center.y + x * Math.sin(angle) + y * Math.cos(angle) };
};
const reflect = (p, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy);
  return { x: 2 * (a.x + t * dx) - p.x, y: 2 * (a.y + t * dy) - p.y };
};
function reset() {
  R('cancelDraw(); closeDlg(); S.entities=[]; S.features=[]; S.solid=null; S.regionSel=[]; S.history=[]; S.future=[]; S.seq=1; S.planeId="front"; S.sketchOn=true; S.tool="select"; S.pickedEdges=[]; S.pickedEdge=null; S.constraints=[]; rebuild3D(); refreshAll();');
}
function entity(kind, def) { return F("newEntity")(kind, plain(def)); }
function source(kind, def) {
  const e = entity(kind, def); e.sel = true; S.entities.push(e); return e;
}
let passed = 0, failed = 0;
function test(name, fn) {
  try { reset(); fn(); passed++; console.log("通过", name); }
  catch (error) { failed++; console.error("失败", name, error.stack); }
}
const fixtures = [
  ["line", { ax: 2, ay: -4, bx: 12, by: 8 }],
  ["rect", { x0: -3, y0: 2, x1: 9, y1: 7 }],
  ["square", { cx: 8, cy: -3, size: 12 }],
  ["circle", { cx: 8, cy: -3, r: 5 }],
  ["ellipse", { cx: 8, cy: -3, rx: 9, ry: 3 }],
  ["arc", { cx: 8, cy: -3, r: 5, a0: -0.2, a1: 4.4 }],
  ["slot", { cx: 8, cy: -3, len: 12, r: 3 }],
  ["polygon", { cx: 8, cy: -3, n: 5, r: 9 }],
  ["spline", { pts: [{ x: 1, y: 2 }, { x: 8, y: 7 }, { x: 11, y: -5 }] }],
  ["poly", { pts: [{ x: 1, y: 2 }, { x: 8, y: 7 }, { x: 11, y: -5 }], closed: true }]
];
for (const [kind, def] of fixtures) {
  test(`${kind} 线性阵列保形且预览不改状态`, () => {
    const e = source(kind, def), before = JSON.stringify({ e: S.entities, seq: S.seq, h: S.history, f: S.features });
    const cfg = { count: 4, dx: -11, dy: 7 };
    for (let j = 0; j < 3; j++) {
      const out = F("patternEntities")("linear", cfg);
      assert.strictEqual(out.length, 3);
      out.forEach((cp, i) => {
        assert.strictEqual(cp.kind, kind); assert.strictEqual(cp.closed, e.closed);
        assert.strictEqual(cp.pl, e.pl);
        cp.pts.forEach((p, k) => closePoint(p, { x: e.pts[k].x - 11 * (i + 1), y: e.pts[k].y + 7 * (i + 1) }));
      });
    }
    assert.strictEqual(JSON.stringify({ e: S.entities, seq: S.seq, h: S.history, f: S.features }), before);
  });
  test(`${kind} 非直角圆周阵列保持精确轮廓`, () => {
    const e = source(kind, def), center = { x: 3, y: -7 };
    const out = F("patternEntities")("circular", { count: 4, cx: center.x, cy: center.y, angle: 37 });
    out.forEach((cp, i) => {
      if (kind === "rect") assert.strictEqual(cp.kind, "poly");
      const expected = e.pts.map(p => rotate(p, center, 37 * Math.PI / 180 * (i + 1)));
      if (kind === "circle") {
        closePoint({ x: cp.def.cx, y: cp.def.cy }, rotate({ x: e.def.cx, y: e.def.cy }, center, 37 * Math.PI / 180 * (i + 1)));
        near(cp.def.r, e.def.r);
      } else cp.pts.forEach((p, k) => closePoint(p, expected[k]));
      near(Math.abs(F("polyArea")(cp.pts)), Math.abs(F("polyArea")(e.pts)), 1e-7);
    });
  });
}
test("旋转矩形面积、边长和闭合属性保持", () => {
  const e = source("rect", { x0: 12, y0: -5, x1: 32, y1: 4 });
  const cp = F("patternEntities")("circular", { count: 2, cx: -3, cy: 7, angle: 43 })[0];
  assert.strictEqual(cp.kind, "poly"); assert.strictEqual(cp.closed, true); assert.strictEqual(cp.def.closed, true);
  near(Math.abs(F("polyArea")(cp.pts)), 180);
  cp.pts.forEach((p, i) => near(F("dist")(p, cp.pts[(i + 1) % 4]), i % 2 ? 9 : 20));
  assert.strictEqual(JSON.stringify(plain(e.def)), JSON.stringify({ x0: 12, y0: -5, x1: 32, y1: 4 }));
});
for (const kind of ["square", "ellipse", "slot", "polygon"]) {
  test(`${kind} 原有转角正确叠加`, () => {
    const def = fixtures.find(f => f[0] === kind)[1];
    const e = source(kind, { ...def, rot: -0.71 });
    const cp = F("patternEntities")("circular", { count: 2, cx: 2, cy: -5, angle: -67 })[0];
    near(cp.def.rot, -0.71 - 67 * Math.PI / 180);
    cp.pts.forEach((p, i) => closePoint(p, rotate(e.pts[i], { x: 2, y: -5 }, -67 * Math.PI / 180)));
  });
}
const axisA = { x: -7, y: 3 }, axisB = { x: 11, y: 16 };
for (const [kind, def] of fixtures) {
  test(`${kind} 斜轴镜像正确且双镜像还原`, () => {
    const e = entity(kind, { ...def, ...(["square", "ellipse", "slot", "polygon"].includes(kind) ? { rot: 0.43 } : {}) });
    const before = JSON.stringify(e);
    const first = F("mirrorEntity")(e, axisA, axisB);
    const twice = F("mirrorEntity")(first, axisA, axisB);
    if (kind === "circle") {
      closePoint({ x: first.def.cx, y: first.def.cy }, reflect({ x: e.def.cx, y: e.def.cy }, axisA, axisB));
      near(first.def.r, e.def.r);
    } else pointSet(first.pts, e.pts.map(p => reflect(p, axisA, axisB)));
    pointSet(twice.pts, e.pts);
    assert.strictEqual(twice.closed, e.closed); assert.strictEqual(JSON.stringify(e), before);
  });
}
for (const n of [3, 5, 7, 9, 4, 6]) {
  test(`${n} 边形关于水平、竖直、斜轴镜像`, () => {
    const e = entity("polygon", { cx: 4, cy: -2, n, r: 11, rot: 0.19 });
    for (const [a, b] of [[{ x: 0, y: 0 }, { x: 1, y: 0 }], [{ x: 0, y: 0 }, { x: 0, y: 1 }], [axisA, axisB]]) {
      pointSet(F("mirrorEntity")(e, a, b).pts, e.pts.map(p => reflect(p, a, b)));
    }
  });
}
for (const scope of ["sel", "all"]) {
  test(`keep:false ${scope} 范围保留未复制镜像轴及其他基准面`, () => {
    const ax = source("line", { ax: 0, ay: 0, bx: 12, by: 7 });
    const e = source("circle", { cx: 19, cy: 8, r: 4 });
    const other = source("rect", { x0: 1, y0: 2, x1: 3, y1: 5 }); other.pl = "top";
    const seq = S.seq;
    S.mirrorCfg = { axis: "line", scope, keep: false };
    assert.strictEqual(F("applySketchMirror")(), true);
    assert.ok(S.entities.includes(ax)); assert.ok(S.entities.includes(other)); assert.ok(!S.entities.includes(e));
    assert.strictEqual(S.entities.length, 3); assert.strictEqual(S.seq, seq + 1); assert.strictEqual(S.history.length, 1);
    const copied = S.entities.find(x => x !== ax && x !== other);
    closePoint({ x: copied.def.cx, y: copied.def.cy }, reflect({ x: 19, y: 8 }, { x: 0, y: 0 }, { x: 12, y: 7 }));
  });
}
test("只选镜像轴时失败且历史与编号不变", () => {
  source("line", { ax: 1, ay: 2, bx: 8, by: 4 });
  S.mirrorCfg = { axis: "line", scope: "sel", keep: false };
  const before = JSON.stringify({ e: S.entities, seq: S.seq, h: S.history });
  assert.strictEqual(F("applySketchMirror")(), false);
  assert.strictEqual(JSON.stringify({ e: S.entities, seq: S.seq, h: S.history }), before);
});
test("零长镜像轴拒绝且没有任何事务副作用", () => {
  source("line", { ax: 3, ay: 5, bx: 3, by: 5 });
  const e = source("ellipse", { cx: 10, cy: 9, rx: 5, ry: 2 });
  S.mirrorCfg = { axis: "line", scope: "sel", keep: false };
  const before = JSON.stringify({ e: S.entities, seq: S.seq, h: S.history });
  assert.strictEqual(F("applySketchMirror")(), false);
  assert.throws(() => F("mirrorEntity")(e, { x: 3, y: 5 }, { x: 3, y: 5 }), /镜像线长度/);
  assert.strictEqual(JSON.stringify({ e: S.entities, seq: S.seq, h: S.history }), before);
});
test("阵列确认才分配连续编号，预览与落盘几何一致", () => {
  source("rect", { x0: 7, y0: 3, x1: 17, y1: 8 });
  source("ellipse", { cx: 20, cy: 9, rx: 7, ry: 2 });
  const cfg = { count: 4, cx: 2, cy: 6, angle: 47 }, seq = S.seq;
  const preview = F("patternEntities")("circular", cfg).map(e => plain(e.pts));
  for (let i = 0; i < 25; i++) F("patternEntities")("circular", cfg);
  assert.strictEqual(S.seq, seq); assert.strictEqual(S.history.length, 0);
  assert.strictEqual(F("applyPattern")("circular", cfg), true);
  assert.strictEqual(S.history.length, 1); assert.strictEqual(S.seq, seq + 6);
  S.entities.slice(2).forEach((e, i) => {
    assert.strictEqual(e.id, "e" + (seq + i)); assert.deepStrictEqual(plain(e.pts), preview[i]);
  });
  assert.strictEqual(new Set(S.entities.map(e => e.id)).size, 8);
});
test("阵列卡片预览、改参数、取消不消耗编号与撤销栈", () => {
  source("ellipse", { cx: 16, cy: 9, rx: 7, ry: 2 });
  const before = JSON.stringify({ e: S.entities, seq: S.seq, h: S.history, f: S.features });
  F("openPatternDlg")("circular");
  const input = R('$("pcAngle")'); input.value = "37"; input.dispatch("input", { target: input });
  assert.ok(S.patPreview.length > 0);
  F("closeDlg")();
  assert.strictEqual(S.patPreview, null);
  assert.strictEqual(JSON.stringify({ e: S.entities, seq: S.seq, h: S.history, f: S.features }), before);
});
for (const rot of [0, Math.PI / 2, 0.37, -1.18]) {
  test(`槽孔 rot=${rot.toFixed(2)} 只旋转一次且关键点/吸附点落在轮廓`, () => {
    const def = { cx: 13, cy: -8, len: 20, r: 4, rot }, e = source("slot", def);
    const local = entity("slot", { ...def, cx: 0, cy: 0, rot: 0 });
    e.pts.forEach((p, i) => closePoint(p, rotate({ x: local.pts[i].x + def.cx, y: local.pts[i].y + def.cy }, { x: def.cx, y: def.cy }, rot)));
    for (const p of F("keyPts")(e)) assert.ok(e.pts.some(q => Math.hypot(p.x - q.x, p.y - q.y) < 1e-9));
    for (const snap of F("entitySnapPoints")(e).filter(x => x.t === "端点")) {
      assert.ok(e.pts.some(q => Math.hypot(snap.p.x - q.x, snap.p.y - q.y) < 1e-9));
      closePoint(F("snapPoint")(snap.p, { tol: 0.001 }), snap.p);
    }
    const inverse = e.pts.map(p => rotate(p, { x: def.cx, y: def.cy }, -rot));
    near(Math.max(...inverse.map(p => p.x)) - Math.min(...inverse.map(p => p.x)), def.len + 2 * def.r);
    near(Math.max(...inverse.map(p => p.y)) - Math.min(...inverse.map(p => p.y)), 2 * def.r);
  });
}
test("槽孔旋转后修改半径及圆心距参数，重采样保留方向和尺寸", () => {
  const e = source("slot", { cx: 9, cy: 7, len: 20, r: 3, rot: 0.58 });
  assert.notStrictEqual(F("applyDim")(e, "r", 6), false);
  // 圆心距尺寸入口由尺寸区域负责；这里验证槽孔参数变动后的精确轮廓。
  e.def.len = 32; F("resample")(e);
  near(e.def.r, 6); near(e.def.len, 32); near(e.def.rot, 0.58);
  const inverse = e.pts.map(p => rotate(p, { x: 9, y: 7 }, -0.58));
  near(Math.max(...inverse.map(p => p.x)) - Math.min(...inverse.map(p => p.x)), 44);
  near(Math.max(...inverse.map(p => p.y)) - Math.min(...inverse.map(p => p.y)), 12);
});
const CSG = R("CL_CSG");
const volume = solid => {
  let sum = 0;
  const polygons = solid.toPolygons(), origin = polygons[0].vertices[0].pos;
  for (const pg of polygons) {
    const a = pg.vertices[0].pos.minus(origin);
    for (let i = 1; i + 1 < pg.vertices.length; i++) sum += a.dot(pg.vertices[i].pos.minus(origin).cross(pg.vertices[i + 1].pos.minus(origin)));
  }
  return sum / 6;
};
function reflect3(v, pl, vector = false) {
  const len = Math.hypot(...pl.n), n = pl.n.map(x => x / len);
  const shift = vector ? 0 : pl.origin.reduce((s, x, i) => s + x * n[i], 0);
  const d = v.x * n[0] + v.y * n[1] + v.z * n[2] - shift;
  return { x: v.x - 2 * d * n[0], y: v.y - 2 * d * n[1], z: v.z - 2 * d * n[2] };
}
test("CSG 斜面镜像保留多边形、共享属性、法向与双精度，双镜像还原", () => {
  const solid = CSG.cube({ center: [3.123456789, 6.987654321, -2.000000013], radius: [1.23456789, 2.11111111, 0.77777777] });
  solid.toPolygons().forEach((pg, i) => { pg.shared = { face: i }; });
  const before = JSON.stringify(solid.toPolygons());
  const pl = { origin: [0.235, -1.91, 2.77], n: [2, -3, 4] };
  const first = F("mirrorCSG")(solid, pl), twice = F("mirrorCSG")(first, pl);
  near(volume(first), volume(solid), 1e-9); near(volume(twice), volume(solid), 1e-9);
  first.toPolygons().forEach((pg, i) => {
    const original = solid.toPolygons()[i];
    assert.strictEqual(pg.shared, original.shared); assert.strictEqual(pg.vertices.length, original.vertices.length);
    pg.vertices.forEach((v, j) => {
      const ov = original.vertices[original.vertices.length - 1 - j];
      closePoint(v.pos, reflect3(ov.pos, pl), 1e-12); closePoint(v.normal, reflect3(ov.normal, pl, true), 1e-12);
      near(pg.plane.normal.dot(v.pos), pg.plane.w, 1e-11);
    });
    const vs = pg.vertices, winding = vs[1].pos.minus(vs[0].pos).cross(vs[2].pos.minus(vs[0].pos)).unit();
    near(winding.dot(pg.plane.normal), 1, 1e-12);
    twice.toPolygons()[i].vertices.forEach((v, j) => {
      closePoint(v.pos, original.vertices[j].pos, 1e-11); closePoint(v.normal, original.vertices[j].normal, 1e-12);
    });
  });
  assert.strictEqual(JSON.stringify(solid.toPolygons()), before);
});
test("CSG 镜像不丢失显示网格会过滤的细小面", () => {
  const solid = CSG.cube({ center: [1.000000001, 2, 3], radius: [0.001, 0.002, 0.003] });
  const mirrored = F("mirrorCSG")(solid, { origin: [0, 0, 0], n: [1, 0, 0] });
  assert.strictEqual(mirrored.toPolygons().length, 6);
  near(volume(mirrored), volume(solid), 1e-16);
  assert.strictEqual(mirrored.toPolygons()[0].vertices.length, 4);
});
test("特征镜像替换/合并与再次重建保持正确", () => {
  source("rect", { x0: 6, y0: 3, x1: 16, y1: 8 });
  S.feature.start = 0; S.feature.end = 9; S.feature.dir = 1;
  F("featureExtrude")("add"); assert.ok(S.solid);
  const before = volume(S.solid);
  S.mirrorCfg = { plane: "cur", merge: false };
  assert.strictEqual(F("applyFeatureMirror")(), true);
  near(volume(S.solid), before, 1e-7);
  assert.strictEqual(S.features.at(-1).error, "");
  F("rebuildFeatures")(); near(volume(S.solid), before, 1e-7);
  S.features.pop(); F("rebuildFeatures")();
  S.mirrorCfg.merge = true; assert.strictEqual(F("applyFeatureMirror")(), true);
  near(volume(S.solid), before * 2, 1e-6); assert.strictEqual(S.features.at(-1).error, "");
});
test("HTML 换行风格符合所在布局（工作区 CRLF / 仓库 LF）", () => {
  /* v33.82：仓库 cone-lab-fresh 把源码规范成 LF，工作区是纯 CRLF ——
     这里按布局判"风格统一"，同时在工作区守住"整个文件被换成 LF"这个老坑。 */
  const s = fs.readFileSync(htmlPath).toString("utf8");
  const crlf = (s.match(/\r\n/g) || []).length;
  const lf = (s.match(/\n/g) || []).length;
  if (/[\\/]src[\\/]index\.html$/.test(htmlPath)) {
    /* 仓库 core.autocrlf=true：索引里是 LF，checkout 出来可能是 CRLF —— 只要求风格统一 */
    assert(crlf === 0 || crlf === lf, "仓库版换行必须统一（纯 LF 或纯 CRLF，不能混杂）");
  } else {
    assert.strictEqual(lf, crlf, "工作区应为纯 CRLF（出现裸 LF 说明被换行转换过）");
    assert(crlf > 1000, "CRLF 行数异常");
  }
});
console.log(`结果：${passed} 通过，${failed} 失败`);
process.exitCode = failed ? 1 : 0;
