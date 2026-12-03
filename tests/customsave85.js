'use strict';
const assert=require('assert');const {boot}=require('./boot');const app=boot(),R=s=>app.run(s);let checks=0;function ok(name,v){assert(v,name);console.log('PASS '+name);checks++;}
const store={};app.__window.localStorage.getItem=k=>store[k]||null;app.__window.localStorage.setItem=(k,v)=>store[k]=String(v);
R(`window.dense85=new THREE.TorusGeometry(30,6,64,256).toNonIndexed();window.data85=window.ConeLabCustom.geomData(window.dense85);`);
ok('32768 triangles retained',R('window.data85.t===32768'));
ok('all coordinates retained to 0.00002mm',R(`(function(){var a=window.dense85.attributes.position.array,d=window.data85;for(var i=0;i<a.length;i++)if(Math.abs(a[i]-d.p[i]-d.c[i%3])>0.00002)return false;return true;})()`));
R(`window.perm85=cmSaveGeometry(window.data85,'perm','完整圆环','cad');customModels=[];cmLoad();`);
ok('permanent save reload preserves mesh',R('customModels.length===1 && JSON.stringify(customModels[0].geo.p)===JSON.stringify(window.data85.p)'));
ok('reused geometry retains triangle count',R('cmGeomFromData(customModels[0].geo).attributes.position.count===32768*3'));
ok('aperture remains open and solid material closed',R(`(function(){function hits(x){var p=window.data85.p,n=0;for(var i=0;i<p.length;i+=9){var a=new THREE.Vector3(p[i],p[i+1],p[i+2]),b=new THREE.Vector3(p[i+3],p[i+4],p[i+5]),c=new THREE.Vector3(p[i+6],p[i+7],p[i+8]);if(new THREE.Ray(new THREE.Vector3(x,0.371,100),new THREE.Vector3(0,0,-1)).intersectTriangle(a,b,c,false,new THREE.Vector3()))n++;}return n;}return hits(0)===0 && hits(30)===2;})()`));
R(`window.limit85=Array.from({length:CUSTOM_MAX_TRIS},function(_,i){var x=(i%300)*2,y=Math.floor(i/300)*2;return [{p:new THREE.Vector3(x,y,0)},{p:new THREE.Vector3(x+1,y,0)},{p:new THREE.Vector3(x,y+1,0)}];});window.exact85=cmGeomData(window.limit85);`);
ok('60000 triangle boundary accepted intact',R('window.exact85.t===60000'));
ok('60001 triangles explicitly rejected',R(`(function(){try{cmGeomData(window.limit85.concat([window.limit85[0]]));return false;}catch(e){return /60001/.test(e.message)&&/60000/.test(e.message)&&/未保存/.test(e.message);}})()`));
ok('direct save cannot bypass limit',R(`cmSaveGeometry({t:60001,p:[]},'perm','bad','cad')===null && customModels.length===1`));
ok('saveVisible catches error and preserves library',R(`(function(){var old=cmBakeData;try{cmBakeData=function(){throw new Error('超过上限');};return window.ConeLabCustom.saveVisible('perm','bad')===null&&customModels.length===1;}finally{cmBakeData=old;}})()`));
app.__window.localStorage.setItem=()=>{throw Error('quota');};
ok('quota failure rolls back new automatic model',R(`cmAutoSave(window.data85,'quota85','cad')===null && customModels.length===1`));
// Partially overlapping coplanar triangles must not draw their internal seam.
R(`window.overlap85=new THREE.BufferGeometry();window.overlap85.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,10,0,0,0,10,0, 2,2,0,6,2,0,2,6,0],3));window.overlapEdges85=cmSolidEdges(window.overlap85,24);`);
ok('overlapping inner triangle seam suppressed',R('window.overlapEdges85.length===6'));
// Separate planar triangle has three real open boundaries.
ok('real open boundary retained',R(`(function(){var g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,10,0,0,0,10,0],3));return cmSolidEdges(g,24).length===6;})()`));

// Real ten-feature bracket captured from CADLab, including nonconforming BSP edges.
const zlib=require('zlib'),fs=require('fs'),path=require('path');
const bracket=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'fixtures/bracket15335.json.gz'))));
app.__window.fixture85=bracket;
R(`window.bracketGeo85=new THREE.BufferGeometry();window.bracketGeo85.setAttribute('position',new THREE.Float32BufferAttribute(window.fixture85,3));window.bracketData85=window.ConeLabCustom.geomData(window.bracketGeo85);`);
ok('real bracket retains all 15335 triangles',R('window.bracketData85.t===15335'));
ok('real bracket coordinates stay within 0.00002mm',R(`(function(){var a=window.fixture85,d=window.bracketData85;for(var i=0;i<a.length;i++)if(Math.abs(a[i]-d.p[i]-d.c[i%3])>0.00002)return false;return true;})()`));
R(`window.bracketEdges85=cmSolidEdges(cmGeomFromData(window.bracketData85),24);`);
console.log('Bracket edge segments',R('window.bracketEdges85.length/2'));
const edgeStats=JSON.parse(R(`JSON.stringify((function(){var e=window.bracketEdges85,c=window.bracketData85.c,bad=[],rim=0;for(var i=0;i<e.length;i+=2){var a=e[i].clone().add(new THREE.Vector3(c[0],c[1],c[2])),b=e[i+1].clone().add(new THREE.Vector3(c[0],c[1],c[2]));if(Math.abs(a.z)>0.0001||Math.abs(b.z)>0.0001||a.distanceTo(b)<0.2)continue;var boundary=false;for(var x of [-40,40])if(Math.abs(a.x-x)<0.001&&Math.abs(b.x-x)<0.001)boundary=true;for(var y of [-25,25])if(Math.abs(a.y-y)<0.001&&Math.abs(b.y-y)<0.001)boundary=true;for(var x of [-30,30])for(var y of [-15,15])if(Math.abs(Math.hypot(a.x-x,a.y-y)-3.5)<0.02&&Math.abs(Math.hypot(b.x-x,b.y-y)-3.5)<0.02){boundary=true;rim++;}if(!boundary)bad.push([a.toArray(),b.toArray()]);}return {bad:bad,rim:rim};})())`));
console.log('Bracket underside boundaries',JSON.stringify({fake:edgeStats.bad.length,rim:edgeStats.rim,samples:edgeStats.bad.slice(0,4)}));
ok('base underside has no radial triangulation lines',edgeStats.bad.length===0);
ok('installation hole rims still visible',edgeStats.rim>=16);


// Boot the actual CAD scripts to exercise display state and automatic coordinate conversion.
const vm=require('vm'),T=app.__ctx.THREE,OldControls=T.OrbitControls;
T.OrbitControls=function(object,dom){OldControls.call(this,object,dom);this.touches={ONE:T.TOUCH.ROTATE,TWO:T.TOUCH.DOLLY_PAN};this.mouseButtons={LEFT:T.MOUSE.ROTATE,MIDDLE:T.MOUSE.DOLLY,RIGHT:T.MOUSE.PAN};};T.OrbitControls.prototype=OldControls.prototype;
app.__window.THREE=T;app.__window.OrbitControls=T.OrbitControls;
const doc=app.__doc,oldGet=doc.getElementById.bind(doc);doc.getElementById=function(id){const found=oldGet(id);if(found)return found;function walk(e){if(e.id===id)return e;for(const c of e.children||[]){const r=walk(c);if(r)return r;}return null;}return walk(doc.body);};
const html=fs.readFileSync(path.join(__dirname,'../src/index.html'),'utf8'),scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);vm.runInContext(scripts[1],app.__ctx);const cadSource=scripts[2],cadEnd=cadSource.lastIndexOf('})();');vm.runInContext(cadSource.slice(0,cadEnd)+';globalThis.__CAD_RUN=function(c){return eval(c)};\n'+cadSource.slice(cadEnd),app.__ctx);
const CAD=s=>app.__ctx.__CAD_RUN(s),api=app.__window.CADLab;api.open();api.plane('top');const rect=api.add('rect',{x0:-40,y0:-25,x1:40,y1:25});api.extrude({end:8});api.sketch(false);api.select([]);
ok('locked model hides unselected sketch overlays',CAD('Object.keys(S.skGroups).filter(function(k){return k!=="__origin";}).length===0 && !S.skGroups.__origin.visible'));
api.select([rect]);ok('selecting a locked sketch restores its outline',CAD('Object.keys(S.skGroups).some(function(k){return k!=="__origin";})'));
api.sketch(true);api.select([]);ok('sketch drawing restores outlines and origin',CAD('Object.keys(S.skGroups).some(function(k){return k!=="__origin";}) && S.skGroups.__origin.visible'));
app.__window.localStorage.setItem=(k,v)=>store[k]=String(v);ok('CAD automatic save succeeds',api.autoSave());
ok('CAD automatic save changes Z-up into lab Y-up',R('(function(){var p=customModels[customModels.length-1].geo.p,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];p.forEach(function(v,i){lo[i%3]=Math.min(lo[i%3],v);hi[i%3]=Math.max(hi[i%3],v);});return Math.abs(hi[0]-lo[0]-80)<0.001&&Math.abs(hi[1]-lo[1]-8)<0.001&&Math.abs(hi[2]-lo[2]-50)<0.001;})()'));

console.log(checks+' checks passed');
