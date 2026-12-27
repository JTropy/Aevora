// The frame of controls round a place one can enter: strip, boxes and labels.
// Each place gets the same rules under a name of its own. What sits in the
// atlas panel (.manage) and the cards (.hamlet) are in web/ui.css.
const base=`
#cityTags{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1}
#cityTags span{position:absolute;left:0;top:0;white-space:nowrap;font:600 14px/1.3 var(--serif);letter-spacing:.12em;color:#fff3d2;text-shadow:0 0 3px #1d150c,0 1px 5px #1d150c,0 0 9px #1d150c}
#cityTags span.site{color:#ffd98c;font-size:15px}
#city{position:absolute;inset:var(--head) 0 var(--foot);z-index:3;pointer-events:none;user-select:none;-webkit-user-select:none;animation:cityIn .3s}
#city>.cityUi{pointer-events:auto}
@keyframes cityIn{from{opacity:0}}
.cityUi button{border:1px solid #b5c9c53d;border-radius:4px;min-height:32px;padding:0 10px;color:#d2dad6;font-size:13px;white-space:nowrap}
.cityUi button[aria-pressed=true]{background:var(--gold);color:#17262b;border-color:var(--gold)}
.cityUi button:hover:not(:disabled):not([aria-pressed=true]){color:var(--gold);border-color:#edcc8f80}
.cityUi .row{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px}
.cityUi .row button{padding:0 4px}
.cityUi .wide{width:100%}
#city .box,#city .strip{position:absolute;background:linear-gradient(128deg,#1b3035f2,#101f26f5 86%);border:1px solid #c9ae7c8c;border-radius:6px;box-shadow:0 8px 24px #06162150}
#city .strip{left:330px;right:126px;top:14px;margin:auto;width:fit-content;max-width:calc(100% - 456px);display:flex;align-items:center;gap:12px;padding:6px 12px}
#city #cityDate{color:var(--gold);font:600 14px var(--serif);white-space:nowrap}
#city .speed{display:flex;gap:3px}#city .speed button{min-height:28px;padding:0 8px}
#city .stats{display:flex;min-width:0;overflow:hidden}
#city .stats div{padding:0 9px;border-left:1px solid var(--rule);line-height:1.3;white-space:nowrap}
#city .stats small{display:block;font-size:11px;color:var(--faint)}
#city .stats b{font:600 14px Georgia,var(--serif);font-variant-numeric:lining-nums tabular-nums;color:#f3e3bd}
#city .stats .bad b{color:#ff9d78}
#city .lot{right:118px;top:84px;width:268px;max-height:calc(100% - 140px);overflow:auto;padding:14px 16px;scrollbar-width:thin}
#city .lot h2{font-size:21px;color:#ffebbf;letter-spacing:.06em;padding-right:28px}
#city .lot h3{margin:12px 0 7px}
#city .lot p{color:#c4cdc8;font-size:13px;line-height:1.6;margin:5px 0}
#city .fact2{display:flex;justify-content:space-between;gap:12px;padding:4px 0;border-bottom:1px solid #dfc39220;font-size:13px}
#city .fact2 span{color:var(--faint)}#city .fact2 b{font-weight:600;color:#eee6cf}
#city .orders{display:grid;grid-template-columns:1fr 1fr;gap:5px}
#city .orders button{flex-direction:column;gap:0;line-height:1.35;padding:5px}
#city .orders small{font-size:12px;color:var(--faint)}
#city .shut{position:absolute;right:10px;top:10px;min-height:26px;width:28px;padding:0;border:0}
#city .lens{left:50%;bottom:42px;transform:translateX(-50%);padding:5px;display:flex;gap:4px}
#city .key{position:absolute;left:50%;bottom:92px;transform:translateX(-50%);font-size:12px;color:#fff1cc;text-shadow:0 0 4px #000,0 0 7px #000;white-space:nowrap}
.city-near #hint{bottom:calc(var(--foot) + 116px)}
@media(max-width:1330px){#city .stats .minor{display:none}#city .strip{gap:8px;padding:6px 9px}#city .stats div{padding:0 6px}}
@media(max-width:1100px){#city .strip{left:auto;right:14px;max-width:calc(100% - 330px);flex-wrap:wrap}#city .lot{top:104px;right:76px}}
@media(max-width:739px){#city .strip{left:8px;right:8px;top:8px;max-width:none;width:auto;gap:4px 8px;justify-content:space-between}#city .stats{flex-basis:100%;justify-content:space-between}#city .stats div{padding:0 3px}#city .stats div:first-child{border:0}#city .stats b{font-size:12px}
#city .lot{inset:auto 52px 40px 8px;width:auto;max-height:46%}#city .lens{bottom:34px;left:8px;transform:none}#city .lens button{padding:0 7px}#city .key{bottom:80px}
.city-near #compass{display:none}.city-near #restore{top:148px}.city-near #sources{max-width:60%}.city-near aside{z-index:4}}
@media(prefers-reduced-motion:reduce){#city{animation:none}}
`
export const controls=id=>base.replaceAll('#cityTags',`#${id}Tags`).replaceAll('#cityDate',`#${id}Date`).replaceAll('#city','#'+id).replaceAll('.cityUi',`.${id}Ui`).replaceAll('cityIn',id+'In')
