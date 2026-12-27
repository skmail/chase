# Cuts the takes of scratch/sound/takes into the files of the game: python3 tools/sound/cut.py
# A file of single sounds has one slot of equal length for each of them. A bed is a loop without a seam. It fails when a sound breaks a rule.
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter1d, maximum_filter1d, uniform_filter1d
from scipy.signal import butter, istft, sosfiltfilt, stft
RATE = 48000
ROOT = Path(__file__).resolve().parents[2]
# name: take, where each sound starts, seconds of a slot, low and high end in Hz. A sound from more than one take has (take, start) in its list.
CUTS = {
    'splash': ('splash', [2.16, 2.58, 2.78, 3.02, 3.23, 3.67], 0.21, 90, 4500),
    'landing': ('landing', [0.60], 0.55, 40, 5000),
    'breath': ('breath', [1.38, 1.68, 2.04], 0.28, 80, 5000),
    'twigs': ('twigs', [1.59, 1.97, 2.69, 3.77, 4.00], 0.11, 300, 7000),
    'plunge': ('plunge', [0.33, 1.18], 0.85, 60, 4500),
    'snort': ('snort', [1.25, 4.38, ('gazelle-2', 0.84), ('gazelle-2', 2.43), ('gazelle-2', 3.95)], 0.65, 70, 6500),
    'wings': ('wings', [0.87, ('wings-2', 1.50), ('wings-3', 0.72)], 1.3, 120, 6000),
    'bark': ('deer-bark-1', [0.38, 1.83, 3.48, 4.73, 6.93, 8.78, 10.48, *(('deer-bark-2', at) for at in (0.18, 3.03, 4.03, 5.78, 6.48, 8.78))], 0.5, 200, 5000),
    'bleat': ('fawn', [2.12, 3.62, 9.42], 0.7, 400, 5000),
    'bray': ('zebra-2', [0.47, 3.32, 6.72, 8.57, ('zebra-1', 1.22), ('zebra-1', 2.57), ('zebra-1', 6.22)], 1.0, 250, 5500),
    'caw': ('crow', [2.27, 2.97, 3.82, 4.57, 5.27], 0.65, 500, 5500),
    'quack': ('duck', [7.17, 7.87, 8.67], 0.6, 300, 5000),
    'nicker': ('herd-1', [0.02, 3.22, 9.07, *(('herd-2', at) for at in (0.57, 7.37, 10.37))], 1.0, 90, 4500),
    'songbird': ('songbird-1', [1.32, 5.12, 2.92, ('songbird-2', 7.67)], 1.25, 1800, 7000),
    'curlew': ('curlew', [6.87], 1.3, 900, 5500),
    'moorhen': ('moorhen', [7.30, 7.72], 0.8, 700, 4500),
    'nightbird': ('night-1', [9.67], 0.65, 1000, 5000),
    # The voice of an attack begins in the growl, and its loudest part comes when the lion is in the air.
    'roar': ('roar-1', [1.28, 5.50, ('roar-2', 1.42), ('roar-2', 5.52), ('roar-2', 10.62)], 1.1, 70, 7000),
    'growl': ('growl-1', [1.60, 5.90, 11.15, *(('growl-2', at) for at in (0.15, 3.14, 6.46, 9.60))], 1.0, 80, 7000),
    'cub': ('cub', [0.87, 11.10, 11.66, 12.22], 0.5, 200, 6000),
    # The whole weight of a lion on bare stone.
    'boulder': ('boulder-2', [0.725, 1.195, 1.765, ('boulder-1', 1.065), ('boulder-1', 1.575)], 0.42, 45, 7000),
    'stones': ('stones', [0.58], 1.6, 150, 6500),
    'blackbird': ('blackbird', [0.72, 11.78], 1.95, 1000, 5000),
    'robin': ('robin', [1.72, 10.58], 1.75, 1500, 8500),
    'woodpecker': ('woodpecker', [0.58, 11.40], 1.3, 250, 6000),
    'graze': ('graze', [3.27, 3.70, 4.28, 5.18, 5.93, 9.76], 0.3, 250, 6500),
    # Elephants: only the rumbles that have no clear tone, or they would sound like a horn.
    'rumble': ('rumble-1', [5.62, 14.05, ('rumble-2', 1.12)], 1.9, 35, 4000),
    'trunk': ('trunk', [1.45, 9.95], 2.1, 120, 5000),
    'pigeon': ('pigeon', [0.76, 2.25], 2.05, 120, 2500),
    'eagle': ('eagle', [2.68], 1.0, 300, 6000),
    'owl': ('owl', [2.44], 1.35, 250, 2500),
    'frog': ('frogs', [2.50, 3.42], 0.85, 90, 4000),
    'cricket': ('crickets', [0.13, 0.58, 1.01, 1.53, 1.98, 2.46, 2.94, 3.42], 0.3, 2000, 5800),
}
# A roar has its power below 300 Hz, where small loudspeakers give nothing back: its rasp comes forward. And how long such a voice needs to come in.
RASP = [(60, -10), (150, -4), (350, 3), (900, 8), (2500, 7), (6000, -8)]
# And calls that swell slowly, with their tone.
VOICED = {'roar': 0.07, 'growl': 0.05}
SOFT = {'rumble': [(40, 0), (90, 5), (300, 2), (600, -5), (1500, -18), (4000, -40)], 'trunk': [(120, 0), (900, 0), (2500, -6), (5000, -24)]}
# The steps of one walk on each ground: where each one begins, seconds of a slot, and the tone as points of Hz and dB. A paw is round and dark, a hoof is short.
STEPS = {
    'paw-earth': ([0.240, 0.935, 1.780, 2.525, 3.270, 4.105, 4.940, 7.110, 8.575, 9.220], 0.24, [(45, 0), (400, 0), (1500, -4), (3500, -10), (6000, -26)]),
    'paw-sand': ([0.980, 2.350, 3.610, 4.930, 5.700, 6.115, 6.755, 7.360, 8.805], 0.26, [(45, 0), (500, 0), (2000, -4), (4000, -9), (6500, -26)]),
    'paw-mud': ([0.425, 1.245, 2.010, 3.615, 5.210, 5.625, 6.460, 6.910, 7.335, 8.915], 0.26, [(60, 4), (300, 3), (900, 0), (1800, -12), (4000, -24), (6500, -40)]),
    'hoof-earth': ([0.445, 1.250, 2.040, 3.695, 4.475, 5.460, 6.035, 6.775, 8.320, 9.185], 0.16, [(60, 0), (1200, 0), (3000, -6), (6000, -24)]),
    'hoof-sand': ([0.510, 1.150, 3.205, 3.845, 4.565, 5.280, 6.045, 6.775, 8.120, 8.915], 0.17, [(60, 4), (800, 2), (2000, -4), (4000, -9), (6500, -26)]),
    'paw-rock': ([4.740, 0.000] * 4, 0.24, [(45, -8), (250, -3), (700, 5), (1500, 11), (3500, 7), (7000, -20)]),
    'hoof-rock': ([0.63, 0.94, 1.24, 1.54, 1.86, 4.94, 7.30, 9.42, 11.47], 0.16, [(60, 8), (300, 6), (1000, 2), (2500, -6), (5000, -22)]),
    'paw-grass': ([1.70, 2.07, 2.46, 2.85, 3.99, 4.38, 5.48, 5.85, 6.22, 6.58], 0.3, [(45, -10), (250, -3), (1200, 5), (3000, 2), (6500, -20)]),
    'hoof-grass': ([1.13, 2.12, 2.46, 2.77, 3.44, 4.08, 4.46, 6.10, 6.79, 7.41], 0.22, [(60, -10), (250, -3), (1200, 5), (3000, 2), (6500, -20)]),
    'hoof-mud': ([1.470, 1.975, 2.535, 3.390, 5.285, 5.880, 6.500, 7.665, 8.795, 9.360], 0.18, [(60, 5), (400, 3), (1000, 0), (2000, -9), (4000, -20), (6500, -40)]),
}
# Where the walk of a ground lies, when its file has another name.
WALKS = {'paw-rock': 'rock-paw', 'hoof-rock': 'rock-hoof', 'paw-grass': 'grass-run-1', 'hoof-grass': 'grass-run-2'}
# The body of a step: the weight of a lion on its pads, and the hollow knock of a small hoof. Where each one is loudest, and its tone. The walk above lies over it
# as the touch of the ground, so many dB softer. A lion has few recordings, so each one also comes a little lower and higher, like another leg.
LION = [('lion-earth-1', 0.19), ('lion-earth-1', 7.38), ('lion-earth-2', 1.41), ('lion-earth-2', 9.67), ('lion-sand', 4.35), ('lion-sand', 8.19), ('lion-sand', 11.56)]
DEER = [('deer-earth-2', at) for at in (1.38, 1.88, 2.84, 3.39, 3.89, 5.57, 8.00, 10.44, 12.40)] + [('deer-earth-1', 5.30), ('deer-earth-1', 5.72)]
# Small loudspeakers give nothing back below 120 Hz, so the second and third tone of the thud carry it there.
PAW = [(45, -3), (90, 0), (160, 5), (300, 8), (700, 8), (1500, 2), (3000, -14), (6000, -40)]
HOOF = [(60, -8), (110, -3), (200, 2), (500, 7), (1200, 8), (2200, 2), (4000, -12), (7000, -40)]
BODIES = {
    'paw-earth': (LION, PAW, 9, 1), 'paw-sand': (LION, PAW, 6, 0.94), 'paw-mud': (LION, PAW, 3, 0.9), 'paw-grass': (LION, PAW, -3, 0.97), 'paw-rock': (LION, PAW, -6, 1.12),
    'hoof-earth': (DEER, HOOF, 10, 1), 'hoof-sand': (DEER, HOOF, 6, 0.94), 'hoof-mud': (DEER, HOOF, 3, 0.88), 'hoof-grass': (DEER, HOOF, -3, 0.97), 'hoof-rock': (DEER, HOOF, -3, 1.1),
}
# Parts of one long soft brush through grass. A swish swells and goes, and has nothing low in it, or it would sound like a foot.
SWISHES = ([1.60, 2.15, 2.70, 3.15, 5.90, 7.00], 0.62, [(500, -44), (950, 0), (1500, 0), (2200, -7), (3500, -22), (5500, -45)])
# A bed is around the listener: its take, the part of a steady noise in dB that is taken away between the voices, the dB of its slow tide, and its tone.
BEDS = {
    'forest': ('far-forest', 14, 0, [(60, -24), (150, -8), (400, 0), (1500, -4), (4500, -11), (8000, -34)]),
    # The wood before anything happens: many small birds far away, and hardly any air.
    'morning': ('morning-2', 16, 0, [(60, -26), (150, -9), (400, 0), (1500, -1), (3000, -9), (5000, -15), (8000, -36)]),
    'grassland': ('far-grassland', 12, 0, [(60, -24), (150, -8), (400, 0), (1500, -7), (5000, -15), (8000, -36)]),
    'canyon': ('far-canyon', 0, 3, [(50, -12), (120, 0), (600, 0), (1500, -8), (4000, -24)]),
    'marsh': ('far-marsh', 12, 0, [(60, -24), (150, -3), (900, 0), (2000, -10), (5000, -22), (8000, -40)]),
    'twilight': ('far-twilight', 12, 0, [(60, -20), (150, 0), (1500, -2), (3000, -12), (6000, -22), (8000, -40)]),
    'trees': ('trees', 0, 1, [(50, -12), (120, 0), (700, 0), (1500, -8), (3000, -20), (6000, -40)]),
    'air': ('air', 0, 0, [(45, -9), (90, 0), (400, 0), (1200, -18), (3000, -50)]),
}
# Water has a place in the world: body, no hiss, and a flow that swells.
WATERS = {
    'waterfall': ('pool', 0, 3.5, [(50, 0), (90, 8), (300, 6), (700, 0), (1500, -6), (2500, -13), (6000, -40)]),
    'river': ('stream', 0, 3.5, [(50, 0), (100, 9), (350, 6), (800, 0), (1500, -4), (2500, -10), (6000, -40)]),
}
# Beats a minute of the chase: nearly one for each stride of the lion.
BEATS = 156

quoted = lambda name: f"'{name}'" if '-' in name else name
def read(name, sides=1):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', ROOT / f'scratch/sound/takes/{name}.mp3', '-ac', str(sides), '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    return x if sides == 1 else x.reshape(-1, sides)
def tone(x, points):
    hz, levels = zip(*points)
    f = np.fft.rfftfreq(len(x), 1 / RATE)
    gain = 10 ** (np.interp(np.log(np.maximum(f, 1)), np.log(hz), levels) / 20) * (f > 25)
    return np.fft.irfft(np.fft.rfft(x, axis=0) * (gain if x.ndim == 1 else gain[:, None]), len(x), axis=0)
def share(x, low, high):
    power, hz = np.abs(np.fft.rfft(x if x.ndim == 1 else x.mean(1))) ** 2, np.fft.rfftfreq(len(x), 1 / RATE)
    return 10 * np.log10(power[(hz >= low) & (hz < high)].sum() / power.sum() + 1e-12)
peak = lambda x: 20 * np.log10(np.abs(x).max())
def band(x, low, high): return sosfiltfilt(butter(3, [low, high], 'bandpass', fs=RATE, output='sos'), x, axis=0)
db = lambda x: 20 * np.log10(max(np.sqrt(np.mean(x ** 2)), 1e-9))
def write(name, x):
    file = ROOT / f'public/sound/{name}.ogg'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', str(x.ndim), '-i', '-', '-c:a', 'libopus', '-b:a', '96k' if name.startswith('music') else '80k', file], input=x.astype(np.float32).tobytes(), check=True)

def fall(cut):
    window = int(len(cut) * 0.15)
    return max(db(cut[i:i + window]) for i in range(0, len(cut) - window, window // 3)) - db(cut[-len(cut) // 4:])

def slot(x, start, seconds, rise=0.004):
    n = int(seconds * RATE)
    cut = x[int(start * RATE):][:n].copy()
    rise, end = int(rise * RATE), int(n * 0.6)
    cut[:rise] *= np.sin(np.linspace(0, np.pi / 2, rise)) ** 2
    cut[-end:] *= np.cos(np.linspace(0, np.pi / 2, end)) ** 3
    return cut

def quiet(x, much):
    """Takes a steady noise away, so that a far bird stands in calm air. Each tone knows its own floor."""
    f, _, z = stft(x.T, RATE, nperseg=2048)
    size = np.abs(z)
    floor = np.percentile(uniform_filter1d(size, 5), 30, axis=-1, keepdims=True) * 1.8
    gain = np.clip((size / (floor + 1e-12)) ** 2 - 0.5, 10 ** (-much / 20), 1)
    # Below 300 Hz the air itself stays.
    gain[:, f < 300] = 1
    gain = gaussian_filter1d(gaussian_filter1d(gain, 1.5, axis=1), 2.5)
    return istft(z * gain, RATE, nperseg=2048)[1].T[:len(x)]

def loop(x, much):
    """A loop without a seam that swells and calms down by some dB. The bright part goes further, as with a real gust."""
    over = 2 * RATE
    t = np.linspace(0, np.pi / 2, over)[:, None]
    x[:over] = x[:over] * np.sin(t) + x[-over:] * np.cos(t)
    x = x[:-over]
    at = np.arange(len(x))[:, None] / len(x) * 2 * np.pi
    tide = (np.sin(2 * at) + 0.7 * np.sin(3 * at + 1.3) + 0.5 * np.sin(5 * at + 4)) / 1.8
    low = band(x, 25, 700)
    x = low * 10 ** (much * tide / 20) + (x - low) * 10 ** (much * 1.5 * tide / 20)
    x *= 10 ** (-26 / 20) / np.sqrt(np.mean(x ** 2))
    # One near drop or chirp must not stand out of the calm.
    loud = maximum_filter1d(np.abs(x).max(1), RATE // 50, mode='wrap')
    return x * gaussian_filter1d(np.minimum(1, 0.35 / np.maximum(loud, 1e-9)), RATE // 200, mode='wrap')[:, None]

def body(name, number, seconds):
    hits, points, _, low = BODIES[name]
    take, top = hits[number % len(hits)]
    # Another round of the same recordings is another leg.
    pace = low * [1, 1.09, 0.92][number // len(hits) % 3]
    x = tone(read(take), points)
    x = np.interp(np.arange(0, len(x), pace), np.arange(len(x)), x)
    cut = slot(x, top / pace - 0.018, seconds, 0.012 if name.startswith('paw') else 0.005)
    return cut / np.sqrt(np.max(uniform_filter1d(cut ** 2, RATE // 20)))

failed, sounds = [], {}
def rule(holds, text):
    if not holds: failed.append(text)
def keep(name, slots, seconds):
    falls = [fall(cut) for cut in slots]
    print(f'{name}: {len(slots)} sounds of {seconds} s, fall {min(falls):.0f} to {max(falls):.0f} dB, below 400 Hz {share(np.concatenate(slots), 0, 400):.0f} dB, above 3 kHz {share(np.concatenate(slots), 3000, RATE):.0f} dB')
    rule(min(falls) >= 15, f'{name} does not fall 15 dB to its end')
    write(name, np.concatenate(slots))
    sounds[name] = {'count': len(slots), 'seconds': seconds}

for name, (take, starts, seconds, low, high) in CUTS.items():
    places = [start if isinstance(start, tuple) else (take, start) for start in starts]
    whole = {one: band(read(one), low, high) for one, _ in places}
    if name in VOICED: whole = {one: tone(x, RASP) for one, x in whole.items()}
    if name in SOFT: whole = {one: tone(x, SOFT[name]) for one, x in whole.items()}
    slots = [slot(whole[one], start, seconds, 0.2 if name in SOFT else VOICED.get(name, 0.004)) for one, start in places]
    keep(name, [cut * 0.5 / np.abs(cut).max() for cut in slots], seconds)
for name, (starts, seconds, points) in STEPS.items():
    x = tone(read(WALKS.get(name, name)), points)
    power = uniform_filter1d(x ** 2, RATE // 200)
    slots = []
    for start in starts:
        # A step must sound in the moment when the foot is down: its loudest part comes 18 ms after the begin of its slot.
        top = int(start * RATE) + int(np.argmax(power[int(start * RATE):][:int(0.16 * RATE)]))
        cut = slot(x, top / RATE - 0.018, seconds, 0.012 if name.startswith('paw') else 0.006)
        # All steps of a walk weigh the same to the ear.
        cut /= np.sqrt(np.max(uniform_filter1d(cut ** 2, RATE // 20)))
        slots.append(body(name, len(slots), seconds) + cut * 10 ** (-BODIES[name][2] / 20))
    most = max(np.abs(cut).max() for cut in slots)
    keep(name, [cut * 0.5 / most for cut in slots], seconds)
    whole = np.concatenate(slots)
    rule(len(slots) >= 8, f'{name} has too few steps')
    rule(share(whole, 3000, RATE) <= -12, f'{name} is crisp')
    rule(share(whole, 0, 400) >= -10, f'{name} has no weight')
# The heart is the lowest part of the heaviest step.
x = tone(read('paw-earth'), [(45, 0), (110, 0), (220, -10), (600, -50)])
keep('heart', [cut * 0.5 / np.abs(cut).max() for cut in [slot(x, 8.57, 0.3, 0.012)]], 0.3)
starts, seconds, points = SWISHES
x = tone(read('swish'), points)
at = np.linspace(0, 1, int(seconds * RATE))
# It comes softly in a fifth of a second.
swell = np.where(at < 0.32, np.sin(at / 0.32 * np.pi / 2) ** 2, np.cos((at - 0.32) / 0.68 * np.pi / 2) ** 3)
slots = [x[int(start * RATE):][:len(swell)] * swell for start in starts]
keep('swish', [cut * 0.06 / np.sqrt(np.max(uniform_filter1d(cut ** 2, RATE // 10))) for cut in slots], seconds)
rule(share(np.concatenate(slots), 0, 700) <= -15, 'swish has a thud')

for name, (take, less, tide, points) in {**BEDS, **WATERS}.items():
    x = tone(read(take, 2), points)
    x = loop(quiet(x, less) if less else x, tide)
    n = RATE // 2
    levels = [db(x[i:i + n]) for i in range(0, len(x) - n, n)]
    swells = np.percentile(levels, 95) - np.percentile(levels, 5)
    hiss, bright, low, body = share(x, 6000, RATE), share(x, 2500, RATE), share(x, 0, 400), share(x, 200, 2000)
    print(f'{name}: loop of {len(x) / RATE:.1f} s, peak {peak(x):.0f} dBFS, swell {swells:.1f} dB, 0-400 Hz {low:.0f}, 200-2000 Hz {body:.0f}, above 2 kHz {share(x, 2000, RATE):.0f}, above 2.5 kHz {bright:.0f}, above 6 kHz {hiss:.0f} dB')
    rule(peak(x) <= -6, f'{name} has a loud peak')
    rule(hiss <= -20, f'{name} hisses')
    rule(bright <= -6, f'{name} is brighter than its body')
    if name in WATERS: rule(low >= -12 and body >= -10 and share(x, 2000, RATE) <= -14 and swells >= 6, f'{name} is noise and not water')
    write(name, x)
# Music: the first piece plays once. Each world has a loop of twelve whole bars. All are on the same beat and on D, so that one can go over into the other one.
stalk = read('music-stalk', 2) * 0.8
# The creeping has the phrase that grows, and the heartbeat has it once more. They meet where a note fades out, in the moment of the twig.
end, on, last, k = int(19.7 * RATE), int(13.8 * RATE), int(22 * RATE), int(0.3 * RATE)
t = np.linspace(0, np.pi / 2, k)[:, None]
stalk = np.concatenate([stalk[12 * RATE:end - k], stalk[end - k:end] * np.cos(t) + stalk[on:on + k] * np.sin(t), stalk[on + k:last]])
write('music-stalk', np.clip(stalk, -1, 1))
LOOP = 96
# Beats a minute, and the second of the first beat of a bar.
PIECES = {'music-forest': (156.00, -0.038), 'music-grassland': (155.95, 0.069), 'music-canyon': (156.00, 0.776), 'music-marsh': (156.05, 0.565), 'music-twilight': (156.05, 0.009)}
for name, (bpm, first) in PIECES.items():
    x = read(name, 2)
    beat = 60 / bpm
    # From the fifth bar on, when all instruments are there, and the time of the seam.
    start, long, over = first + 32 * beat, LOOP * beat, beat
    x = x[int(start * RATE):][:int((long + over) * RATE)].copy()
    n, k = int(long * RATE), int(over * RATE)
    rule(len(x) >= n + k, f'{name} is too short')
    # A world begins at any bar of its piece: a slow build-up is made level, and the short swells stay.
    slow = np.sqrt(gaussian_filter1d((x ** 2).mean(1)[::480], 400, mode='nearest'))
    ride = (slow.mean() / slow) ** 0.8
    x *= np.interp(np.arange(len(x)), np.arange(len(ride)) * 480, ride)[:, None]
    t = np.linspace(0, np.pi / 2, k)[:, None]
    end = x[n:n + k]
    x = x[:n]
    # The end goes on over the begin: the seam lies in the sound of the first beat.
    x[:k] = x[:k] * np.sin(t) + end * np.cos(t)
    at = np.linspace(0, n - 1, int(LOOP * 60 / BEATS * RATE))
    x = np.stack([np.interp(at, np.arange(n), x[:, side]) for side in (0, 1)], 1)
    x *= 10 ** (-20 / 20) / np.sqrt(np.mean(x ** 2))
    bars = [db(x[i:i + len(x) // 12]) for i in range(0, len(x) - 11, len(x) // 12)]
    print(f'{name}: loop of {len(x) / RATE:.2f} s at {BEATS} beats a minute, peak {peak(x):.0f} dBFS, bars {min(bars):.0f} to {max(bars):.0f} dB, above 6 kHz {share(x.mean(1), 6000, RATE):.0f} dB')
    rule(peak(x) <= -1, f'{name} clips')
    write(name, x)
lines = '\n'.join(f"  {quoted(name)}: {{ count: {s['count']}, seconds: {s['seconds']} }}," for name, s in sounds.items())
(ROOT / 'src/game/sound/takes.ts').write_text(f"""/** Made by tools/sound/cut.py: how many sounds each file of public/sound holds, and the seconds of each one. */
export const TAKES = {{
{lines}
}} as const;
export type TakeName = keyof typeof TAKES;

export const BEDS = [{', '.join(f"'{name}'" for name in BEDS)}] as const;
export type BedName = (typeof BEDS)[number];
/** Loops with a place in the world. */
export const WATERS = [{', '.join(f"'{name}'" for name in WATERS)}] as const;
export type WaterName = (typeof WATERS)[number];
export const MUSIC = [{', '.join(f"'{name}'" for name in ['music-stalk', *PIECES])}] as const;
export type MusicName = (typeof MUSIC)[number];
""")
if failed: sys.exit('FAILED: ' + '; '.join(failed))
