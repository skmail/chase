"""How each file sounds, in numbers: level, the part of its energy in each band (dB of the whole), swell, and for steps the decay and the likeness of the takes."""
import glob, re, subprocess, sys
import numpy as np

RATE = 48000
def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)
def db(x): return 10 * np.log10(max(x, 1e-12))
def bands(x):
    power = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2
    hz = np.fft.rfftfreq(len(x), 1 / RATE)
    return [db(power[(hz >= a) & (hz < b)].sum() / power.sum()) for a, b in ((0, 200), (200, 1000), (1000, 3000), (3000, 6000), (6000, 24000))]
def swell(x):
    n = RATE // 2
    levels = [db(np.mean(x[i:i + n] ** 2)) for i in range(0, len(x) - n, n)]
    return np.percentile(levels, 95) - np.percentile(levels, 5) if levels else 0

takes = dict((name.strip("'"), (int(count), float(seconds))) for name, count, seconds in re.findall(r"^  ('?[\w-]+'?): \{ count: (\d+), seconds: ([\d.]+)", open('src/game/sound/takes.ts').read(), re.M))
files = sys.argv[1:] or sorted(glob.glob('sounds/public/sound/*.ogg'))
print(f"{'':14}{'s':>6}{'rms':>7}{'peak':>7} | {'<200':>6}{'-1k':>6}{'-3k':>6}{'-6k':>6}{'>6k':>6} | swell, or decay of each take")
for path in files:
    x = read(path); name = path.split('/')[-1].rsplit('.', 1)[0]
    line = f"{name:14}{len(x) / RATE:6.1f}{db(np.mean(x ** 2)):7.1f}{20 * np.log10(np.abs(x).max()):7.1f} | " + ''.join(f'{b:6.0f}' for b in bands(x)) + ' | '
    if name in takes:
        count, seconds = takes[name]; n = int(seconds * RATE); falls = []
        for k in range(count):
            one = x[k * n:(k + 1) * n]; w = max(len(one) // 20, 1)
            levels = [np.mean(one[i:i + w] ** 2) for i in range(0, len(one) - w + 1, w)]
            falls.append(db(max(levels)) - db(np.mean(levels[-len(levels) // 4:])))
        line += ' '.join(f'{fall:.0f}' for fall in falls)
    else: line += f'{swell(x):.1f}'
    print(line)
