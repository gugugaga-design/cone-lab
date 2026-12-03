/* 参数化草图验证回归：node tests/parametric81.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const { boot } = require("./boot");
const { FakeEl } = require("./dom");
function bootPrecision(){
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

return {app,api:app.__window.CADLab,run:code=>app.__ctx.__CAD_RUN(code)};
}
module.exports=Object.assign({bootPrecision},bootPrecision());
