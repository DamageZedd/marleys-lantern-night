cd C:/ModelLab/build; rm -f C:/ModelLab/out/bin/*; mkdir -p logs; rm -f logs/pk_*.txt
B="$(cygpath -m ~)/Downloads/blender-5.4.0-alpha+main.7a8f04b3bb5a-windows.amd64-release/blender-5.4.0-alpha+main.7a8f04b3bb5a-windows.amd64-release/blender.exe"; export B
one() { IFS=: read -r files part <<< "$1"; PART=$part ONLY=@none "$B" --background --factory-startup --python-expr "
g={'__name__':'w'}
for f in ('w10.py','w11h.py',*'$files'.split(','),'w13.py','pack.py'): exec(compile(open('C:/ModelLab/build/'+f).read(),f,'exec'),g)" > "logs/pk_$(echo $files | tr ',' '_')_${part/\//of}.txt" 2>&1; }; export -f one
printf '%s\n' w12.py,lib.py,w20.py,w22.py:0/5 w12.py,lib.py,w20.py,w22.py:1/5 w12.py,lib.py,w20.py,w22.py:2/5 w12.py,lib.py,w20.py,w22.py:3/5 w12.py,lib.py,w20.py,w22.py:4/5 w14.py,lib.py,w20.py,w24.py:0/3 w14.py,lib.py,w20.py,w24.py:1/3 w14.py,lib.py,w20.py,w24.py:2/3 w15.py,lib.py,w20.py,w25.py:0/3 w15.py,lib.py,w20.py,w25.py:1/3 w15.py,lib.py,w20.py,w25.py:2/3 w11.py,lib.py,w20.py,w21.py:0/1 w11.py:0/1 w12.py:0/1 w14.py:0/1 w15.py:0/1 | xargs -P 6 -I{} bash -c 'one "$1"' _ {}
grep -hE "Error|, line |FLOAT|PACKED|TOO BIG" logs/pk_*.txt | cut -c1-190; ls C:/ModelLab/out/bin/*.bin | wc -l; du -sh C:/ModelLab/out/bin; echo FINISHED
