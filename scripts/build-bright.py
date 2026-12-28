#!/usr/bin/env python3
"""A photograph whose brightest parts are brighter than white, for
/the-light-itself/ (roadmap 3, 2026-12-28).

  build-bright.py <print.png> <gain.npy> <out.jpg> [quality]

One file for every screen. The JPEG is the print exactly as it is on the site;
behind it lies a small gray map that says, for each place, how much brighter
the camera recorded it than white can show. A screen with room above white
uses the map; every other screen ignores it. The map is measured from the raw
file (docs/DESIGN.md, "The light itself"), never drawn.

Written to the letter of two agreements so that no browser has to guess: Ultra
HDR 1.0 (hdrgm in XMP, for Chrome and Android) and ISO 21496-1 (for Safari and
Apple). Needs numpy, opencv-python-headless and Pillow.
"""
import io, struct, sys
import cv2, numpy as np
from PIL import Image

NS = 'http://ns.adobe.com/hdr-gain-map/1.0/'
XMP = b'http://ns.adobe.com/xap/1.0/\0'
ISO = b'urn:iso:std:iso:ts:21496:-1\0'
OFFSET = 1 / 64

def seg(marker, body): return bytes([0xFF, marker]) + struct.pack('>H', len(body) + 2) + body
def packet(attrs, inner=''):
    return XMP + (f'<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" {attrs}>{inner}</rdf:Description></rdf:RDF></x:xmpmeta>').encode()
def jpeg(im, q, **kw):
    b = io.BytesIO(); im.save(b, 'JPEG', quality=q, optimize=True, **kw); return b.getvalue()

def build(print_png, gain, out, q=84):
    base = Image.fromarray(cv2.imread(print_png)[:, :, ::-1])
    h, w = gain.shape
    stops = np.log2(np.maximum(cv2.resize(gain, (w // 2, h // 2), interpolation=cv2.INTER_AREA), 1))
    top = float(max(stops.max(), 0.05))
    grey = Image.fromarray(np.round(stops / top * 255).astype(np.uint8))
    d = 1_000_000
    n = lambda v: struct.pack('>II', round(v * d), d)
    iso = ISO + struct.pack('>HHB', 0, 0, 0x40) + n(0) + n(top) + n(0) + n(top) + n(1) + n(OFFSET) + n(OFFSET)
    m = jpeg(grey, 88)
    gain_xmp = packet(f'xmlns:hdrgm="{NS}" hdrgm:Version="1.0" hdrgm:GainMapMin="0" hdrgm:GainMapMax="{top:.6f}" hdrgm:Gamma="1" hdrgm:OffsetSDR="{OFFSET}" hdrgm:OffsetHDR="{OFFSET}" hdrgm:HDRCapacityMin="0" hdrgm:HDRCapacityMax="{top:.6f}" hdrgm:BaseRenditionIsHDR="False"')
    second = m[:2] + seg(0xE1, gain_xmp) + seg(0xE2, iso) + m[2:]
    p = jpeg(base, q, subsampling=0, progressive=True)
    main_xmp = packet(f'xmlns:Container="http://ns.google.com/photos/1.0/container/" xmlns:Item="http://ns.google.com/photos/1.0/container/item/" xmlns:hdrgm="{NS}" hdrgm:Version="1.0"',
        f'<Container:Directory><rdf:Seq><rdf:li rdf:parseType="Resource"><Container:Item Item:Semantic="Primary" Item:Mime="image/jpeg"/></rdf:li><rdf:li rdf:parseType="Resource"><Container:Item Item:Semantic="GainMap" Item:Mime="image/jpeg" Item:Length="{len(second)}"/></rdf:li></rdf:Seq></Container:Directory>')
    head = p[:2] + seg(0xE1, main_xmp) + seg(0xE2, ISO + struct.pack('>HH', 0, 0))
    def mpf(total, start):
        ifd = struct.pack('>H', 3) + struct.pack('>HHI4s', 0xB000, 7, 4, b'0100') + struct.pack('>HHII', 0xB001, 4, 1, 2) + struct.pack('>HHII', 0xB002, 7, 32, 50) + struct.pack('>I', 0)
        rows = struct.pack('>IIIHH', 0x00030000, total, 0, 0, 0) + struct.pack('>IIIHH', 0, len(second), total - start, 0, 0)
        return seg(0xE2, b'MPF\0' + b'MM\0*' + struct.pack('>I', 8) + ifd + rows)
    size = len(mpf(0, 0))
    total = len(head) + size + len(p) - 2
    start = len(head) + 4 + 4  # the offsets count from the byte-order mark
    file = head + mpf(total, start) + p[2:]
    assert len(file) == total
    open(out, 'wb').write(file + second)
    return top, total, len(second)

if __name__ == '__main__':
    t = build(sys.argv[1], np.load(sys.argv[2]), sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 84)
    print(f'{sys.argv[3]}: up to {t[0]:.2f} stops above white, {(t[1] + t[2]) // 1024} KB, of which the map is {t[2] // 1024} KB')
