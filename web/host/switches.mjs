// The player's panel of mods: what each one is, and a switch for it.
import {HISTORY} from './roster.mjs'
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const PARTS=[['随游戏提供',['核心','正式']],['实验区',['实验']]]
export function createSwitches(el,host){
  const row=m=>`<div class="mod" data-id="${esc(m.id)}"><label><input type="checkbox" data-turn="${esc(m.id)}" ${m.wanted?'checked':''}><b>${esc(m.name.zh)}</b><small>${esc(m.tier)}　${esc(m.version)}</small></label>
    <p>${esc(m.about.zh)}</p><p><small>${HISTORY[m.history]}　作者 ${esc(m.authors.join('、'))}${m.ai.length?'　AI '+esc(m.ai.join('、')):''}</small></p>
    ${m.why&&m.why!=='已关闭'&&m.why!=='实验区未开放'?`<p class="why">${esc(m.why)}</p>`:''}${m.running?m.panels.map(p=>`<button data-panel="${esc(p.key)}">打开「${esc(p.title)}」</button>`).join(''):''}</div>`
  function draw(){
    if(el.hidden)return
    const all=host.list(),focus=el.querySelector(':focus')?.dataset.turn
    el.innerHTML=PARTS.map(([title,tiers])=>{
      const list=all.filter(m=>tiers.includes(m.tier)),trial=title==='实验区'
      if(!list.length&&!trial)return ''
      return `<h3>${title}</h3>`+(trial?`<label><input type="checkbox" data-trials ${host.experiments?'checked':''}><b>开放实验区</b></label><p class="warn">实验模组由各地作者提交，尚未选定，可能不平衡或出错。关闭后它们的存档仍会保留。</p>`:'')+
        (trial&&!host.experiments?`<p class="warn">现有 ${list.length} 个实验模组。</p>`:list.map(row).join(''))}).join('')
    if(focus)el.querySelector(`[data-turn="${CSS.escape(focus)}"]`)?.focus()
  }
  el.addEventListener('change',e=>{
    if('trials' in e.target.dataset)host.allow(e.target.checked)
    else if(e.target.dataset.turn)host.turn(e.target.dataset.turn,e.target.checked)
    draw()
  })
  el.addEventListener('click',e=>{const b=e.target.closest('[data-panel]');if(b){el.hidden=true;host.open(b.dataset.panel)}})
  return {draw}
}
