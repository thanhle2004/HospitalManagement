"""Create a contact sheet of generated scientific charts for visual inspection."""
import sys
sys.dont_write_bytecode=True
import core as c
sys.path.insert(0,str(c.ROOT/'artifacts/prearrival-python'))
from PIL import Image, ImageOps, ImageDraw
files=sorted((c.HERE/'charts').glob('[0-9][0-9]-*.png'));assert len(files)==12
sheet=Image.new('RGB',(1800,2000),'white');draw=ImageDraw.Draw(sheet)
for i,p in enumerate(files):
    with Image.open(p) as im:
        im.verify()
    with Image.open(p) as im:
        thumb=ImageOps.contain(im.convert('RGB'),(590,465))
        x=(i%3)*600;y=(i//3)*500;sheet.paste(thumb,(x,y+25));draw.text((x+5,y+5),p.stem,fill='black')
sheet.save(c.outpath('validation/chart-contact-sheet.png'))
