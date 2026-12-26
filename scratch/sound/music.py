# Loudness every 6 seconds, tempo and first beat of a piece of music: python3 scratch/sound/music.py <file>...
import subprocess, sys
import numpy as np
for f in sys.argv[1:]:
    x = np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar','22050','-f','f32le','-'],capture_output=True).stdout, np.float32)
    db = [20*np.log10(np.sqrt(np.mean(x[i:i+22050*6]**2))+1e-9) for i in range(0,len(x)-22050*3,22050*6)]
    print(f.split('/')[-1], f'{len(x)/22050:.1f} s'); print('  dB', ' '.join(f'{d:.0f}' for d in db))
    hop = 220; w = np.hanning(1024)
    S = np.log1p(50*np.abs(np.array([np.fft.rfft(w*x[i:i+1024]) for i in range(0,len(x)-1024,hop)])))
    on = np.maximum(np.diff(S,axis=0),0).sum(1); on -= np.convolve(on, np.ones(100)/100,'same')
    rate = 22050/hop; best=[]
    for bpm in np.arange(60,200,0.05):
        p = np.exp(-2j*np.pi*bpm/60*np.arange(len(on))/rate); v = (on*p).sum(); best.append((abs(v),bpm,(-np.angle(v)/(2*np.pi))%1*60/bpm))
    best.sort(reverse=True); seen=[]
    for a,b,ph in best:
        if all(abs(b-c)>2 for c,_,_ in seen): seen.append((b,a,ph))
        if len(seen)==4: break
    print('  tempo', ', '.join(f'{b:.2f} ({a/best[0][0]:.2f}, first beat {ph:.3f} s)' for b,a,ph in seen))
