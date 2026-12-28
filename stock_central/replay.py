"""Recompute the three outputs with no network or writes in the source directory."""
import datetime as dt
import json
import os
import shutil
import sys
from pathlib import Path

def replay(source, target, day):
    if target.exists():
        raise FileExistsError(target)
    target.mkdir(mode=0o700)
    files = ['catalog_robust.json','excel_prices_final.json','precios ES.xlsx','STOCK TREDISER.xls',
             'signes_sgi_amazon.csv','dcasa_dci_amazon.csv','trediser_md_amazon.csv',
             'minerales_dci_amazon.csv','base_stocks.json','Nuevos SG1.xlsx','stock_cero_skus.txt',
             'minerales_feed.xml','signes_stock.csv','prestashop_new_skus.csv','templates/amazon_stock_base.xlsm']
    dc = next(p for p in sorted(source.glob('DataWeb????????.csv'), reverse=True)
              if sum(1 for _ in p.open('rb')) > 1000)
    files.append(dc.name)
    (target/'templates').mkdir()
    for name in files:
        shutil.copy2(source/name,target/name)
    previous = day - dt.timedelta(days=1)
    for name in ['Stock Web.csv','cdisc precio.xlsx']:
        f=Path(name)
        shutil.copy2(source/f'{f.stem} {previous:%Y%m%d}{f.suffix}',target/name)
    os.environ.update(STOCK_DATA_DIR=str(target),STOCK_REPLAY='1')
    os.chdir(target)
    import auto_update_stock_fast as amazon
    import update_web_stock, update_cdisc_stock
    paths={'dcasa':target/dc.name,'mina':target/'minerales_feed.xml','signes':target/'signes_stock.csv'}
    sku, counts = amazon.run_fast_update(paths)
    (target/'sources.json').write_text(json.dumps([sku,counts,dc.name]))
    update_web_stock.main()
    update_cdisc_stock.main()
    for prefix,ext in [('Stock Web','csv'),('cdisc precio','xlsx'),('STOCK AMZ','xlsm')]:
        if not (target/f'{prefix} {day:%Y%m%d}.{ext}').is_file():
            raise ValueError(f'No se generó {prefix}')

if __name__ == '__main__':
    replay(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(), dt.date.today())
