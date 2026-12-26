# Stages only the hunks of shared files that hold one of the words: python3 scratch/commit-hunks.py <word|word> <file>...
import re,subprocess,sys
words,files=re.compile(sys.argv[1]),sys.argv[2:]
for f in files:
    d=subprocess.run(['git','diff','-U0','--',f],capture_output=True,text=True).stdout
    if not d: continue
    head,*hunks=re.split(r'(?m)^(?=@@ )',d)
    mine=[h for h in hunks if words.search(''.join(l for l in h.splitlines(True) if l[0] in '+-'))]
    print(f,len(mine),'of',len(hunks))
    if mine: subprocess.run(['git','apply','--cached','--unidiff-zero','--recount','-'],input=head+''.join(mine),text=True,check=True)
