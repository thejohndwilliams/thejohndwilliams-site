#!/usr/bin/env python3
"""Lay the photograph as the camera recorded it over the finished print.

  align-recorded.py <recorded.jpg> <print.jpg> <out-dir>

Used once, for the proof on /photography/black-sky/ (2026-12-28). The recorded
file is Lightroom's own proxy of the untouched raw, developed by macOS with no
settings. Detail common to both frames gives the crop and turn (2,024 matching
points for 7r52326); the recorded frame is moved to fit and nothing else is
done to it. Needs opencv-python-headless and numpy.
"""
import sys, cv2, numpy as np

raw, fin, out = cv2.imread(sys.argv[1]), cv2.imread(sys.argv[2]), sys.argv[3]
k = 2400 / max(fin.shape[:2])
fin = cv2.resize(fin, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
even = cv2.createCLAHE(4, (12, 12))
gray = lambda im: even.apply(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY))
sift = cv2.SIFT_create(12000, contrastThreshold=0.01)
ka, da = sift.detectAndCompute(gray(raw), None)
kb, db = sift.detectAndCompute(gray(fin), None)
good = [a for a, b in cv2.BFMatcher().knnMatch(da, db, k=2) if a.distance < 0.78 * b.distance]
H, mask = cv2.findHomography(np.float32([ka[m.queryIdx].pt for m in good]), np.float32([kb[m.trainIdx].pt for m in good]), cv2.RANSAC, 4)
print('matching points', int(mask.sum()), 'of', len(good))
cv2.imwrite(f'{out}/recorded.png', cv2.warpPerspective(raw, H, fin.shape[1::-1], flags=cv2.INTER_CUBIC))
cv2.imwrite(f'{out}/printed.png', fin)
