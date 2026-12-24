import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "prototypes/import-lab"))
from component_review import accept_edit, apply_patch, marked


class ComponentReviewTests(unittest.TestCase):
    def setUp(self):
        self.doc = dict(
            materials={"red": [1]},
            definitions={"foot": []},
            parts=[{"group": [{"box": [1, 1, 1]}, {"use": "foot"}], "at": [3, 4, 5]}],
        )
        self.plan = dict(
            target="button",
            correction="raise",
            preserve=["foot"],
            edit=["p0.0"],
            allowAdd=False,
        )

    def test_nested_edit_does_not_change_other_parts_or_source(self):
        self.assertEqual(marked(self.doc["parts"])[0]["group"][0]["id"], "p0.0")
        result = apply_patch(
            self.doc, self.plan, {"replace": {"p0.0": {"box": [1, 2, 1]}}}
        )
        self.assertEqual(result["parts"][0]["at"], [3, 4, 5])
        self.assertEqual(result["parts"][0]["group"][1], {"use": "foot"})
        self.assertEqual(self.doc["parts"][0]["group"][0], {"box": [1, 1, 1]})
        self.assertEqual(result["parts"][0]["group"][0], {"box": [1, 2, 1]})

    def test_locked_geometry_and_resources(self):
        for patch in (
            {"replace": {"p0.1": {}}},
            {"replace": {"p0": {}}},
            {"materials": {"red": []}},
            {"add": [{}]},
            {"definitions": {}},
            {"published": {}},
            {},
            None,
        ):
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                apply_patch(self.doc, self.plan, patch)

    def test_only_scoped_additions(self):
        plan = dict(self.plan, edit=[], allowAdd=True)
        doc = apply_patch(self.doc, plan, {"add": [{"box": [1, 2, 3]}]})
        self.assertEqual(len(doc["parts"]), 2)
        for ids in [["p3"], ["p0.0"] * 2, [None]]:
            with self.assertRaises(ValueError):
                apply_patch(self.doc, dict(plan, edit=ids), {"add": [{}]})

    def test_local_improvement_cannot_override_regression(self):
        prev = dict(scores=dict(details=3), blocking=[])
        rev = dict(
            prev, choice="B", componentReview=dict(improved=True, regressions=[])
        )
        self.assertTrue(accept_edit(rev, prev))
        for change in [
            dict(scores=dict(details=2)),
            dict(blocking=["clip"]),
            dict(choice="A"),
            dict(componentReview=None),
            dict(componentReview=dict(improved=True, regressions=["logo"])),
            dict(componentReview=dict(improved=False, regressions=[])),
        ]:
            self.assertFalse(accept_edit(dict(rev, **change), prev))
