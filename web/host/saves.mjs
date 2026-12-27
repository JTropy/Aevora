// One save for the whole game. Each mod owns one entry and never sees another.
// What cannot be read, and what belongs to mods that are off or missing, is
// carried along untouched.
export const KEY='aevora-save',FORMAT=1
// Saves from before there were mods, by the mod that now owns them.
export const LEGACY={fengxiang:'aevora-city-fengxiang',sanguan:'aevora-battle-sanguan'}

export function createSaves(storage,{onError=()=>{}}={}){
  const read=key=>{try{return storage.getItem(key)}catch{return null}}
  // Entries stay as text: a long game is only turned into JSON by its owner.
  const mods=new Map(),unread=new Map()
  let rest={},locked=false,failed=false,depth=0,dirty=false
  const whole=read(KEY)
  if(whole!==null){
    let all=null
    try{all=JSON.parse(whole)}catch{}
    if(all?.format===FORMAT&&all.mods&&typeof all.mods==='object'){
      const {format,mods:m,unread:u,...more}=all;rest=more
      for(const [id,v] of Object.entries(m))mods.set(id,JSON.stringify(v))
      for(const [id,v] of Object.entries(u??{}))unread.set(id,JSON.stringify(v))
    }else if(all?.format>FORMAT)locked=true
    else try{storage.setItem(KEY+'-unread',whole)}catch{}
  }
  if(!locked)for(const [id,key] of Object.entries(LEGACY))if(!mods.has(id)){
    const text=read(key);if(text===null)continue
    try{JSON.parse(text);mods.set(id,`{"version":1,"data":${text}}`)}catch{unread.set(id,JSON.stringify({version:1,data:text}))}
  }
  const list=m=>[...m].map(([id,text])=>JSON.stringify(id)+':'+text).join()
  const text=()=>`{"format":${FORMAT},"mods":{${list(mods)}}${unread.size?`,"unread":{${list(unread)}}`:''}${Object.entries(rest).map(([k,v])=>`,${JSON.stringify(k)}:${JSON.stringify(v)}`).join('')}}`
  function write(){
    if(depth){dirty=true;return true}
    if(locked){if(!failed)onError(Error('存档来自更新的版本，这次不会写入'));failed=true;return false}
    try{storage.setItem(KEY,text());failed=false;return true}
    catch(e){if(!failed)onError(e);failed=true;return false}
  }
  return {text,write,
    get:id=>{const t=mods.get(id);return t===undefined?null:JSON.parse(t)},
    // `data` is JSON text.
    put(id,version,data){mods.set(id,`{"version":${+version},"data":${data}}`);return write()},
    // Set an entry aside, readable by a person, before its owner starts afresh.
    setAside(id){const t=mods.get(id);if(t!==undefined)unread.set(id,t)},
    asideOf:id=>unread.has(id)?JSON.parse(unread.get(id)):null,
    erase(id){mods.delete(id);return write()},
    // Several entries that only make sense together are written once.
    together(run){depth++;try{run()}finally{depth--}if(!depth&&dirty){dirty=false;return write()}return true},
  }
}

// Reads one entry with the owner's own rules. Older data goes through one
// step after another; anything that fails is set aside and never lost.
export function openEntry(saves,id,{version=1,fresh,read=v=>v,migrate={}}){
  const was=saves.get(id)
  if(!was)return {state:fresh(),from:'fresh'}
  try{
    if(!(was.version<=version))throw Error('存档版本 '+was.version+' 比模组新')
    let data=was.data
    for(let v=was.version;v<version;v++){if(!migrate[v])throw Error('缺少从版本 '+v+' 起的迁移');data=migrate[v](data)}
    const state=read(data)
    if(state===undefined||state===null)throw Error('存档内容为空')
    return {state,from:'save'}
  }catch(error){saves.setAside(id);return {state:fresh(),from:'unread',error}}
}
