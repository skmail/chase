# Mean brightness of two sets of pictures: python3 scratch/bright.py <a> <b> <count>
import subprocess, sys
import numpy as np
read = lambda f: np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f'scratch/shots/{f}.jpg','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout, np.uint8).astype(int)
a, b, n = sys.argv[1], sys.argv[2], int(sys.argv[3])
for i in range(n):
    x, y = read(f'{a}-{i}'), read(f'{b}-{i}')
    print(i, f'{x.mean():.1f} {y.mean():.1f}  difference {abs(x - y).mean():.2f}')
