"""Independent, conservative pixel checks for regular features on black cases."""

from collections import Counter
import numpy as np
from PIL import Image


def slat_count(pages):
    counts = Counter()
    for image in pages:
        r, g, b = np.asarray(image.convert("RGB"), dtype=np.int16).transpose(2, 0, 1)
        wood = (r - b > 14) & (r > g) & (g > b) & (r < 216)
        for row in wood[::8]:
            starts = np.flatnonzero(np.diff(np.r_[0, row, 0]) == 1)
            gaps = np.diff(starts)
            if 5 <= len(starts) <= 20 and np.std(gaps) < 0.18 * np.mean(gaps):
                counts[len(starts)] += 1
    if counts and counts.most_common(1)[0][1] >= 10:
        return counts.most_common(1)[0][0]
    return None


def pitch_from_front(image, width_mm, height_mm):
    # Use only a centred, dark, front-on silhouette with the expected aspect.
    a = np.asarray(image.convert("L"), dtype=float)
    h, w = a.shape
    region = a[h // 4 : 3 * h // 4]
    cols = np.flatnonzero(region.mean(0) < 95)
    if not len(cols) or abs(len(cols) / h - width_mm / height_mm) > 0.08:
        return None
    crop = region[:, w * 2 // 5 : w * 3 // 5]
    if crop.std() < 6:
        return None
    errors = [np.mean(np.abs(crop[i:] - crop[:-i])) for i in range(1, min(45, h // 10))]
    for i in range(3, len(errors) // 2 - 1):
        if errors[i] < min(
            errors[i - 1], errors[i + 1], 0.78 * np.median(errors)
        ) and errors[2 * i + 1] < 0.85 * np.median(errors):
            pitch = round((i + 1) * width_mm / len(cols), 1)
            return pitch if 3 <= pitch <= 25 else None
    return None
