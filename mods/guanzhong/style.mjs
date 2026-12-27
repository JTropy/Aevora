import {controls} from '../../web/kit/controls.mjs'
// The strip of the road is the city's own, under another name.
const shared=controls('road').split('\n').filter(l=>/^#road( |\{|>)/.test(l)&&!/\.(lot|lens|orders|fact2|shut|key)/.test(l)||l.startsWith('.roadUi')).join('\n')
export default shared+`
@keyframes roadIn{from{opacity:0}}
#road .way{max-width:330px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;color:#d9dfd8}
#trains{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:2}
#trains button{position:absolute;left:0;top:0;pointer-events:auto;display:flex;align-items:center;gap:5px;height:25px;padding:0 8px;border-radius:3px;border:1px solid #f4dfae99;background:#8f2f20;color:#fff4d8;font:600 13px/1 var(--serif);white-space:nowrap;box-shadow:0 2px 6px #0009}
#trains button:after{content:'';position:absolute;left:50%;top:100%;width:1px;height:9px;background:#f4dfae}
#trains button.back{background:#55605a}#trains button.on{outline:2px solid #ffd98c;outline-offset:1px}
#trains button:hover{z-index:2;filter:brightness(1.15)}#trains button:focus-visible{outline:2px solid #fff}
#trains button[hidden]{display:none}
.supply p{font-size:13px;line-height:1.6;color:#c4cdc8;margin:4px 0 8px}
.supply p.bad{color:#ffb596}
.supply .goods{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.supply .goods button{display:flex;flex-direction:column;justify-content:center;gap:0;line-height:1.35;min-height:42px;padding:3px 2px}
.supply .goods small{font-size:12px;color:var(--faint)}
.supply .every{display:flex;align-items:center;gap:8px;margin-top:7px;font-size:13px;color:#c4cdc8}.supply .every .row{flex:1}
.supply .way{display:grid;gap:3px;margin-top:7px;max-height:232px;overflow-y:auto}
.supply .shires{margin-top:8px;font-size:13px;color:#c4cdc8}.supply .shires summary{cursor:pointer;min-height:26px;line-height:26px}
.supply .shires .sendoff{width:100%;margin-bottom:4px}.supply .shires .sendoff[hidden]{display:none}.supply .shires>div{display:grid;gap:2px;max-height:210px;overflow-y:auto}.supply .shires button{display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:30px;padding:2px 8px;text-align:left}.supply .shires small{font-size:12px;opacity:.78;white-space:nowrap}
.supply .way button{display:grid;grid-template-columns:1fr auto;gap:0 8px;text-align:left;min-height:38px;padding:4px 9px;line-height:1.35;white-space:normal}
.supply .way small{font-size:12px;opacity:.78}.supply .way .late small{color:#ffb596;opacity:1}
.supply button[hidden],.supply [hidden]{display:none}
#trains .place{position:absolute;left:0;top:0;height:22px;padding:0 7px;border-radius:3px;border:1px solid #f4dfae55;background:#23302ad9;color:#eee3c4;font:500 12px/20px var(--serif);white-space:nowrap;box-shadow:0 1px 4px #0008}
#trains .place:after{height:0}#trains .place.post{background:#3f5b52e8}#trains .place.water{background:#2c5a68e8}#trains .place.narrow{background:#5b4a34cc;border-style:dashed}
#trains .place.held{background:#8f2f20e8}#trains .place.burnt{background:#1c1917e8;color:#ffb596}#trains .place.foe{background:#26374be8;color:#fff;border-color:#a9c4e0}
#road .way:empty{display:none}
@media(max-width:1100px){#road .strip{left:auto;right:14px;max-width:calc(100% - 330px);flex-wrap:wrap}}
@media(max-width:739px){#road .strip{left:8px;right:8px;top:8px;max-width:none;width:auto;gap:5px 8px;justify-content:space-between}#road .way{flex-basis:100%;order:1;max-width:none;white-space:normal}.riding #restore{top:148px}.riding #compass{display:none}}
@media(prefers-reduced-motion:reduce){#road{animation:none}}
`
