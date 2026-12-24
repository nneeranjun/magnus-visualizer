"""Bounded local benchmark. No catalog recipes, uploaded code or production writes."""

import argparse
import json
from pathlib import Path
import re
import subprocess
from PIL import Image
from evidence import gather, sheet
from vision import infer, ask

HERE = Path(__file__).parent


def reconcile(fields, text):
    """Prefer labelled manufacturer values over model guesses or optional add-ons."""
    out = fields.copy()
    text = text.lower()
    if re.search(r"front glass panel|glass front panel", text):
        out["front"] = "glass"
    elif re.search(r"wooden slats|real walnut|oak front", text):
        out["front"] = "wood"
    elif (
        re.search(r"ultra.fine mesh|mesh front panel", text) and out["front"] == "glass"
    ):
        out["front"] = "round"
    out["base"] = (
        "exposed mesh below glass"
        if re.search(r"perforated psu shroud|shroud is perforated on the side", text)
        else "unverified"
    )
    slots = re.search(r"expansion slots (?:standard )?(\d+)", text)
    if slots:
        out["slots"] = int(slots[1])
    included = re.search(r"(\d) x (?:[a-z]+ )?(1[24]0) mm (?:pwm )?included", text)
    front = re.search(r"included fans.{0,75}?front (\d) x f(1[24]0)", text)
    if included or front:
        out["includedFrontFans"], out["fanSize"] = map(
            int, (included or front).groups()
        )
    if (
        re.search(r"(?:two|2) .{0,18}120mm .{0,18}fans", text)
        and out["includedFrontFans"] == 2
    ):
        # For a supplied pair assume one exhaust fan in the sample build.
        out["includedFrontFans"] = 1
    ports = re.search(
        r"i/o ports (\d) × usb [0-9.]+ (\d) × usb [0-9.]+ type-c, (\d) × hd audio", text
    )
    if ports:
        out["usbA"], out["usbC"], out["audio"] = map(int, ports.groups())
    return out


def compile_recipe(facts, text, fields):
    w, h, d = facts["mm"]
    front = fields["front"]
    glass = front == "glass"
    wood = front == "wood"
    # Generic priors for unknown offsets, never assertions about real hardware.
    body_h, body_d = h - 20, d - 10
    bare = re.search(
        r"dimensions w/o feet/protrusions/screws (\d+[,.]?\d*) x (\d+) x (\d+)",
        text,
        re.I,
    )
    if bare and int(bare[2]) == w:
        body_d = float(bare[1].replace(",", "."))
        body_h = int(bare[3])
    pane = re.search(r"(\d+)\s*mm tempered glass|tempered glass, (\d+) mm", text, re.I)
    thickness = int(pane[1] or pane[2]) if pane else 4
    slats = fields["slats"] if wood else 0
    if wood and not 2 <= slats <= 20:
        slats = round(w / 20)
    border = fields["frontBorderMm"]
    exposed = fields["base"] == "exposed mesh below glass"
    if border <= 2:
        border = round(w * (0.07 if front == "lattice" else 0.045 if wood else 0.015))
    size = 120 if glass else fields["fanSize"]
    count = 0 if glass else min(fields["includedFrontFans"], body_h // size)
    recipe = dict(
        version=1,
        architecture="panoramic" if glass else "tower",
        name=facts["name"],
        source=facts["urls"][0],
    )
    recipe["published"] = dict(
        width=w,
        height=h,
        depth=d,
        bodyHeight=body_h,
        bodyDepth=body_d,
        glass=thickness,
        slots=fields["slots"],
        frontFans=count,
        fanDiameter=size,
        usbA=fields["usbA"],
        usbC=fields["usbC"],
        audio=fields["audio"],
    )
    recipe["estimated"] = dict(
        slats=slats,
        slatWidth=max(2, round((w - 2 * border) * 0.55 / max(1, slats))) if wood else 2,
        slatDepth=10 if wood else 4,
        frontInset=border,
        sideStrip=max(5, round(d * fields["sideFrontBandPercent"] / 100)),
        glassTrim=border,
        footDiameter=32,
        footInset=32,
        shroudHeight=0 if glass else 94,
        powerDiameter=18,
        fanTop=max(2, int((body_h - count * size) / 2)),
        paint="#323438",
        frame="#222427",
        accent="#b69868" if wood else "#686c71",
        wood="#916345",
        tint="#49515b",
        opacity=0.25,
    )
    if not glass:
        exterior = {}
        if fields["feet"] == "rectangular":
            exterior["feet"] = dict(width=38, depth=48, insetX=29, insetZ=34)
        if not wood:
            columns = fields["grilleColumns"]
            coarse = front in ["triangle", "lattice"]
            pitch = (
                round(0.65 * w / columns, 2)
                if coarse and 8 <= columns <= 30
                else 11 if coarse else 3.5
            )
            pitch = fields.get("pitch", pitch)
            grille = dict(pattern=front, pitch=pitch, color="#484c50")
            if front == "lattice":
                step = pitch * 3**0.5 / 2
                width = round(0.65 * w / step) * step
                height = body_h - 2 * border
                grille["margin"] = dict(
                    x=max(0, (w - 2 * border - width) / 2), y=(height % pitch) / 2
                )
            exterior["front"] = grille
        if exposed:
            exterior["base"] = dict(
                height=round(0.16 * body_h),
                vent=dict(pattern="round", pitch=4, color="#494d50"),
            )
        recipe["exterior"] = exterior
    return recipe


def render(folder, recipe):
    folder.mkdir(exist_ok=True)
    (folder / "recipe.json").write_text(json.dumps(recipe, indent=2))
    subprocess.run(
        ["node", str(HERE / "render.cjs"), str(folder.resolve())],
        check=True,
        timeout=80,
    )
    sheet(
        [
            Image.open(folder / (v + ".png"))
            for v in ["studio", "front", "side", "rear"]
        ],
        340,
    ).save(folder / "views.jpg", quality=94)


def run(entry, folder, cached):
    facts = (
        json.loads((folder / "facts.json").read_text())
        if cached
        else gather(entry, folder)
    )
    if [facts["name"], *facts["urls"]] != entry:
        raise ValueError("Cache belongs to a different product")
    text = (folder / "source.txt").read_text()
    initial = (
        json.loads((folder / "initial.json").read_text()) if cached else infer(folder)
    )
    fields = reconcile(initial, text)
    recipe = compile_recipe(facts, text, fields)
    render(folder / "draft", recipe)
    prompt = (
        """First image is manufacturer reference, second is the draft render in four views. Compare the exterior of the BLACK version only. Ignore installed electronics. Check if front pattern, slats and lower side vent agree. Report what the REFERENCE shows. Only change clearly visible details, choose unknown if missing. For a wood front count individual strips carefully. Is a wide metal strip ahead of the glass obvious?"""
        + facts["name"]
    )
    review = ask(
        prompt,
        [folder / "references.jpg", folder / "draft/views.jpg"],
        {
            "pattern": [
                "unknown",
                "wood",
                "round",
                "lattice",
                "slot",
                "triangle",
                "glass",
            ],
            "sideVent": ["unknown", "visible", "absent"],
            "woodStrips": ["unknown"] + [str(i) for i in range(6, 19)],
            "frontBand": ["unknown", "wide", "narrow"],
            "feet": ["unknown", "rectangular", "round"],
            "overall": ["close", "needs review"],
        },
    )
    revised = fields.copy()
    issues = []
    if review["pattern"] not in ("unknown", fields["front"]):
        issues.append("Visual review disagreed with the front classification.")
    if fields["front"] == "lattice" and facts.get("frontPitch"):
        revised["pitch"] = facts["frontPitch"]
    if fields["front"] == "wood" and facts.get("woodCount"):
        revised["slats"] = facts["woodCount"]
        if review["woodStrips"] != str(facts["woodCount"]):
            issues.append(
                "Review slat count disagreed with repeated pixel measurements."
            )
    if (
        review["frontBand"] == "wide"
        and review["pattern"] == fields["front"]
        and fields["front"] != "glass"
    ):
        revised["sideFrontBandPercent"] = 20
    if review["feet"] != "unknown":
        revised["feet"] = review["feet"]
    if (
        fields["base"] == "unverified"
        and review["sideVent"] == "visible"
        and len(facts["images"]) > 1
    ):
        issues.append("Lower vent not supported by the spec text. Left off.")
    final = compile_recipe(facts, text, revised)
    render(folder / "final", final)
    report = dict(
        issues=issues,
        facts=facts,
        initial=initial,
        checked=fields,
        review=review,
        refined=revised,
        changed=recipe != final,
        needsReview=True,
        verified=["width", "height", "depth"],
        note="All remaining features require review. Sample internals and placement are illustrative.",
    )
    (folder / "report.json").write_text(json.dumps(report, indent=2))
    print(folder.name, review, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--input", type=Path, default=HERE / "benchmark.json")
    parser.add_argument("--cached", action="store_true")
    args = parser.parse_args()
    failed = []
    for key, entry in json.loads(args.input.read_text()).items():
        if not re.fullmatch("[a-z0-9-]+", key):
            raise ValueError("Invalid case ID")
        try:
            run(entry, args.output / key, args.cached)
        except Exception as err:
            failed.append(key)
            print(key, err, flush=True)
    if failed:
        raise SystemExit("Incomplete: " + ", ".join(failed))
