/* v33.61 / v33.62 回归套件：自建模型
   ① 保存剩余实体（暂时 / 永久）
   ② 库在**所有功能卡之间通用**（不再按卡归属），入口在「相贯体 → 自建模型」最下面一行
   ③ 点名字放进当前场景、可拖动、放完若跑出画面会自动把视角拉远
   ④ 可以自行命名 / 改名
   运行: node tests/custommodel.js */
"use strict";
const path = require("path"), fs = require("fs"), vm = require("vm");
const { boot } = require("./boot");
const app = boot();
const R = function (code) { return app.run(code); };

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("  PASS  " + name + (detail ? "   [" + detail + "]" : "")); }
  else { fail++; console.log("  FAIL  " + name + (detail ? "   [" + detail + "]" : "")); }
}
function section(t) { console.log("\n=== " + t + " ==="); }
const STATE = '(function(){return JSON.stringify({lib:window.ConeLabCustom.list(),placed:window.ConeLabCustom.placed(),state:window.ConeLabCustom.state()});})()';
const st = () => JSON.parse(R(STATE));
const chips = () => JSON.parse(R("JSON.stringify(window.ConeLabCustom.chips())"));
const libNames = (s) => (s || st()).lib.map(function (r) { return r.name; });

/* 内存版 localStorage：验证"永久"真的落盘、"暂时"不落盘 */
const store = {};
app.__window.localStorage.getItem = function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; };
app.__window.localStorage.setItem = function (k, v) { store[k] = String(v); };
app.__window.localStorage.removeItem = function (k) { delete store[k]; };
const KEY = "coneLab.customModels.v1";

section("A 几何烘焙");
check("公开接口可用", R("typeof window.ConeLabCustom === 'object'"));
let baked = JSON.parse(R("JSON.stringify(window.ConeLabCustom.bake())"));
check("全部显示：能烘出三角面", baked && baked.t > 0, baked && baked.t);
check("数组长度与三角面数一致", baked.p.length === baked.t * 9 && baked.n.length === baked.t * 9,
  baked.p.length + "/" + baked.n.length);
check("保存前几何已中心化", Math.abs(baked.c[1]) < 1e-6 && baked.c[0] < 1, JSON.stringify(baked.c));

/* 点选保留：建一个水平面，隐藏一块，剩余实体应该变少 */
R("applyShape('cone'); var d=TYPES['horiz'].defaults; faces=[{type:'horiz',ang:d.ang,x:d.x,y:d.y,z:d.z,on:true,flip:false}]; mode='pick'; refresh();");
const nCells = R("cells.length");
check("水平面把圆锥分成两块", nCells >= 2, nCells);
const full = JSON.parse(R("JSON.stringify(window.ConeLabCustom.bake())"));
R("cells[1].sel=false; buildCellVis();");
const partial = JSON.parse(R("JSON.stringify(window.ConeLabCustom.bake())"));
check("隐藏的部分不进保存", partial.t > 0 && partial.t < full.t, partial.t + " < " + full.t);

section("B 暂时保存 / 永久保存");
check("库空时卡片行没有模型、显示提示文字",
  chips().filter(function (c) { return c.id; }).length === 0 &&
  R("document.getElementById('cmRowNote').hidden") === false);
const beforeTemp = store[KEY] || "";
const temp = JSON.parse(R("JSON.stringify(window.ConeLabCustom.save(window.ConeLabCustom.bake(),'temp','测试临时','cone'))"));
check("暂时保存写进内存库", temp && temp.scope === "temp" && st().lib.length === 1);
check("暂时保存不写 localStorage", (store[KEY] || "") === beforeTemp, String(store[KEY]));
const perm = JSON.parse(R("JSON.stringify(window.ConeLabCustom.save(window.ConeLabCustom.bake(),'perm','测试永久','cone'))"));
check("永久保存写进 localStorage", !!store[KEY] && /测试永久/.test(store[KEY]));
check("库里两条都在", st().lib.length === 2, st().lib.map(function (x) { return x.scope; }).join(","));
/* 模拟重新进入 App：内存库清空后再 load */
R("customModels=[]; cmLoad()");
const reloaded = st().lib;
check("重载后永久模型还在", reloaded.length === 1 && reloaded[0].name === "测试永久", JSON.stringify(reloaded));
check("重载后临时模型不在", !reloaded.some(function (r) { return r.name === "测试临时"; }));

section("B2 入口：相贯体面板最下面的一行「自建模型」卡片");
check("面板底部有 #cmChipRow", R("!!document.getElementById('cmChipRow')"));
check("入口不再挂在首页每张卡下面", R("document.querySelectorAll('.cm-card').length") === 0,
  R("document.querySelectorAll('.cm-card').length"));
const c1 = chips();
check("卡片行按用户命名列出模型",
  c1.filter(function (c) { return c.id; }).length === 1 && c1[0].name === "测试永久",
  JSON.stringify(c1.map(function (c) { return c.name; })));
check("卡片行末尾是「管理 / 改名」入口", c1[c1.length - 1].act === "manage", c1[c1.length - 1].act);
check("计数与库一致", R("document.getElementById('cmCount').textContent") === "(1)",
  R("document.getElementById('cmCount').textContent"));

section("C 点卡片行放置 + 自由拖动");
R("window.ConeLabCustom.clearPlaced(); window.ConeLabCustom.setOwner('cone')");
R("window.ConeLabCustom.place('" + perm.id + "')");
let s = st();
check("放置进入 3D 场景", s.placed.length === 1 && s.state.placed === 1);
/* 主立体（圆锥 R=30）右侧、留 8mm 间隙，不再像 v33.61 那样固定死 55 */
const half = JSON.parse(R("JSON.stringify(cmHalfSize(placedCustom[0].mesh.geometry))"));
check("放在主立体右侧且留间隙、不压在主立体上",
  s.placed[0].x > 30 && (s.placed[0].x - half.hx) >= 30 - 0.01,
  "x=" + s.placed[0].x + " 半宽=" + half.hx.toFixed(2));
const chipPerm = chips().filter(function (c) { return c.name === "测试永久"; })[0];
check("放好后对应卡片高亮（on）", !!(chipPerm && chipPerm.on), JSON.stringify(chipPerm));
/* 用户报的「放了看不见」：放完必须真的在画面里（必要时自适应会把视角拉远） */
R("if(viewAnimFinish) viewAnimFinish(); camera.updateMatrixWorld(true);");
check("放置后模型完整落在画面里",
  R("cmBoxVisible(new THREE.Box3().setFromObject(placedCustom[0].mesh),0.96)") === true);
check("进入吸附模型清单", R("snapModelList().some(function(m){return m.kind==='custom';})"));
/* 用真实 pointer 事件拖它：屏幕坐标取模型中心投影 */
const screen = JSON.parse(R(`(function(){
  var v=placedCustom[0].mesh.position.clone().project(activeCam);
  var r=renderer.domElement.getBoundingClientRect();
  return JSON.stringify([r.left+(v.x*0.5+0.5)*r.width, r.top+(-v.y*0.5+0.5)*r.height]);
})()`));
function ev(type, x, y) {
  return { type: type, clientX: x, clientY: y, isPrimary: true, pointerType: "mouse", buttons: 1,
    preventDefault: function () { }, target: app.__doc.getElementById("gl") };
}
const canvas = R("renderer.domElement");     // boot 的 renderer 画布与 DOM stub 里那张不是同一个对象
check("画布已挂拖动事件", (canvas._listeners.pointerdown || []).length > 0);
(canvas._listeners.pointerdown || []).forEach(function (f) { f.call(canvas, ev("pointerdown", screen[0], screen[1])); });
check("按下自建模型时进入候选", R("!!pendingCustom"));
(app.__window._listeners.pointermove || []).forEach(function (f) {
  f.call(app.__window, ev("pointermove", screen[0] + 70, screen[1] + 40));
});
check("超过阈值后进入拖动态", R("!!customDrag"));
(app.__window._listeners.pointerup || []).forEach(function (f) {
  f.call(app.__window, ev("pointerup", screen[0] + 70, screen[1] + 40));
});
check("松手后拖动结束", R("!customDrag && !pendingCustom"));
const moved = st().placed[0];
check("模型确实被移动了", Math.hypot(moved.x - s.placed[0].x, moved.y, moved.z) > 1, JSON.stringify(moved));

section("C3 特征可见性：法向重算 + 切面棱线（v33.63）");
const dirs = R(`(function(){
  var a=placedCustom[0].mesh.geometry.attributes.normal.array, s={};
  for(var i=0;i<a.length;i+=3) s[a[i].toFixed(2)+","+a[i+1].toFixed(2)+","+a[i+2].toFixed(2)]=1;
  return Object.keys(s).length;
})()`);
check("法向按曲面重算，不再是一律 (0,1,0)", dirs > 30, dirs + " 种方向");
const eg = JSON.parse(R(`(function(){
  var m=placedCustom[0].mesh, ch=m.children||[];
  for(var i=0;i<ch.length;i++){
    if(ch[i].isLineSegments) return JSON.stringify({n:ch[i].geometry.attributes.position.count,
      p:Array.prototype.slice.call(ch[i].geometry.attributes.position.array)});
  }
  return "null";
})()`));
check("模型带棱线层", !!eg && eg.n > 40, eg && eg.n);
/* 这块模型是"水平面 y=-15 切一刀、隐藏另一半"得到的截头圆锥：
   切面那一圈棱的端点必须都落在这个切面上（local 坐标 = -15 - 中心 y） */
const cutY = -15 - perm.geo.c[1];
let onCut = 0;
if (eg) for (let i = 1; i < eg.p.length; i += 3) if (Math.abs(eg.p[i] - cutY) < 0.06) onCut++;
check("切面（椭圆口）那一圈棱画出来了", onCut >= 20, onCut + " 个端点 y≈" + cutY.toFixed(2));
/* 明暗能不能分开：切面法向接近 ±Y，侧面法向接近水平（径向） */
const sep = JSON.parse(R(`(function(){
  var a=placedCustom[0].mesh.geometry.attributes.normal.array;
  var cap=0, side=0;
  for(var i=0;i<a.length;i+=9){
    var ny=(a[i+1]+a[i+4]+a[i+7])/3;
    if(Math.abs(ny)>0.9) cap++; else if(Math.abs(ny)<0.5) side++;
  }
  return JSON.stringify({cap:cap, side:side, all:a.length/9});
})()`));
check("切面 / 侧面法向分开（两块明暗不同）",
  sep.cap > 5 && sep.side > 5 && sep.cap + sep.side > sep.all * 0.6, JSON.stringify(sep));
/* v33.61/62 存的老记录法向全是 0：放置时必须重算，不能让老模型继续是"一块平板" */
R("customModels[0].geo.n = customModels[0].geo.n.map(function(){return 0;});");
R("window.ConeLabCustom.clearPlaced(); cmPlace('" + perm.id + "',[0,0,0])");
const dirsOld = R(`(function(){
  var a=placedCustom[0].mesh.geometry.attributes.normal.array, s={};
  for(var i=0;i<a.length;i+=3) s[a[i].toFixed(2)+","+a[i+1].toFixed(2)+","+a[i+2].toFixed(2)]=1;
  return Object.keys(s).length;
})()`);
check("老记录（法向被存成 0）放置时也会重算", dirsOld > 30, dirsOld + " 种方向");
const ms = R(`(function(){
  var t0=performance.now(); cmPlace('` + perm.id + `',[0,0,0]); return performance.now()-t0;
})()`);
check("放置（含法向重算 + 棱线）耗时 < 300ms", ms < 300, Math.round(ms) + "ms");

section("C2 放得太远时自动把视角拉远（v33.61「放了看不见」的根因）");
R("window.ConeLabCustom.clearPlaced()");
R("cmPlace('" + perm.id + "',[400,0,0])");
check("超出画面时触发视角自适应", R("viewAnimating === true"));
R("if(viewAnimFinish) viewAnimFinish(); camera.updateMatrixWorld(true);");
check("自适应后模型完整落在画面里",
  R("cmBoxVisible(new THREE.Box3().setFromObject(placedCustom[0].mesh),0.96)") === true);
R("window.ConeLabCustom.clearPlaced(); resetView();");

section("D 换功能卡：已放置的收回，库通用不丢");
R("applyShape('cyl')");
check("换功能卡时已放置模型收回", st().placed.length === 0);
check("换卡后库里模型还在", st().lib.length === 1);
const chipsCyl = chips();
check("换到「圆柱」卡后卡片行还是同一批模型（不按卡归属）",
  chipsCyl.filter(function (c) { return c.id; }).length === 1 && chipsCyl[0].name === "测试永久",
  JSON.stringify(chipsCyl.map(function (c) { return c.name; })));

section("G 自建模型参与「点选保留部分」（v33.64）");
/* 用户需求："这些自建模型与正常添加出来的模型拼装的 3d 模型一样，
   可以对其使用点选保留部分功能（不要和相贯体一样，之前是我说错了）" */
R("applyShape('cone'); resetView(); window.ConeLabCustom.clearPlaced();");
R("cmPlace('" + perm.id + "',[100,0,0])");
/* 只放模型、没有任何面/贯穿体/部件：也要分出一块，让整块可点 */
R("mode='pick'; refresh();");
let gCells = JSON.parse(R("JSON.stringify(cells.map(function(c){return {k:c.key,own:!!c.ownerPe,sel:c.sel};}))"));
check("只放自建模型也能分出一块（可点）", gCells.length === 1 && gCells[0].own, JSON.stringify(gCells));
check("分块 key 带自建模型位 m…:1", /\|m\d+:1$/.test(gCells[0].k), gCells[0].k);
check("点选模式下自建模型外壳被分块替代（外壳隐藏）", R("placedCustom[0].mesh.visible") === false);
check("主立体没被切开时仍然正常显示（不会跟分块重复）", R("coneF.visible") === true);
/* 分块用的是模型自己的几何（放在 x=100，半宽 30 → 70..130） */
const gbox = JSON.parse(R(`(function(){
  var m=null;
  cellGroup.children.forEach(function(c){ if(c.userData.front && !c.userData.cap && c.userData.ck) m=c; });
  if(!m) return "null";
  m.geometry.computeBoundingBox();
  var b=m.geometry.boundingBox;
  return JSON.stringify([+b.min.x.toFixed(1),+b.max.x.toFixed(1)]);
})()`));
check("分块几何就是自建模型本身（世界坐标一致）",
  gbox && Math.abs(gbox[0] - 70) < 1.5 && Math.abs(gbox[1] - 130) < 1.5, JSON.stringify(gbox));
/* 加一个水平面（过模型中部）→ 自建模型被切成上下两块，和主立体一视同仁 */
R("faces=[{type:'horiz',ang:0,x:0,y:0,z:0,on:true,flip:false}]; refresh();");
gCells = JSON.parse(R("JSON.stringify(cells.map(function(c){return {k:c.key,own:!!c.ownerPe,pl:c.planes.length};}))"));
const gOwn = gCells.filter(function (c) { return c.own; });
check("启用的面同样把自建模型切开（内外各一块）", gOwn.length === 2,
  JSON.stringify(gCells.map(function (c) { return c.k; })));
check("每块都带自己的裁剪平面", gOwn.every(function (c) { return c.pl >= 1; }));
/* 切面必须封盖（不然隐藏一块就看穿到内部 = "不是实体"） */
const gcap = JSON.parse(R(`(function(){
  var area=0, n=0;
  cellGroup.children.forEach(function(c){
    if(!c.userData.cap) return;
    var cel = cellOfKey(c.userData.ck);
    if(!cel || !cel.ownerPe) return;
    var pos=c.geometry.attributes.position, i;
    for(i=0;i<pos.count;i+=3){
      var p0=new THREE.Vector3().fromBufferAttribute(pos,i), p1=new THREE.Vector3().fromBufferAttribute(pos,i+1),
          p2=new THREE.Vector3().fromBufferAttribute(pos,i+2);
      area += p1.clone().sub(p0).cross(p2.clone().sub(p0)).length()*0.5;
    }
    n++;
  });
  return JSON.stringify({n:n, area:Math.round(area*10)/10});
})()`));
check("自建模型块的切面有封盖（实体感）", gcap.n >= 1 && gcap.area > 50, JSON.stringify(gcap));
/* 轻点模型上半部分 → 只隐藏那一块 */
R("if(cellsDirty){rebuildCells();buildCellVis();cellsDirty=false;}");
const gscreen = JSON.parse(R(`(function(){
  var pe=placedCustom[0]; pe.mesh.geometry.computeBoundingBox();
  var hy=(pe.mesh.geometry.boundingBox.max.y - pe.mesh.geometry.boundingBox.min.y)/2;
  var v=new THREE.Vector3(pe.x, pe.y+hy*0.55, pe.z).project(activeCam);
  var r=renderer.domElement.getBoundingClientRect();
  return JSON.stringify([r.left+(v.x*0.5+0.5)*r.width, r.top+(-v.y*0.5+0.5)*r.height]);
})()`));
function tapAt(x, y) {
  (canvas._listeners.pointerdown || []).forEach(function (f) { f.call(canvas, ev("pointerdown", x, y)); });
  (app.__window._listeners.pointerup || []).forEach(function (f) { f.call(app.__window, ev("pointerup", x, y)); });
}
tapAt(gscreen[0], gscreen[1]);
const gAfter = JSON.parse(R("JSON.stringify(cells.filter(function(c){return c.ownerPe;}).map(function(c){return {k:c.key,sel:c.sel};}))"));
check("点自建模型的某一块 → 就隐藏那一块", gAfter.some(function (c) { return c.sel === false; }),
  JSON.stringify(gAfter));
check("隐藏状态记进 pickSel（切模式再回来还在）",
  Object.keys(JSON.parse(R("JSON.stringify(pickSel)"))).some(function (k) { return /\|m\d+:\d$/.test(k); }));
const gGhost = R(`(function(){
  var n=0;
  cellGroup.children.forEach(function(m){
    if(!m.userData.ck || m.userData.cap) return;
    var cel=cellOfKey(m.userData.ck);
    if(cel && cel.ownerPe && cel.sel===false) n++;
  });
  return n;
})()`);
check("被隐藏的那块画成幽灵层（可再点回来）", gGhost >= 2, gGhost);
/* 原地再点一次 → 恢复 */
tapAt(gscreen[0], gscreen[1]);
check("再点一次能恢复显示",
  R("cells.filter(function(c){return c.ownerPe;}).every(function(c){return c.sel!==false;})") === true);
/* 反向：点主立体时不能把拾取让给自建模型（两者在同一屏上互不抢占） */
R("camera.position.set(0,60,260); controls.target.set(30,0,0); camera.lookAt(30,0,0); camera.updateMatrixWorld(true);");
function screenPt(expr) {
  return JSON.parse(R(`(function(){
    var v=${expr}.project(activeCam), r=renderer.domElement.getBoundingClientRect();
    return JSON.stringify([r.left+(v.x*0.5+0.5)*r.width, r.top+(-v.y*0.5+0.5)*r.height]);
  })()`));
}
const gCone = screenPt("new THREE.Vector3(0,10,0)");
const gModel = screenPt("new THREE.Vector3(" + 100 + ",6,0)");
tapAt(gCone[0], gCone[1]);
check("点主立体只隐藏主立体那一块（自建模型不抢拾取）",
  R("cells.filter(function(c){return !c.ownerPe && c.sel===false;}).length >= 1 && " +
    "cells.filter(function(c){return c.ownerPe && c.sel===false;}).length === 0") === true);
tapAt(gModel[0], gModel[1]);
check("点自建模型只隐藏它自己那一块（主立体不动）",
  R("cells.filter(function(c){return c.ownerPe && c.sel===false;}).length >= 1 && " +
    "cells.filter(function(c){return !c.ownerPe && c.sel===false;}).length === 1") === true);
check("两块可以同时各隐藏各的（互不干扰）",
  R("cells.filter(function(c){return c.sel===false;}).length >= 2") === true);

/* 切回"显示全部"：外壳必须回来 */
R("mode='all'; refresh();");
check("回到其他模式后自建模型外壳显示回来", R("placedCustom[0].mesh.visible") === true);

section("H 只收回某一个放置出来的自建模型");
R("window.ConeLabCustom.clearPlaced();");
R("cmPlace('" + perm.id + "',[100,0,0]); cmPlace('" + perm.id + "',[0,60,0])");
let hPlaced = st().placed;
check("放了两个实例", hPlaced.length === 2, JSON.stringify(hPlaced.map(function (p) { return p.bodyId; })));
check("卡片行按实例列出「收回这一个」",
  chips().filter(function (c) { return c.act === "drop"; }).length === 2,
  chips().filter(function (c) { return c.act === "drop"; }).length);
check("实例号跟着下标走（№1 / №2）",
  R(`(function(){
    var row=document.getElementById('cmChipRow'), out=[];
    for(var i=0;i<row.children.length;i++){
      if(row.children[i].getAttribute('data-cm-act')==='drop'){
        out.push(row.children[i].textContent + '@' + row.children[i].getAttribute('data-cm-placed'));
      }
    }
    return out.join('|');
  })()`).indexOf("№1") >= 0);
const keepBody = hPlaced[1].bodyId;
R(`(function(){
  var row=document.getElementById('cmChipRow'), t=null;
  for(var i=0;i<row.children.length;i++){
    var b=row.children[i];
    if(b.getAttribute('data-cm-act')==='drop' && b.getAttribute('data-cm-placed')==='0'){ t=b; break; }
  }
  t.dispatch('click');
})()`);
hPlaced = st().placed;
check("点「№1 ✕」只收回第一个", hPlaced.length === 1 && hPlaced[0].bodyId === keepBody,
  JSON.stringify(hPlaced.map(function (p) { return p.bodyId; })));
check("另一个模型仍在场", R("placedCustom.length === 1 && placedCustom[0].mesh.parent === customGroup") === true);
check("收回后卡片行只剩一个「收回这一个」",
  chips().filter(function (c) { return c.act === "drop"; }).length === 1);
check("不写库：库里的模型还在", st().lib.length >= 1, st().lib.length);
/* 管理浮层里也能逐个收回（从卡片行末尾的「管理 / 改名」进） */
R(`(function(){
  var row=document.getElementById('cmChipRow'), t=null;
  for(var i=0;i<row.children.length;i++){
    if(row.children[i].getAttribute('data-cm-act')==='manage'){ t=row.children[i]; break; }
  }
  t.dispatch('click');
})()`);
const hOverlay = R(`(function(){
  var box=document.getElementById('cmList'), out=[];
  Array.prototype.forEach.call(box.querySelectorAll('button'), function(b){
    if(b.getAttribute('data-act')==='drop') out.push(b.getAttribute('data-placed'));
  });
  return out.join(',');
})()`);
check("管理页列出「收回这一个」按钮", hOverlay === "0", hOverlay);
R("cmCloseOverlay(); window.ConeLabCustom.clearPlaced();");
check("收回全部仍然可用", st().placed.length === 0);
/* 后面 E/F 段接着用「圆柱」卡（本段开头切到了圆锥） */
R("applyShape('cyl');");


section("I 重叠时各方都能被面割掉（v33.65）");
/* 用户需求："拼装模型中的模型与自建模型重叠并添加一个面去切割时，
   使用点选保留部分，无法让模型拼装的模型被面割掉。"
   根因：分块 key 的 m 位只进拾取判定，没进着色器 → 各块都画完整几何、互相盖住。
   修法：把网格烘成体素表进片元，m 位像 p 位一样真正裁剪体积。 */
R("applyShape('cone'); parts.length=0; cyls.length=0; faces.length=0; addPart('box');");
R("parts[0].w=44;parts[0].h=42;parts[0].d=44;parts[0].x=0;parts[0].y=0;parts[0].z=0;buildParts();");
const iData = R("JSON.stringify(cmGeomData(cmBakeTriangles()))");
const iRec = JSON.parse(R("JSON.stringify(cmSaveGeometry(" + iData + ",'perm','重叠测试','cone'))"));
R("cmPlace('" + iRec.id + "',[0,0,0])");
R("faces=[{type:'horiz',ang:0,x:0,y:0,z:0,on:true,flip:false}]; mode='pick'; refresh();");
R("if(cellsDirty){rebuildCells();buildCellVis();cellsDirty=false;}");
/* 面 id 随前面测试递增，不能写死 f1 */
const iFace = R("activeFaceData()[0].id");
const iAbove = "f" + iFace + ":1|";
const iCells = JSON.parse(R("JSON.stringify(cells.map(function(c){return {k:c.key,own:!!c.ownerPart,cm:!!c.ownerPe};}))"));
check("重叠时同侧仍有部件内/外两套块",
  iCells.some(function (c) { return /p\d+:3\|m\d+:0/.test(c.k) }) &&
  iCells.some(function (c) { return /p\d+:3\|m\d+:1/.test(c.k) }),
  iCells.length + " 块");
/* 体素表：形状正确、位置正确 */
const iMask = JSON.parse(R(`(function(){var m=cmMaskOf(customModels[customModels.length-1]);
  return JSON.stringify({n:m.n,lo:m.lo,hi:m.hi,inside:cmInsideBody(placedCustom[0],new THREE.Vector3(0,0,0)),
    out:cmInsideBody(placedCustom[0],new THREE.Vector3(200,0,0))});})()`));
check("自建模型被烘成体素表（带包围盒）",
  iMask.n > 0 && iMask.hi[0] > iMask.lo[0] && iMask.inside === true && iMask.out === false,
  JSON.stringify(iMask));
/* 关键：既在部件内又在模型内的块，画的是部件几何 → 必须照样查体素表 */
const iKeep = R(`(function(){var keep=null;
  cellGroup.children.forEach(function(m){
    if(!m.userData.front) return;
    var k=m.userData.ck;
    if(k.indexOf('${iAbove}')===0 && /p\\d+:3\\|m\\d+:1/.test(k)){
      var u=m.material.userData.cylU;
      if(u) for(var s=0;s<6;s++) if(u.uCmPos.value[s].w>0.5 && u.uCmKeep.value[s].x<0) keep=k;
    }
  });
  return keep;})()`);
check("部件∩模型 的块带着 keep=-1 体素规格（不再画满整个部件）", !!iKeep, iKeep || "none");
/* 体素纹理确实进了材质（有槽、有图、尺寸对） */
const iTex = R(`(function(){var u=null;cellGroup.children.forEach(function(m){
    if(m.userData.front && m.userData.ck.indexOf('${iAbove}')===0)u=m.material.userData.cylU;});
  return u && u.uCmMask.value ? u.uCmMask.value.image.width+'x'+u.uCmMask.value.image.height : 'none';})()`);
check("体素 atlas 已写进分块材质", /^\d+x\d+$/.test(iTex), iTex);
/* 隐藏"面上 + 部件内 + 模型外"那几块 → 这些块消失，其余块还在 */
const iHidden = R(`(function(){var n=0,m=0;cells.forEach(function(c){
    if(c.key.indexOf('${iAbove}')===0 && /p\\d+:3\\|m\\d+:0/.test(c.key)){
      c.sel=false; pickSel[c.key]=false; n++; if(c.sel===false) m++;
    }
  });buildCellVis();return n+'/'+m;})()`);
check("点选隐藏的是指定那几块（部件被面割掉）", /^(\d+)\/\1$/.test(iHidden) && parseInt(iHidden, 10) > 0, iHidden);
check("被隐藏块画成幽灵（可再点回来）",
  R(`(function(){var n=0;cellGroup.children.forEach(function(m){
    if(m.userData.front && m.userData.ck.indexOf('${iAbove}')===0 && m.material.opacity<0.1)n++;
  });return n;})()`) >= 2);
/* 反向：模型自己的块也能单独隐藏，切口仍然封盖 */
R(`(function(){cells.forEach(function(c){
    if(c.key.indexOf('${iAbove}')===0 && c.ownerPart==null && c.ownerPe){ c.sel=false; pickSel[c.key]=false; }
  });buildCellVis();})()`);
check("自建模型自己的上半块也能单独隐藏",
  R(`cells.some(function(c){return c.key.indexOf('${iAbove}')===0 && c.ownerPe && c.sel===false;})`) === true);
check("仍然有封盖（切面是实体）",
  R("cellGroup.children.filter(function(m){return m.userData.cap;}).length") >= 1);
/* 清场：放置收回 + 把本段新建的库记录删掉，别把后面 E 段的库长度断言顶偏 */
R(`(function(){for(var i=customModels.length-1;i>=0;i--){
    if(customModels[i].id==='${iRec.id}'){ customModels.splice(i,1); break; }
  }
  cmPersist(); cmRenderHome(); cmRenderChips();
  parts.length=0; faces.length=0; applyShape('cyl');})()`);

section("J 重叠时点选必须落在「看得见的那一块」上（v33.66）");
/* 用户报：拼装部件与自建模型重叠 + 加面切割，点选保留时青色的拼装部件割不掉。
   根因：tapPick 里 v33.64 的捷径"命中自建模型的分块网格 → 直接认这个网格自己的 key"
   只校验了裁剪平面，没校验部件的体积约束。重叠时同一位置有好几块网格共用同一份几何，
   射线最先命中的那块整片被着色器丢弃（看不见），于是点一下藏掉的是"看不见的块"
   → 用户看到的就是"点了没反应 / 面没把拼装模型割掉"。
   现在命中点一律交给 cellAtPoint（全套体积判定 + 沿视线微移兜底）。 */
R("applyShape('cone'); parts.length=0; cyls.length=0; faces.length=0; addPart('frustum');");
R("parts[0].r=20;parts[0].rt=14;parts[0].h=40;parts[0].x=0;parts[0].y=0;parts[0].z=0;buildParts();");
const jData = R("JSON.stringify(cmGeomData(cmBakeTriangles()))");
const jRec = JSON.parse(R("JSON.stringify(cmSaveGeometry(" + jData + ",'perm','重叠点选','cone'))"));
R("cmPlace('" + jRec.id + "',[0,0,0])");
R("faces=[{type:'horiz',ang:0,x:0,y:0,z:0,on:true,flip:false}]; mode='pick'; refresh();");
R("if(cellsDirty){rebuildCells();buildCellVis();cellsDirty=false;}");
const jFace = R("activeFaceData()[0].id");
const jAbove = "f" + jFace + ":1|";
check("重叠处同时有「部件内+模型外」和「部件内+模型内」两套块",
  R(`cells.some(function(c){return /p\\d+:3\\|m\\d+:0/.test(c.key)&&c.key.indexOf('${jAbove}')===0;})`) === true &&
  R(`cells.some(function(c){return /p\\d+:3\\|m\\d+:1/.test(c.key)&&c.key.indexOf('${jAbove}')===0;})`) === true);
/* 部件侧面、平面上方、且在模型外面的一点（y=10 处圆台半径≈15.5，圆锥半径≈11.25） */
const jKey = R("(function(){var c=cellAtPoint(new THREE.Vector3(0,10,13));return c?c.key:'null';})()");
check("取到的是「部件内 + 模型外」那块（看得见的青色）",
  jKey !== "null" && jKey.indexOf(jAbove) === 0 && /p\d+:3\|m\d+:0/.test(jKey), jKey);
/* v33.66：重叠接缝必须"连续 + 两侧重叠"，否则就是 1 格台阶（毛边）或一条缝（空心） */
const jSD = JSON.parse(R(`(function(){
  var pe=placedCustom[0], m=cmMaskOf(customModels[customModels.length-1]);
  var vox=m.vox, x0=pe.x+15;                       // 圆锥在 y=0 处的半径正好 15
  var arr=[];
  for(var i=0;i<=40;i++){
    var x=x0-1.5*vox+3.0*vox*i/40;
    arr.push(cmMaskSDAt(pe, new THREE.Vector3(x, pe.y, pe.z)));
  }
  var dmax=0;
  for(var j=1;j<arr.length;j++) dmax=Math.max(dmax, Math.abs(arr[j]-arr[j-1]));
  /* 零交叉两侧的采样值：只要都落在 ±0.6 的"重叠余量"内，两个体在边界处就互相覆盖 → 不留缝 */
  var zi=-1;
  for(var k2=1;k2<arr.length;k2++) if(arr[k2-1]<=0 && arr[k2]>0){ zi=k2; break; }
  var sin = zi>0 ? arr[zi-1] : 99, sout = zi>0 ? arr[zi] : 99;
  var mid=0; for(var k=0;k<m.grid.length;k++){ var b=m.grid[k]; if(b>40&&b<215) mid++; }
  return JSON.stringify({dmax:dmax, sin:sin, sout:sout, mid:mid, vox:vox, zi:zi, n:arr.length});
})()`));
check("模型烘的是**距离场**（不是 0/1 占用表，有大量中间值）",
  jSD.mid > 2000, jSD.mid + " / 262144");
check("距离场沿一条穿过表面的线**连续**（相邻差 < 0.5 格 → 没有 1 格台阶）",
  jSD.dmax < 0.5, "maxΔ=" + jSD.dmax.toFixed(3) + "  vox=" + jSD.vox.toFixed(2));
check("零交叉两侧都落在 ±0.6 格的『重叠余量』里（缝合得上，不可能留缝）",
  jSD.zi > 0 && jSD.sin > -0.6 && jSD.sout < 0.6,
  "in=" + jSD.sin.toFixed(2) + " out=" + jSD.sout.toFixed(2) + " zi=" + jSD.zi);
R("camera.position.set(110,90,170); controls.target.set(0,0,0); camera.lookAt(0,0,0); camera.updateMatrixWorld(true);");
const jScreen = JSON.parse(R(`(function(){
  var v=new THREE.Vector3(0,10,13).project(activeCam), r=renderer.domElement.getBoundingClientRect();
  return JSON.stringify([r.left+(v.x*0.5+0.5)*r.width, r.top+(-v.y*0.5+0.5)*r.height]);
})()`));
tapAt(jScreen[0], jScreen[1]);
const jHidden = R("JSON.stringify(Object.keys(pickSel).filter(function(k){return pickSel[k]===false;}))");
/* v33.74：点选的作用单元从"单个 cell"改成"同一个体 + 同一组面侧"。
   原因：同一个体的材料会被另一个体的体积再切一刀，被挡住的那半**永远点不到**
   （用户："点黄色模型上半部分，上半部分只消失了其中一部分"、"重叠部分仍然无法切除"）。
   所以这里断言：点到的那块进了隐藏集合，并且被藏的整组都是"同一个体同一侧"，
   其中**包含被模型挡住的那半**（`p*:3|m*:1`）。 */
const jHiddenArr = JSON.parse(jHidden);
const jGrp = JSON.parse(R(`(function(){
  var g = cellGroupOf(${JSON.stringify(jKey)});
  var arr = ${JSON.stringify(jHiddenArr)};
  return JSON.stringify({
    has: arr.indexOf(${JSON.stringify(jKey)}) >= 0,
    allSame: arr.every(function(k){ return cellGroupOf(k) === g; }),
    n: arr.length,
    /* 组里必须同时包含"另一个体的内/外两侧"的多段（= 有一次点击切不到的那半） */
    segs: (function(){
      var o = {};
      arr.forEach(function(k){ var q = k.split("||")[1] || ""; o[q] = 1; });
      return Object.keys(o).length;
    })(),
    members: cellsOfGroup(g).length
  });
})()`));
check("点可见的青色部分 → 藏掉这块所在的**整组**（含被模型挡住的那半，用户点不到的部分）",
  jGrp.has && jGrp.allSame, jHidden);
check("整组跨过了『另一个体切出来的那几段』（含点不到的那半），一次点击即可切除重叠部分",
  jGrp.n >= 2 && jGrp.segs >= 2 && jGrp.members === jGrp.n,
  "藏 " + jGrp.n + " 块 / 组内 " + jGrp.members + " 块 / 跨 " + jGrp.segs + " 段");
check("藏掉之后该块进入幽灵层（还能点回来）",
  R(`(function(){var n=0;cellGroup.children.forEach(function(m){
    if(m.userData.front && m.userData.ck==='${jKey}' && m.material.opacity<0.1)n++;});return n;})()`) >= 1);
/* v33.75：隐藏材料不能再生成不透明跨体皮；保留材料仍须有交界封盖。 */
check("隐藏整组后，不再从隐藏块生成不透明跨体补面",
  R("cellGroup.children.every(function(m){return !m.userData.capBody || cellOfKey(m.userData.ck).sel;})") === true);
check("隐藏一侧后，保留材料的跨体封盖仍然存在",
  R("cellGroup.children.some(function(m){return m.userData.capBody && cellOfKey(m.userData.ck).sel;})") === true);
R("cells.forEach(function(c){c.sel=false;pickSel[c.key]=false;});buildCellVis();");
check("所有材料都切除后，没有不透明封盖残留",
  R("cellGroup.children.every(function(m){return !(m.userData.cap || m.userData.capBody);})") === true);
R("cells.forEach(function(c){c.sel=true;});pickSel={};buildCellVis();");
/* 恢复刚才隐藏整组的状态，再验证原地点选恢复。 */
R(`cells.forEach(function(c){if(cellGroupOf(c.key)===cellGroupOf(${JSON.stringify(jKey)})){c.sel=false;pickSel[c.key]=false;}});buildCellVis();`);
/* 原地再点一下（先把"连点轮换"指针挪开，免得切到"整个部件"那个粒度）→ 恢复 */
R("_pickCycle.x=-9999; _pickCycle.y=-9999;");
tapAt(jScreen[0], jScreen[1]);
check("原地再点一下能恢复", R("cells.every(function(c){return c.sel!==false;})") === true);
/* v33.71：体与体的分界也要补"实心面"（否则隐藏一侧后交叠处露出内壁 = 用户说的蓝色阴影） */
check("交叠处补出了『体表面』封盖（capBody），隐藏一侧后不会透出内壁",
  R(`(function(){var n=0;cellGroup.children.forEach(function(m){
    if(m.userData.capBody && m.material && m.material.color) n++;});return n;})()`) >= 1,
  R(`String((function(){var n=0;cellGroup.children.forEach(function(m){if(m.userData.capBody)n++;});return n;})())`));
/* v33.72（用户："青色模型异常变黄，转视角那块黄还跟着动" / "蓝色阴影仍在"）：
   补面必须用**被补的那个体自己的颜色**。v33.71 用的是"本块的材料色"，
   于是部件块（青）去补模型表面 = 模型被刷成青；模型块（橙）去补部件表面 = 部件被刷成橙；
   两者只差 0.06mm，深度胜负随视角变化 → 那块颜色还会"跟着转"。 */
const jCap = JSON.parse(R(`(function(){var o=[];cellGroup.children.forEach(function(m){
  if(m.userData.capBody && m.material && m.material.color)
    o.push({of:String(m.userData.capBodyOf||""), c:m.material.color.getHexString(), op:m.material.opacity});
});return JSON.stringify(o);})()`));
console.log("    capBody:", JSON.stringify(jCap));
check("补面记录了『补的是哪个体』", jCap.length > 0 && jCap.every(function(x){ return /^[pm]\d+$/.test(x.of); }),
  JSON.stringify(jCap.map(function(x){ return x.of; })));
check("补面的颜色 = 那个体自己的颜色（不再互相染色）",
  jCap.every(function(x){
    if(x.of.charAt(0) === "m") return x.c === "e7974b";
    return x.c === "12d6c8" || x.c === "8fd8ff" || x.c === "8fd8ff";
  }), JSON.stringify(jCap.map(function(x){ return x.of + ":" + x.c; })));
check("补面是不透明的（隐藏块的洞壁要能挡住内壁）",
  jCap.every(function(x){ return x.op === 1; }), JSON.stringify(jCap.map(function(x){ return x.op; })));
check("工程面封盖按保留块的部件侧位裁剪，重叠内部不被强制挖空",
  R(`(function(){var ok=true,n=0;cellGroup.children.forEach(function(m){
    if(!m.userData.cap)return;var c=cellOfKey(m.userData.ck);
    var want=(c.parts||[]).filter(function(_,i){return i!==c.ownerPart;});
    var got=cylUniformsOf(m.material); n++;
    for(var i=0;i<4;i++){
      if(got.uPartK.value[i].x!==(want[i]?want[i].keep:0))ok=false;
      if(got.uPartC.value[i].w!==(want[i]?want[i].type:0))ok=false;
    }
  });return ok&&n>0;})()`) === true);
/* v33.72：背面（内壁）改成"同色系暗调"，不再是深蓝 0x2f6a8f / 深棕 0x4b2a14 */
const jBack = JSON.parse(R(`(function(){var o=[];cellGroup.children.forEach(function(m){
  if(m.userData.front === false && m.userData.ck && m.material && m.material.color)
    o.push(m.material.color.getHexString());
});return JSON.stringify(o);})()`));
console.log("    back colors:", JSON.stringify(jBack));
check("背面用同色系暗调（不再出现深蓝 2f6a8f / 深棕 4b2a14 / 灰蓝 39485f）",
  jBack.length > 0 && jBack.every(function(h){
    return h !== "2f6a8f" && h !== "4b2a14" && h !== "39485f" && h !== "5b3413" && h !== "0a7a72";
  }), JSON.stringify(jBack));
/* v33.71：换目标点选必须从 index 0 重新开始（"第一次点没反应、第二次才消失"） */
R("cells.forEach(function(c){ c.sel=true; }); pickSel={}; buildCellVis();");
R("_pickCycle.x=-9999; _pickCycle.y=-9999; _pickCycle.first=null;");
tapAt(jScreen[0], jScreen[1]);
const pkI1 = R("_pickCycle.i");
R("cells.forEach(function(c){ c.sel=true; }); pickSel={}; buildCellVis();");
tapAt(jScreen[0] + 60, jScreen[1]);      // 换个位置（离上次 > 8px）
const pkI2 = R("_pickCycle.i");
check("点新目标时从「最前面那块」开始（不会直接跳到第 2 个候选）",
  pkI1 === 0 && pkI2 === 0, "i1=" + pkI1 + " i2=" + pkI2);

/* 清场 */
R(`(function(){for(var i=customModels.length-1;i>=0;i--){
    if(customModels[i].id==='${jRec.id}'){ customModels.splice(i,1); break; }
  }
  cmPersist(); cmRenderHome(); cmRenderChips();
  parts.length=0; faces.length=0; pickSel={}; applyShape('cyl');})()`);

section("K 切面假棱：焊接不许把切面揉成波浪面（v33.76）");
/* 用户 bug：「自存模型上被切割的边缘线显示有问题，一旦存的时候有问题就一直有问题」。
   根因：保存时 cmWeldFlat 只按距离合并，把 0.08mm 偏移的切面片与侧面片并成一个点，
   切面被拉成非平面 → 相邻切面三角形出现 25°~126° 的假二面角 → 棱线画出一排放射状长线。 */
R("applyShape('cone'); window.ConeLabCustom.clearPlaced();");
R("var dv=TYPES['lv'].defaults; faces=[{type:'lv',ang:dv.ang,x:dv.x,y:dv.y,z:dv.z,on:true,flip:false}]; mode='pick'; refresh();");
R("if(cellsDirty){rebuildCells();buildCellVis();cellsDirty=false;}");
R("(function(){var n=0;cells.forEach(function(c){var ys=0;c.pts.forEach(function(q){ys+=q.y;});if(ys/c.pts.length>0){c.sel=false;pickSel[c.key]=false;n++;}});buildCellVis();return n;})()");
const edgeData = JSON.parse(R("JSON.stringify(cmGeomData(cmBakeTriangles()))"));
check("烘焙仍出三角形", edgeData.t > 100, edgeData.t);
/* 切面顶点到切面平面的偏差必须一致（= 切面还是平的，没被焊接揉皱）。
   侧垂面 30°：n=(0,cos30,sin30)，过 y=22 → d=n·(0,22,0)=19.0526 */
const capSpread = JSON.parse(R(`(function(){
  var P=${JSON.stringify(edgeData.p)}, C=${JSON.stringify(edgeData.c)};
  var ny=Math.cos(Math.PI/6), nz=Math.sin(Math.PI/6), d=22*Math.cos(Math.PI/6);
  var dl=d-ny*C[1]-nz*C[2], devs=[];
  for(var i=0;i<P.length;i+=3){
    var dev=ny*P[i+1]+nz*P[i+2]-dl;
    if(Math.abs(dev)<0.4) devs.push(dev);
  }
  var lo=1e9,hi=-1e9;
  devs.forEach(function(v){ if(v<lo)lo=v; if(v>hi)hi=v; });
  return JSON.stringify({n:devs.length, spread:hi-lo});
})()`));
check("切面顶点仍在同一平面上（未被焊接揉皱）", capSpread.n > 40 && capSpread.spread < 0.11,
  JSON.stringify(capSpread));
/* 放置后棱线里不许有"切面内部的长线"（假棱特征：两端都落在切面平面内、长度 > 1.5mm） */
R("coneGroup && coneGroup.traverse(function(o){ if(o.isMesh) o.visible=false; }); if(cellGroup) cellGroup.visible=false; if(partGroup) partGroup.visible=false;");
const edgeRec = JSON.parse(R("JSON.stringify(window.ConeLabCustom.save(" + JSON.stringify(edgeData) + ",'perm','切棱验收','cone'))"));
R("window.ConeLabCustom.clearPlaced(); window.ConeLabCustom.place('" + edgeRec.id + "');");
const fakeEdges = JSON.parse(R(`(function(){
  var pe=placedCustom[0], e=cmSolidEdges(pe.mesh.geometry,24), out=[], C=${JSON.stringify(edgeData.c)};
  var ny=Math.cos(Math.PI/6), nz=Math.sin(Math.PI/6), d=22*Math.cos(Math.PI/6)-ny*C[1]-nz*C[2];
  function dev(p){ return Math.abs(ny*p.y+nz*p.z-d); }
  for(var i=0;i<e.length;i+=2){
    var L=e[i].distanceTo(e[i+1]);
    if(L>1.5 && dev(e[i])<0.45 && dev(e[i+1])<0.45) out.push(+L.toFixed(2));
  }
  return JSON.stringify(out);
})()`));
check("切面内部没有假棱（放射状长线已消失）", fakeEdges.length === 0, JSON.stringify(fakeEdges));
const rimCount = JSON.parse(R(`(function(){
  var pe=placedCustom[0], ch=pe.mesh.children, e=null;
  for(var i=0;i<ch.length;i++) if(ch[i].isLineSegments) e=ch[i];
  if(!e) return 0;
  var pos=e.geometry.attributes.position, C=${JSON.stringify(edgeData.c)};
  var ny=Math.cos(Math.PI/6), nz=Math.sin(Math.PI/6), d=22*Math.cos(Math.PI/6)-ny*C[1]-nz*C[2], on=0;
  for(var i=1;i<pos.count;i+=3){
    if(Math.abs(ny*pos.getY(i)+nz*pos.getZ(i)-d)<0.45) on++;
  }
  return on;
})()`));
check("切面轮廓那一圈棱还在", rimCount >= 20, rimCount + " 个端点落在切面上");
/* 收尾：K 段用掉的临时记录/场景状态清掉，别影响后面的建模台段落 */
R("customModels = customModels.filter(function(r){ return r.name!=='切棱验收'; }); cmPersist();");
R("window.ConeLabCustom.clearPlaced();");
R("faces=[]; mode='pick'; refresh(); if(cellsDirty){rebuildCells();buildCellVis();cellsDirty=false;}");
/* 恢复前面的场景状态：D 段换到了「圆柱」卡，F 段要接着用它 */
R("applyShape('cyl'); mode='all'; refresh();");

section("E 建模台成品也进同一个库");
const html = fs.readFileSync(path.join(__dirname, "../src/index.html"), "utf8");
const inlines = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(function (m) { return m[1]; });
app.__window.THREE = app.__ctx.THREE;
app.__window.OrbitControls = app.__ctx.THREE.OrbitControls;
(function () {
  const Stub = app.__ctx.THREE.OrbitControls, T = app.__ctx.THREE;
  function Patched(object, dom) {
    Stub.call(this, object, dom);
    this.touches = { ONE: T.TOUCH.ROTATE, TWO: T.TOUCH.DOLLY_PAN };
    this.mouseButtons = { LEFT: T.MOUSE.ROTATE, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.PAN };
    this.minZoom = 0; this.maxZoom = Infinity;
  }
  Patched.prototype = Stub.prototype; app.__ctx.THREE.OrbitControls = Patched;
})();
const docObj = app.__sandbox.document;
const gebi0 = docObj.getElementById.bind(docObj);
docObj.getElementById = function (id) {
  const r = gebi0(id); if (r) return r;
  let out = null;
  (function walk(el) {
    if (out || !el || !el.children) return;
    for (let i = 0; i < el.children.length; i++) { const c = el.children[i]; if (c.id === id) { out = c; return; } walk(c); }
  })(docObj.body);
  return out;
};
vm.runInContext(inlines[1], app.__ctx, { filename: "csg-inline.js" });
const s3 = inlines[2], ci3 = s3.lastIndexOf("})();");
vm.runInContext(s3.slice(0, ci3) + "\n;globalThis.__RUN=function(c){return eval(c)};\n" + s3.slice(ci3),
  app.__ctx, { filename: "cadlab-inline.js" });
app.__window.CADLab.open();
R('addEntity("rect",{x0:-10,y0:-10,x1:10,y1:10},true); featureExtrude("add");');
const cadTris = R("window.CADLab.captureGeometry().getAttribute('position').count/3");
check("建模台有成品实体", cadTris > 0, cadTris);
const cadData = JSON.parse(R("JSON.stringify(window.ConeLabCustom.geomData(window.CADLab.captureGeometry()))"));
check("建模台几何转成统一格式", cadData.t > 0 && cadData.p.length === cadData.t * 9, cadData.t);
const cadRec = JSON.parse(R("JSON.stringify(window.ConeLabCustom.save(" + JSON.stringify(cadData) + ",'perm','建模台成品','cad'))"));
check("建模台成品存进同一个库（来源记 cad）", cadRec && cadRec.owner === "cad" && st().lib.length === 2,
  JSON.stringify(st().lib.map(function (r) { return r.owner; })));
check("建模台成品也出现在当前功能卡的卡片行",
  chips().some(function (c) { return c.name === "建模台成品"; }),
  JSON.stringify(chips().map(function (c) { return c.name; })));

section("F 点卡片行里的名字就地放置 / 收回 / 改名");
R("(function(){var row=document.getElementById('cmChipRow'),t=null;for(var i=0;i<row.children.length;i++){" +
  "if(row.children[i].getAttribute('data-cm-name')==='建模台成品'){t=row.children[i];break;}}t.dispatch('click');})()");
check("点名字就把模型放进当前卡（不用回首页）", st().placed.length === 1 &&
  R("window.ConeLabCustom.getOwner()") === "cyl",
  R("window.ConeLabCustom.getOwner()") + " / " + JSON.stringify(st().placed));
check("放进来的是刚点的那个模型", st().placed[0].id === cadRec.id);
R("(function(){var row=document.getElementById('cmChipRow'),t=null;for(var i=0;i<row.children.length;i++){" +
  "if(row.children[i].getAttribute('data-cm-act')==='clear'){t=row.children[i];break;}}t.dispatch('click');})()");
check("「收回全部」把放置的收回", st().placed.length === 0);
R("window.ConeLabCustom.rename('" + cadRec.id + "','我自己的名字')");
check("可以自行改名", libNames().indexOf("我自己的名字") >= 0, JSON.stringify(libNames()));
check("改名同步到卡片行", chips().some(function (c) { return c.name === "我自己的名字"; }));
check("改名写进 localStorage", /我自己的名字/.test(store[KEY] || ""));


section("L v33.77 缓存迁移 / 文件往返 / 管理事件 / 重进渲染");
const cacheApp = boot(), C = code => cacheApp.run(code), cacheStore = {};
cacheApp.__ctx.Blob = Blob;
cacheApp.__window.localStorage.getItem = k => cacheStore[k] || null;
cacheApp.__window.localStorage.setItem = (k,v) => { cacheStore[k] = String(v); };
cacheApp.__window.localStorage.removeItem = k => { delete cacheStore[k]; };
C("var cr=cmSaveGeometry(cmGeomData(cmBakeTriangles()),'perm','缓存测试','cone'); cmMaskOf(cr); cmPersist();");
check("生成距离场后存储仍不含运行缓存", !cacheStore[KEY].includes("_cmMask"));
const cacheCleanSize = cacheStore[KEY].length;
cacheStore[KEY] = C("JSON.stringify([customModels[0]])");
check("构造旧缓存可复现明显膨胀", cacheStore[KEY].length > cacheCleanSize * 10);
C("cmLoad()");
check("旧缓存单次迁移后有效模型仍在", C("customModels.length") === 1);
check("迁移已回写精简数据", !cacheStore[KEY].includes("_cmMask") && cacheStore[KEY].length === cacheCleanSize);
C("var exported=window.ConeLabCustom.exportJSON(); window.ConeLabCustom.importJSON(exported)");
check("导入导出往返保留几何且重建ID", C("customModels.length===2 && customModels[0].id!==customModels[1].id && JSON.stringify(customModels[0].geo)===JSON.stringify(customModels[1].geo)"));
check("非法非有限坐标整批拒绝", C("(function(){var n=customModels.length;try{cmImportJSON([{geo:{p:[NaN,0,0,0,0,0,0,0,0]}}]);}catch(e){}return customModels.length===n;})()"));
C("cmOpenOverlay(); var list=document.getElementById('cmList'), rb=document.createElement('button'); rb.setAttribute('data-act','rename'); rb.setAttribute('data-id',customModels[0].id); list.appendChild(rb); list.dispatch('click',{target:rb});");
check("大写BUTTON真实点击打开改名", C("document.getElementById('cmRenameDlg').hidden") === false);
C("document.getElementById('cmRenameInput').value='事件改名'; document.getElementById('cmRenameOk').dispatch('click');");
check("改名事件写回持久库", C("customModels[0].name") === "事件改名" && cacheStore[KEY].includes("事件改名"));
C("var db=document.createElement('button');db.setAttribute('data-act','delete');db.setAttribute('data-id',customModels[0].id);document.getElementById('cmList').appendChild(db);document.getElementById('cmList').dispatch('click',{target:db});");
check("删除事件先显示确认", C("!document.getElementById('cmDeleteDlg').hidden && customModels.length===2"));
C("document.getElementById('cmDeleteOk').dispatch('click');");
check("确认后仅删除目标模型", C("customModels.length") === 1);
C("recStart('记录测试'); faces.push({type:'horiz',ang:0,x:0,y:8,z:0,on:true,flip:false}); refresh(); recFlush();");
const savedRecords = JSON.parse(C("JSON.stringify(window.ConeLabRecords.list())"));
check("创建改动自动进入记录", savedRecords.length === 1 && savedRecords[0].snap.faces.length === 1);
C("showHome(true); applyShape('cyl'); window.ConeLabRecords.restore(" + JSON.stringify(savedRecords[0].id) + ")");
check("记录恢复功能与切面参数", C("shape==='cone' && faces.length===1 && faces[0].y===8"));
check("管理列表移除放置操作", !C("document.getElementById('cmList').innerHTML").includes('data-act="place"'));
/* 执行帧队列，不能只用空 RAF 桩验证生命周期。 */
const frameQueue = new Map(); let frameSeq = 0;
app.__ctx.requestAnimationFrame = app.__window.requestAnimationFrame = fn => { const id=++frameSeq; frameQueue.set(id,fn); return id; };
app.__ctx.cancelAnimationFrame = app.__window.cancelAnimationFrame = id => frameQueue.delete(id);
function advanceFrames(){ const batch=[...frameQueue.values()]; frameQueue.clear(); batch.forEach(fn=>fn(0)); }
const beforeAuto = app.__window.ConeLabCustom.list().length;
app.__window.CADLab.close();
check("建模台返回自动永久保存成品", app.__window.ConeLabCustom.list().length === beforeAuto + 1 && /autoKey/.test(store[KEY]));
app.__window.CADLab.open(); advanceFrames();
const firstFrameCount = R("S.r3._renderCount");
app.__window.CADLab.close(); app.__window.CADLab.open(); advanceFrames();
check("建模台重进后继续提交新帧", R("S.r3._renderCount") > firstFrameCount);
const frameCount = R("S.r3._renderCount"); advanceFrames();
check("重进后渲染循环持续而非单帧", R("S.r3._renderCount") > frameCount && frameQueue.size === 1);
app.__window.CADLab.close();
check("无改动多次返回不重复自动保存", app.__window.ConeLabCustom.list().length === beforeAuto + 1);
check("退出建模台停止帧循环", frameQueue.size === 0);

section("M 底部标签栏：实验 / 设置");
C("showHome(true)");
const tabState = () => JSON.parse(C("JSON.stringify(window.ConeLabSettings.state())"));
check("启动在首页，标签栏在右下角显示", tabState().barVisible && tabState().activeTab === "experiment" && !tabState().settingsOpen,
  JSON.stringify(tabState()));
C("document.getElementById('tabbar').dispatch('click',{target:document.getElementById('tab-settings')})");
check("点右下角「设置」进入独立设置页", tabState().settingsOpen && tabState().activeTab === "settings" && tabState().barVisible,
  JSON.stringify(tabState()));
check("设置页包含数据存储/自建模型/创建记录", C("!!document.getElementById('cmDataStat') && !!document.getElementById('cmModelCard') && !!document.getElementById('cmRecords')"));
C("document.getElementById('tabbar').dispatch('click',{target:document.getElementById('tab-experiment')})");
check("设置页点「实验」回到功能列表", !tabState().settingsOpen && tabState().activeTab === "experiment" &&
  C("document.getElementById('home').hidden") === false);
C("applyShape('cyl'); showHome(false);");
check("进入单元后隐藏标签栏（不挡操作）", tabState().barVisible === false);
C("window.ConeLabSettings.open();");
check("单元内打开设置仍可用", tabState().settingsOpen && tabState().activeTab === "settings");
C("window.ConeLabSettings.close();");
check("设置关闭后回到单元（首页仍隐藏、标签栏不出现）", !tabState().settingsOpen &&
  C("document.getElementById('home').hidden") === true && tabState().barVisible === false);
C("window.ConeLabSettings.clearRecords(); recStart('清空测试'); faces.push({type:'horiz',ang:0,x:0,y:5,z:0,on:true,flip:false}); refresh(); recFlush(); window.ConeLabSettings.open();");
check("数据存储显示记录条数", /记录 <b>1<\/b> 条/.test(C("document.getElementById('cmDataStat').innerHTML")));
C("window.ConeLabSettings.clearRecords();");
check("清空后记录列表与统计归零", C("window.ConeLabRecords.list().length") === 0 &&
  /记录 <b>0<\/b> 条/.test(C("document.getElementById('cmDataStat').innerHTML")));
C("document.getElementById('cmToggleModels').dispatch('click');");
check("「收起」折叠自建模型列表", C("document.getElementById('cmModelCard').classList.contains('collapsed')") === true);
C("document.getElementById('cmToggleModels').dispatch('click');");
check("再点「展开」恢复列表", C("document.getElementById('cmModelCard').classList.contains('collapsed')") === false);

section("N v33.79 拼装/放置出来的实体也能「存为自建」");
/* 用户报：实验室里用「模型拼装」把两个长方体拼在一起（w50/d40/h10 @0,0,0 与
   w30/d30/h30 @40,0,0，没有做任何面切割），点左侧「存为自建」却提示
   "当前没有可保存的剩余实体"，自建模型存不出来。
   根因：旧烘焙源只认 主立体 / 点选分块 / 交集封盖 / 孔壁，**拼装部件从没进过烘焙源**；
   而实验室的主立体是 0 顶点占位体 → 烘出来 0 个三角面 → cmGeomData 返回 null。 */
const nb = boot(), Q = code => nb.run(code);
nb.__ctx.Blob = Blob;
Q("applyShape('lab'); showHome(false); mode='all'; refresh();");
Q("parts.length=0;" +
  "addPart('box'); parts[0].w=50;parts[0].d=40;parts[0].h=10;parts[0].x=0;parts[0].y=0;parts[0].z=0;" +
  "addPart('box'); parts[1].w=30;parts[1].d=30;parts[1].h=30;parts[1].x=40;parts[1].y=0;parts[1].z=0;" +
  "buildParts(); refresh();");
check("实验室里主立体是空占位体（以前一块面都烘不到）", Q("cmMainGeoUsable()") === false);
const nAsm = JSON.parse(Q("JSON.stringify(cmBakeData())"));
check("两个拼装长方体一起烘成模型", nAsm && nAsm.t >= 20, nAsm && (nAsm.t + " 面"));
check("模型中心落在两个实体之间", nAsm && Math.abs(nAsm.c[0] - 15) < 2, nAsm && JSON.stringify(nAsm.c));
/* 真实按钮：这个场景点「存为自建」必须弹保存框，而不是提示没有实体 */
Q("document.getElementById('btnSaveCustom').dispatch('click')");
check("「存为自建」弹出保存框（不再提示没有剩余实体）",
  Q("document.getElementById('cmSaveDlg').hidden") === false);
check("保存框里写明面数", /\d+ 个三角面/.test(Q("document.getElementById('cmDlgInfo').textContent")));
Q("document.getElementById('cmCancel').dispatch('click')");
/* 有主立体的卡：默认半透明拼装部件只是定位引导体，不擅自写进模型（旧行为不变） */
Q("applyShape('cone'); parts.length=0; faces.length=0; cyls.length=0; refresh();");
const nCone = JSON.parse(Q("JSON.stringify(cmBakeData())"));
check("只有主立体时记录不带实体分组（老格式不膨胀）", nCone && nCone.t > 0 && nCone.g === undefined,
  nCone && (nCone.t + " 面 / g=" + (nCone.g ? "有" : "无")));
Q("addPart('box'); parts[0].w=44;parts[0].h=42;parts[0].d=44;parts[0].x=0;parts[0].y=0;parts[0].z=0;buildParts();refresh();");
const nConePart = JSON.parse(Q("JSON.stringify(cmBakeData())"));
check("有主立体时半透明部件不写进模型（与旧行为一致）", nConePart.t === nCone.t, nCone.t + " → " + nConePart.t);
Q("partTint=true; buildParts(); refresh();");
const nConeTint = JSON.parse(Q("JSON.stringify(cmBakeData())"));
check("按了「拼装变实」后部件作为实体写进模型", nConeTint.t > nCone.t, nCone.t + " → " + nConeTint.t);
Q("partTint=false; buildParts(); refresh();");
/* 两块**重叠**的拼装体：存成模型再放回来，重叠区必须按并集判成实体。
   旧实现把所有三角面混成一份只数总奇偶（XOR），重叠区被抵消成"外部"，切出来是个洞。 */
Q("applyShape('lab'); parts.length=0; faces.length=0; cyls.length=0; cmClearPlaced(); refresh();");
Q("addPart('box'); parts[0].w=40;parts[0].d=40;parts[0].h=40;parts[0].x=-8;parts[0].y=0;parts[0].z=-8;" +
  "addPart('box'); parts[1].w=40;parts[1].d=40;parts[1].h=40;parts[1].x=8;parts[1].y=0;parts[1].z=8;" +
  "buildParts(); refresh();");
const nOver = JSON.parse(Q("JSON.stringify(cmBakeData())"));
check("重叠拼接的模型带着「每块实体」分组",
  !!(nOver && nOver.g && nOver.g.length === nOver.t && nOver.g.indexOf(1) >= 0),
  nOver && (nOver.g ? nOver.g.length + " 项 / " + nOver.g.join("") : "none"));
Q("var nrec=cmSaveGeometry(" + JSON.stringify(nOver) + ",'perm','重叠拼接','lab'); cmPlace(nrec.id,[0,0,0]);");
check("存盘记录保留实体分组", Q("!!customModels[customModels.length-1].geo.g") === true);
Q("var nEx=cmExportJSON(); window.__nIm=cmParseImport(nEx);");
check("导出 / 导入往返保留实体分组",
  Q("!!(window.__nIm && window.__nIm[0].geo.g && window.__nIm[0].geo.g.length===window.__nIm[0].tris)") === true);
const nInside = JSON.parse(Q(`(function(){
  var pe=placedCustom[placedCustom.length-1];
  function ins(x,y,z){ return cmInsideBody(pe,new THREE.Vector3(x,y,z)); }
  return JSON.stringify({
    gOnGeom:!!(pe.mesh.geometry.userData && pe.mesh.geometry.userData.cmGroups),
    overlap: ins(0,0,0), a: ins(-20,0,-8), b: ins(8,0,20), out: ins(25,0,-25),
    sd: cmMaskSDAt(pe,new THREE.Vector3(0,0,0)),
    nd: cmMaskSDAt(pe,new THREE.Vector3(25,0,-25))
  });
})()`));
check("放置后几何带着分组做点内判定", nInside.gOnGeom === true);
check("两块重叠区按并集判成实体（以前被 XOR 抵消成洞）",
  nInside.overlap === true && nInside.sd < 0, JSON.stringify(nInside));
check("各块单独区域 / 外部区域的判定仍然正确",
  nInside.a === true && nInside.b === true && nInside.out === false && nInside.nd > 0, JSON.stringify(nInside));
/* 放置的拼接模型要能真的参与「点选保留部分」：重叠区有块可选，且不重复烘部件 */
Q("faces=[{type:'horiz',ang:0,x:0,y:0,z:0,on:true,flip:false}]; mode='pick'; refresh();" +
  "if(cellsDirty){rebuildCells();buildCellVis();cellsDirty=false;}");
const nPickCells = JSON.parse(Q(`(function(){var c=cellAtPoint(new THREE.Vector3(0,0,0));
  return JSON.stringify({n:cells.length,key:c?c.key:'null',
    hasCm:cells.some(function(cc){return /m\\d+:/.test(cc.key);})});})()`));
check("拼接模型放置后参与点选，重叠区有块可选",
  nPickCells.n > 0 && nPickCells.key !== "null" && nPickCells.hasCm === true, JSON.stringify(nPickCells));
const nPickBake = JSON.parse(Q("JSON.stringify(cmBakeData())"));
/* v33.80：点选模式的烘焙不再是"分块三角汤"（那时候切面片是单独偏移补的，
   顶点配不上侧面 → 存出去的模型有悬空薄板和一堆假边线）。现在每块实体按
   **闭合实体**烘：切面沿边界环封口、顶点严格共点，重新打开不会有异常面/边线。
   分组照样写进 g（每块实体一组），所以 g 是"有"才对。 */
check("点选模式按实体分组烘（每块实体一组）",
  nPickBake && nPickBake.t > 0 && Array.isArray(nPickBake.g) && nPickBake.g.length === nPickBake.t,
  nPickBake && (nPickBake.t + " 面, g=" + (nPickBake.g ? nPickBake.g.length : "none")));
Q("window.__nPickBake80=" + JSON.stringify(nPickBake) + ";");
const nPickWater = JSON.parse(Q(`(function(){
  var d=window.__nPickBake80, m={}, open=0, kk, volumes={};
  function key(x,y,z){ return Math.round(x*1000)+","+Math.round(y*1000)+","+Math.round(z*1000); }
  for(var i=0;i<d.p.length;i+=9){
    var v=[[d.p[i]+d.c[0],d.p[i+1]+d.c[1],d.p[i+2]+d.c[2]],
           [d.p[i+3]+d.c[0],d.p[i+4]+d.c[1],d.p[i+5]+d.c[2]],
           [d.p[i+6]+d.c[0],d.p[i+7]+d.c[1],d.p[i+8]+d.c[2]]];
    var gid=d.g[i/9], a0=v[0], b0=v[1], c0=v[2];
    volumes[gid]=(volumes[gid]||0)+(a0[0]*(b0[1]*c0[2]-b0[2]*c0[1])+a0[1]*(b0[2]*c0[0]-b0[0]*c0[2])+a0[2]*(b0[0]*c0[1]-b0[1]*c0[0]))/6;
    for(var k=0;k<3;k++){
      var a=key(v[k][0],v[k][1],v[k][2]), b=key(v[(k+1)%3][0],v[(k+1)%3][1],v[(k+1)%3][2]);
      if(a===b) continue;
      var e=(a<b)?(a+"|"+b):(b+"|"+a); m[e]=(m[e]||0)+1;
    }
  }
  for(kk in m) if(m[kk]===1) open++;
  var gs={}; (d.g||[]).forEach(function(g){ gs[g]=(gs[g]||0)+1; });
  return JSON.stringify({open:open, volumes:Object.keys(volumes).map(function(k){return volumes[k];}), groups:Object.keys(gs).length, sizes:Object.keys(gs).map(function(k){return gs[k];})});
})()`));
check("点选模式烘出来的是闭合实体（没有开口边）", nPickWater.open === 0, JSON.stringify(nPickWater));
/* v33.94：相邻保留半区的内部封盖已移除；验证两块原实体及各自体积，不固定细分三角面数。 */
check("重叠的两块各成一个实体组（不再被混成一片三角汤）",
  nPickWater.groups === 2 && nPickWater.volumes.every(function(v){ return Math.abs(v-64000)<1e-6; }), JSON.stringify(nPickWater));
/* 已放置的自建模型也算画面里显示成实体的东西 */
Q("applyShape('cone'); cmClearPlaced(); parts.length=0; faces.length=0; cyls.length=0; refresh();");
const nPlaced = JSON.parse(Q(`(function(){
  var t0=cmBakeData().t;
  var crec=cmSaveGeometry(cmGeomData(cmBakeTriangles()),'perm','放置叠加','cone');
  cmPlace(crec.id,[0,0,0]);
  var t1=cmBakeData().t;
  return JSON.stringify({t0:t0,t1:t1,tris:crec.tris});
})()`));
check("已放置的自建模型也写进「画面里的实体」",
  nPlaced.t1 === nPlaced.t0 + nPlaced.tris, JSON.stringify(nPlaced));

/* ==========================================================================
   N v33.80 用户现场：两个长方体拼装 + 侧垂面切掉上半部分
     "再用一个侧垂面(角度30度，左右0，高低6.51，前后-8.977)切掉上半部分时，
      会多出一个异常的面… 而且再次打开时，这个模型上面会多一些异常的边线"
   根因（v33.79 回归）：存盘把**显示用的补面**当成了模型材料 ——
     · cellCaps 沿法向偏移 0.08mm、轮廓还要内缩 0.2~0.5mm → 悬空小薄板 + 一圈缝；
     · capBody 把每块体表再糊一层（内缩 0.06mm）→ z-fighting + 多余边线；
     · 部件端面（y=±5）的分割平面把每片切面留成**开口** → 横穿侧面的那条线。
   v33.80 的烘法：每块（实体 + 面符号）烘成一个**闭合实体**，切面沿边界环封口、
   顶点严格共点；不参与判定的平面（别的部件的端面、连通性分割面）一律不裁。
   本节把用户那组尺寸钉死，用**体积 / 切面面积 / 开口边 / 分组数**当验收标准。
   ========================================================================== */
section("N v33.80 拼装 + 侧垂面切开后存盘：水密、体积、别无中生有");
Q("applyShape('lab'); parts.length=0; faces.length=0; cyls.length=0; cmClearPlaced(); refresh();");
Q("addPart('box'); parts[0].w=50;parts[0].d=40;parts[0].h=10;parts[0].x=0;parts[0].y=0;parts[0].z=0;" +
  "addPart('box'); parts[1].w=30;parts[1].d=30;parts[1].h=30;parts[1].x=40;parts[1].y=0;parts[1].z=0;" +
  "buildParts(); refresh();");
Q("faces=[{type:'lv',ang:30,x:0,y:6.51,z:-8.977,on:true,flip:false}]; mode='pick'; refresh();" +
  "if(cellsDirty){rebuildCells();buildCellVis();cellsDirty=false;}");
const uN = JSON.parse(Q("cells.length"));
check("用户现场：侧垂面把两个长方体分成 8 块", uN === 8, uN + " 块");
/* 上半部分（面符号 f*:1）全隐藏 = 用户说的"切掉上半部分"。
   注意：cell key 形如 "f3:1||p1:0,p2:3"，正则里的 \d 在 JS 字符串里会被吃掉，
   这里用 charAt 判断，避开转义坑。 */
Q("cells.forEach(function(c){ var q=c.key.indexOf('||'); if(q>0 && c.key.charAt(q-1)==='1'){ c.sel=false; pickSel[c.key]=false; } }); buildCellVis(); cellsDirty=false;");
check("上半部分 4 块已隐藏", JSON.parse(Q("JSON.stringify(cells.filter(function(c){return c.sel;}).length)")) === 4,
  Q("cells.filter(function(c){return c.sel;}).length") + " 块保留");
const uBake = JSON.parse(Q(`(function(){
  var tris=cmBakeTriangles(), d=cmBakeData(), i, k, m={}, open=0, vol=0, capA=0;
  function key3(p){ return Math.round(p[0]*1000)+","+Math.round(p[1]*1000)+","+Math.round(p[2]*1000); }
  var nv={x:0,y:Math.cos(30*Math.PI/180),z:Math.sin(30*Math.PI/180)};
  var dd=0; (function(){ dd = nv.x*0 + nv.y*6.51 + nv.z*(-8.977); })();
  for(i=0;i<d.p.length;i+=9){
    var v=[[d.p[i]+d.c[0],d.p[i+1]+d.c[1],d.p[i+2]+d.c[2]],
           [d.p[i+3]+d.c[0],d.p[i+4]+d.c[1],d.p[i+5]+d.c[2]],
           [d.p[i+6]+d.c[0],d.p[i+7]+d.c[1],d.p[i+8]+d.c[2]]];
    for(k=0;k<3;k++){ var e=v[k], f=v[(k+1)%3];
      var a=key3(e), b=key3(f); if(a===b) continue;
      var ek=(a<b)?(a+"|"+b):(b+"|"+a); m[ek]=(m[ek]||0)+1; }
    var ax=v[0][0],ay=v[0][1],az=v[0][2],bx=v[1][0],by=v[1][1],bz=v[1][2],cx=v[2][0],cy=v[2][1],cz=v[2][2];
    vol += (ax*(by*cz-bz*cy) - ay*(bx*cz-bz*cx) + az*(bx*cy-by*cx))/6;
    var s0=nv.x*ax+nv.y*ay+nv.z*az-dd, s1=nv.x*bx+nv.y*by+nv.z*bz-dd, s2=nv.x*cx+nv.y*cy+nv.z*cz-dd;
    if(Math.abs(s0)<0.02 && Math.abs(s1)<0.02 && Math.abs(s2)<0.02){
      var ux=bx-ax,uy=by-ay,uz=bz-az, vx=cx-ax,vy=cy-ay,vz=cz-az;
      var nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx;
      capA += Math.sqrt(nx*nx+ny*ny+nz*nz)/2;
    }
  }
  for(var kk in m) if(m[kk]===1) open++;
  var gs={}; (d.g||[]).forEach(function(g){ gs[g]=(gs[g]||0)+1; });
  return JSON.stringify({t:d.t, open:open, vol:Math.round(vol*10)/10, capArea:Math.round(capA*10)/10,
    groups:Object.keys(gs).length, sizes:Object.keys(gs).map(function(g){return gs[g];}),
    rawTris:tris.length, deg:tris.length-d.t,
    bbox:[d.c[0],d.c[1],d.c[2]]});
})()`));
check("切掉的现场烘成两块闭合实体（每个长方体一块）",
  uBake.groups === 2 && uBake.sizes.every(function(v){ return v === 20; }), JSON.stringify(uBake.sizes));
check("烘出来没有开口边（以前 77 条开口边 = 侧面横线 + 悬空板缝）", uBake.open === 0, uBake.open + " 条");
check("没有退化三角面（以前切面轮廓被丢成碎条）", uBake.deg === 0, uBake.deg + " 个");
/* 解析体积：两长方体与"y*cos30+z*sin30 <= 1.1493"的交集
   b1 11151.7 + b2 14694.4 = 25846.1 */
check("保留下来的材料体积对得上解析值 25846.1",
  Math.abs(uBake.vol - 25846.1) / 25846.1 < 0.005, uBake.vol + " (差 " +
  (Math.round((uBake.vol - 25846.1) / 25846.1 * 10000) / 100) + "%)");
/* 切面面积：b1 830.4 + b2 1212.1 = 2042.5 */
check("切面面积对得上解析值 2042.5（不再内缩 0.2~0.5mm）",
  Math.abs(uBake.capArea - 2042.5) / 2042.5 < 0.01, uBake.capArea + " mm²");
/* 存盘 → 放置 → 棱线层：切口那一圈必须画出来（封闭实体靠"真棱"判定） */
const uRec = JSON.parse(Q("JSON.stringify(cmSaveGeometry(cmBakeData(),'perm','用户现场','lab'))"));
check("用户现场存盘带 2 个实体组", !!(uRec.geo.g && uRec.geo.g.filter(function(v,i,a){return a.indexOf(v)===i;}).length === 2),
  uRec.geo.g ? "g=" + uRec.geo.g.length : "none");
Q("cmClearPlaced(); cmPlace('" + uRec.id + "',[0,0,0]);");
const uEdges = JSON.parse(Q(`(function(){
  var m=placedCustom[0].mesh, ch=m.children||[], eg=null;
  for(var i=0;i<ch.length;i++) if(ch[i].isLineSegments){ eg=ch[i]; break; }
  if(!eg) return JSON.stringify({n:0});
  var a=eg.geometry.attributes.position.array, onCut=0, pts=a.length/3;
  /* 棱线是模型的**局部**坐标：判"落在切面上"要先把中心加回去 */
  var c=${JSON.stringify(uRec.geo.c)};
  var nv={y:Math.cos(30*Math.PI/180), z:Math.sin(30*Math.PI/180)}, dd=nv.y*6.51+nv.z*(-8.977);
  for(var i=0;i<a.length;i+=3){
    var s=nv.y*(a[i+1]+c[1])+nv.z*(a[i+2]+c[2])-dd;
    if(Math.abs(s)<0.05) onCut++;
  }
  return JSON.stringify({pts:pts, onCut:onCut, c:c});
})()`));
check("放置后的模型画出了切口那一圈棱（封闭实体也要认得出真棱）",
  uEdges.pts > 0 && uEdges.onCut >= 8, JSON.stringify(uEdges));

console.log("\n结果: " + pass + " 通过, " + fail + " 失败");


if (fail) process.exit(1);
