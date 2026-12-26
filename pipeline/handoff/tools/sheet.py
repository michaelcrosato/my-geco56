# sheet.py <out.jpg> <columns> <pictures…>: a contact sheet with names
import sys
from PIL import Image, ImageDraw
out,cols=sys.argv[1],int(sys.argv[2]); L=sys.argv[3:]; ims=[]
for f in L:
    try: ims.append((f.split('/')[-1].rsplit('.',1)[0],Image.open(f).convert('RGB')))
    except Exception as e: print(f,e)
w=int(1920/cols); cells=[]
for n,i in ims:
    h=round(i.height*w/i.width); c=i.resize((w,h),Image.LANCZOS); ImageDraw.Draw(c).rectangle([0,0,9+7*len(n),15],fill=(0,0,0)); ImageDraw.Draw(c).text((4,2),n,fill=(255,255,255)); cells.append(c)
rows=[cells[i:i+cols] for i in range(0,len(cells),cols)]; H=sum(max(c.height for c in r) for r in rows); o=Image.new('RGB',(w*cols,H)); y=0
for r in rows:
    for k,c in enumerate(r): o.paste(c,(k*w,y))
    y+=max(c.height for c in r)
o.save(out,quality=88)
