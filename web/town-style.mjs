// Visual families, not claims of architectural style, ethnic identity or sovereignty.
export const titles = {
  village:'草顶村落', terrace:'夯土台榭', walled:'坊市城郭', court:'楼塔院落',
  plateau:'高原台堡', steppe:'草原毡帐', stupa:'塔院聚落', spires:'层塔寺城',
  indus:'砖砌水院', river:'土台城邑', nile:'河谷石殿', pyramid:'沙地石台',
  classical:'柱廊广场', dome:'穹顶市集', oasis:'绿洲院落', cupola:'穹顶钟楼',
  castle:'石堡市镇', plaza:'拱廊街市', savanna:'土筑街坊', enclosure:'石垣聚落',
  temple:'阶台神庙', mound:'土丘聚落', highland:'石阶山城', island:'岛礁聚落',
  brick:'砖楼街区', skyline:'现代街区', port:'骑楼商埠',
}

const exceptions = {
  pyramid:'吉萨', nile:'孟斐斯 阿拜多斯 底比斯 喀尔玛 麦罗埃',
  village:'良渚 陶寺 石峁 石家河 斯卡拉布雷 三星堆 金沙',
  oasis:'龟兹 于阗 疏勒 楼兰 高昌 西州 敦煌 沙州 黑水城',
  river:'乌鲁克 乌尔 埃里都 巴比伦 尼尼微 亚述城 苏萨 沙赫里苏赫特',
  indus:'哈拉帕 摩亨佐达罗 多拉维拉',
  enclosure:'阿克苏姆 大津巴布韦 贡德尔 贝宁城 比布鲁斯 古耶利哥 特洛伊 迈锡尼 克诺索斯 哈图沙',
  plateau:'逻些 拉萨', steppe:'和林 库伦 乌兰巴托',
  island:'塔普塔普阿泰阿 南马都尔', mound:'卡霍基亚 圣洛伦索 拉文塔',
  highland:'卡拉尔 蒂瓦纳库 瓦里 昌昌 马丘比丘',
  temple:'阿尔班山 特奥蒂瓦坎 蒂卡尔 帕伦克 科潘 奇琴伊察 图拉 特诺奇蒂特兰',
  cupola:'君士坦丁堡 拉文纳 基辅 诺夫哥罗德 莫斯科 圣彼得堡 第比利斯 伊尔库茨克 托博尔斯克',
  dome:'科尔多瓦 格拉纳达 伊斯坦布尔 科尼亚 基尔瓦 蒙巴萨 摩加迪沙 巴勒莫',
  spires:'吴哥 蒲甘 阿瓦 阿瑜陀耶 曼谷 金边 仰光 室利佛逝 毗奢耶那伽罗',
  port:'会安 马六甲 巴达维亚 马尼拉 新加坡 香港 澳门 雅加达 果阿旧城 科伦坡 檀香山 加尔各答 孟买',
  walled:'升龙 东京城 河内 顺化 羊苴咩城',
  plaza:'开普敦',
}
const override = new Map(Object.entries(exceptions).flatMap(([key,names])=>names.split(' ').map(name=>[name,key])))

export function styleKey(p,year){
  const [x,y] = p.at || [112,34]
  const n=p.name
  // Dense downtowns, warehouses and rail yards describe selected periods only.
  if(year>=1960)return 'skyline'
  if(n==='麦加'||n==='麦地那'||n==='萨那'||n==='亚丁'||n==='马斯喀特')return year<700?'oasis':'dome'
  if(n==='喀布尔'||n==='拉合尔')return 'dome'
  if(n==='喀山'||n==='阿斯特拉罕')return year<1555?'dome':'cupola'
  if(n==='拉各斯'||n==='达喀尔')return 'port'
  if(n==='亚的斯亚贝巴')return 'enclosure'
  if(n==='安条克'||n==='以弗所'||n==='萨第斯'||n==='叙拉古')return year<610?'classical':year<750?'cupola':'dome'
  if(n==='亚历山大')return year<641?'classical':year<1850?'dome':'port'
  if(n==='耶路撒冷'||n==='阿勒颇'||n==='大马士革'||n==='推罗'){
    if(year< -330)return 'oasis'
    if(year<640)return 'classical'
    return 'dome'
  }
  if(year>=1900 && (n==='纽约'||n==='芝加哥'))return year>=1930?'skyline':'brick'
  if(year>=1850 && (x < -35 || y < -22 || (y>=44 && x<40) || (x<22 && y>=37)))return 'brick'
  if(year>=1890 && /^(东京|大阪|横滨|上海|奉天|天津|海参崴|哈尔滨|圣彼得堡|彼得格勒|蒙特利尔|墨尔本|悉尼|约翰内斯堡)$/.test(n))return 'brick'
  if(year>=1920 && (x>95 && y>21 || x>20 && x<45 && y>39))return 'brick'
  if(n==='库斯科')return year<1534?'highland':'plaza'
  if(n==='塞维利亚' && year<1249 || n==='托莱多' && year>=720 && year<1086)return 'dome'
  if(n==='巴勒莫' && year>=1100)return 'plaza'
  if(n==='罗马' && year>=500)return year<1450?'castle':'plaza'
  if(n==='雅典' && year>=600)return year<1458?'cupola':year<1834?'dome':'plaza'
  if(n==='拉文纳' && year<500)return 'classical'
  if(override.has(n))return override.get(n)

  if(x < -35 || y < -20)return 'plaza'
  if(x>127 && x<145 && y<42 && year>=590)return 'court'
  if(x>140)return 'plaza'
  if(x>92 && y>20)return year<380?'terrace':'walled'
  if(x>92)return 'port'
  if(x>=68 && y<35)return year<1050||['波罗奈','曲女城','那烂陀','加德满都'].includes(n)?'stupa':'dome'
  if(x>=50 && y>=48)return 'cupola'
  if(x>=40 || x>34 && y<38){
    if(year>=720 || (year>=640 && x<43))return 'dome'
    if(x>55)return 'oasis'
    return year<-500?'river':'classical'
  }
  if(y<23)return 'savanna'
  if(y<37 && year>=640)return 'dome'
  if(year<-800)return 'enclosure'
  return year<500?'classical':year<1450?'castle':'plaza'
}
