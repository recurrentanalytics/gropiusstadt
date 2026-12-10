# usage: grid.py in out maxw step [x0 y0 x1 y1 crop in full-res px]
import sys
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS=None
inp,out,maxw,step=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
im=Image.open(inp).convert('RGB')
ox=oy=0
if len(sys.argv)>5:
    x0,y0,x1,y1=map(int,sys.argv[5:9]); im=im.crop((x0,y0,x1,y1)); ox,oy=x0,y0
s=maxw/im.width; sm=im.resize((maxw,int(im.height*s)))
d=ImageDraw.Draw(sm)
X=(ox//step)*step
while X<ox+im.width:
    if X>=ox:
        u=(X-ox)*s; d.line([(u,0),(u,sm.height)],fill=(255,0,0),width=1); d.text((u+2,2),str(X),fill=(255,255,0))
    X+=step
Y=(oy//step)*step
while Y<oy+im.height:
    if Y>=oy:
        v=(Y-oy)*s; d.line([(0,v),(sm.width,v)],fill=(255,0,0),width=1); d.text((2,v+2),str(Y),fill=(255,255,0))
    Y+=step
sm.save(out,quality=85)
