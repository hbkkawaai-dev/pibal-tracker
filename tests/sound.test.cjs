// node --test tests/sound.test.cjs
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../sound.js'),'utf8');
function setup({supported=true}={}){
 const notes=[],cues=[],messages=[],gains=[];let visible=true;
 class Audio {constructor(){this.state='running';this.currentTime=0;this.destination={};}async resume(){}createOscillator(){const note={};notes.push(note);return {frequency:{setValueAtTime:f=>note.frequency=f},connect(){},disconnect(){},start:t=>note.start=t,stop:t=>note.stop=t};}createGain(){const events=[];gains.push(events);return {gain:{setValueAtTime:(...v)=>events.push(['set',...v]),linearRampToValueAtTime:(...v)=>events.push(['linear',...v]),exponentialRampToValueAtTime:(...v)=>events.push(['exponential',...v])},connect(){},disconnect(){}};}}
 const window={AudioContext:supported?Audio:undefined};vm.runInNewContext(source,{window,document:{hidden:false}});
 const audio=window.PIBALAudio.create({status:x=>messages.push(x),cue:x=>cues.push(x),isVisible:()=>visible});
 audio.configure({preset:'clear'});
 return {audio,notes,cues,messages,gains,api:window.PIBALAudio,hide:()=>visible=false};
}
test('50,57,58,59,60秒、次の60秒周期と重複防止',async()=>{
 const {audio,notes,cues}=setup();await audio.arm();audio.begin(0);
 for(let i=0;i<=2400;i++)audio.tick(i/20);
 assert.deepEqual(cues,['10秒前','3秒前','2秒前','1秒前','0秒','10秒前','3秒前','2秒前','1秒前','0秒']);assert.equal(notes.length,12);
 assert.ok(Math.abs(notes[0].stop-.29)<1e-8);assert.ok(Math.abs(notes[1].start-.3)<1e-8);assert.ok(Math.abs(notes[5].stop-.66)<1e-8);
});
test('遅れた通知の一括再生をせず、復帰先の境界のみ通知',async()=>{
 const {audio,cues}=setup();await audio.arm();audio.begin(0);audio.tick(59.8);assert.deepEqual(cues,[]);audio.tick(120.01);assert.deepEqual(cues,['0秒']);audio.tick(120.1);assert.equal(cues.length,1);
});
test('OFF・非表示は無音。再開時に経過分を再生しない',async()=>{
 const {audio,cues,hide}=setup();await audio.arm();audio.begin(0);audio.configure({enabled:false});audio.tick(50);assert.equal(cues.length,0);audio.configure({enabled:true});audio.begin(58.5);audio.tick(58.6);assert.equal(cues.length,0);audio.tick(59);assert.equal(cues.length,1);hide();audio.tick(60);assert.equal(cues.length,1);
});
test('3候補の試聴、長短音、取消',async()=>{
 const first=[];
 for(const key of ['clear','soft','bright']){const {audio,notes}=setup();await audio.preview(key);assert.equal(notes.length,6);first.push(notes[0].frequency);assert.equal(notes[5].start,4.2);assert.ok(Math.abs(notes[5].stop-4.86)<1e-8);audio.cancel();assert.ok(notes.every(n=>n.stop===undefined));}
 assert.equal(new Set(first).size,3);
});
test('許可待ち中の試聴停止で後から鳴らさない・API非対応',async()=>{
 const {audio,notes}=setup();const pending=audio.preview('clear');audio.cancel();await pending;assert.equal(notes.length,0);
 const missing=setup({supported:false});assert.equal(await missing.audio.arm(),false);missing.audio.begin(0);missing.audio.tick(50);assert.equal(missing.notes.length,0);assert.ok(missing.messages.some(x=>x.includes('対応')));
});

test('ピアノ風: 4音を独立指定し、倍音・減衰・音量を再現できる',async()=>{
 const {audio,notes,gains,api}=setup();
 const custom={pin:{midi:60,duration_s:1,gain:.5},pon:{midi:64,duration_s:.8,gain:.7},count:{midi:67,duration_s:.2,gain:.8},zero:{midi:72,duration_s:1.5,gain:1},chimeGap_s:.4};
 audio.configure({preset:'custom',custom,volume:.4});await audio.preview('custom');
 assert.equal(notes.length,24);assert.ok(Math.abs(notes[0].frequency-api.frequency(60))<1e-8);assert.equal(notes[4].start,.4);assert.ok(Math.abs(notes[4].frequency-api.frequency(64))<1e-8);assert.ok(Math.abs(notes[8].frequency-api.frequency(67))<1e-8);assert.ok(Math.abs(notes[20].frequency-api.frequency(72))<1e-8);assert.equal(notes[0].stop,1.01);
 assert.ok(gains.every(g=>g.some(e=>e[0]==='exponential')));
 const amplitude=gains.slice(0,4).reduce((sum,g)=>sum+g.find(e=>e[0]==='linear')[1],0);assert.ok(Math.abs(amplitude-.056)<1e-8);
 const spec=JSON.parse(JSON.stringify(api.makeSpec(custom,.4)));assert.deepEqual(spec.notes,custom);assert.equal(spec.timbre.id,'piano-soft-v1');assert.equal(spec.masterVolume,.4);assert.equal(spec.timing.period_s,60);
});
test('単音試聴と無音設定、上限下限と不正な下書きの正規化',async()=>{
 const {audio,notes,api}=setup();audio.configure({custom:{pin:{midi:200,duration_s:99,gain:99},pon:{midi:-50,duration_s:0,gain:-1},count:{midi:NaN,duration_s:Infinity,gain:NaN}}});
 const n=api.normalizeCustom({pin:{midi:200,duration_s:99,gain:99},pon:{midi:-50,duration_s:0,gain:-1}});assert.equal(n.pin.midi,96);assert.equal(n.pin.duration_s,2);assert.equal(n.pin.gain,1);assert.equal(n.pon.midi,48);assert.equal(n.pon.duration_s,.08);assert.equal(n.pon.gain,0);
 await audio.preview('custom','pin');assert.equal(notes.length,4);audio.configure({custom:{zero:{gain:0}}});await audio.preview('custom','zero');assert.equal(notes.length,4);assert.equal(api.normalizeCustom(null).pin.midi,76);
});
