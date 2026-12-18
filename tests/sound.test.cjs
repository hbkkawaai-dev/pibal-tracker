// node --test tests/sound.test.cjs
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../sound.js'),'utf8');
function setup({supported=true}={}){
 const notes=[],cues=[],messages=[];let visible=true;
 class Audio {constructor(){this.state='running';this.currentTime=0;this.destination={};}async resume(){}createOscillator(){const note={};notes.push(note);return {frequency:{setValueAtTime:f=>note.frequency=f},connect(){},disconnect(){},start:t=>note.start=t,stop:t=>note.stop=t};}createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){}};}}
 const window={AudioContext:supported?Audio:undefined};vm.runInNewContext(source,{window,document:{hidden:false}});
 const audio=window.PIBALAudio.create({status:x=>messages.push(x),cue:x=>cues.push(x),isVisible:()=>visible});
 return {audio,notes,cues,messages,hide:()=>visible=false};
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
