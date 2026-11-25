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
const get = id => api.recordState().entities.find(e => e.id === id).def;
const equal = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
const near = (a, b) => assert(Math.abs(a - b) < 1e-6, `${a} != ${b}`);
let passed = 0;
function test(name, fn) { fn(); passed++; console.log("通过 " + name); }
function reset() { api.clear(); api.sketch(true); }
function volume() { return run('S.solid ? csgVolume(S.solid) : 0'); }
function changeDim(key, value) {
  const input = new FakeEl("input"); input.setAttribute("data-dim", key); input.value = String(value);
  doc.getElementById("clInspector").dispatch("change", { target: input });
}
function clickAttr(key, value, parent) {
  const el = new FakeEl("s"); el.setAttribute(key, value); if (parent) el.parentNode = parent;
  doc.getElementById("clInspector").dispatch("click", { target: el });
}

test("水平与固定长度持久化，冲突不增加历史且完整回滚", () => {
  reset();
  const line = api.add("line", { ax: 1, ay: 2, bx: 4, by: 6 });
  api.select([line]);
  assert(api.constrain("horizontal")); assert(api.constrain("length", { value: 12 }));
  near(get(line).by, 2); near(get(line).bx, 13);
  const before = api.recordState(), history = run("S.history.length");
  assert.strictEqual(api.constrain("vertical"), false);
  equal(api.recordState(), before); assert.strictEqual(run("S.history.length"), history);
  assert(api.state().constraintError.includes("水平和垂直"));
  assert(api.move(line, 5, -3)); near(get(line).by, get(line).ay); near(get(line).bx - get(line).ax, 12);
  assert(api.dimension(line, "len", 20)); near(get(line).bx - get(line).ax, 20);
  near(api.constraints().find(c => c.type === "length").value, 20);
  api.undo(); near(get(line).bx - get(line).ax, 12);
  api.redo(); near(get(line).bx - get(line).ax, 20);
});

test("垂直单线固定长度及非法尺寸事务保护", () => {
  reset(); const line = api.add("line", { ax: 2, ay: 3, bx: 5, by: -1 });
  assert(api.constrain("vertical", { a: line })); assert(api.constrain("length", { a: line, value: 7 }));
  near(get(line).bx, 2); near(get(line).by, -4);
  const before = api.recordState(), hist = run("S.history.length");
  assert.strictEqual(api.dimension(line, "len", -3), false);
  assert.strictEqual(api.dimension(line, "len", Infinity), false);
  assert.strictEqual(api.dimension(line, "w", 3), false);
  equal(api.recordState(), before); assert.strictEqual(run("S.history.length"), hist);
});

test("圆固定半径、直径连续编辑、删除约束可撤销重做", () => {
  reset(); const circle = api.add("circle", { cx: 7, cy: 9, r: 5 });
  api.select([circle]); const id = api.constrain("radius"); assert(id);
  changeDim("dia", 14); changeDim("dia", 18); near(get(circle).r, 9);
  api.undo(); near(get(circle).r, 7); near(api.constraints()[0].value, 7);
  api.redo(); near(get(circle).r, 9);
  clickAttr("data-remove-constraint", id); assert.strictEqual(api.constraints().length, 0);
  api.undo(); assert.strictEqual(api.constraints()[0].id, id);
  api.redo(); assert.strictEqual(api.constraints().length, 0);
});

test("矩形与圆居中，改宽后中心保持，双方拖动联动", () => {
  reset(); const rect = api.add("rect", { x0: -10, y0: -5, x1: 10, y1: 5 });
  const circle = api.add("circle", { cx: 30, cy: 20, r: 2 });
  api.select([rect, circle]); clickAttr("data-constraint", "concentric");
  near(get(circle).cx, 0); near(get(circle).cy, 0);
  assert(api.dimension(rect, "w", 40)); near(get(circle).cx, 0);
  near((get(rect).x0 + get(rect).x1) / 2, get(circle).cx);
  assert(api.move(rect, 7, 9)); near(get(circle).cx, 7); near(get(circle).cy, 9);
  assert(api.move(circle, -3, -4)); near((get(rect).x0 + get(rect).x1) / 2, 4);
  near((get(rect).y0 + get(rect).y1) / 2, 5);
  api.undo(); near(get(circle).cx, 7); near((get(rect).x0 + get(rect).x1) / 2, 7);
});

test("真实指针拖动求解、提交历史及撤销重做", () => {
  reset();
  const rect = api.add("rect", { x0: -10, y0: -5, x1: 10, y1: 5 });
  const circle = api.add("circle", { cx: 0, cy: 0, r: 2 });
  assert(api.constrain("concentric", { a: rect, b: circle }));
  run('S.drag={e:S.entities[0],last:point(0,0),pre:captureState()}; S.tool="select"; S.pointers={}; S.gest=null;');
  const screen = run('(function(){var p=toWorld(12,8).project(S.cam3),r=view.getBoundingClientRect();return {x:(p.x+1)*r.width/2,y:(1-p.y)*r.height/2};})()');
  doc.getElementById("clView").dispatch("pointermove", { pointerId: 1, clientX: screen.x, clientY: screen.y });
  run('onUp({pointerId:1,clientX:0,clientY:0})');
  near(get(circle).cx, (get(rect).x0 + get(rect).x1) / 2);
  assert(Math.abs(get(circle).cx) > 1);
  const moved = get(circle).cx;
  api.undo(); near(get(circle).cx, 0);
  api.redo(); near(get(circle).cx, moved);
});

test("端点重合链联动，尺寸导致连接环冲突时回滚", () => {
  reset(); const a = api.add("line", { ax: 0, ay: 0, bx: 10, by: 0 });
  const b = api.add("line", { ax: 20, ay: 3, bx: 30, by: 3 });
  assert(api.constrain("coincident", { a, b, pa: "b", pb: "a" }));
  near(get(b).ax, get(a).bx); near(get(b).ay, get(a).by);
  assert(api.dimension(a, "len", 12)); near(get(b).ax, 12);
  assert(api.move(b, 2, 4)); near(get(a).bx, get(b).ax);
  assert(api.constrain("coincident", { a, b, pa: "a", pb: "a" }) === false);
  const before = api.recordState();
  assert(api.constrain("coincident", { a, b, pa: "a", pb: "b" }) === false);
  equal(api.recordState(), before);
  reset(); const c = api.add("line", { ax: 0, ay: 0, bx: 10, by: 0 });
  const d = api.add("line", { ax: 0, ay: 0, bx: 10, by: 0 });
  assert(api.constrain("coincident", { a: c, b: d, pa: "a", pb: "a" }));
  assert(api.constrain("coincident", { a: c, b: d, pa: "b", pb: "b" }));
  const stable = api.recordState(), hist = run("S.history.length");
  assert.strictEqual(api.dimension(c, "len", 15), false);
  equal(api.recordState(), stable); assert.strictEqual(run("S.history.length"), hist);
});

test("尺寸连续编辑后立即 undo/redo 保持实体体积与草图一致", () => {
  reset(); const rect = api.add("rect", { x0: -10, y0: -5, x1: 10, y1: 5 });
  assert(api.extrude({ end: 5 })); near(volume(), 1000);
  api.select([rect]); changeDim("w", 30); changeDim("w", 40);
  assert(run("!!S.rebuildTimer"));
  api.undo(); near(volume(), 1500); near(get(rect).x1 - get(rect).x0, 30);
  assert.strictEqual(run("S.rebuildTimer"), 0);
  api.redo(); near(volume(), 2000); near(get(rect).x1 - get(rect).x0, 40);
  api.undo(); near(volume(), 1500); api.undo(); near(volume(), 1000);
});

test("save/load 约束恢复、seq防重复、旧数据兼容及坏记录回滚", () => {
  reset(); const circle = api.add("circle", { cx: 2, cy: 4, r: 3 });
  const cid = api.constrain("radius", { a: circle, value: 6 });
  const saved = api.save(); saved.seq = 1; saved.constraintSeq = 1;
  api.clear(); assert(api.load(saved)); near(get(circle).r, 6); assert.strictEqual(api.constraints()[0].id, cid);
  const next = api.add("circle", { cx: 10, cy: 10, r: 2 }); assert.notStrictEqual(next, circle);
  assert.notStrictEqual(api.constrain("radius", { a: next }), cid);
  const before = api.recordState(), bad = JSON.parse(JSON.stringify(before)); bad.constraints[0].a = "missing";
  assert.strictEqual(api.load(bad), false); equal(api.recordState(), before);
  const old = api.save(); delete old.constraints; delete old.constraintSeq;
  assert(api.load(old)); assert.strictEqual(api.constraints().length, 0);
});

test("restoreRecord 关闭状态恢复目标基准面与约束并重建", () => {
  reset(); api.plane("top"); const circle = api.add("circle", { cx: 3, cy: 5, r: 2 });
  assert(api.constrain("radius", { a: circle, value: 4 }));
  const record = api.recordState(); assert.strictEqual(record.planeId, "top");
  api.close(); assert(api.restoreRecord(record));
  assert.strictEqual(api.state().plane, "top"); assert.strictEqual(api.constraints().length, 1);
  near(get(circle).r, 4); assert.strictEqual(run("S.history.length"), 0);
  const extra = api.add("circle", { cx: 10, cy: 0, r: 1 }, "front");
  assert.strictEqual(api.constrain("concentric", { a: circle, b: extra }), false);
});

test("多选列表居中、删除实体同时清约束且可撤销", () => {
  reset(); const rect = api.add("rect", { x0: -5, y0: -5, x1: 5, y1: 5 });
  const circle = api.add("circle", { cx: 8, cy: 8, r: 2 });
  api.select([]); run("S.multi=true"); clickAttr("data-ent", rect); clickAttr("data-ent", circle);
  assert.strictEqual(api.state().entitiesSel, 2);
  assert(doc.getElementById("clInspector").innerHTML.includes('data-constraint="concentric"'));
  clickAttr("data-constraint", "concentric"); assert.strictEqual(api.constraints().length, 1);
  const parent = new FakeEl("div"); parent.setAttribute("data-ent", circle);
  clickAttr("data-del", circle, parent);
  assert.strictEqual(api.state().entitiesAll, 1); assert.strictEqual(api.constraints().length, 0);
  api.undo(); assert.strictEqual(api.state().entitiesAll, 2); assert.strictEqual(api.constraints().length, 1);
});

test("取消拖动回滚联动实体并恢复原有特征", () => {
  reset(); const rect = api.add("rect", { x0: -10, y0: -5, x1: 10, y1: 5 });
  const circle = api.add("circle", { cx: 0, cy: 0, r: 2 });
  assert(api.constrain("concentric", { a: rect, b: circle }));
  api.select([rect]); assert(api.extrude({ end: 4 }));
  const before = api.recordState(), v = volume(), history = run("S.history.length");
  run('S.drag={e:S.entities[0],pre:captureState()}; translateSketchEntity(S.entities[0],7,9); solveConstraints(S.entities[0].id); cancelDraw();');
  equal(api.recordState(), before); near(volume(), v); assert.strictEqual(run("S.history.length"), history);
});

test("槽孔圆心距尺寸入口提交并支持撤销重做", () => {
  reset(); const slot = api.add("slot", { cx: 0, cy: 0, len: 20, r: 3, rot: 0.4 });
  assert(api.dimension(slot, "len", 32)); near(get(slot).len, 32);
  api.undo(); near(get(slot).len, 20); api.redo(); near(get(slot).len, 32);
});

test("拖动中清空和载入不会恢复拖动前旧草图", () => {
  reset(); api.add("circle", { cx: 0, cy: 0, r: 3 });
  run('S.drag={e:S.entities[0],pre:captureState()}'); api.clear();
  assert.strictEqual(api.state().entitiesAll, 0);
  const circle = api.add("circle", { cx: 10, cy: 12, r: 4 }), record = api.recordState();
  api.add("rect", { x0: 0, y0: 0, x1: 5, y1: 5 });
  run('S.drag={e:S.entities[1],pre:captureState()}');
  assert(api.restoreRecord(record)); assert.strictEqual(api.state().entitiesAll, 1); near(get(circle).cx, 10);
});

run("flushRebuild(); clearTimeout(S.toastTimer)");
console.log(`参数化回归：${passed} 组全部通过`);
