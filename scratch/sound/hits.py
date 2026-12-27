# Where each single sound of a take begins, its length above -20 dB of its own top, and its top: python3 scratch/sound/hits.py <seconds apart> <file>...
import sys
import numpy as np
from measure import RATE, read
apart = float(sys.argv[1])
for path in sys.argv[2:]:
    x = read(path)
    n = RATE // 100
    level = np.array([20 * np.log10(np.sqrt(np.mean(x[i:i + n] ** 2)) + 1e-9) for i in range(0, len(x) - n, n)])
    found, left = [], level.copy()
    while left.max() > level.max() - 16 and len(found) < 20:
        top = int(left.argmax())
        a = b = top
        while a > 0 and level[a - 1] > level[top] - 20: a -= 1
        while b < len(level) - 1 and level[b + 1] > level[top] - 20: b += 1
        found.append((a / 100, (b - a + 1) / 100, top / 100, level[top]))
        left[max(top - int(apart * 100), 0):top + int(apart * 100)] = -200
    print(path.split('/')[-1], ' '.join(f'{a:.2f}+{l:.2f}@{t:.2f}({v:.0f})' for a, l, t, v in sorted(found)))
