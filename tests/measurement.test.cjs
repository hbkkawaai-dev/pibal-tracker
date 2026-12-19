// node --test tests/*.test.cjs
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const script=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function setup(){
 let now=0,interval=null;const elements={},soundTimes=[];
 function element(){return {value:'0',textContent:'',innerHTML:'',disabled:false,appendChild(){},setAttribute(){},click(){this.onclick?.();}};}
 const document={hidden:false,getElementById:id=>elements[id]??=(element()),addEventListener(){},createElement:element,createElementNS:element};
 const audio={configure(){},begin(){},arm(){},cancel(){},tick:t=>soundTimes.push(t)};
 const window={PIBALAudio:{create:()=>audio},addEventListener(){}};
 const context=vm.createContext({document,window,performance:{now:()=>now},setInterval:fn=>(interval=fn,1),clearInterval:()=>interval=null,Date,URL,Blob});vm.runInContext(fs.readFileSync(path.join(__dirname,'../heading.js'),'utf8'),context);vm.runInContext(script,context);
 const run=s=>vm.runInContext(s,context);
 return {run,document,soundTimes,rows:()=>JSON.parse(run('JSON.stringify(rows)')),time:t=>now=t*1000,tick:t=>{now=t*1000;interval?.();},start:()=>run("$('start').onclick()"),stop:()=>run("$('stop').onclick()"),reset:()=>run("$('reset').onclick()")};
}
test('開始時に記録せず10・20・30秒の角度だけ記録、音にも同じ時刻を渡す',()=>{
 const s=setup();s.start();for(const t of [0,1,7,8,9,9.99])s.tick(t);assert.equal(s.rows().length,0);
 s.run("handle({alpha:0,beta:135,gamma:0,webkitCompassHeading:90,webkitCompassAccuracy:1})");s.tick(10);s.tick(10.1);s.tick(19.99);s.tick(20);s.tick(30);
 assert.deepEqual(s.rows().map(r=>Number(r.elapsed_s)),[10,20,30]);assert.equal(s.rows()[0].heading_deg,'90.000');assert.equal(s.rows()[0].elevation_deg,'45.000');assert.equal(s.soundTimes.at(-1),30);
});
test('停止・再開は最初の開始の10秒境界を維持し、消去で新しい観測になる',()=>{
 const s=setup();s.start();s.tick(10);s.time(15);s.stop();s.time(17);s.start();s.tick(20);s.time(25);s.stop();s.time(35);s.start();s.tick(40);
 assert.deepEqual(s.rows().map(r=>Number(r.elapsed_s)),[10,20,40]);s.reset();s.start();s.tick(49);assert.equal(s.rows().length,0);s.tick(50);assert.deepEqual(s.rows().map(r=>Number(r.elapsed_s)),[10]);
});
test('遅延・非表示の記録を現在の角度で埋めず、正常な次の境界で再開',()=>{
 const s=setup();s.start();s.tick(10.8);s.tick(11);assert.equal(s.rows().length,0);s.tick(20);s.document.hidden=true;s.tick(30);s.document.hidden=false;s.tick(31);s.tick(40);
 assert.deepEqual(s.rows().map(r=>Number(r.elapsed_s)),[20,40]);
});
test('背面カメラの仰角は縦・左90度の姿勢で同じ値を返す',()=>{
 const s=setup();for(const [expected,portraitBeta,leftGamma] of [[0,90,90],[30,120,60],[60,150,30],[90,180,0]]){
  s.run(`handle({alpha:0,beta:${portraitBeta},gamma:0,webkitCompassHeading:90,webkitCompassAccuracy:1})`);assert.ok(Math.abs(s.run('current.elevation')-expected)<1e-8);
  s.run(`handle({alpha:270,beta:180,gamma:${leftGamma},webkitCompassHeading:90,webkitCompassAccuracy:1})`);assert.ok(Math.abs(s.run('current.elevation')-expected)<1e-8);
 }
});

test('一覧・CSVは標準60秒、10秒への切替で内部データを失わない',()=>{
 const s=setup();s.start();for(let t=10;t<=120;t+=10)s.tick(t);
 assert.deepEqual(JSON.parse(s.run('JSON.stringify(outputRows().map(r=>Number(r.elapsed_s)))')),[60,120]);assert.equal(s.rows().length,12);
 s.run("$('dataInterval').value='10';$('dataInterval').onchange()");assert.equal(s.run('outputRows().length'),12);assert.equal(s.rows().length,12);
 s.run("$('dataInterval').value='60';$('dataInterval').onchange()");assert.equal(s.run('outputRows().length'),2);
});
test('60秒境界の欠測を70秒のデータで代用しない',()=>{
 const s=setup();s.start();for(const t of [10,20,30,40,50,60.8,70,80,90,100,110,120])s.tick(t);
 assert.deepEqual(JSON.parse(s.run('JSON.stringify(outputRows().map(r=>Number(r.elapsed_s)))')),[120]);
});

test('左90°の補正値を画面と記録に共通適用し、rawと校正条件も保存',()=>{
 const s=setup();s.run("window.innerWidth=393;window.innerHeight=852;$('layoutMode').value='landscape-left';$('headingSmoothing').checked=true");
 s.run("handle({alpha:0,beta:135,gamma:0,webkitCompassHeading:45,webkitCompassAccuracy:2})");assert.equal(s.run("$('heading').textContent"),'135.0°');s.start();s.tick(10);
 const r=s.rows()[0];assert.equal(r.heading_deg,'135.000');assert.equal(r.raw_heading_deg,45);assert.equal(r.mode_heading_correction_deg,90);assert.equal(r.heading_offset_deg,0);assert.equal(r.heading_smoothing,true);
 s.run("$('layoutMode').value='auto';update()");assert.equal(s.run("$('heading').textContent"),'45.0°');
});
test('既知方位に校正でき、解除しても横持ち補正は残る。古いデータで校正しない',()=>{
 const s=setup();s.run("window.innerWidth=393;window.innerHeight=852;$('layoutMode').value='landscape-left'");s.run("handle({beta:135,gamma:0,webkitCompassHeading:40,webkitCompassAccuracy:3})");
 s.run("$('referenceHeading').value='135';$('calibrateHeading').onclick()");assert.equal(s.run("$('heading').textContent"),'135.0°');assert.equal(Number(s.run("$('offset').value")),5);
 s.run("$('clearHeadingCalibration').onclick()");assert.equal(s.run("$('heading').textContent"),'130.0°');s.time(3);s.run("$('referenceHeading').value='140';$('calibrateHeading').onclick()");assert.equal(Number(s.run("$('offset').value")),0);assert.ok(s.run("$('calibrationStatus').textContent").includes('新しい方位'));
});
test('欠測方位を北0°として測風計算せず、有効な0°は採用する',()=>{
 const s=setup();s.run("$('ascent').value='100';rows=[{elapsed_s:'60',heading_deg:'',elevation_deg:'45'},{elapsed_s:'120',heading_deg:'',elevation_deg:'45'}];sheet()");assert.ok(s.run("$('chartInfo').textContent").includes('有効な観測データがありません'));
 s.run("rows=[{timestamp:'2026-01-01T00:00:00Z',elapsed_s:'60',heading_deg:'0',elevation_deg:'45'},{elapsed_s:'120',heading_deg:'0',elevation_deg:'45'}];sheet()");assert.ok(s.run("$('chartInfo').textContent").includes('外側の円'));
});
