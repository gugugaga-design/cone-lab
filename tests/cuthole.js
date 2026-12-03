/* v33.84 回归：贯穿打孔(c.hole)切过之后，「存为自建」要把孔烘进模型
   用户原话："实验室里增加一个模型拼装的圆台，再在相贯体里选圆柱贯穿打孔正平面，
   最后用点选保留部分切掉这个孔后，使用成为自建模型时，存出来的模型上面没有孔"
   —— 然后："这个孔上面完全就是糊的呀？全是噪点呀！"
   根因：烘焙时靠 cmShaderDiscard 逐点采样 + 二分细分近似孔口，一层细分太粗 → 孔被碎片盖住；
        细不下去时又沿孔口切出几千条碎片 → 孔口一圈毛刺。
   现在纯圆柱孔走解析裁剪（cmCylAnalytic / cmCutByPlanes），孔口按0.01mm弦高自适应，至少64边。
   运行: node tests/cuthole.js */
"use strict";
const { boot } = require("./boot");
const app = boot();
const R = c => app.run(c);

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("  PASS  " + name + (detail ? "   [" + detail + "]" : "")); }
  else { fail++; console.log("  FAIL  " + name + (detail ? "   [" + detail + "]" : "")); }
}
function section(t) { console.log("\n=== " + t + " ==="); }

/* 实验室：拼一个部件（frustum/box），加贯穿圆柱孔，切到点选模式 */
function setup(part, size, holes, shape) {
  R("applyShape('lab');");
  R("parts.length=0; addPart('" + part + "');");
  if (part === "frustum") {
    R("parts[0].r=" + size.r + "; parts[0].rt=" + size.rt + "; parts[0].h=" + size.h + ";");
  } else {
    R("parts[0].w=" + size.w + "; parts[0].d=" + size.d + "; parts[0].h=" + size.h + ";");
  }
  R("buildParts(); renderPartList();");
  R("cyls.length=0; cutShape='" + (shape || "cyl") + "'; cutHole=true;");
  holes.forEach(function (h) {
    R("addCyl('" + h.type + "');");
    var c = "cyls[cyls.length-1]";
    if (shape === "sq") R(c + ".w=" + h.w + "; " + c + ".h=" + h.h + ";");
    else R(c + ".r=" + h.r + ";");
    R(c + ".x=" + (h.x || 0) + "; " + c + ".y=" + (h.y || 0) + "; " + c + ".z=" + (h.z || 0) + ";");
  });
  R("refresh(); mode='pick'; refresh();");
}
/* 统计烘焙结果里"落在孔内"的三角面（孔轴见 axes） */
function holeStats(axes) {
  var js = "(function(){" +
    "var d=cmBakeData(); if(!d) return 'null';" +
    "var p=d.p,c=d.c,axes=" + JSON.stringify(axes) + ",res=[];" +
    "for(var a=0;a<axes.length;a++) res.push({in:0,area:0,minR:1e9});" +
    "for(var i=0;i<p.length;i+=9){" +
    " var cr=[(p[i]+p[i+3]+p[i+6])/3+c[0],(p[i+1]+p[i+4]+p[i+7])/3+c[1],(p[i+2]+p[i+5]+p[i+8])/3+c[2]];" +
    " var ux=p[i+3]-p[i],uy=p[i+4]-p[i+1],uz=p[i+5]-p[i+2],vx=p[i+6]-p[i],vy=p[i+7]-p[i+1],vz=p[i+8]-p[i+2];" +
    " var nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;" +
    " var ar=0.5*Math.hypot(nx,ny,nz);" +
    " for(var a2=0;a2<axes.length;a2++){" +
    "  var ax=axes[a2],r=(ax.z!==undefined)?Math.hypot(cr[0]-ax.x,cr[1]-ax.y):(ax.x!==undefined?Math.hypot(cr[1]-ax.y,cr[2]-ax.z):Math.hypot(cr[0]-ax.x,cr[2]-ax.z));" +
    "  if(r<res[a2].minR) res[a2].minR=r;" +
    "  if(r<ax.r-0.25){ res[a2].in++; res[a2].area+=ar; }" +
    " }" +
    "}" +
    "return JSON.stringify({tris:d.t, holes:res});})()";
  var s = JSON.parse(R(js));
  s.axes = axes;
  return s;
}

/* ---------------- 1. 圆台 + 一个 Φ14 贯穿孔（用户原场景） ---------------- */
section("圆台 + 圆柱贯穿打孔（正平面）");
setup("frustum", { r: 22, rt: 12, h: 34 }, [{ type: "frontal", r: 7, z: 20 }]);
var s1 = holeStats([{ x: 0, y: 0, z: 1, r: 7 }]);
check("烘焙能出数据", s1 && s1.tris > 100, "tris=" + (s1 && s1.tris));
check("孔内没有残留三角面（旧版整片盖住）", s1.holes[0].in === 0, "孔内 " + s1.holes[0].in + " 面 / " + s1.holes[0].area.toFixed(1) + "mm²");
check("孔口确实被挖开（最近的面贴在 r=7 上）", s1.holes[0].minR > 6.7 && s1.holes[0].minR < 7.6, "最近三角面心 r=" + s1.holes[0].minR.toFixed(2));
check("高精度单孔面数低于60000保存上限的十分之一", s1.tris < R("CUSTOM_MAX_TRIS")/10, "tris=" + s1.tris);

/* ---------------- 2. 长方体 + 中心小孔（整个落在一个大三角形里） ---------------- */
section("长方体端面中心 Φ6 孔（孔比三角形小）");
setup("box", { w: 40, d: 40, h: 20 }, [{ type: "frontal", r: 3, z: 10 }]);
var s2 = holeStats([{ x: 0, y: 0, z: 1, r: 3 }]);
check("孔内没有残留三角面", s2.holes[0].in === 0, "孔内 " + s2.holes[0].in + " 面");
check("面数正常（不是把整面都细化）", s2.tris < 600, "tris=" + s2.tris);

/* ---------------- 2b. 长方体 + 方孔贯穿（方孔/矩形孔走同一条解析裁剪） ---------------- */
section("长方体 + 10×10 方孔贯穿");
setup("box", { w: 40, d: 40, h: 20 }, [{ type: "frontal", w: 10, h: 10, z: 10 }], "sq");
var sq = JSON.parse(R("(function(){var d=cmBakeData();var p=d.p,area=0,inside=0;" +
  "for(var i=0;i<p.length;i+=9){var a=[p[i],p[i+1],p[i+2]],b=[p[i+3],p[i+4],p[i+5]],e=[p[i+6],p[i+7],p[i+8]];" +
  "var ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=e[0]-a[0],vy=e[1]-a[1],vz=e[2]-a[2];" +
  "var nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;area+=0.5*Math.hypot(nx,ny,nz);" +
  "var cr=[(a[0]+b[0]+e[0])/3,(a[1]+b[1]+e[1])/3];" +
  "if(Math.max(Math.abs(cr[0]),Math.abs(cr[1]))<4.5) inside++;}" +
  "return JSON.stringify({tris:d.t, area:+area.toFixed(1), inside:inside});})()"));
check("方孔内没有残留三角面", sq.inside === 0, "孔内 " + sq.inside + " 面");
check("表面积 = 6400 - 2×100（两个方孔口）", Math.abs(sq.area - 6200) < 5, "area=" + sq.area);
check("面数很少（解析裁剪，不是细分碎片）", sq.tris < 120, "tris=" + sq.tris);

/* ---------------- 3. 两个相交的孔 ---------------- */
section("两个相交的贯穿孔（正平面 + 侧平面）");
setup("frustum", { r: 22, rt: 12, h: 34 }, [{ type: "frontal", r: 7, z: 20 }, { type: "lat", r: 6, x: 20 }]);
var s3 = holeStats([{ x: 0, y: 0, z: 1, r: 7 }, { y: 0, z: 0, x: 1, r: 6 }]);
check("孔1 内没有残留", s3.holes[0].in === 0, "孔内 " + s3.holes[0].in + " 面 / " + s3.holes[0].area.toFixed(1) + "mm²");
check("孔2 内没有残留", s3.holes[1].in === 0, "孔内 " + s3.holes[1].in + " 面 / " + s3.holes[1].area.toFixed(1) + "mm²");
check("高精度双孔面数低于60000保存上限的六分之一", s3.tris < R("CUSTOM_MAX_TRIS")/6, "tris=" + s3.tris);

/* ---------------- 4. 存成自建模型：孔要跟着进库、放回场景还是孔 ---------------- */
section("存为自建 → 放回场景");
setup("frustum", { r: 22, rt: 12, h: 34 }, [{ type: "frontal", r: 7, z: 20 }]);
R("window.ConeLabCustom.clearLibrary(); window.ConeLabCustom.clearPlaced(); window.ConeLabCustom.setOwner('cone');");
var saved = JSON.parse(R("JSON.stringify(window.ConeLabCustom.save(window.ConeLabCustom.bake(),'perm','带孔的圆台','cone'))"));
check("存库成功", !!saved && !!saved.id, saved && saved.id);
var rec = JSON.parse(R("JSON.stringify(customModels.filter(function(r){return r.id==='" + (saved && saved.id) + "';})[0]||null)"));
check("库里记录带几何", rec && rec.geo && rec.geo.p && rec.geo.p.length > 0, rec && rec.geo ? ("p=" + rec.geo.p.length) : "无");
/* 直接核对库里那份几何：孔内的面必须为 0 */
var chk = JSON.parse(R("(function(){var r=customModels.filter(function(x){return x.id==='" + (saved && saved.id) + "';})[0];var p=r.geo.p,c=r.geo.c,in1=0,minR=1e9;" +
  "for(var i=0;i<p.length;i+=9){var cr=[(p[i]+p[i+3]+p[i+6])/3+c[0],(p[i+1]+p[i+4]+p[i+7])/3+c[1],(p[i+2]+p[i+5]+p[i+8])/3+c[2]];" +
  "var rr=Math.hypot(cr[0],cr[1]); if(rr<minR)minR=rr; if(rr<6.75) in1++;}" +
  "return JSON.stringify({inHole:in1, minR:+minR.toFixed(2), tris:r.tris});})()"));
check("库里的模型孔内没有面（不是实心）", chk.inHole === 0, "孔内 " + chk.inHole + " 面 / 最近 r=" + chk.minR);
R("window.ConeLabCustom.place('" + saved.id + "')");
check("放到场景里成功", JSON.parse(R("JSON.stringify(window.ConeLabCustom.placed())")).length === 1);
R("window.ConeLabCustom.clearPlaced(); window.ConeLabCustom.clearLibrary();");

/* ---------------- 5. 解析裁剪的边界：孔外原样、跨孔被切、落在孔里整片丢 ---------------- */
section("解析裁剪只动孔附近");
setup("frustum", { r: 22, rt: 12, h: 34 }, [{ type: "frontal", r: 7, z: 20 }]);
var cl = JSON.parse(R("(function(){" +
  "var m=null;cellGroup.children.forEach(function(mm){if(m===null&&mm.userData.front!==false&&mm.visible!==false)m=mm;});" +
  "var sets=cmCylAnalytic(m.material.userData.cylU);" +
  "var V=function(x,y,z){return {p:new THREE.Vector3(x,y,z),n:null};};" +
  "function area(out){var s=0;out.forEach(function(t){var a=t[0].p,b=t[1].p,c=t[2].p;" +
    "var ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z,vx=c.x-a.x,vy=c.y-a.y,vz=c.z-a.z;" +
    "var nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;s+=0.5*Math.hypot(nx,ny,nz);});return s;}" +
  "function minR(out){var r=1e9;out.forEach(function(t){t.forEach(function(v){var d=Math.hypot(v.p.x,v.p.y);if(d<r)r=d;});});return r;}" +
  "var far=[],cross=[],inside=[];" +
  "cmSubtractConvex([V(60,-10,17),V(80,-10,17),V(70,10,17)], sets, far);" +
  "cmSubtractConvex([V(-9,0,17),V(9,0,17),V(0,9,17)], sets, cross);" +
  "cmSubtractConvex([V(-1,0,17),V(1,0,17),V(0,1,17)], sets, inside);" +
  "return JSON.stringify({far:far.length, cross:cross.length, crossArea:+area(cross).toFixed(1)," +
    "crossMinR:+minR(cross).toFixed(2), inside:inside.length});})()"));
check("远离孔的面原样保留", cl.far === 1, "far=" + cl.far);
check("跨孔的面被切开（旧版整片穿过孔口）", cl.cross > 1, "cross=" + cl.cross);
check("切开后不留碎片伸进孔里（顶点都在 r≥6.9）", cl.crossMinR > 6.9, "最近顶点 r=" + cl.crossMinR);
check("完全落在孔里的面整片丢弃", cl.inside === 0, "inside=" + cl.inside);
check("跨孔三角被挖掉一大块（面积 81 → 明显变小）", cl.crossArea < 60, "area=" + cl.crossArea);

console.log("\n结果：" + pass + " 通过，" + fail + " 失败");
process.exit(fail ? 1 : 0);
