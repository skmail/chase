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
    'splash': ('splash', [2.16, 2.58, 2.78, 3.02, 3.23, 3.67], 0.21, 90, 6000),
    'landing': ('landing', [0.60], 0.55, 40, 5000),
    'breath': ('breath', [1.38, 1.68, 2.04], 0.28, 80, 5000),
    'twigs': ('twigs', [1.59, 1.97, 2.69, 3.77, 4.00], 0.11, 300, 7000),
    'plunge': ('plunge', [0.33, 1.18], 0.85, 60, 6000),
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
# Beats a minute of the chase: nearly one for each stride of the lion.
BEATS = 156

quoted = lambda name: f"'{name}'" if '-' in name else name
def read(name, sides=1):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', ROOT / f'scratch/sound/takes/{name}.mp3', '-ac', str(sides), '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    return x if sides == 1 else x.reshape(-1, sides)
def band(x, low, high): return sosfiltfilt(butter(3, [low, high], 'bandpass', fs=RATE, output='sos'), x, axis=0)
db = lambda x: 20 * np.log10(max(np.sqrt(np.mean(x ** 2)), 1e-9))
def write(name, x):
    file = ROOT / f'public/sound/{name}.ogg'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', str(x.ndim), '-i', '-', '-c:a', 'libopus', '-b:a', '96k' if name.startswith('music') else '80k', file], input=x.astype(np.float32).tobytes(), check=True)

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

def step(dice, seconds, weight, ground, grains=0):
    """One step: the weight that comes down, the ground that gives way below it, and loose grains that fall back. weight: Hz, seconds, level. ground: low, high, seconds, level."""
    n = int(seconds * RATE)
    t = np.arange(n) / RATE
    vary = lambda x, much=0.12: x * dice.uniform(1 - much, 1 + much)
    hz, long, level = weight
    hz, long = vary(hz), vary(long)
    # A soft body has no tone: its pitch falls at once, and a low noise lies over it.
    thud = np.sin(2 * np.pi * (hz * t + hz * 0.02 * (1 - np.exp(-t / 0.02)))) * np.exp(-t / long) * np.minimum(t / 0.007, 1)
    low = band(dice.standard_normal(n + 4000), 40, 260)[2000:2000 + n]
    thud = level * (0.6 * thud + 0.8 * low / np.abs(low).max() * np.exp(-t / (long * 0.8)) * np.minimum(t / 0.006, 1))
    a, b, gives, loud = ground
    noise = band(dice.standard_normal(n + 4000), vary(a), vary(b))[2000:2000 + n]
    # The heel, and a moment later the toes.
    late = dice.uniform(0.018, 0.034)
    form = np.exp(-t / vary(gives)) * np.minimum(t / 0.005, 1) + 0.6 * np.exp(-np.maximum(t - late, 0) / vary(gives)) * np.clip((t - late) / 0.006, 0, 1)
    out = thud + loud * noise / np.abs(noise).max() * form
    for _ in range(int(vary(grains, 0.4))):
        at, wide = int(dice.exponential(0.035) * RATE + 0.01 * RATE), int(dice.uniform(0.001, 0.004) * RATE)
        if at + wide < n * 0.7: out[at:at + wide] += dice.standard_normal(wide) * np.hanning(wide) * dice.uniform(0.02, 0.09) * loud * 2
    out = band(np.pad(out, 2000), 40, 6000)[2000:-2000]
    out *= np.cos(np.clip((t / seconds - 0.4) / 0.6, 0, 1) * np.pi / 2) ** 3
    return 0.5 * out / np.abs(out).max()

STEPS = {
    'paw-earth': lambda dice: step(dice, 0.24, (62, 0.045, 1), (180, 1400, 0.028, 0.3), 6),
    'paw-sand': lambda dice: step(dice, 0.26, (58, 0.035, 0.7), (500, 3400, 0.045, 0.36), 26),
    'paw-mud': lambda dice: step(dice, 0.26, (70, 0.05, 0.9), (220, 1100, 0.05, 0.6)),
    'hoof-earth': lambda dice: step(dice, 0.17, (98, 0.024, 0.9), (260, 1900, 0.015, 0.4), 5),
    'hoof-sand': lambda dice: step(dice, 0.18, (88, 0.02, 0.7), (600, 3600, 0.03, 0.42), 18),
    'hoof-mud': lambda dice: step(dice, 0.2, (104, 0.03, 0.8), (240, 1300, 0.035, 0.6)),
}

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
for name, make in STEPS.items():
    cuts = [make(np.random.default_rng([k, len(name), ord(name[-1])])) for k in range(12)]
    falls = [max(db(cut[i:i + 960]) for i in range(0, len(cut) - 960, 480)) - db(cut[-len(cut) // 4:]) for cut in cuts]
    print(f'{name}: 12 steps made by code, fall {min(falls):.0f} to {max(falls):.0f} dB')
    if min(falls) < 15: failed.append(f'{name} does not fall 15 dB to its end')
    write(name, np.concatenate(cuts))
    sounds[name] = {'count': 12, 'seconds': len(cuts[0]) / RATE}
# Music: the first piece plays once. The two others are loops of whole bars, on the same beat, so that one can go over into the other one.
write('music-stalk', np.clip(read('music-stalk', 2)[:25 * RATE] * 0.8, -1, 1))
for name, (bpm, first) in {'music-chase': (155.05, 0.278), 'music-night': (156.05, 0.375)}.items():
    x = read(name, 2)
    beat = 60 / bpm
    # From the first beat of the third bar on, 48 bars and the time of the seam.
    start, long, over = first + 8 * beat, 192 * beat, beat
    x = x[int(start * RATE):][:int((long + over) * RATE)].copy()
    n, k = int(long * RATE), int(over * RATE)
    t = np.linspace(0, np.pi / 2, k)[:, None]
    end = x[n:n + k]
    x = x[:n]
    # The end goes on over the begin: the seam lies in the sound of the first beat.
    x[:len(end)] = x[:len(end)] * np.sin(t[:len(end)]) + end * np.cos(t[:len(end)])
    at = np.linspace(0, n - 1, int(192 * 60 / BEATS * RATE))
    x = np.stack([np.interp(at, np.arange(n), x[:, side]) for side in (0, 1)], 1)
    x *= 10 ** (-16 / 20) / np.sqrt(np.mean(x ** 2))
    print(f'{name}: loop of {len(x) / RATE:.2f} s at {BEATS} beats a minute')
    write(name, x)
lines = '\n'.join(f"  {quoted(name)}: {{ count: {s['count']}, seconds: {s['seconds']} }}," for name, s in sounds.items())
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
export const MUSIC = ['music-stalk', 'music-chase', 'music-night'] as const;
export type MusicName = (typeof MUSIC)[number];
""")
if failed: sys.exit('FAILED: ' + '; '.join(failed))
