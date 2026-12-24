"""Offline coverage for the opt-in review boundary and reusable geometry."""

from pathlib import Path
from tempfile import TemporaryDirectory
import json
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "prototypes/import-lab"))
from component_library import approve, examples, fragment, propose, read, store


class LibraryTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.library = self.root / "lib"
        self.doc = dict(
            name="Test",
            source="https://example.org",
            materials=dict(dark=["#151515", 0.1, 0, 1], unused=[]),
            definitions=dict(
                knob=[dict(group=[dict(use="cap")])],
                cap=[dict(cylinder=[3, 4], mat="dark")],
                builtin=[dict(component="jack")],
            ),
        )
        self.entry = dict(
            categories=["hub"],
            lesson="Verify width",
            drawing=fragment(self.doc, "knob"),
        )

    def test_only_used_dependencies(self):
        self.assertEqual(set(self.entry["drawing"]["definitions"]), {"knob", "cap"})
        self.assertEqual(set(self.entry["drawing"]["materials"]), {"dark"})
        with self.assertRaises(ValueError):
            fragment(self.doc, "builtin")

    def test_approval_and_deduplication(self):
        path = store(self.library, self.entry)
        self.assertIsNone(store(self.library, self.entry))
        self.assertEqual(examples(self.library, "hub"), [])
        approve(self.library, path.stem)
        self.assertEqual(
            examples(self.library, "HUB")[0]["drawing"], self.entry["drawing"]
        )
        self.assertEqual(examples(self.library, "speaker"), [])
        self.assertIsNone(store(self.library, self.entry))

    def test_reject_tampering(self):
        path = store(self.library, self.entry)
        path.write_text('{"drawing":{}}')
        with self.assertRaises(ValueError):
            approve(self.library, path.stem)
        with self.assertRaises(ValueError):
            approve(self.library, "../unsafe")

    def test_model_cannot_write_new_geometry(self):
        out = self.root / "example"
        files = {
            "result.json": dict(
                accepted="1", history=[{}], visual_status="needs_review"
            ),
            "1/metrics.json": {},
            "1/recipe.json": self.doc,
            "research/raw.txt": {"category": "hub"},
            "photos.json": {},
        }
        for f, d in files.items():
            (out / f).parent.mkdir(parents=True, exist_ok=True)
            (out / f).write_text(json.dumps(d))
        item = dict(
            name="knob",
            lesson="Verify diameter",
            categories=["speaker"],
            drawing="untrusted",
        )
        (path,) = propose(out, self.library, lambda *_: [item])
        self.assertEqual(read(path)["drawing"], self.entry["drawing"])
        self.assertEqual(read(path)["source_review"], "needs_review")
        with self.assertRaises(ValueError):
            propose(out, self.library, lambda *_: [dict(item, name="invented")])

    def approved(self, name, feature, category="audio", source="https://example.org/1"):
        entry = dict(
            self.entry,
            features=[feature],
            categories=[category],
            source=source,
            product="First",
            drawing=dict(self.entry["drawing"], root=name),
            avoid="Do not hide the rim",
        )
        path = store(self.library, entry)
        approve(self.library, path.stem)

    def test_visible_feature_bridges_categories_but_not_self(self):
        self.approved("knob", "rotary knob")
        items = examples(self.library, "macro pad", ["dial"])
        self.assertEqual([item["drawing"]["root"] for item in items], ["knob"])
        self.assertIn("rim", items[0]["avoid"])
        for exclusion in ({"source": "https://example.org/1"}, {"product": "FIRST"}):
            self.assertFalse(examples(self.library, "audio", ["knob"], **exclusion))
        self.assertFalse(examples(self.library, "audio", ["HDMI port"]))

    def test_relevant_diverse_examples_are_bounded(self):
        for key, feature in [
            ("first", "RJ45"),
            ("second", "Ethernet"),
            ("port", "USB-C"),
            ("dial", "knob"),
            ("fan", "vents"),
        ]:
            self.approved(key, feature)
        items = examples(
            self.library,
            "router",
            ["USB type C", "Ethernet ports", "knobs", "ventilation"],
        )
        self.assertEqual(len(items), 3)
        self.assertEqual([i["drawing"]["root"] for i in items[::2]], ["port", "dial"])
        self.assertIn(items[1]["drawing"]["root"], ["first", "second"])
        self.assertFalse(examples(self.library, "router", ["USB-A"]))

    def test_pad_is_not_directional_pad(self):
        self.approved("pad", "illuminated square pads")
        self.assertFalse(
            examples(self.library, "gamepad", ["directional pad", "D-pad"])
        )
        self.assertTrue(examples(self.library, "keyboard", ["keycap"]))

    def test_proposal_uses_selected_review_not_rejected_tail(self):
        root = self.root / "run"
        files = {
            "result.json": dict(
                accepted="1",
                history=[
                    dict(winner="1", scores={"details": 4}, reason="selected evidence"),
                    dict(winner="1", rejected={"reason": "rejected edit"}),
                ],
                visual_status="needs_review",
            ),
            "1/metrics.json": {},
            "1/recipe.json": self.doc,
            "research/raw.txt": {"category": "hub"},
            "photos.json": {},
        }
        for f, d in files.items():
            (root / f).parent.mkdir(parents=True, exist_ok=True)
            (root / f).write_text(json.dumps(d))

        def infer(folder, prompt, images):
            self.assertIn("selected evidence", prompt)
            self.assertNotIn("rejected edit", prompt)
            return [
                dict(
                    name="knob",
                    features=["dial"],
                    avoid="Sharp edges",
                    categories=["hub"],
                    lesson="Measure",
                )
            ]

        (path,) = propose(root, self.library, infer)
        self.assertFalse(examples(self.library, "speaker", ["dial"]))
        approve(self.library, path.stem)
        self.assertEqual(
            examples(self.library, "speaker", ["knob"])[0]["avoid"], "Sharp edges"
        )
