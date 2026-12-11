"""从 FishBase v26.06 的三张公开表生成可内嵌的分类索引。"""
import argparse
import collections
import gzip
import html
import json
import pathlib
import re
import urllib.request

import duckdb
from opencc import OpenCC

RELEASE = "26.06"
DATA_ROOT = "https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/cboettig/fishbase/fb/v26.06/parquet/"
EXTRA_NAMES = {"Mola mola":"翻车鱼|翻車魚|翻车鲀|海洋太阳鱼", "Carcharodon carcharias":"大白鲨|大白鯊|噬人鲨", "Salmo salar":"大西洋鲑|大西洋鮭", "Poecilia reticulata":"孔雀鱼|孔雀魚", "Atractosteus spatula":"鳄雀鳝|鱷雀鱔", "Scleropages formosus":"亚洲龙鱼|亞洲龍魚|红龙鱼", "Osteoglossum bicirrhosum":"银龙鱼|銀龍魚"}
SHAPES = ["fusiform / normal","elongated","short and / or deep","eel-like"]
ZONES = ["demersal","benthopelagic","reef-associated","bathydemersal","bathypelagic","pelagic","pelagic-neritic","pelagic-oceanic"]


def build_index(folder, target):
    """保留独立的双名物种记录及可追溯的 FishBase 编号。"""
    folder.mkdir(exist_ok=True,parents=True)
    db = duckdb.connect()
    for table in ("species","families","comnames"):
        file = folder / (table+".parquet")
        if not file.exists():
            urllib.request.urlretrieve(DATA_ROOT+file.name,file)
        db.read_parquet(str(file)).create_view(table)
    names = collections.defaultdict(lambda: [dict(),dict()])
    simple = OpenCC("t2s")
    for code, name, lang, country in db.sql("""select SpecCode,ComName,Language,C_Code from comnames
        where Language in ('Mandarin Chinese','English','Cantonese') and coalesce(Misspelling,0)=0
        order by PreferredName desc nulls last, case when C_Code='156' then 0 else 1 end,autoctr""").fetchall():
        name = html.unescape(name or '').strip()
        if not name or len(name)>100: continue
        group = names[code][int(lang=="English")]
        if lang != 'English':
            if not re.search(r'[\u3400-\u9fff]',name): continue
            group[simple.convert(name)]=None
        group[name]=None
    indices = []
    families = dict(db.sql("select FamCode,Family from families").fetchall())
    zh_count = 0
    for code, genus, species, english, family, shape, fresh, brack, salt, zone, author, length, unit, depth1, depth2 in db.sql("""select SpecCode,Genus,Species,FBname,FamCode,BodyShapeI,Fresh,Brack,Saltwater,DemersPelag,Author,Length,LTypeMaxM,DepthRangeShallow,DepthRangeDeep from species order by Genus,Species""").fetchall():
        if not re.fullmatch('[A-Z][a-z]+',genus) or not re.fullmatch('[a-z][a-z-]+',species):continue
        latin = genus+' '+species
        zh,en = names[code]
        zh = list(dict.fromkeys([*filter(None,EXTRA_NAMES.get(latin,'').split('|')),*zh]))
        zh_count += bool(zh)
        indices.append([code,latin,english or '',"|".join(zh),"|".join(en),family,
            SHAPES.index(shape)+1 if shape in SHAPES else 0,(int(bool(fresh)) | int(bool(brack))<<1 | int(bool(salt))<<2),
            ZONES.index(zone)+1 if zone in ZONES else 0,author or '',round(length,2) if length else None,unit or '',depth1,depth2])
    data=dict(version=RELEASE,count=len(indices),chinese=zh_count,families=families,rows=indices)
    encoded=json.dumps(data,ensure_ascii=False,separators=(',',':')).encode()
    target.write_bytes(gzip.compress(encoded,compresslevel=9,mtime=0))
    print(f'{len(indices)} species, {zh_count} with Chinese names, {target.stat().st_size} bytes')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('cache',type=pathlib.Path)
    parser.add_argument('output',type=pathlib.Path)
    args=parser.parse_args()
    build_index(args.cache,args.output)
