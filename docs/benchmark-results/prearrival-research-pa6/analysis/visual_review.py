from common import *
sys.path.insert(0,str(ROOT/'artifacts/prearrival-python'))
from PIL import Image,ImageOps,ImageDraw
items=read('charts/chart-data.json')['figures']
for offset in range(0,len(items),4):
 canvas=Image.new('RGB',(1600,1400),'white');draw=ImageDraw.Draw(canvas)
 for j,item in enumerate(items[offset:offset+4]):
  with Image.open(HERE/'charts'/f"{item['name']}.png") as im:
   im.load();assert im.width>1000 and im.height>400;thumb=ImageOps.contain(im.convert('RGB'),(790,650));x=(j%2)*800+(800-thumb.width)//2;y=(j//2)*700+30;canvas.paste(thumb,(x,y));draw.text(((j%2)*800+10,(j//2)*700+10),item['name'],fill='black')
 canvas.save(HERE/'analysis'/f'contact-sheet-{offset//4+1}.png')
print('Contact sheets prepared for actual visual inspection; no automatic PASS recorded')
