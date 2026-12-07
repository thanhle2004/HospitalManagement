"""Prepare contact sheets for human/model visual review; does not approve figures."""
from common import *
sys.path.insert(0,str(ROOT/'artifacts/prearrival-python'))
from PIL import Image,ImageOps,ImageDraw
items=read('charts/chart-data.json')['charts']
for offset in range(0,len(items),4):
 sheet=Image.new('RGB',(1600,1400),'white');draw=ImageDraw.Draw(sheet)
 for j,item in enumerate(items[offset:offset+4]):
  p=HERE/'charts'/f"{item['name']}.png"
  with Image.open(p) as im:
   im.load();assert im.width>1000 and im.height>500
   thumb=ImageOps.contain(im.convert('RGB'),(790,655))
   x=(j%2)*800+(800-thumb.width)//2;y=(j//2)*700+30
   sheet.paste(thumb,(x,y));draw.text(((j%2)*800+12,(j//2)*700+10),item['name'],fill='black')
 sheet.save(HERE/'validation'/f'figure-contact-{offset//4+1}.png')
print('Four contact sheets prepared; inspect them and full-size figures before recording visual PASS')
