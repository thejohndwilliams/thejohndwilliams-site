#!/usr/bin/env python3
"""The words on the link pictures, drawn once from the site's own typeface.

The server that builds the site does not have EB Garamond, and a picture made
there fell back to DejaVu Serif: every link John sent carried
the wrong letters. So the letters are drawn here, on a machine that has the
font, and committed as outlines. Run it again only when a title changes:

    pip install uharfbuzz fonttools brotli
    python3 scripts/og-type.py

Reads the titles from scripts/og-cards.json. Writes scripts/og-type.json.
"""
import io, json, pathlib
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

HERE = pathlib.Path(__file__).parent
FONT = HERE.parent / 'public/fonts/eb-garamond/eb-garamond-normal.woff2'
font = instantiateVariableFont(TTFont(FONT), {'wght': 400})
font.flavor = None
buf = io.BytesIO(); font.save(buf)
hbfont = hb.Font(hb.Face(buf.getvalue()))
upem = hbfont.face.upem

def outline(text):
    b = hb.Buffer(); b.add_str(text); b.guess_segment_properties()
    hb.shape(hbfont, b, {'kern': True, 'liga': True})
    x, d = 0, []
    funcs = hb.DrawFuncs()
    ox = [0, 0]
    p = lambda a, c: f'{a + ox[0]:.0f} {-(c + ox[1]):.0f}'
    funcs.set_move_to_func(lambda a, c, _: d.append('M' + p(a, c)))
    funcs.set_line_to_func(lambda a, c, _: d.append('L' + p(a, c)))
    funcs.set_quadratic_to_func(lambda a, c, e, f, _: d.append('Q' + p(a, c) + ' ' + p(e, f)))
    funcs.set_cubic_to_func(lambda a, c, e, f, g, h, _: d.append('C' + p(a, c) + ' ' + p(e, f) + ' ' + p(g, h)))
    funcs.set_close_path_func(lambda _: d.append('Z'))
    for info, pos in zip(b.glyph_infos, b.glyph_positions):
        if info.codepoint == 0: raise SystemExit(f'{text!r}: a letter is missing from the font')
        ox[0], ox[1] = x + pos.x_offset, pos.y_offset
        hbfont.draw_glyph(info.codepoint, funcs)
        x += pos.x_advance
    return {'w': x, 'd': ''.join(d)}

cards = json.loads((HERE / 'og-cards.json').read_text())
lines = sorted({c['line'] for c in cards})
(HERE / 'og-type.json').write_text(json.dumps({'upem': upem, 'lines': {l: outline(l) for l in lines}}, ensure_ascii=False) + '\n')
print(len(lines), 'lines drawn')
