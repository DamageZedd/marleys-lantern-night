def pt(h): return np.append(srgb(h) if isinstance(h, str) else h, .5)
META = {}; ITEMS.clear(); Item.put = lambda s, V, F, col, mat='cloth', at=None: s.add(V, F, col, mat, at)
def meta(it, title, rarity='common', pattern='plain', b='#fff6ea', c='#ffc53a'): META[it.name] = dict(name=title, rarity=rarity, pattern=pattern, b=b, c=c)
