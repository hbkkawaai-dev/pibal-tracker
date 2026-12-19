const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const window={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../heading.js'),'utf8'),{window});const heading=window.PIBALHeading;
test('報告された225°→315°の修正: 左90°・縦画面だけ+90°',()=>{
 assert.equal(heading.modeCorrection('landscape-left',393,852),90);assert.equal(heading.modeCorrection('auto',393,852),0);assert.equal(heading.modeCorrection('landscape-left',852,393),0);assert.equal(heading.modeCorrection('auto',852,393),0);
 const correctedAzimuth=heading.correct(45,90,0);const windFrom=(correctedAzimuth+180)%360;assert.equal(windFrom,315);assert.equal(heading.correct(300,90,0),30);assert.equal(heading.correct(45,90,-5),130);assert.equal(heading.correct(null,90),null);
});
test('0°/360°境界の微小ノイズを抑え、180°へ平均しない',()=>{
 const filter=heading.createFilter();const raw=[],smooth=[];
 for(let i=0;i<100;i++){const input=i%2?.8:359.2;const output=filter.push(input,i*20,'ios');if(i>20){raw.push(heading.difference(input,0));smooth.push(heading.difference(output,0));}assert.ok(Math.abs(heading.difference(output,0))<2);}
 const rms=values=>Math.sqrt(values.reduce((a,b)=>a+b*b,0)/values.length);assert.ok(rms(smooth)<rms(raw)*.7);
});
test('素早い追跡で平滑化の遅れはrawから1°以内。飛び・欠測・ソース変更で再初期化',()=>{
 const filter=heading.createFilter();for(let i=0;i<100;i++){const raw=i*2%360;assert.ok(Math.abs(heading.difference(filter.push(raw,i*20,'ios'),raw))<=1.000001);}
 assert.equal(filter.push(90,2100,'new'),90);assert.equal(filter.push(270,2120,'new'),270);assert.equal(filter.push(273,4000,'new'),273);assert.equal(filter.push(null,4020,'new'),null);assert.equal(filter.push(80,4040,'new'),80);
});
