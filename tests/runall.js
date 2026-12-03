/* 同进程内依次运行全部无头套件。
   本机沙箱禁止 node 派生子进程（EPERM），所以不能用 child_process；
   套件都是同步脚本且各自独立 boot 一个 app 实例，这里用 vm 隔离逐个执行，
   拦截 process.exit 以收集结果。
   用法: node tests/runall.js */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const SUITES = [
  ["tests/accept.js",  "四项需求验收"],
  ["tests/edge.js",    "边界/退化/性能"],
  ["tests/regions.js", "分区数=几何分区数"],
  ["tests/curves.js",  "相贯线几何精度"],
  ["tests/cellgeo.js", "分块裁剪互斥完备"],
  ["tests/cylpick.js", "相贯体裁切点选"],
  ["tests/tintpick.js","贯体变实+点选遮挡"],
  ["tests/eventflow.js","真实DOM事件流点选"],
  ["tests/pickfix.js", "点选中空/伸出段/移动残留"],
  ["tests/cylcurve.js","相贯线完整性（覆盖率）"],
  ["tests/bodies.js",  "空心圆柱+相贯体九种"],
  ["tests/viewtoggle.js","三视图二阶切换"],
  ["tests/hlpart.js",  "取消高亮+拼装实体"],
  ["tests/partcap.js", "拼装部件分块封盖"],
  ["tests/snapmodel.js","自动吸附：模型轮廓+接触"],
  ["tests/snapsweep.js","连续吸附灵敏度+拖动性能"],
  ["tests/solidcap.js", "点选保留剩余块封盖（实体）"],
  ["tests/filletundo.js","圆角顶点/移动跟随/撤销"],
  ["tests/custommodel.js","自建模型：保存/放置/拖动"],
  ["tests/designtree86.js","设计树/标准三视图"],
  ["tests/customsave85.js","高面数完整保存与重载"],
  ["tests/precision86.js","精度/支架缺面与斜线"],
  ["tests/hollow86.js","空心封口/保留范围/重放裁切"],
  ["tests/union86.js","材料并集/内部边线/旧记录修复"],
  ["tests/coplanar87.js","旧无分组共面线/内腔保护"],
  ["tests/frontal88.js","正平面圆柱隐线/近重点"],
  ["tests/projection89.js","六向投影/重叠隐线"],
  ["tests/drawing_audit90.js","三视图圆角轮廓/清理回归"],
  ["tests/loop_closure91.js","交线与相贯线封闭性"],
  ["tests/complexsave92.js","复杂模型连续剖切/完整保存"],
  ["tests/cutdrawing93.js","斜切保存/轮廓实虚线精度"],
  ["tests/cutcorrespondence93.js","原始支架/切面/实体对应性"],
  ["tests/retainedcells94.js","相邻区域/连续保存闭合性"],
  ["tests/cuthole.js",  "贯穿孔烘进自建模型"],
  ["tests/parametric81.js","持久约束/尺寸事务/恢复"],
  ["tests/transforms81.js","阵列镜像保形/槽孔吸附"],
  ["tests/fillet81.js","圆角失败回滚/有效多选"],
  ["tests/drill82.js", "打孔几何/点选打孔/动作捕捉"],
  ["tests/drill83.js", "孔的面引用(端面/侧壁+UV)"],
  ["tests/verify.js",   "独立 harness #1"],
  ["tests/test3/regions.js", "独立 harness #2"],
];

let fail = 0;
SUITES.forEach(function(s){
  const file = path.join(ROOT, s[0]);
  const code = fs.readFileSync(file, "utf8");
  const captured = { lines: [], exitCode: 0, killed: false };
  const sandbox = {
    require: function(id){
      // 相对路径按该套件所在目录解析
      if(id.startsWith(".")) return require(path.resolve(path.dirname(file), id));
      return require(id);
    },
    console: {
      log: function(){ captured.lines.push(Array.prototype.join.call(arguments, " ")); },
      error: function(){ captured.lines.push(Array.prototype.join.call(arguments, " ")); },
      warn: function(){ captured.lines.push(Array.prototype.join.call(arguments, " ")); },
    },
    process: {
      argv: process.argv,
      exit: function(c){ captured.exitCode = c || 0; captured.killed = true; throw new Error("__EXIT__"); },
      env: process.env,
    },
    __dirname: path.dirname(file),
    __filename: file,
    module: { exports: {} },
    exports: {},
    setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: setInterval, clearInterval: clearInterval,
    Buffer: Buffer, Blob: Blob, JSON: JSON, Math: Math, Date: Date, Object: Object,
    Array: Array, String: String, Number: Number, Error: Error, RegExp: RegExp,
    isFinite: isFinite, parseFloat: parseFloat, parseInt: parseInt,
  };
  sandbox.global = sandbox; sandbox.globalThis = sandbox;
  let ok = true, note = "";
  try {
    vm.runInNewContext(code, sandbox, { filename: s[0] });
  } catch(e){
    if(String(e.message).indexOf("__EXIT__") >= 0){ ok = (captured.exitCode === 0); }
    else { ok = false; note = e.message.split("\n")[0].slice(0, 90); }
  }
  if (Number(sandbox.process.exitCode || 0) !== 0) {
    ok = false;
    if (!note) note = "process.exitCode=" + sandbox.process.exitCode;
  }
  const last = captured.lines.filter(function(l){ return l.trim(); }).slice(-2).join(" | ");
  if(!ok) {
    fail++;
    captured.lines.filter(function(l){ return /失败|AssertionError|Error:|FAIL/.test(l); }).forEach(function(l){ console.error(l); });
  }
  console.log((ok ? "PASS  " : "FAIL  ") + s[0].padEnd(20) + s[1].padEnd(18) +
              "  " + (note || last).slice(0, 100));
});
console.log("\n" + (fail === 0 ? "全部 " + SUITES.length + " 套件通过" : fail + " 套件失败"));
process.exit(fail ? 1 : 0);
