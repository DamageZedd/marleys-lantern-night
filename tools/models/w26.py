# ---- the present for Kaitlyn: a collar that never comes out of a gift box
@thing
def heartlantern(o):
    GD = _c('#ffc53a'); DG = _c('#d98a1a')
    o.lathe([(.001, .40), (.05, .39), (.07, .34), (.20, .27), (.27, .20), (.25, .175), (.001, .17)], GD, 'gold', n=32)
    o.tube([(.075 * math.cos(a), 0, .43 + .075 * math.sin(a)) for a in np.linspace(0, 6.283, 20, endpoint=False)], .022, GD, 'gold', True)
    o.lathe([(.001, -.40), (.16, -.40), (.27, -.35), (.27, -.30), (.23, -.275), (.001, -.27)], GD, 'gold', n=32)
    o.tube([(.262 * math.cos(a), .262 * math.sin(a), .195) for a in np.linspace(0, 6.283, 32, endpoint=False)], .020, DG, 'gold', True)
    o.tube([(.262 * math.cos(a), .262 * math.sin(a), -.31) for a in np.linspace(0, 6.283, 32, endpoint=False)], .020, DG, 'gold', True)
    for i in range(6): a = i * math.pi / 3 + math.pi / 6; o.tube([((.225 + .035 * math.sin(math.pi * u)) * math.cos(a), (.225 + .035 * math.sin(math.pi * u)) * math.sin(a), -.29 + .48 * u) for u in np.linspace(0, 1, 9)], .017, GD, 'gold')
    o.lathe([(.001, -.28), (.05, -.27), (.05, -.21), (.001, -.20)], DG, 'gold', n=14)
    o.plate(heart(.19), .20, _c('#ff4f7a'), 'glow', z=-.03); o.ball(-.075, -.125, .045, .030, _c('#ffd3df'), (1.2, .3, .8), 'glow', rot=RY(-.6))
    for x, y, z in ((.13, -.12, .11), (-.14, -.10, -.17), (.12, -.13, -.19)): o.ball(x, y, z, .022, _c('#fff0a0'), mat='glow', n=6)
    return o
META = {}; ITEMS.clear(); PART = [0, 1]; COUNT = [0]
necklace('kaitlyn', "Kaitlyn's Lantern", 'ribbon', '#7a4fd0', '#ffc53a', 'heartlantern', .20, 'golden', 'stars', '#ffe27a', '#ffb3cf')
print('present', len(ITEMS))
