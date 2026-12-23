const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const window={};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../focus.js'),'utf8'),{window});
function track({modes=['continuous','manual'],range=true,ignore=false,ignoreDistance=false,reject=false,noConstraints=false,delay=null}={}){
 let state={focusMode:'continuous',focusDistance:2,zoom:2},constraints={advanced:[{zoom:2}]};const calls=[];
 const obj={readyState:'live',calls,getSettings:()=>({...state}),getCapabilities:()=>({focusMode:modes,...(range?{focusDistance:{min:0,max:10,step:.1}}:{}),zoom:{min:1,max:3,step:.1}}),getConstraints:noConstraints?undefined:()=>constraints,
  async applyConstraints(value){calls.push(value);if(delay)await delay();if(reject)throw Error('rejected');constraints=value;if(ignore)return;const exact=v=>v&&typeof v==='object'?v.exact:v;if(value.focusMode)state.focusMode=exact(value.focusMode);if(value.focusDistance&&!ignoreDistance)state.focusDistance=exact(value.focusDistance);for(const a of value.advanced||[])if(a.zoom!==undefined)state.zoom=a.zoom;}
 };return obj;
}
test('現在の距離で固定・手動調整・AF復帰。ズームは保持する',async()=>{
 const camera=track(),controller=window.PIBALFocus.create();controller.attach(camera);assert.equal(controller.snapshot().mode,'continuous');assert.equal(await controller.manual(),true);assert.equal(camera.calls[0].focusMode.exact,'manual');assert.equal(camera.calls[0].focusDistance.exact,2);assert.equal(controller.snapshot().mode,'manual');assert.equal(await controller.manual(4.26),true);assert.ok(Math.abs(controller.snapshot().distance-4.3)<1e-9);assert.equal(await controller.auto(),true);assert.equal(controller.snapshot().mode,'continuous');assert.equal(controller.snapshot().zoom,2);assert.ok(!('focusDistance' in camera.calls.at(-1)));
});
test('SafariがAPIを公開しない場合は手動操作非対応。固定成功と扱わない',async()=>{
 const camera=track({modes:[],range:false}),controller=window.PIBALFocus.create();controller.attach(camera);assert.equal(controller.snapshot().manual,false);assert.equal(controller.snapshot().range,null);assert.equal(await controller.manual(),false);assert.equal(camera.calls.length,0);assert.ok(controller.snapshot().message.includes('非対応'));
});
test('無視された制約・拒否・距離未反映は成功と扱わず実状態を返す',async()=>{
 for(const options of [{ignore:true},{ignoreDistance:true},{reject:true}]){const c=window.PIBALFocus.create();c.attach(track(options));assert.equal(await c.manual(7),false);assert.ok(c.snapshot().message.includes('反映できません'));assert.equal(c.snapshot().distance,2);}
});
test('距離レンジ非対応でも手動モードを確認できれば固定可。スライダーは無効',async()=>{
 const c=window.PIBALFocus.create();c.attach(track({range:false}));assert.equal(c.snapshot().range,null);assert.equal(await c.manual(),true);assert.equal(c.snapshot().mode,'manual');assert.equal(await c.manual(3),false);
});
test('1回AFだけのカメラも正しいモードで要求する',async()=>{
 const c=window.PIBALFocus.create();c.attach(track({modes:['single-shot'],range:false}));assert.equal(c.snapshot().autoMode,'single-shot');assert.equal(await c.auto(),true);assert.equal(c.snapshot().mode,'single-shot');
});
test('フォーカスとズームを直列化し、固定モードと位置を維持する',async()=>{
 const camera=track({noConstraints:true}),c=window.PIBALFocus.create();c.attach(camera);const focus=c.manual(5);const zoom=c.zoom(3);assert.equal(await focus,true);assert.equal(await zoom,true);assert.equal(camera.calls[1].focusMode.exact,'manual');assert.equal(camera.calls[1].focusDistance.exact,5);assert.equal(c.snapshot().mode,'manual');assert.equal(c.snapshot().distance,5);assert.equal(c.snapshot().zoom,3);
});
test('停止・再接続で古い適用結果が新しいカメラ状態を上書きしない',async()=>{
 let resolve;const pending=new Promise(r=>resolve=r),old=track({delay:()=>pending}),fresh=track(),c=window.PIBALFocus.create();c.attach(old);const operation=c.manual(8);await Promise.resolve();await Promise.resolve();c.attach(null);assert.equal(c.snapshot().active,false);c.attach(fresh);resolve();assert.equal(await operation,false);assert.equal(c.snapshot().mode,'continuous');assert.equal(c.snapshot().busy,false);assert.equal(c.snapshot().distance,2);
});

test('capabilities/settings取得が例外でもカメラ制御の判定を安全に非対応とする',()=>{
 const c=window.PIBALFocus.create();c.attach({readyState:'live',getCapabilities(){throw Error('unsupported');},getSettings(){throw Error('unsupported');},applyConstraints:async()=>{}});assert.equal(c.snapshot().active,true);assert.equal(c.snapshot().manual,false);assert.equal(c.snapshot().range,null);
});
