import {controls} from '../../web/kit/controls.mjs'
// Same frame as the city's controls, plus unit flags and the drawn orders.
export default controls('pass')+`
#passNight{position:absolute;inset:0;pointer-events:none;background:#0b1540;mix-blend-mode:multiply;opacity:0;transition:opacity .6s}
#passTags{z-index:2}
#passTags svg{position:absolute;inset:0;width:100%;height:100%}
#passTags .flag{position:absolute;left:0;top:0;pointer-events:auto;cursor:pointer;display:flex;align-items:center;gap:4px;height:24px;min-width:26px;padding:0 5px 3px;border-radius:3px;border:1px solid #f4dfae99;font:600 13px/1 var(--serif);color:#fff4d8;background:#8f2f20;box-shadow:0 2px 6px #0009;white-space:nowrap}
#passTags .flag:before{content:'';position:absolute;inset:-6px -3px}
#passTags .flag.a{background:#2b3a58;border-color:#c3d0e899}
#passTags .flag i{position:absolute;left:3px;right:3px;bottom:2px;height:2px;background:#0007}
#passTags .flag i:after{content:'';display:block;height:100%;width:var(--n);background:#f3d58d}
#passTags .flag.a i:after{background:#bcd0f0}
#passTags .flag.rout{opacity:.55;font-style:italic}
#passTags .flag.on{outline:2px solid #ffd98c;outline-offset:1px;z-index:3}
#passTags .flag:focus-visible{outline:2px solid #fff}
#passTags .flag em{font-style:normal;display:none}#passTags .flag:hover em,#passTags .flag.on em,#passTags.names .flag em{display:inline}
#passTags .flag:hover{z-index:4}
#passTags span[hidden],#passTags .flag[hidden]{display:none}
#pass .bar{height:5px;border-radius:2px;background:#0006;margin:3px 0 7px;overflow:hidden}#pass .bar b{display:block;height:100%;background:#dcb871}
#pass .bar.low b{background:#e0704e}
#pass .end{left:50%;top:50%;transform:translate(-50%,-50%);width:min(400px,calc(100% - 32px));padding:22px 24px;z-index:5}
#pass .end h2{font-size:21px;color:#ffebbf;letter-spacing:.04em;margin:0 0 6px}#pass .end p{color:#c4cdc8;font-size:14px;line-height:1.65;margin:4px 0 12px}
#pass .end .row{margin-top:16px}
.passUi .troops{display:grid;gap:3px}
.passUi .troops button{display:grid;grid-template-columns:1fr auto;gap:0 8px;min-height:36px;padding:4px 9px;text-align:left;line-height:1.35}
.passUi .troops small{font-size:12px;opacity:.75}.passUi .troops .gone{opacity:.4}
@media(max-width:739px){#pass .lot{bottom:84px;max-height:42%;padding:10px 14px}#pass .lot h2{font-size:17px}#pass .lot h3{margin:7px 0 5px}#pass .fact2{padding:2px 0}#pass .bar{margin:2px 0 4px}#pass .key{left:116px;right:8px;top:98px;bottom:auto;transform:none;white-space:normal}}
.passUi .aim{font-size:13px;line-height:1.65;color:#c4cdc8;margin:9px 0 10px}
`
