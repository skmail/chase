# What is in a take: level, share of each band in dB of the whole, and its events (start, length, peak). python3 scratch/sound/measure.py <file>...
import subprocess, sys
import numpy as np
RATE = 44100
def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)
db = lambda x: 20 * np.log10(max(x, 1e-9))
def events(x, over=18, gap=0.06):
    n = RATE // 200
    level = np.array([db(np.sqrt(np.mean(x[i:i + n] ** 2))) for i in range(0, len(x) - n, n)])
    top, found, start, last = level.max(), [], None, 0
    for i, v in enumerate(level):
        if v > top - over:
            if start is None: start = i
            last = i
        elif start is not None and (i - last) * n / RATE > gap:
            found.append((start * n / RATE, (last - start + 1) * n / RATE, level[start:last + 1].max())); start = None
    if start is not None: found.append((start * n / RATE, (last - start + 1) * n / RATE, level[start:last + 1].max()))
    return level, found
if __name__ == '__main__':
    for path in sys.argv[1:]:
        x = read(path)
        power = np.abs(np.fft.rfft(x)) ** 2
        hz = np.fft.rfftfreq(len(x), 1 / RATE)
        bands = [(0, 60), (60, 400), (400, 2000), (2000, 6000), (6000, 22000)]
        level, found = events(x)
        print(path.split('/')[-1], f'{len(x)/RATE:.1f} s, mean {db(np.sqrt(np.mean(x**2))):.0f} dB, peak {db(np.abs(x).max()):.0f}, quiet {np.percentile(level,10):.0f}, loud {np.percentile(level,95):.0f}')
        print('   bands', ' '.join(f'{a}-{b}: {10*np.log10(power[(hz>=a)&(hz<b)].sum()/power.sum()+1e-12):.0f}' for a, b in bands))
        print('   events', len(found), ' '.join(f'{s:.2f}+{l:.2f}({p:.0f})' for s, l, p in found[:24]))
