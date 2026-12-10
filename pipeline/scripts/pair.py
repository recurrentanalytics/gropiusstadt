import cv2,numpy as np,sys
def load(f,target=int(__import__("os").environ.get("T","1500"))):
    im=cv2.imread(f,cv2.IMREAD_GRAYSCALE); h,w=im.shape; s=target/w
    im=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA); m=int(.07*im.shape[1]); mk=np.zeros_like(im); mk[m:-m,m:-m]=255
    return cv2.createCLAHE(3.0,(8,8)).apply(im),mk
sift=cv2.SIFT_create(8000,contrastThreshold=0.03)
a,ma=load(sys.argv[1]); b,mb=load(sys.argv[2])
ka,da=sift.detectAndCompute(a,ma); kb,db=sift.detectAndCompute(b,mb)
ms=cv2.FlannBasedMatcher(dict(algorithm=1,trees=5),dict(checks=64)).knnMatch(da,db,k=2)
g=[x for x,y in ms if x.distance<0.8*y.distance]
H,m=cv2.findHomography(np.float32([ka[x.queryIdx].pt for x in g]),np.float32([kb[x.trainIdx].pt for x in g]),cv2.RANSAC,4.0)
print(sys.argv[1][-22:],sys.argv[2][-22:],'good',len(g),'inl',int(m.sum()))
