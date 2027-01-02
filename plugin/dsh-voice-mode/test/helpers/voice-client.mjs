// 编译真 client/bus/播放引擎，仅在测试 bundle 导出闭包工厂；浏览器设备边界由桩提供。
import { build } from 'esbuild'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

/**
 * 为测试台提供宿主公开的同步输入读取路径（ctx.sessions.scope → conversation.input.for(state.getSnapshot)）。
 * getSnapshot(sessionId) 返回完整 InputState；同一会话的 facade 缓存稳定，token 才有身份意义。
 */
export function liveInputCtx(getSnapshot, { allowSession, subscribe } = {}) {
  const facades = new Map()
  const scopes = new Map()
  const facadeFor = (sid) => {
    if (!facades.has(sid)) {
      facades.set(sid, {
        state: {
          getSnapshot: () => getSnapshot(sid),
          subscribe: (fn) => subscribe?.(sid, fn) ?? (() => {}),
        },
      })
    }
    return facades.get(sid)
  }
  return {
    ctx: {
      sessions: {
        scope: (sid) => {
          if (allowSession && !allowSession(sid)) return undefined
          if (!scopes.has(sid)) scopes.set(sid, { __sid: sid })
          return scopes.get(sid)
        },
      },
      get: (name) => name === 'conversation'
        ? { input: { for: (actx) => facadeFor(actx?.__sid ?? 'A') } }
        : undefined,
    },
    facadeFor,
  }
}

export function makeFakeAudioContext(beforeDecode) {
  const srcs = []
  class FakeAudioContext {
    currentTime = 0
    destination = {}
    outputLatency = 0
    createGain() { return { gain: { value: 1, cancelScheduledValues() {}, setTargetAtTime() {} }, connect() {} } }
    createAnalyser() { return { fftSize: 256, connect() {}, getFloatTimeDomainData() {} } }
    createBufferSource() {
      const s = { buffer: null, onended: null, stopped: false, connect() {}, start() {}, stop() { this.stopped = true } }
      srcs.push(s)
      return s
    }
    async decodeAudioData() {
      if (beforeDecode) await beforeDecode()
      return { duration: 0.5, sampleRate: 16000, getChannelData: () => new Float32Array(16) }
    }
    resume() { return Promise.resolve() }
  }
  return { FakeAudioContext, srcs }
}

export async function voiceClient(stubs = {}, busOpts = {}) {
  const tmp=mkdtempSync(join(tmpdir(),'voice-client-')), requests=[], audios=[], sources=[]
  globalThis.sessionStorage={getItem:()=> 'tab',setItem(){}}
  globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}}
  globalThis.location={origin:'http://localhost'}
  const windowEvents=new Map()
  globalThis.window={addEventListener(k,fn){if(!windowEvents.has(k))windowEvents.set(k,new Set());windowEvents.get(k).add(fn)},removeEventListener(k,fn){windowEvents.get(k)?.delete(fn)},getSelection:()=>null}
  const documentEvents = new EventTarget()
  globalThis.document={createElement:()=>({remove(){}}),head:{appendChild(){}},visibilityState:'visible',hidden:false,documentElement:{classList:{add(){},remove(){}}},addEventListener:documentEvents.addEventListener.bind(documentEvents),removeEventListener:documentEvents.removeEventListener.bind(documentEvents),dispatchEvent:documentEvents.dispatchEvent.bind(documentEvents)}
  globalThis.HTMLElement=class {}
  globalThis.Audio=class {constructor(){this.paused=true;audios.push(this)} async play(){this.paused=false;this.onplaying?.()} pause(){this.paused=true} removeAttribute(){} load(){} }
  globalThis.EventSource=class {
    listeners=new Map();constructor(){sources.push(this)}
    addEventListener(k,fn){this.listeners.set(k,fn)} close(){}
    emit(type,data){this.listeners.get(type)?.({data:JSON.stringify(data)})}
  }
  globalThis.fetch=async(url,init={})=>{requests.push({url,body:init.body?JSON.parse(init.body):null});return {ok:true,status:200,json:async()=>({active:init.body?JSON.parse(init.body).sessionId:null,ownerTabId:'tab'})}}
  const outfile=join(tmp,'client.mjs')
  await build({entryPoints:[fileURLToPath(new URL('../../src/client.tsx',import.meta.url))],outfile,bundle:true,format:'esm',platform:'browser',logLevel:'silent',
    define:{__AUDIO_WORKLET__:JSON.stringify(''),__BUILD_TAG__:JSON.stringify('test')},
    plugins:[{name:'test-export',setup(b){
      b.onResolve({filter:/.*/},a=>{const name=a.path.split('/').pop();if(stubs[name])return {path:name,namespace:'stub'}})
      b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:stubs[a.path],loader:'js'}))
      b.onLoad({filter:/\/client\.tsx$/},a=>({contents:readFileSync(a.path,'utf8')+'\nexport { createVoiceBus };',loader:'tsx'}))}}]})
  const {createVoiceBus,MicButton,VoiceOverlay}=await import(pathToFileURL(outfile))
  const bus=createVoiceBus(undefined, busOpts.ctx, busOpts)
  // bus.enter 创建 SSE；focus-only 场景不需要激活语音会话，订阅会建立连接。
  bus.subscribe(()=>{})
  return {bus,MicButton,VoiceOverlay,requests,audios,sources,
    key(type,e){for(const fn of windowEvents.get(type)??[])fn(e)},
    emit(type,data){sources.at(-1).emit(type,data)},
    finishAudio(){const a=audios[0];a.paused=true;a.onended?.()},
    audio(sid,seq){this.emit('audio',{sessionId:sid,sentenceId:seq,chunkId:0,final:false,audio:'/w=='});this.emit('audio',{sessionId:sid,sentenceId:seq,chunkId:1,final:true,audio:'',text:sid})},
    close(){bus.skipAudio();rmSync(tmp,{recursive:true,force:true})},
  }
}
