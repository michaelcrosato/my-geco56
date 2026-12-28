import re
import os; ROOT=os.environ.get('WT',os.getcwd())+'/'
def solve(f,picks):
    """picks: for each clash a function (ours, base, theirs) -> text"""
    s=open(ROOT+f).read(); rx=re.compile(r'^<<<<<<< [^\n]*\n(.*?)^\|\|\|\|\|\|\| [^\n]*\n(.*?)^=======\n(.*?)^>>>>>>> [^\n]*\n',re.S|re.M); n=len(rx.findall(s)); assert n==len(picks),(f,n,len(picks)); it=iter(picks)
    s=rx.sub(lambda m: next(it)(m.group(1),m.group(2),m.group(3)),s); assert '<<<<<<<' not in s and '>>>>>>>' not in s; open(ROOT+f,'w').write(s); print('solved',f,n)
def r(t,*pairs):
    for a,b in pairs: assert t.count(a)==1,(t.count(a),a); t=t.replace(a,b)
    return t
OURS=lambda o,b,t:o
THEIRS=lambda o,b,t:t
