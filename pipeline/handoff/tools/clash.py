# clash.py <file…>: for each clash, what either side changed against the common origin, word by word: -taken out- +put in+ with a little around it
import re,sys,subprocess,difflib
def toks(s): return re.findall(r"\w+|\s+|[^\w\s]",s)
def show(base,new,name,ctx=60):
    a,b=toks(base),toks(new); m=difflib.SequenceMatcher(None,a,b,autojunk=False); ops=[o for o in m.get_opcodes() if o[0]!='equal']
    # joins changes that are close together
    out=[]; 
    for tag,i1,i2,j1,j2 in ops:
        if out and i1-out[-1][1]<8: out[-1][1]=i2; out[-1][3]=j2
        else: out.append([i1,i2,j1,j2])
    print(f"  {name}: {len(out)} changes")
    for i1,i2,j1,j2 in out: 
        pre=''.join(a[:i1])[-ctx:].replace('\n','⏎'); post=''.join(a[i2:])[:28].replace('\n','⏎'); print(f"    …{pre}[-{''.join(a[i1:i2])}-][+{''.join(b[j1:j2])}+]{post}…")
import os; root=os.environ.get('WT',os.getcwd())+'/'
for f in sys.argv[1:]:
    subprocess.run(['git','-C',root,'checkout','--conflict=diff3','--',f],capture_output=True); s=open(root+f).read()
    for n,m in enumerate(re.finditer(r'(?m)^<<<<<<< [^\n]*\n(.*?)^\|\|\|\|\|\|\| [^\n]*\n(.*?)^=======\n(.*?)^>>>>>>> [^\n]*\n',s,flags=re.S),1):
        print(f"### {f} [{n}] line {s[:m.start()].count(chr(10))+1}"); show(m.group(2),m.group(1),'OURS'); show(m.group(2),m.group(3),'THEIRS')
