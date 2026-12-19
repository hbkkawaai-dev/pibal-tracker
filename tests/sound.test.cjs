// node --test tests/sound.test.cjs
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../sound.js'),'utf8');
function setup({supported=true,failResume=false}={}){
 const notes=[],cues=[],messages=[],gains=[];let visible=true;
 class Audio {
  constructor(){this.state='running';this.currentTime=0;this.destination={};}
  async resume(){if(failResume)throw Error('denied');}
  createOscillator(){const note={};notes.push(note);return {set type(v){note.type=v;},frequency:{setValueAtTime:f=>note.frequency=f},connect(){},disconnect(){},start:t=>note.start=t,stop:t=>note.stop=t};}
  createGain(){const events=[];gains.push(events);return {gain:{setValueAtTime:(...v)=>events.push(['set',...v]),linearRampToValueAtTime:(...v)=>events.push(['linear',...v])},connect(){},disconnect(){}};}
 }
 const window={AudioContext:supported?Audio:undefined};vm.runInNewContext(source,{window,document:{hidden:false}});
 const audio=window.PIBALAudio.create({status:x=>messages.push(x),cue:x=>cues.push(x),isVisible:()=>visible});
 return {audio,notes,cues,messages,gains,api:window.PIBALAudio,hide:()=>visible=false};
}
test('10秒前チャイムと3・2・1・0の確定音をB音色で再生',async()=>{
 const {audio,notes,gains,api}=setup();await audio.arm();audio.begin(0);for(const t of [50,57,58,59,60])audio.tick(t);
 assert.equal(notes.length,6);const midi=[76,72,60,60,60,72],duration=[.7,.7,.2,.2,.2,1.5];
 notes.forEach((n,i)=>{assert.equal(n.type,'sine');assert.ok(Math.abs(n.frequency-440*2**((midi[i]-69)/12))<1e-8);assert.ok(Math.abs(n.stop-n.start-duration[i]-.01)<1e-8);assert.deepEqual(gains[i],[['set',0,n.start],['linear',.4*.28,n.start+.012],['set',.4*.28,n.start+duration[i]-.06],['linear',0,n.start+duration[i]]]);});
 assert.equal(api.settings.period_s,60);assert.equal(notes[1].start-notes[0].start,.4);assert.equal(api.settings.masterVolume,.4);assert.ok(Object.isFrozen(api.settings));assert.equal(audio.preview,undefined);assert.equal(api.presets,undefined);
});
test('50・57・58・59・60秒だけ通知し、次の60秒周期も重複しない',async()=>{
 const {audio,notes,cues}=setup();await audio.arm();audio.begin(0);for(let i=0;i<=2400;i++)audio.tick(i/20);
 assert.deepEqual(cues,['10秒前','3秒前','2秒前','1秒前','0秒','10秒前','3秒前','2秒前','1秒前','0秒']);assert.equal(notes.length,12);
});
test('遅れた合図は一括再生せず現在の境界だけ通知',async()=>{
 const {audio,cues}=setup();await audio.arm();audio.begin(0);audio.tick(59.8);assert.deepEqual(cues,[]);audio.tick(120.01);assert.deepEqual(cues,['0秒']);audio.tick(120.1);assert.equal(cues.length,1);
});
test('OFF・非表示、再開と停止時の取り消し',async()=>{
 const {audio,cues,notes,hide}=setup();await audio.arm();audio.begin(0);audio.configure({enabled:false});audio.tick(50);assert.equal(cues.length,0);audio.configure({enabled:true});audio.begin(58.5);audio.tick(58.6);assert.equal(cues.length,0);audio.tick(59);assert.equal(cues.length,1);audio.cancel();assert.ok(notes.every(n=>n.stop===undefined));hide();audio.tick(60);assert.equal(cues.length,1);
});
test('音量0は無音、通常音量へ戻せる',async()=>{
 const {audio,notes,gains}=setup();await audio.arm();audio.begin(0);audio.configure({volume:0});audio.tick(50);assert.equal(notes.length,0);audio.configure({volume:.5});audio.tick(57);assert.equal(notes.length,1);assert.equal(gains[0][1][1],.5*.28);
});
test('API非対応と再生準備失敗をエラー表示し例外を漏らさない',async()=>{
 for(const options of [{supported:false},{failResume:true}]){const {audio,notes,messages}=setup(options);assert.equal(await audio.arm(),false);assert.ok(messages.some(x=>x.startsWith('音通知:')));assert.equal(notes.length,0);}
});
