"""Offline regression tests for the optional local vision benchmark."""

import unittest
import sys
from pathlib import Path
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "prototypes/import-lab"))
from evidence import dimensions, download
from pipeline import reconcile, compile_recipe
from measure import slat_count


class CaseImportTests(unittest.TestCase):
    def test_axis_orders(self):
        for line in [
            "Case dimensions (LxWxH) 420 x 210 x 460 mm",
            "Dimensions (H × W × D): 460 × 210 × 420 mm",
            "(D)420mm × (W)210mm × (H)460mm",
            "Case Height 460 Case Length 420 Case Width 210",
        ]:
            self.assertEqual(dimensions(line), [210, 460, 420])

    def test_no_unlabelled_guess(self):
        with self.assertRaises(ValueError):
            dimensions("420 × 210 × 460 mm")

    def test_rejects_untrusted_sources(self):
        for url in [
            "http://nzxt.com/",
            "https://nzxt.com.example.com/",
            "file:///tmp/source",
            "https://127.0.0.1/",
        ]:
            with self.assertRaises(ValueError):
                download(url)

    def test_spec_conflict(self):
        initial = {"front": "glass", "slots": 3, "includedFrontFans": 3}
        result = reconcile(
            initial,
            "Ultra-fine mesh panels, perforated PSU shroud. Expansion slots 7. Included Fans Front 1 x F120Q",
        )
        self.assertEqual(
            (result["front"], result["slots"], result["includedFrontFans"]),
            ("round", 7, 1),
        )
        self.assertEqual(initial["front"], "glass")

    def test_image_measurement(self):
        pic = Image.new("RGB", (360, 160), "black")
        draw = ImageDraw.Draw(pic)
        self.assertIsNone(slat_count([pic]))
        for i in range(9):
            draw.rectangle((30 * i, 0, 30 * i + 10, 159), fill="#905732")
        self.assertEqual(slat_count([pic]), 9)

    def test_neutral_product_name(self):
        fields = dict(
            front="glass",
            slats=0,
            frontBorderMm=8,
            base="unverified",
            slots=8,
            usbA=2,
            usbC=1,
            audio=1,
            sideFrontBandPercent=0,
        )
        recipe = compile_recipe(
            dict(name="Example", urls=["https://nzxt.com"], mm=[285, 459, 465]),
            "",
            fields,
        )
        self.assertEqual(recipe["architecture"], "panoramic")
        self.assertEqual(recipe["estimated"]["shroudHeight"], 0)
        self.assertEqual(recipe["published"]["frontFans"], 0)
