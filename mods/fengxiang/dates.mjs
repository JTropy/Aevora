// Days and months as people named them.
const digits='〇一二三四五六七八九十'
export const dateName=d=>d<11?'初'+digits[d]:d<20?'十'+digits[d-10]:d===20?'二十':d<30?'廿'+digits[d-20]:'三十'
export const monthName=m=>['正','二','三','四','五','六','七','八','九','十','十一','十二'][m-1]+'月'
