# usage: ws.sh sheet step.py   builds one group, checks it, and lays its pictures out on a sheet
B="$(cygpath -m ~)/Downloads/blender-5.4.0-alpha+main.7a8f04b3bb5a-windows.amd64-release/blender-5.4.0-alpha+main.7a8f04b3bb5a-windows.amd64-release/blender.exe"
[ -z "$ONLY$PART" ] && rm -f C:/ModelLab/build/shots/w/$1_*.png
"$B" --background --factory-startup --python-expr "
g={'__name__':'w'}
for f in ('w10.py','w11h.py',*({'w21.py':['w11.py'],'w22.py':['w12.py'],'w24.py':['w14.py'],'w25.py':['w15.py']}.get('$2',[])),*(['lib.py','w20.py'] if '$2' >= 'w2' else []),'$2','w13.py'):
    exec(compile(open('C:/ModelLab/build/'+f).read(),f,'exec'),g)" 2>&1 | grep -E "Error|File \"w|line [0-9]+, in|CHECK|FLOAT|^tri|DONE"
[ -z "$PART" ] && ls C:/ModelLab/build/shots/w/$1_*.png > /dev/null 2>&1 && python - $1 $COLS <<'P'
import glob, os, sys
from PIL import Image, ImageDraw
f = sorted(glob.glob(f'C:/ModelLab/build/shots/w/{sys.argv[1]}_*.png')); n = int(sys.argv[2]) if len(sys.argv) > 2 else 7; o = Image.new('RGB', (360 * n, 360 * ((len(f) + n - 1) // n)))
for i, x in enumerate(f): o.paste(Image.open(x).convert('RGB'), (360 * (i % n), 360 * (i // n))); ImageDraw.Draw(o).text((360 * (i % n) + 6, 360 * (i // n) + 6), os.path.basename(x), fill='white')
o.save(f'C:/ModelLab/build/shots/w/sheet_{sys.argv[1]}.png')
P
