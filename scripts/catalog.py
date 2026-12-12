"""Convert selected public item facts to compact build data, no sprite/text mirroring."""
from pathlib import Path
import re,json,html
db={}
for p in sorted(Path('.cache').glob('[0-9]*.html')):
    raw=p.read_text()
    body=re.sub(r'<(script|style)\b.*?</\1>', '',raw,flags=re.S)
    t=re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>', ' ',body)))
    if '基' not in t or '目录 ' not in t:continue
    title=t.split('目录 ')[1].split(' ')[0]
    size=re.search(r'尺寸 (\d+)×(\d+)×(\d+)',t)
    if not size and int(p.stem)<2600:continue
    obj={'name':title,'size':list(map(int,size.groups())) if size else [1,1,1], 'paint':'可上色部位' in t}
    recipe=re.search(r'产出数量 所需材料 制作 (\d+) ([^×]+? × \d+(?: 、 [^×]+? × \d+)*)',t)
    if recipe:
        obj['yield']=int(recipe[1])
        obj['needs']={key:int(val) for key,val in re.findall(r'(\S+) × (\d+)',recipe[2])}
    method=re.search('普通区域商店 · (\\d+) 生活币 · ([^ ]+)',t)
    obj['get']= ('随机商品 / 收藏' if '每日随机商品' in t else '商店 · '+method[2] if method else '材料单制作' if recipe else '梦岛采集' if '梦岛 获取途径' in t else '采集或移植')
    db[p.stem]=obj
    if not recipe or int(p.stem) in [1042,1046,1483,451,695,2051]: print(p.stem,title,obj.get('needs'))
Path('src/facts.json').write_text(json.dumps(db,ensure_ascii=False,indent=1)+'\n')
print(len(db))
