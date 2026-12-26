# How bright, how pale and how flat pictures are: python3 scratch/tones.py <picture>...
import subprocess, sys
for f in sys.argv[1:]:
    raw = subprocess.run(['ffmpeg','-v','error','-i',f,'-vf','scale=320:180','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
    px = [raw[i:i+3] for i in range(0,len(raw),3)]
    l = sorted(.2126*r+.7152*g+.0722*b for r,g,b in px); n=len(l)
    sat = sum((max(p)-min(p))/max(max(p),1) for p in px)/n
    pale = sum(min(p)>190 for p in px)/n
    print(f.split('/')[-1], 'dark 2%%: %.0f  middle: %.0f  bright 98%%: %.0f  colour: %.2f  pale: %.1f%%' % (l[n//50], l[n//2], l[-n//50], sat, pale*100))
