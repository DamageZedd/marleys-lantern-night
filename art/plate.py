"""Erases parts of a picture and fills them in with LaMa."""
import cv2, numpy as np, onnxruntime as ort, os
ROOT = os.path.dirname(os.path.abspath(__file__))
_lama = None

def lama(img, mask):
    """img: BGR uint8, mask: uint8 where 255 is erased. Works at 512 x 512."""
    global _lama
    if _lama is None:
        _lama = ort.InferenceSession(ROOT + "/tools/models/lama.onnx", providers=["CPUExecutionProvider"])
    a = cv2.resize(img, (512, 512), interpolation=cv2.INTER_AREA)[:, :, ::-1].astype(np.float32) / 255
    m = (cv2.resize(mask, (512, 512), interpolation=cv2.INTER_NEAREST) > 0).astype(np.float32)
    names = [i.name for i in _lama.get_inputs()]
    out = _lama.run(None, {names[0]: a.transpose(2, 0, 1)[None], names[1]: m[None, None]})[0][0].transpose(1, 2, 0)
    if out.max() <= 2:
        out = out * 255
    out = np.clip(out, 0, 255).astype(np.uint8)[:, :, ::-1]
    return cv2.resize(out, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_CUBIC)

def erase(img, mask, box, feather=7):
    """Fills the masked part of one box (x0, y0, x1, y1), leaving everything else untouched."""
    x0, y0, x1, y1 = box
    part, m = img[y0:y1, x0:x1], mask[y0:y1, x0:x1]
    fill = lama(part, m)
    soft = cv2.GaussianBlur(cv2.dilate(m, np.ones((feather, feather), np.uint8)), (feather | 1, feather | 1), 0)[..., None] / 255.0
    out = img.copy()
    out[y0:y1, x0:x1] = (fill * soft + part * (1 - soft)).astype(np.uint8)
    return out
