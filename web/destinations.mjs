// Camera targets for navigation. The windows are descriptive, not historical
// point or boundary assertions. Geographic targets keep the user's year.
export const windows=[
  ['勃朗峰','欧洲',6.865,45.833,11.6,true],
  ['珠穆朗玛峰','亚洲',86.925,27.988,11.5,true],
  ['乞力马扎罗山','非洲',37.355,-3.067,11.55,true],
  ['科罗拉多大峡谷','北美洲',-112.11,36.105,11.6,true],
  ['马丘比丘山谷','南美洲',-72.545,-13.163,12,true],
  ['新西兰南阿尔卑斯山','大洋洲',170.142,-43.595,11.55,true],
  ['尼罗河三角洲','非洲',31.11,30.58,9.7,false],
  ['亚马孙河','南美洲',-59.92,-3.15,10.25,false],
  ['长江三峡','亚洲',110.05,31.02,11.55,true],
  ['莱茵河谷','欧洲',7.735,50.14,11.8,true],
  ['密西西比河','北美洲',-91.2,30.4,10.85,false],
  ['南极半岛','南极洲',-62.64,-64.85,10.85,true]
].map(([name,continent,x,y,zoom,tilt])=>({name,continent,at:[x,y],zoom,tilt,category:'地理'}))
export const cityStops=[['罗马',100],['开罗',1100],['京都',1600],['特诺奇蒂特兰',1500],['库斯科',1500],['悉尼',1914]]
export function coordinate(text){
  const m=text.trim().match(/^([+-]?\d+(?:\.\d+)?)\s*°?(?:\s*[,，]\s*|\s+)([+-]?\d+(?:\.\d+)?)\s*°?$/)
  if(!m||Math.abs(+m[1])>180||Math.abs(+m[2])>85.051128)return null
  return [+m[1],+m[2]]
}
