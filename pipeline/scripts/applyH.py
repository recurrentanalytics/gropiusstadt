import cv2,numpy as np,sys,json
raw=sys.argv[1]; Hf=np.load(sys.argv[2]); year=sys.argv[3]
im=cv2.imread(raw,0); w=cv2.warpPerspective(im,Hf,(2600,2400),flags=cv2.INTER_AREA,borderValue=0)
cv2.imwrite(f'pilot/warp_{year}.jpg',w,[cv2.IMWRITE_JPEG_QUALITY,90])
json.dump({'file':raw.split('/')[-1],'H_full_to_ortho':Hf.tolist(),'method':'auto match vs georef. 1974'},open(f'pilot/georef_{year}.json','w'))
