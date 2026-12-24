"""Offline tests for the URL-only device prototype."""

from pathlib import Path
import json
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "prototypes/import-lab"))
from url_import import (
    judge,
    passes,
    generate,
    CRITERIA,
    gallery_url,
    repair_hint,
    extract,
    validate,
    select_views,
    download,
    PAGES,
)


class URLImportTests(unittest.TestCase):
    def setUp(self):
        self.data, self.images = extract(
            """<title>Example</title><p>Size 121 × 80 × 20 mm</p>
            <img src="/front.jpg"><img src="/front.jpg">
            <img src="https://localhost/bad.png">
            <script>{"image":"https://res.cloudinary.com/a/rear.png"}</script>""",
            "https://www.elgato.com/example",
        )
        self.doc = dict(
            name="Example",
            category="control surface",
            scope="body",
            axisReason="Estimated upright orientation",
            quote="121 × 80 × 20 mm",
            published=dict(width=121, height=20, depth=80),
            photos=[0, 1],
        )

    def test_collects_embedded_and_relative_photos(self):
        self.assertEqual(len(self.images), 2)
        validate(self.doc, self.data, self.images)

    def test_feedback_preserves_original_drawing(self):
        part = {"box": [12, 8, 1], "radius": 2}
        hint = repair_hint({"parts": [{"group": [part]}]}, "number out of range")
        self.assertIn("exceeds 0.5", hint)
        self.assertEqual(part["radius"], 2)

    @patch("url_import.infer")
    def test_visual_review_can_keep_the_first_export(self, infer):
        root = Path("test")
        for choice, expected in [("A", "2"), ("B", "review")]:
            infer.return_value = dict(
                choice=choice, scores=dict.fromkeys(CRITERIA, 4), blocking=[], fixes=[]
            )
            best, review = judge(
                root, [root / "photo.png"], [root / "2", root / "review"], {}
            )
            self.assertEqual(best.name, expected)
            self.assertTrue(passes(review))
            self.assertEqual(len(infer.call_args.args[2]), 11)
        with self.assertRaises(ValueError):
            judge(root, [], [root / "2"], {})

    @patch("url_import.render_drawing")
    @patch("url_import.infer")
    def test_blocker_and_invalid_revision_keep_best(self, infer, render):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "research").mkdir()
            (root / "research/raw.txt").write_text(json.dumps(self.doc))
            plan = dict(
                target="dial",
                correction="larger",
                preserve=["body"],
                edit=["p0"],
                allowAdd=False,
            )
            review = dict(
                choice="A",
                scores=dict.fromkeys(CRITERIA, 5),
                blocking=["impossible pose"],
                fixes=["correct pose"],
            )
            replies = iter(
                [
                    dict(parts=[{"box": [1, 1, 1]}], materials={}),
                    review,
                    plan,
                    dict(replace={"p0": {"box": [2, 2, 2]}}),
                    dict(
                        review,
                        choice="B",
                        componentReview=dict(improved=True, regressions=[]),
                    ),
                    plan,
                    dict(replace={"p0": {"box": [3, 3, 3]}}),
                ]
            )

            def answer(folder, *args):
                folder.mkdir()
                value = next(replies)
                (folder / "raw.txt").write_text(json.dumps(value))
                return value

            infer.side_effect = answer
            render.side_effect = [None, None, ValueError("invalid geometry")]
            generate(root, {}, [], component_edits=True)
            result = json.loads((root / "result.json").read_text())
            self.assertEqual(result["visual_status"], "needs_review")
            self.assertEqual(result["accepted"], "revision1")
            self.assertEqual(render.call_count, 3)
            self.assertIn("invalid geometry", result["history"][-1]["error"])

    def test_score_gate(self):
        for criteria in ({"physical": 3}, {"materials": 2}, dict.fromkeys(CRITERIA, 3)):
            self.assertFalse(
                passes(
                    dict(scores={**dict.fromkeys(CRITERIA, 5), **criteria}, blocking=[])
                )
            )

    def test_contiguous_metric_units_and_nearby_specs(self):
        quote = "Height 40.5mm Width 120mm Depth 80mm"
        html = (
            '<img src="/front.jpg"><img src="/rear.jpg"> 2 mm ' + "a" * 78 + " " + quote
        )
        page, images = extract(html, "https://www.elgato.com/example")
        validate(
            {
                **self.doc,
                "quote": quote,
                "published": dict(width=120, height=40.5, depth=80),
            },
            page,
            images,
        )

    def test_optional_base_height_is_separate(self):
        data = {
            "specs": ["Height 82 mm Height with base 99 mm Width 45 mm Depth 55 mm"]
        }
        doc = {
            **self.doc,
            "quote": ["Width 45 mm", "Height 82 mm", "Depth 55 mm"],
            "published": dict(width=45, height=82, depth=55),
        }
        validate(doc, data, self.images)
        for height in ["Height 99 mm", "Height with base 99 mm"]:
            with self.assertRaises(ValueError):
                validate(
                    {**doc, "quote": ["Width 45 mm", height, "Depth 55 mm"]},
                    data,
                    self.images,
                )

    def test_contentful_thumbnails_keep_asset_and_format(self):
        url = "https://images.ctfassets.net/x/y.jpg?fm=jpg&w=120&q=80"
        self.assertEqual(gallery_url(url), url.replace("w=120", "w=1000"))
        for other in [
            url.replace("w=120", "w=1500"),
            url.replace("images.ctfassets.net", "www.arturia.com"),
        ]:
            self.assertEqual(gallery_url(other), other)

    def test_bad_evidence(self):
        for change in [
            dict(quote="121 x 20 x 80 mm"),
            dict(published=dict(width=121, height=21, depth=80)),
            dict(photos=[-1, 0]),
            dict(photos=[1, 1]),
            dict(scope=""),
        ]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                validate({**self.doc, **change}, self.data, self.images)
        with self.assertRaises(ValueError):
            validate({}, self.data, self.images)

    def test_rejects_unsupported_or_duplicate_views(self):
        choices = {0: "front", 2: "rear"}
        for ids in [[0, 1], [0, 0], [False, 2]]:
            with self.assertRaises(ValueError):
                select_views([dict(id=i, view="photo") for i in ids], choices)

    @patch("evidence.requests.get")
    def test_redirect_cannot_leave_product_hosts(self, get):
        response = get.return_value.__enter__.return_value
        response.is_redirect = True
        response.headers = {"Location": "https://localhost/private"}
        with self.assertRaises(ValueError):
            download("https://www.arturia.com/example", hosts=PAGES)
        get.assert_called_once()

    @patch("url_import.render_drawing")
    @patch("url_import.infer")
    def test_default_revises_complete_drawing(self, infer, render):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "research").mkdir()
            (root / "research/raw.txt").write_text(json.dumps(self.doc))
            first = dict(materials={}, parts=[{"box": [1, 1, 1]}])
            revised = dict(materials={}, parts=[{"box": [2, 2, 2]}])
            assessment = dict(
                choice="A",
                scores=dict.fromkeys(CRITERIA, 4),
                blocking=["old"],
                fixes=["fix"],
            )
            values = iter(
                [first, assessment, revised, dict(assessment, choice="B", blocking=[])]
            )

            def answer(folder, prompt, images):
                folder.mkdir()
                item = next(values)
                (folder / "raw.txt").write_text(json.dumps(item))
                return item

            infer.side_effect = answer
            generate(root, {}, [])
            self.assertEqual(
                json.loads((root / "result.json").read_text())["accepted"], "revision1"
            )
            self.assertEqual(
                json.loads((root / "revision1/recipe.json").read_text()), revised
            )
            self.assertFalse((root / "revision1/patch").exists())
