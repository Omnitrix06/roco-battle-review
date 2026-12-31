from pathlib import Path
import json,sys
root=Path(__file__).resolve().parents[1]
def read(p):return json.loads(p.read_text('utf-8-sig'))
data=read(Path(sys.argv[1]) if len(sys.argv)>1 else root/'计算器/data/runtime.json')
icons={r['name']:r['path'] for r in read(root/'图标库/清单.json').values() if (root/'图标库'/r['path']).exists()}
pets={p['fullName']:[p['types'],[p['raceStats'][k] for k in ('hp','physicalAttack','magicalAttack','physicalDefense','magicalDefense','speed')]] for p in data['spirits'] if p['raceStats']}
skills={s['name']:[s['category'],s['type'],s['basePower'],s.get('description','')] for s in data['skills']}
(root/'studio/catalog.json').write_text(json.dumps(dict(traits={p["fullName"]:p.get("traitName") for p in data["spirits"]},pets=pets,skills=skills,icons=icons,chart=data['typeChart']),ensure_ascii=False,separators=(',',':')),'utf8')
print(len(pets),len(skills),len(icons))

