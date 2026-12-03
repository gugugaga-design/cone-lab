/* 交线与相贯线封闭性专项回归
   覆盖：
   1. 相贯示例（cylcyl 1~5、cylbox 1~5）全部相贯线闭环且 TubeGeometry 无 NaN
   2. 部件跨面/跨缝/半球平底盘/槽平唇/棱锥底面拼接闭环
   3. 主立体 × 9 种相贯体 penetrationCurves 全部闭环
   4. 交线（buildXlines / conicLoops / ensureCurves）：半球侧垂面（悬空闭环与切底闭环）、
      圆锥（椭圆/过锥尖/切底双曲线）、圆柱/空心圆柱（全环/切端面/双环）、多面体与平放圆柱全部闭合
   运行: node tests/loop_closure91.js */
"use strict";
const { boot } = require("./boot");
const app = boot();

let pass = 0, fail = 0;
function check(name, cond, detail){
  if(cond){ pass++; console.log("  PASS  " + name + (detail ? "   [" + detail + "]" : "")); }
  else { fail++; console.log("  FAIL  " + name + (detail ? "   [" + detail + "]" : "")); }
}
function section(t){ console.log("\n=== " + t + " ==="); }

section("1. 相贯示例（圆柱与圆柱 / 圆柱与长方体）全闭环");
["cylcyl", "cylbox"].forEach(function(key){
  const cnt = app.run("DEMOS." + key + ".cases.length");
  for(let ci = 0; ci < cnt; ci++){
    const r = app.run(`(function(){
      showDemo("${key}", ${ci});
      var chains = partPairCurves(0, 1);
      var openChains = chains.filter(function(c){ return c.length < 3 || c[0].distanceTo(c[c.length-1]) > 1e-4; }).length;
      var tubes = 0, openTubes = 0, nanVerts = 0;
      partGroup.traverse(function(ch){
        if(ch.userData && ch.userData.cid){
          tubes++;
          var p = ch.userData.pts;
          if(!p || p.length < 3 || p[0].distanceTo(p[p.length-1]) > 1e-4) openTubes++;
          var pos = ch.geometry && ch.geometry.attributes && ch.geometry.attributes.position;
          if(pos) for(var k=0;k<pos.array.length;k++) if(!isFinite(pos.array[k])) nanVerts++;
        }
      });
      return { name: DEMOS["${key}"].cases[${ci}].name, chains:chains.length, openChains:openChains, tubes:tubes, openTubes:openTubes, nanVerts:nanVerts };
    })()`);
    check(key + " " + r.name + " 相贯线闭环且无 NaN",
          r.chains > 0 && r.openChains === 0 && r.tubes === r.chains && r.openTubes === 0 && r.nanVerts === 0,
          "chains=" + r.chains + " open=" + r.openChains + "/" + r.openTubes + " nan=" + r.nanVerts);
  }
});

section("2. 部件跨底盘/跨缝闭环（半球平底、圆锥底面、槽平唇）");
const partCross = app.run(`(function(){
  applyShape("lab"); parts.length=0; cyls.length=0; faces.length=0; showCurves=true;
  addPart("hemi"); addPart("box");
  parts[0].r=24; parts[0].type="horiz"; parts[0].x=0; parts[0].y=0; parts[0].z=0;
  parts[1].w=60; parts[1].d=60; parts[1].h=10; parts[1].type="horiz"; parts[1].x=0; parts[1].y=0; parts[1].z=0;
  buildParts();
  var hChains = partPairCurves(0, 1);
  var hOpen = hChains.filter(function(c){ return c[0].distanceTo(c[c.length-1]) > 1e-4; }).length;

  parts.length=0;
  addPart("slot"); addPart("cyl");
  parts[0].w=30; parts[0].d=40; parts[0].h=20; parts[0].type="horiz"; parts[0].x=0; parts[0].y=0; parts[0].z=0;
  parts[1].r=10; parts[1].h=60; parts[1].type="horiz"; parts[1].x=0; parts[1].y=-5; parts[1].z=0;
  buildParts();
  var sChains = partPairCurves(0, 1);
  var sOpen = sChains.filter(function(c){ return c[0].distanceTo(c[c.length-1]) > 1e-4; }).length;
  return { hN:hChains.length, hOpen:hOpen, sN:sChains.length, sOpen:sOpen };
})()`);
check("半球含平底盘相贯闭环", partCross.hN > 0 && partCross.hOpen === 0, JSON.stringify(partCross));
check("槽含平唇相贯闭环", partCross.sN > 0 && partCross.sOpen === 0, JSON.stringify(partCross));

section("3. 主立体 × 9 种相贯体 penetrationCurves 全闭环");
const penRes = app.run(`(function(){
  var shapes = ["cone","hemi","frustum5","prism5","pyr3","cyl","cylz","hcyl"];
  var cuts = ["cyl","sq","rect","sphere","hemi","cone","frustum","pyr3","slot"];
  var total = 0, open = 0, worst = [];
  shapes.forEach(function(sh){
    cuts.forEach(function(cs){
      applyShape(sh); parts.length=0; cyls.length=0; faces.length=0;
      cutShape=cs; cutHole=false; addCyl("frontal");
      var c = cyls[0]; c.on=true; c.hole=false; c.x=0; c.y=0; c.z=0;
      if(cs==="sq"){ c.w=24; c.h=24; c.len=28; }
      else if(cs==="rect"){ c.w=28; c.h=16; c.len=28; }
      else { c.r=14; c.len=28; }
      var ch = penetrationCurves(c);
      ch.forEach(function(p){
        total++;
        var d = p[0].distanceTo(p[p.length-1]);
        if(d > 1e-4){ open++; worst.push(sh+"/"+cs+":"+d.toFixed(3)); }
      });
    });
  });
  return { total:total, open:open, worst:worst };
})()`);
check("72 组相贯体组合全部闭环", penRes.total >= 50 && penRes.open === 0, JSON.stringify(penRes));

section("4. 交线（模型与面）闭环图检查");
const xRes = app.run(`(function(){
  var shapes = ["cone","hemi","frustum5","prism5","pyr3","cyl","cylz","hcyl"];
  var planes = [
    ["horiz",0,0],["frontal",0,0],["lat",0,0],
    ["fv",30,0],["pv",30,0],["lv",30,0],["lv",30,10],["lv",60,-10]
  ];
  var total = 0, bad = [];
  shapes.forEach(function(sh){
    planes.forEach(function(pl){
      applyShape(sh); parts.length=0; cyls.length=0; faces.length=0; showXlines=true;
      faces.push({type:pl[0], ang:pl[1], x:0, y:pl[2], z:0, on:true, flip:false});
      buildXlines();
      var segs = [];
      if(xlineGroup) xlineGroup.children.forEach(function(ln){
        var p = ln.userData && ln.userData.pts;
        if(p && p.length >= 2) segs.push([p[0].toArray(), p[p.length-1].toArray()]);
      });
      if(!segs.length) return;
      total++;
      var pts = []; segs.forEach(function(s){ pts.push(s[0], s[1]); });
      var odd = 0;
      pts.forEach(function(p){
        var deg = 0;
        pts.forEach(function(q){ if(Math.hypot(p[0]-q[0], p[1]-q[1], p[2]-q[2]) < 1e-3) deg++; });
        if(deg % 2 !== 0) odd++;
      });
      if(odd > 0) bad.push(sh+"/"+pl.join(",")+":odd="+odd);
    });
  });
  // 额外检查截图2：半球 + 侧垂面30°(y=10) 单条闭合圆弧 & y=0(切底闭合) & 圆锥过锥尖
  applyShape("hemi"); faces.length=0; showXlines=true;
  faces.push({type:"lv", ang:30, x:0, y:10, z:0, on:true, flip:false});
  buildXlines();
  var hemi10 = xlineGroup.children.map(function(ln){
    var p = ln.userData.pts;
    return { n:p.length, dEnd:p[0].distanceTo(p[p.length-1]), cls:classifyCurve(p, true) };
  });

  faces[0].y = 0; buildXlines();
  var hemi0 = xlineGroup.children.map(function(ln){
    var p = ln.userData.pts;
    return { n:p.length, cls:classifyCurve((ln.userData.classifyPts||p), true) };
  });

  applyShape("cone"); faces.length=0; showXlines=true;
  var a80 = -80*DEG, nvy80 = Math.cos(a80);
  faces.push({type:"lv", ang:-80, x:0, y:H/2, z:0, on:true, flip:false});
  buildXlines();
  var coneApex = xlineGroup.children.map(function(ln){
    var p = ln.userData.pts;
    return { n:p.length, dEnd:p[0].distanceTo(p[p.length-1]) };
  });
  return { total:total, bad:bad, hemi10:hemi10, hemi0:hemi0, coneApex:coneApex };
})()`);
check("8 立体 × 8 截平面全部构成闭合偶度环", xRes.total >= 50 && xRes.bad.length === 0, JSON.stringify(xRes.bad));
check("截图2：半球+侧垂面30°(y=10) 闭合且判为圆弧",
      xRes.hemi10.length === 1 && xRes.hemi10[0].dEnd < 1e-6 && xRes.hemi10[0].cls === "圆弧",
      JSON.stringify(xRes.hemi10));
check("半球+侧垂面30°(y=0) 弧线+底弦闭合且可判为圆弧",
      xRes.hemi0.length === 2 && xRes.hemi0.every(function(x){ return x.cls === "圆弧"; }),
      JSON.stringify(xRes.hemi0));
check("圆锥过锥尖退化截面转为闭合三角形",
      xRes.coneApex.length === 1 && xRes.coneApex[0].dEnd < 1e-6,
      JSON.stringify(xRes.coneApex));

console.log("\n=========================================");
console.log("  PASS " + pass + "   FAIL " + fail);
console.log("=========================================");
process.exit(fail ? 1 : 0);
