# addpairs.py year '[[warp_x,warp_y,ortho_x,ortho_y],...]' [replace]
import json,sys,numpy as np,cv2
y=sys.argv[1]; new=json.loads(sys.argv[2]); rep=len(sys.argv)>3
g=json.load(open(f'pilot/georef_{y}.json')); H=np.array(g['H_full_to_ortho']); Hi=np.linalg.inv(H)
job=json.load(open(f'gcp/{y}.json'))
pairs=[] if rep else job['pairs']
for wx,wy,ox,oy in new:
    q=cv2.perspectiveTransform(np.float32([[[wx,wy]]]),Hi)[0,0]; pairs.append([round(float(q[0]),1),round(float(q[1]),1),ox,oy])
job['pairs']=pairs; json.dump(job,open(f'gcp/{y}.json','w')); print(pairs)
