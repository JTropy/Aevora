// Original line icons, mountain cartouche and compass rose.
const paths={
 flag:'M5 21V4Q8 1 13 4T21 4V15Q18 18 13 15T5 15',
 hills:'M1 19 10 4l6 10 3-5 5 10H1ZM7 9l3 2 3-2',
 hex:'M2 6.5 12 1l10 5.5v11L12 23 2 17.5ZM2 6.5l10 6 10-6m-10 6V23',
 atom:'M12 2v20M2 12h20M4 4l16 16M4 20 20 4M12 4a8 8 0 1 0 .01 0M12 9a3 3 0 1 0 .01 0',
 search:'M10 2a8 8 0 1 0 .01 0M16 16l6 6',
 layers:'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
 palette:'M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12a2 2 0 0 1 0-4h4.5A4.5 4.5 0 0 0 21 7.5 4.5 4.5 0 0 0 16.5 3ZM7.5 10.5a1 1 0 1 0 .01 0M10.5 7.5a1 1 0 1 0 .01 0M15.5 7.5a1 1 0 1 0 .01 0',
 info:'M12 2a10 10 0 1 0 .01 0M12 7v.5M10.5 11h1.5v6M10.5 17h3',
 x:'M5 5l14 14M19 5 5 19',plus:'M4 12h16M12 4v16',minus:'M4 12h16',
 home:'M2 11l10-9 10 9m-17-2v12h5v-7h4v7h5V9',
 globe:'M12 2a10 10 0 1 0 .01 0M2 12h20M12 2c-6 4-6 16 0 20 6-4 6-16 0-20',
 prev:'M5 5v14M19 5 9 12l10 7Z',next:'M19 5v14M5 5l10 7-10 7Z',play:'M6 3v18l14-9Z',pause:'M6 4h4v16H6ZM14 4h4v16h-4Z',
 compare:'M12 1v22M8 5H2v14h6m8-14h6v14h-6M5 9h3m-3 3h3m-3 3h3',
 cross:'M12 1v6m0 10v6M1 12h6m10 0h6M12 4a8 8 0 1 0 .01 0M12 11a1 1 0 1 0 .01 0',
 book:'M2 4q5-2 10 1v16q-5-3-10-1ZM22 4q-5-2-10 1v16q5-3 10-1Z',
 pin:'M12 22s8-8 8-13A8 8 0 0 0 4 9c0 5 8 13 8 13M12 6a3 3 0 1 0 .01 0',
 city:'M2 21h20M4 21V10m16 11V10M2 10h20M3 10q6-2 9-6 3 4 9 6M12 2v3M9 21v-5a3 3 0 0 1 6 0v5',
 农耕:'M4 21 18 7M9 16q-5 0-5-7 6 0 5 7Zm0 0q5 0 6 5-5 1-6-5ZM14 11q-5 0-5-7 6 0 5 7Zm0 0q5 0 6 5-5 1-6-5ZM17 8q-2-6 5-6-1 6-5 6Z',
 冶金:'m3 19 10-10m-8 12L15 11M9 5l4-4 9 9-4 4zM2 22l3-1-2-2Z',
 工程:'M1 9h22M4 9V6m6 3V6m5 3V6m5 3V6M3 10v8m18-8v8M6 18a6 6 0 0 1 12 0M1 20h22',
 交通:'M3 15h18l-4 5H7zM12 15V2l8 10h-8M9 5l-6 7h6Z',
 科学:'M12 3a9 9 0 1 0 .01 0M6 18 18 6M1 13Q15 2 20 5T12 17 1 13M11 2q8 6 3 19',
 传播:'M6 21V5a2 2 0 0 0-4 0v4h4M4 3h13a2 2 0 0 1 2 2v12M6 21h13q3 0 3-4H10q0 4-4 4ZM10 8h5m-5 4h5'
}
export const icon=k=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="${['pause','play'].includes(k)?'currentColor':'none'}" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[k]||paths.pin}"/></svg>`

export function compass(){
  return `<svg viewBox="-55 -66 110 126" aria-hidden="true"><g fill="none" stroke="#ffe9b2"><circle r="33"/><circle r="30" stroke-width=".6"/>${Array.from({length:48},(_,i)=>`<path d="M0 33v${i%3===0?5:2}" transform="rotate(${i*7.5})"/>`).join('')}</g>
  ${[45,135,225,315,0,90,180,270].map(i=>`<g transform="rotate(${i}) scale(${i%90?.63:1})"><path d="M-6 -6 0 -46 6 -6 0 0Z" stroke="#ebcf94" stroke-width="1.1" fill="#192732"/><path d="M-6 -6 0 -46V0Z" fill="${i===0?'#eb8152':'#ffe9b2'}"/></g>`).join('')}
  <circle r="5" fill="#192732" stroke="#ffedc8"/><circle r="2" fill="#ffedc8"/><text text-anchor="middle" font-family="Georgia" y="-51" font-size="15" font-weight="bold" fill="#ffe9b2">N</text></svg>`
}
export function landscape() {
  let seed=440
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  let lines=''
  for(let i=0;i<6;i++){
    const points=[]
    let n=0
    for(let x=0;x<=320;x+=2){
      n=n*.89+(rand()-.5)*4
      const y=44+i*12+Math.sin(x*.045+i*.91)*7+Math.sin(x*.11+i*.41)*2+n-20*Math.exp(-(((x-255-i*4)/50)**2))
      points.push([x,y.toFixed(1)])
    }
    lines+=`<path d="M${points.join(' ')}V120H0Z" fill="${['#b2a885','#9d967c','#707869','#465754','#2a4142','#152a2e'][i]}"/>`
    for(const [x,y] of points)if(i>1&&rand()<.23)lines+=`<path d="M${x} ${y}l1 -${(rand()*6+1).toFixed(1)} 1 6" stroke="#1c3636" opacity=".6"/>`
  }
  return `<svg class="painting" viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice"><defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#78867c"/><stop offset=".36" stop-color="#dfc593"/><stop offset="1" stop-color="#324e50"/></linearGradient>
    <linearGradient id="wash"><stop stop-color="#142326"/><stop offset=".4" stop-color="#142326" stop-opacity=".79"/><stop offset="1" stop-color="#142326" stop-opacity="0"/></linearGradient>
    <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".83" numOctaves="3" stitchTiles="stitch"/></filter></defs>
    <rect width="320" height="120" fill="url(#sky)"/><circle cx="205" cy="29" r="17" fill="#fff0be"/>
    ${lines}<g fill="#102629"><path d="M251 97v-9l-5-3q10 0 14-6 5 6 14 6l-5 3v9ZM253 82V56h14v26Z"/>
    ${[0,1,2,3,4].map(i=>`<path d="M260 ${46+7*i}q-5 7 -${10+i} 7l4 3h${12+2*i}l4-3q-${7+i} 0 -${10+i}-7Z"/><path d="M257 ${56+7*i}h2m3 0h1" stroke="#d2ae70"/>`).join('')}
    <path stroke="#142326" d="M260 45v-7"/><path d="M154 31q6-2 9 1 0-4 8-7-5 4-7 9-5-3-10-3m27-15q4 0 5 2 2-3 7-4-4 2-7 6Z" /></g>
    <rect width="320" height="120" fill="url(#wash)"/><rect width="320" height="120" opacity=".10" filter="url(#grain)"/></svg>`
}
