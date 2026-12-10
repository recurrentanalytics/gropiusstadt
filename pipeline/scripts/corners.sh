Y=$1
for c in "0,0,700,700" "1900,0,2600,700" "0,1700,700,2400" "1900,1700,2600,2400" "950,850,1650,1550"; do python3 -I scripts/fpover.py pilot/warp_$Y.jpg pilot/c_$c.jpg "[$c]" 470; done
python3 -I -c "
from PIL import Image
fs=['0,0,700,700','1900,0,2600,700','950,850,1650,1550','0,1700,700,2400','1900,1700,2600,2400']
ims=[Image.open('pilot/c_'+f+'.jpg') for f in fs]
c=Image.new('RGB',(470*3+20,470*2+10),'white')
for i,im in enumerate(ims): c.paste(im,((i%3)*480,(i//3)*480))
c.save('pilot/corners_$Y.jpg',quality=85)"
