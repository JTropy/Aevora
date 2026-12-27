// Everything a mod puts into the page is written down here as it happens, so
// that turning the mod off can take all of it back in the opposite order.
export function createScope(fault=e=>{throw e}){
  let undo=[],closed=false
  // A callback of a mod: silent once the mod is off, and its errors stay its own.
  const guard=(f,otherwise)=>function(...a){
    if(closed)return otherwise
    try{return f.apply(this,a)}catch(e){fault(e);return otherwise}
  }
  const add=f=>{
    if(closed){f();return ()=>{}}
    undo.push(f)
    return ()=>{const i=undo.lastIndexOf(f);if(i>=0){undo.splice(i,1);f()}}
  }
  return {guard,add,
    get closed(){return closed},
    get size(){return undo.length},
    on(target,type,f,options){
      const g=guard(f);target.addEventListener(type,g,options)
      return add(()=>target.removeEventListener(type,g,options))
    },
    close(){
      const errors=[]
      // Undo runs before the scope counts as closed: a mod may still save here.
      for(const f of undo.reverse().slice())try{f()}catch(e){errors.push(e)}
      undo=[];closed=true
      return errors
    }}
}
