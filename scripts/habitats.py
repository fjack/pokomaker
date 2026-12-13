"""Build compact habitat facts from the optional local v2.0.1 tables.
Uses the private reader that accompanied the terrain export. No images, text
descriptions, actor names or placements are copied into the table.
"""
from pathlib import Path
from collections import Counter, defaultdict
import csv, json, re, sys
root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root/'pokopia-assets/tools'))
from readpack import linkdata, u, hh, OUT
from catalog import getstring

data = {i:b for i,b in linkdata() if i in (40,41,965,4545,4554,4635)}
with (OUT/'items.csv').open(encoding='utf-8-sig') as f:
    names = {int(r['游戏编号']):r['简体中文'] for r in csv.DictReader(f)}

def group(kind,v):
    if kind == 1:
        part = hh(data[41],64+16*(v&4095)+4)
        item = hh(data[40],64+80*part+6)
        return item,names[item]
    assert kind == 3
    label = getstring(data[4635],v,8)
    ref = re.search(r'iname\((\d+)\)',label)
    if ref:
        item = int(ref[1])
        return item,names[item]
    return 0, label or '待识别分组 '+str(v)

rows = defaultdict(list)
for k in range(u(data[965])):
    r = data[965][64+16*k:80+16*k]
    if hh(r):
        rows[hh(r,4)].append(r)
result = []
for j in range(u(data[4545])):
    title = getstring(data[4545],j,12)
    if not title:
        continue
    clue = title+' '+getstring(data[4554],j,8)
    records = rows[j]
    assert records
    multi = sorted(r[10] for r in records)!=list(range(1,len(records)+1)) or any(r[14]!=2 for r in records)
    items = Counter(group(r[9],hh(r)) for r in records)
    # These are design hints only. They never determine whether a habitat spawns.
    tags = [tag for tag,expr in [('海边','海浪边|盐分|海水|海边|沙滩'),('海底','海底|海中|水中'),
            ('高处','高岗|高处|云端|山顶'),('温泉','温泉'),('瀑布','瀑布'),('水边','水边|水面|池塘|湿润的.*草丛'),
            ('树荫','树荫'),('照明','灯光|光照|照亮'),('泥水','沼泽|泥水'),('熔岩','熔岩')] if re.search(expr,clue)]
    result.append(dict(id=j,name=title,tags=tags,items=[
        dict(id=i,name=n,count=0 if multi else count) for (i,n),count in items.items()]))
assert len(result)==257
(root/'src/design/habitats.json').write_text('[\n'+',\n'.join(json.dumps(row,ensure_ascii=False,separators=(',',':')) for row in result)+'\n]\n')
