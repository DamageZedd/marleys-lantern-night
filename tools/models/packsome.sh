# usage: packsome.sh "files:part" ...   repacks only these
cd C:/ModelLab/build; eval "$(sed -n '/^B=/p;/^one()/,/export -f one/p' packall.sh)"; printf '%s\n' "$@" | xargs -P 6 -I{} bash -c 'one "$1"' _ {}; for a in "$@"; do IFS=: read -r f p <<< "$a"; grep -hE "Error|FLOAT|PACKED" "logs/pk_$(echo $f | tr ',' '_')_${p/\//of}.txt" | cut -c1-170; done
