import re
g = {'__name__': 'w'}
for f in ('w10.py', 'w11h.py', 'w14.py', 'lib.py', 'w20.py', 'w24.py', 'w26.py', 'w13.py', 'pack.py'):
    s = open('C:/ModelLab/build/' + f).read()
    if f == 'w24.py': s = s.replace("in (\n ('yarn'", "in ()[:0] or (\n ('yarn'") if False else re.sub(r"\nfor a in \(\n.*", "\n", s, flags=re.S)
    exec(compile(s, f, 'exec'), g)
