"""The cloud of img-3094 on its own, so that a name can stand behind it."""
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
im = Image.open('public/images/photography/hero/img-3094.webp').convert('RGB')
a = np.asarray(im, float) / 255
r, g, b = a[..., 0], a[..., 1], a[..., 2]
warm = r - 0.62 * b                       # sky is blue, the cloud is not
m = np.clip((nd.gaussian_filter(warm, 1.2) - 0.02) / 0.10, 0, 1)
lab, n = nd.label(nd.binary_opening(m > 0.5, iterations=5))
size = nd.sum(np.ones_like(lab), lab, range(1, n + 1))
big = lab == (1 + int(np.argmax(size)))
big = nd.binary_fill_holes(nd.binary_dilation(big, iterations=9))
keep = nd.gaussian_filter(big.astype(float), 4)
inside = nd.gaussian_filter(nd.binary_erosion(nd.binary_fill_holes(nd.binary_closing(lab == (1 + int(np.argmax(size))), iterations=14)), iterations=10).astype(float), 5)
alpha = np.clip(np.maximum(m * keep, inside), 0, 1)
# The loose wisp above the cloud's left shoulder stays sky.
h, w = alpha.shape
gone = np.zeros_like(alpha)
gone[: int(0.272 * h), : int(0.572 * w)] = 1
gone[: int(0.226 * h), :] = 1
gone[: int(0.25 * h), : int(0.605 * w)] = 1
alpha *= 1 - nd.gaussian_filter(gone, 3)
out = np.dstack([np.asarray(im), (alpha * 255).astype(np.uint8)]).astype(np.uint8)
Image.fromarray(out, 'RGBA').save('public/images/house/cloud-front.webp', quality=82, alpha_quality=90)
t = Image.new('RGB', im.size, (255, 0, 255)); t.paste(im, mask=Image.fromarray((alpha * 255).astype(np.uint8))); t.resize((1200, 764)).save('/tmp/cut.png')
