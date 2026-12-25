"""Cuts the reference pictures into layers. Output goes to art/work."""
import cv2, numpy as np, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from plate import erase, ROOT
os.environ["U2NET_HOME"] = ROOT + "/tools/models"
from rembg import new_session, remove

SRC = sys.argv[1]
OUT = ROOT + "/work/"
load = lambda n: cv2.imread(f"{SRC}/{n}-image.jpg")
main = load("401078a1")
H, W = main.shape[:2]
session = new_session("birefnet-general-lite")

def subject(img, box):
    x0, y0, x1, y1 = box
    a = remove(img[y0:y1, x0:x1][:, :, ::-1], session=session, only_mask=True)
    full = np.zeros(img.shape[:2], np.uint8)
    full[y0:y1, x0:x1] = a
    return full

def poly(points):
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [np.array(points, np.int32)], 255)
    return m

def save(name, img, alpha):
    cv2.imwrite(OUT + name + ".png", np.dstack([img, alpha]))

grow = lambda m, r: cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)))

# --- the village: a hand-drawn outline of the tray, refined around roofs and trees
tray = [(55, 1935), (75, 1905), (120, 1890), (165, 1885), (90, 1815), (85, 1760), (120, 1710), (170, 1690), (225, 1700), (270, 1690), (290, 1683), (395, 1700),
        (485, 1805), (565, 1800), (570, 1775), (640, 1740), (622, 1690), (640, 1635), (690, 1612), (735, 1640), (760, 1605), (800, 1610), (885, 1600), (950, 1700),
        (925, 1720), (955, 1760), (985, 1757), (1010, 1790), (1080, 1705), (1160, 1690), (1160, 1663), (1218, 1663), (1220, 1700), (1250, 1770), (1255, 1735), (1300, 1720), (1345, 1740), (1375, 1800), (1360, 1845), (1325, 1890), (1385, 1925), (1395, 1935), (1395, 1985),
        (735, 2275), (690, 2270), (55, 2010)]
rough = poly(tray)
gc = np.full((H, W), cv2.GC_BGD, np.uint8)
gc[grow(rough, 14) > 0] = cv2.GC_PR_BGD
gc[rough > 0] = cv2.GC_PR_FGD
gc[cv2.erode(rough, np.ones((45, 45), np.uint8)) > 0] = cv2.GC_FGD
x0, y0, x1, y1 = 20, 1570, 1440, 2300
part, g = main[y0:y1, x0:x1].copy(), gc[y0:y1, x0:x1].copy()
cv2.grabCut(part, g, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
village = np.zeros((H, W), np.uint8)
village[y0:y1, x0:x1] = np.where((g == 1) | (g == 3), 255, 0)
village = cv2.morphologyEx(village, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
village = cv2.morphologyEx(village, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))

# --- jars and the NEXT bubble
jars = np.zeros((H, W), np.uint8)
for cx in (418, 725, 1032):
    cv2.fillPoly(jars, [np.array([(cx - 100, 2125), (cx + 100, 2125), (cx + 105, 2220), (cx + 120, 2270), (cx + 120, 2450), (cx + 80, 2490), (cx - 80, 2490), (cx - 120, 2450), (cx - 120, 2270), (cx - 105, 2220)], np.int32)], 255)
bubble = np.zeros((H, W), np.uint8)
cv2.circle(bubble, (1212, 2138), 78, 255, -1)
cv2.circle(bubble, (1158, 2192), 22, 255, -1)

# --- characters
kait = subject(main, (0, 660, 900, 1770))
marley = subject(main, (900, 1080, 1449, 1800))
marley[:, :925] = 0

# --- village plate without the jars in front of it
v = erase(main, grow(jars, 6), (250, 1980, 1200, 2540))
v = erase(v, grow(bubble, 8), (1040, 1960, 1400, 2300))
save("village", v, village)
save("kaitlyn_idle", main, kait)
save("marley_idle", main, marley)

# --- the empty room
text = np.zeros((H, W), np.uint8)
for a, b, c, d in ((120, 85, 1345, 335), (295, 300, 1150, 440), (555, 450, 895, 640), (530, 560, 920, 635)):
    text[b:d, a:c] = 255
twigs = np.zeros((H, W), np.uint8)
for y in (535, 662, 792, 915, 1040):
    pts = np.array([(1115, y), (1210, y + 5), (1290, y + 15), (1449, y + 5)], np.int32)
    cv2.polylines(twigs, [pts], False, 255, 62)
    cv2.line(twigs, (1180, y - 40), (1225, y), 255, 40)
    cv2.line(twigs, (1262, y + 58), (1310, y + 15), 255, 40)
    cv2.line(twigs, (1345, y - 34), (1380, y), 255, 44)
twigs[835:985, 1105:1310] = 255
room = erase(main, text, (60, 0, 1449, 800))
room = erase(room, twigs, (900, 380, 1449, 1200))
people = grow(np.maximum((kait > 20) * 255, (marley > 20) * 255).astype(np.uint8), 16)
below = grow(np.maximum(np.maximum(village, jars), bubble), 18)
room = erase(room, np.maximum(people, below), (0, 560, 1449, 2576))
# a second pass sharpens the table
room = erase(room, below, (0, 1500, 1449, 2576))
cv2.imwrite(OUT + "room.png", room)

# --- other moods
for name, src, box in (("kaitlyn_wow", "1d0b0bc8", (0, 1260, 850, 2200)), ("marley_wow", "1d0b0bc8", (870, 1610, 1449, 2270)),
                       ("kaitlyn_worried", "c3c28179", (0, 950, 900, 2170)), ("marley_worried", "c3c28179", (530, 1390, 1449, 2370)),
                       ("kaitlyn_clap", "048ed249", (60, 1220, 720, 2100)), ("marley_happy", "048ed249", (980, 1410, 1449, 2100)),
                       ("kaitlyn_soft", "41ef603f", (0, 1310, 740, 2400)), ("marley_yawn", "41ef603f", (560, 1850, 1449, 2440))):
    img = load(src)
    save(name, img, subject(img, box))
print("done")
