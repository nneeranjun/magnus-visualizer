"""Local research tool for trusted public manufacturer sources only."""

from concurrent.futures import ThreadPoolExecutor
from measure import slat_count, pitch_from_front
from io import BytesIO
from pathlib import Path
from urllib.parse import urljoin, urlparse
import json
import re
import requests
from bs4 import BeautifulSoup
from PIL import Image, ImageOps, ImageDraw

HOSTS = {
    "www.corsair.com",
    "assets.corsair.com",
    "nzxt.com",
    "support.nzxt.com",
    "nzxt-media.fragile.co",
    "lian-li.com",
    "assets.fractal-design.com",
    "www.fractal-design.com",
}


def download(url, *, hosts=HOSTS, resolve=False):
    for _ in range(4):
        p = urlparse(url)
        if (
            p.scheme != "https"
            or p.hostname not in hosts
            or p.port is not None
            or p.username is not None
        ):
            raise ValueError("Unsupported manufacturer URL")
        with requests.get(url, timeout=20, stream=True, allow_redirects=False) as r:
            if r.is_redirect:
                url = urljoin(url, r.headers["Location"])
                continue
            r.raise_for_status()
            buf = bytearray()
            for block in r.iter_content(65536):
                buf.extend(block)
                if len(buf) > 24_000_000:
                    raise ValueError("Source exceeds 24 MB")
            return (bytes(buf), url) if resolve else bytes(buf)
    raise ValueError("Too many redirects")


def dimensions(text):
    # Read explicitly labelled axes only. Do not infer order from numeric magnitude.
    txt = " ".join(text.lower().replace("×", "x").split())
    values = {}
    match = re.search(
        r"(?:case |product )?dimensions?\s*\(([whld])\s*x\s*([whld])\s*x\s*([whld])\)\s*:?\s*(\d+)\s*x\s*(\d+)\s*x\s*(\d+)\s*mm",
        txt,
    )
    if match:
        values.update(zip(match.groups()[:3], match.groups()[3:]))
    else:
        for key, value in re.findall(r"\(([whld])\)\s*(\d+)\s*mm", txt):
            values.setdefault(key, value)
        for key, value in re.findall(
            r"\bcase (width|height|length|depth)\s*:?\s*(\d+)\b", txt
        ):
            values.setdefault(key[0], value)
    if "l" in values:
        values["d"] = values.pop("l")
    if set(values) != set("whd"):
        raise ValueError("Missing labelled dimensions, manual review required")
    return [int(values[k]) for k in "whd"]


def picture(url):
    try:
        pic = Image.open(BytesIO(download(url)))
        if min(pic.size) < 180 or pic.width * pic.height > 24000000:
            return None
        pic.thumbnail((540, 540))
        canvas = Image.new("RGB", pic.size, "#b8b9ba")
        rgba = pic.convert("RGBA")
        canvas.paste(rgba, mask=rgba.getchannel("A"))
        return canvas
    except (ValueError, OSError, requests.RequestException):
        return None


def sheet(images, size=420):
    out = Image.new("RGB", (2 * size, ((len(images) + 1) // 2) * size), "#aaaeb2")
    for i, image in enumerate(images):
        thumb = ImageOps.contain(image, (size - 4, size - 4))
        out.paste(
            thumb,
            (
                i % 2 * size + (size - thumb.width) // 2,
                i // 2 * size + (size - thumb.height) // 2,
            ),
        )
    return out


def gather(entry, folder):
    name, *urls = entry
    folder.mkdir(parents=True, exist_ok=True)
    images, refs, words = [], [], []
    for url in urls:
        raw = download(url)
        if raw.startswith(b"%PDF"):
            import fitz

            with fitz.open(stream=raw, filetype="pdf") as doc:
                for i in range(min(12, len(doc))):
                    page = doc[i]
                    words.append(page.get_text("text", sort=True).replace("•", " "))
                    if i < 4:
                        px = page.get_pixmap(
                            matrix=fitz.Matrix(
                                1800 / page.rect.width, 1800 / page.rect.width
                            )
                        )
                        images.append(Image.open(BytesIO(px.tobytes("png"))))
                        refs.append(url + "#page=" + str(i + 1))
            continue
        h = BeautifulSoup(raw, "html.parser")
        words.append(" ".join(h.stripped_strings))
        if images:
            continue
        choices = {}
        tokens = set(re.findall("[a-z0-9]+", name.lower())) - {
            "black",
            "case",
            "design",
            "airflow",
        }
        for tag in h.select("img[src]"):
            src = tag["src"]
            alt = tag.get("alt", "").lower()
            if src.startswith("data:") or re.search(
                "white|logo|background|silver|promo|icon|shipping",
                alt + " " + src.lower(),
            ):
                continue
            if "100x100" in src:
                src = src.replace("-100x100", "")
            url2 = urljoin(url, src)
            desc = alt + " " + src.split("/")[-1].lower()
            score = sum(2 for t in tokens if t in desc) + sum(
                k in desc
                for k in ["black", "front", "hero", "side view", "rear", "top-down"]
            )
            if "gallery_thumbnail" in tag.get("class", []):
                score += 4
            if score:
                choices[url2] = score
        candidates = sorted(choices, key=choices.get, reverse=True)[:10]
        with ThreadPoolExecutor(4) as pool:
            for link, pic in zip(candidates, pool.map(picture, candidates)):
                if pic and len(images) < 6:
                    images.append(pic)
                    refs.append(link)
    text = " ".join(" ".join(words).split())
    (folder / "source.txt").write_text(text)
    if not images:
        raise ValueError("No reviewable photographs")
    sheet(images).save(folder / "references.jpg", quality=92)
    facts = {"name": name, "urls": urls, "images": refs, "mm": dimensions(text)}
    facts["woodCount"] = slat_count(images)
    facts["frontPitch"] = next(
        (
            pitch_from_front(pic, *facts["mm"][:2])
            for pic, link in zip(images, refs)
            if "front" in link.lower()
        ),
        None,
    )
    (folder / "facts.json").write_text(json.dumps(facts, indent=2))
    return facts


if __name__ == "__main__":
    import sys

    for key, entry in json.loads(Path(sys.argv[1]).read_text()).items():
        try:
            data = gather(entry, Path(sys.argv[2]) / key)
            print(key, data["mm"], len(data["images"]), flush=True)
        except Exception as e:
            print(key, e, flush=True)
