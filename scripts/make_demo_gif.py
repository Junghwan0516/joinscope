"""Assemble actual browser screenshots into the README walkthrough.

Capture the four documented public-demo states first (see docs/demo-capture.md).
Requires Pillow; no site or engine dependencies are introduced.
"""
import argparse
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

parser = argparse.ArgumentParser()
parser.add_argument('frames', type=Path)
parser.add_argument('--output', type=Path, default=Path('docs/demo.gif'))
args = parser.parse_args()
steps = [
 ('01-left.jpg', 'LEFT JOIN: the original 1,000 becomes 1,300'),
 ('02-source-rows.jpg', 'Trace C-01: two orders match two customer records'),
 ('03-inner.jpg', 'INNER JOIN: +300 duplicated - 100 excluded = 1,200'),
 ('04-sql.jpg', 'Inspect the SQL template; keep the source-row evidence'),
]
font = None
for font_path in ['/System/Library/Fonts/Supplemental/Arial.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']:
    if Path(font_path).exists():
        font = ImageFont.truetype(font_path, 19)
        break
if font is None: font = ImageFont.load_default()
frames = []
for index, (filename, caption) in enumerate(steps, 1):
    image = Image.open(args.frames / filename).convert('RGB')
    image = image.resize((1100, round(image.height * 1100 / image.width)), Image.Resampling.LANCZOS)
    canvas = Image.new('RGB', (1100, image.height + 62), '#153a30')
    canvas.paste(image, (0, 62))
    draw = ImageDraw.Draw(canvas)
    draw.text((20, 19), f'{index:02d} / 04', fill='#d7f181', font=font)
    draw.text((132, 19), caption, fill='#ffffff', font=font)
    frames.append(canvas)
# Shared palette avoids color changes between the four recorded states.
contact = Image.new('RGB', (1100, frames[0].height * len(frames)))
for i, frame in enumerate(frames): contact.paste(frame, (0, i * frame.height))
palette = contact.quantize(colors=160, method=Image.Quantize.MEDIANCUT)
quantized = [f.quantize(palette=palette, dither=Image.Dither.NONE) for f in frames]
args.output.parent.mkdir(parents=True, exist_ok=True)
quantized[0].save(args.output, save_all=True, append_images=quantized[1:],
    duration=[2800, 3500, 3000, 2800], loop=0, optimize=True, disposal=2)
print(f'{args.output}: {args.output.stat().st_size:,} bytes; {len(frames)} real screenshots')
