"""Visual assets for the IGNITE 3 deck: backgrounds, laptop and phone mockups."""
from PIL import Image, ImageDraw, ImageFilter
import os

D = os.path.dirname(os.path.abspath(__file__))
S, O = D + '/shots/', D + '/img/'
hexc = lambda h, a=255: tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (a,)


def glow(img, cx, cy, r, color, alpha, blur=None):
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).ellipse((cx - r, cy - r, cx + r, cy + r), fill=hexc(color, int(255 * alpha)))
    layer = layer.filter(ImageFilter.GaussianBlur(blur or r * 0.55))
    img.alpha_composite(layer)


W, H = 2400, 1350


def bg_light():
    im = Image.new('RGBA', (W, H), hexc('F3F4EE'))
    glow(im, 2250, 80, 520, 'BFE66B', 0.32)
    glow(im, 60, 1350, 560, '157971', 0.09)
    d = ImageDraw.Draw(im)
    im.convert('RGB').save(O + 'bg-light.jpg', quality=92)


def bg_dark(name, curve=None):
    im = Image.new('RGBA', (W, H), hexc('143B3A'))
    glow(im, 250, 120, 760, '1F6F67', 0.55)
    glow(im, 2250, 1300, 560, 'BFE66B', 0.16)
    g = Image.new('RGBA', (W, H), (0, 0, 0, 0)); gd = ImageDraw.Draw(g)
    for x in range(0, W, 90): gd.line((x, 0, x, H), fill=(255, 255, 255, 9), width=1)
    for y in range(0, H, 90): gd.line((0, y, W, y), fill=(255, 255, 255, 9), width=1)
    im.alpha_composite(g)
    if curve:  # rising growth line with glowing nodes
        pts = curve
        gl = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d2 = ImageDraw.Draw(gl)
        d2.line(pts, fill=hexc('BFE66B', 210), width=16, joint='curve')
        im.alpha_composite(gl.filter(ImageFilter.GaussianBlur(18)))
        d3 = ImageDraw.Draw(im)
        d3.line(pts, fill=hexc('BFE66B', 255), width=5, joint='curve')
        for x, y in pts[1:-1]:
            d3.ellipse((x - 13, y - 13, x + 13, y + 13), fill=hexc('143B3A'), outline=hexc('BFE66B'), width=5)
    im.convert('RGB').save(O + name, quality=92)


def rounded_mask(size, r):
    m = Image.new('L', size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), r, fill=255); return m


def shadowed(obj, pad=70, blur=34, alpha=90, dy=26):
    w, h = obj.size
    out = Image.new('RGBA', (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    sh = Image.new('RGBA', out.size, (0, 0, 0, 0))
    sh.paste(Image.new('RGBA', (w, h), (8, 30, 29, alpha)), (pad, pad + dy), obj.split()[3])
    out.alpha_composite(sh.filter(ImageFilter.GaussianBlur(blur)))
    out.alpha_composite(obj, (pad, pad))
    return out


def laptop(src, name, crop=None):
    sc = Image.open(S + src + '.png').convert('RGB')
    if crop: sc = sc.crop(crop)
    sw = 1600; sc = sc.resize((sw, round(sc.height * sw / sc.width)), Image.LANCZOS)
    sh = sc.height; bz, top = 30, 38
    lid = Image.new('RGBA', (sw + bz * 2, sh + top + bz), (0, 0, 0, 0))
    ImageDraw.Draw(lid).rounded_rectangle((0, 0, lid.width - 1, lid.height - 1), 34, fill=hexc('1B2221'))
    ImageDraw.Draw(lid).ellipse((lid.width // 2 - 6, 14, lid.width // 2 + 6, 26), fill=hexc('3A4544'))
    lid.paste(sc, (bz, top))
    bw, bh = lid.width + 220, 44
    full = Image.new('RGBA', (bw, lid.height + bh), (0, 0, 0, 0))
    full.alpha_composite(lid, ((bw - lid.width) // 2, 0))
    d = ImageDraw.Draw(full)
    d.rounded_rectangle((0, lid.height - 4, bw - 1, lid.height + bh - 1), 22, fill=hexc('C9D0CE'))
    d.rectangle((0, lid.height - 4, bw - 1, lid.height + 8), fill=hexc('DDE3E1'))
    d.rounded_rectangle((bw // 2 - 150, lid.height - 4, bw // 2 + 150, lid.height + 12), 8, fill=hexc('AEB7B5'))
    shadowed(full, pad=80, blur=40, alpha=110, dy=30).save(O + name + '.png')


def phone(src, name):
    sc = Image.open(S + src + '.png').convert('RGB')
    sw = 620; sc = sc.resize((sw, round(sc.height * sw / sc.width)), Image.LANCZOS)
    bz = 24; body = Image.new('RGBA', (sw + bz * 2, sc.height + bz * 2), (0, 0, 0, 0))
    ImageDraw.Draw(body).rounded_rectangle((0, 0, body.width - 1, body.height - 1), 92, fill=hexc('121717'))
    body.paste(sc, (bz, bz), rounded_mask(sc.size, 72))
    ImageDraw.Draw(body).rounded_rectangle((body.width // 2 - 80, bz + 16, body.width // 2 + 80, bz + 58), 21, fill=hexc('121717'))
    shadowed(body, pad=80, blur=36, alpha=120, dy=28).save(O + name + '.png')


def browser(src, name, crop=None, w=1800):
    sc = Image.open(S + src + '.png').convert('RGB')
    if crop: sc = sc.crop(crop)
    sc = sc.resize((w, round(sc.height * w / sc.width)), Image.LANCZOS)
    bar = 52; win = Image.new('RGBA', (w, sc.height + bar), (0, 0, 0, 0))
    ImageDraw.Draw(win).rounded_rectangle((0, 0, w - 1, win.height - 1), 22, fill=hexc('FFFFFF'))
    d = ImageDraw.Draw(win)
    for i, c in enumerate(['E3826F', 'E8C26A', '8CC79A']): d.ellipse((26 + i * 30, 18, 42 + i * 30, 34), fill=hexc(c))
    d.rounded_rectangle((w // 2 - 260, 12, w // 2 + 260, 40), 14, fill=hexc('EEF1EE'))
    win.paste(sc, (0, bar), rounded_mask(sc.size, 0))
    m = rounded_mask(win.size, 22); win.putalpha(Image.composite(win.split()[3], Image.new('L', win.size, 0), m))
    shadowed(win, pad=60, blur=30, alpha=80, dy=20).save(O + name + '.png')


if __name__ == '__main__':
    bg_light(); bg_dark('bg-dark.jpg'); bg_dark('bg-title.jpg', curve=[(1150, 1340), (1380, 1262), (1580, 1288), (1800, 1150), (2000, 1182), (2230, 985), (2420, 880)]); bg_dark('bg-end.jpg', curve=[(1500, 1345), (1720, 1275), (1880, 1296), (2060, 1178), (2220, 1200), (2420, 1040)])
    laptop('ecom-home', 'lap-ecom'); laptop('sme-home', 'lap-sme')
    phone('m-shop-home', 'ph-shop')
    browser('ecom-campaign', 'br-campaign', crop=(560, 180, 2880, 790))
    browser('ecom-risk-detail', 'br-risk', crop=(560, 180, 2880, 1300))
    for f in ['lap-ecom', 'lap-sme', 'ph-shop', 'br-campaign', 'br-risk']:
        print(f, Image.open(O + f + '.png').size)
