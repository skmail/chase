# Cuts the takes of scratch/sound/takes into the files of the game: python3 tools/sound/cut.py
# A file of single sounds has one slot of equal length for each of them. A bed is a loop without a seam. It fails when a sound breaks a rule.
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfiltfilt
RATE = 48000
ROOT = Path(__file__).resolve().parents[2]
# name: take, where each sound starts, seconds of a slot, low and high end in Hz
CUTS = {
    'paws': ('paws', [0.78, 1.34, 1.87, 2.40, 5.36], 0.26, 45, 5000),
    'hooves': ('hooves', [3.20, 3.39, 3.59, 3.75, 3.95, 4.71, 5.09], 0.16, 90, 7000),
    'splash': ('splash', [2.16, 2.58, 2.78, 3.02, 3.23, 3.67], 0.21, 90, 6000),
    'landing': ('landing', [0.60], 0.55, 40, 5000),
    'breath': ('breath', [1.38, 1.68, 2.04], 0.28, 80, 5000),
    'snarl': ('snarl', [0.31], 1.25, 50, 7000),
    'gravel': ('gravel', [1.57, 2.28, 2.97, 3.72, 4.45, 5.14, 5.85], 0.28, 90, 6500),
    'twigs': ('twigs', [1.59, 1.97, 2.69, 3.77, 4.00], 0.11, 300, 7000),
    'plunge': ('plunge', [0.33, 1.18], 0.85, 60, 6000),
    'growl': ('growl', [0.50, 1.07, 2.75], 0.95, 45, 3500),
    'snort': ('snort', [1.25, 4.38], 0.65, 70, 6500),
    'wings': ('wings', [0.87], 1.3, 120, 6000),
    'stones': ('stones', [0.58], 1.6, 150, 6500),
    'robin': ('robin', [1.42, 10.43], 2.35, 1500, 8000),
    'pigeon': ('pigeon', [0.76, 2.25], 2.05, 120, 2500),
    'eagle': ('eagle', [2.68], 1.0, 300, 6000),
    'owl': ('owl', [2.44], 1.35, 250, 2500),
    'frog': ('frogs', [2.50, 3.42], 0.85, 90, 4000),
    'cricket': ('crickets', [0.13, 0.58, 1.01, 1.53, 1.98, 2.46, 2.94, 3.42], 0.3, 2000, 5800),
}
# A bed is around the listener. The last two are water, which has a place in the world.
BEDS = {
    'forest': ('world-forest', 250, 9000), 'grassland': ('world-grassland', 120, 9000), 'canyon': ('world-canyon', 60, 8000),
    'marsh': ('world-marsh', 100, 9000), 'twilight': ('world-twilight', 100, 9000),
    'leaves': ('leaves', 80, 4500), 'air': ('air', 45, 1200), 'rustle': ('rustle', 250, 4200),
    'waterfall': ('waterfall', 45, 4200), 'river': ('river', 120, 4500),
}
WATERS = ('waterfall', 'river')

def read(name, sides=1):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', ROOT / f'scratch/sound/takes/{name}.mp3', '-ac', str(sides), '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    return x if sides == 1 else x.reshape(-1, sides)
def band(x, low, high): return sosfiltfilt(butter(3, [low, high], 'bandpass', fs=RATE, output='sos'), x, axis=0)
db = lambda x: 20 * np.log10(max(np.sqrt(np.mean(x ** 2)), 1e-9))
def write(name, x):
    file = ROOT / f'public/sound/{name}.ogg'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', str(x.ndim), '-i', '-', '-c:a', 'libopus', '-b:a', '80k', file], input=x.astype(np.float32).tobytes(), check=True)

def slot(x, start, seconds):
    n = int(seconds * RATE)
    cut = x[int(start * RATE):][:n].copy()
    rise, fall = int(0.004 * RATE), int(n * 0.6)
    cut[:rise] *= np.linspace(0, 1, rise)
    cut[-fall:] *= np.cos(np.linspace(0, np.pi / 2, fall)) ** 3
    cut *= 0.5 / np.abs(cut).max()
    window = int(n * 0.15)
    loudest = max(db(cut[i:i + window]) for i in range(0, n - window, window // 3))
    return cut, loudest - db(cut[-n // 4:])

failed, sounds = [], {}
for name, (take, starts, seconds, low, high) in CUTS.items():
    x = band(read(take), low, high)
    slots = [slot(x, start, seconds) for start in starts]
    falls = [fall for _, fall in slots]
    print(f'{name}: {len(slots)} sounds of {seconds} s, fall {min(falls):.0f} to {max(falls):.0f} dB')
    if min(falls) < 15: failed.append(f'{name} does not fall 15 dB to its end')
    write(name, np.concatenate([cut for cut, _ in slots]))
    sounds[name] = {'count': len(slots), 'seconds': seconds}
for name, (take, low, high) in BEDS.items():
    x = band(read(take, 2), low, high)[RATE // 4:-RATE // 4]
    over = 2 * RATE
    t = np.linspace(0, np.pi / 2, over)[:, None]
    x[:over] = x[:over] * np.sin(t) + x[-over:] * np.cos(t)
    x = x[:-over]
    x *= 10 ** (-26 / 20) / np.sqrt(np.mean(x ** 2))
    power, hz = np.abs(np.fft.rfft(x.mean(1))) ** 2, np.fft.rfftfreq(len(x), 1 / RATE)
    hiss = 10 * np.log10(power[hz > 6000].sum() / power.sum() + 1e-12)
    print(f'{name}: loop of {len(x) / RATE:.1f} s, above 6 kHz {hiss:.0f} dB')
    if hiss > -20: failed.append(f'{name} hisses')
    write(name, x)
lines = '\n'.join(f"  {name}: {{ count: {s['count']}, seconds: {s['seconds']} }}," for name, s in sounds.items())
(ROOT / 'src/game/sound/takes.ts').write_text(f"""/** Made by tools/sound/cut.py: how many sounds each file of public/sound holds, and the seconds of each one. */
export const TAKES = {{
{lines}
}} as const;
export type TakeName = keyof typeof TAKES;

export const BEDS = [{', '.join(f"'{name}'" for name in BEDS if name not in WATERS)}] as const;
export type BedName = (typeof BEDS)[number];
/** Loops with a place in the world. */
export const WATERS = [{', '.join(f"'{name}'" for name in WATERS)}] as const;
export type WaterName = (typeof WATERS)[number];
""")
if failed: sys.exit('FAILED: ' + '; '.join(failed))
