# The middle of each picture of a sheet of look.mjs, larger: python3 scratch/heads.py <name>
import sys, glob
from PIL import Image
n = sys.argv[1]
files = sorted(f for f in glob.glob(f'scratch/shots/{n}-[0-9].jpg'))[:4]
s = Image.new('RGB', (1200, 500 * ((len(files) + 1) // 2)))
for i, f in enumerate(files):
    s.paste(Image.open(f).crop((340, 190, 940, 690)), (600 * (i % 2), 500 * (i // 2)))
s.save(f'scratch/shots/{n}-heads.jpg', quality=90)
