import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "prototypes/import-lab"))
import experience as exp
import evaluate_experience as ev


def put(path, value):
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text(json.dumps(value))


class ExperienceTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.lib = self.root / "memory"
        self.source = dict(name="Source", source="https://www.example.org/product/")
        self.other = dict(name="Other", source="https://example.org/unrelated")
        self.advice = dict(
            lesson="Expose the metallic rim around each jack.",
            evidence="Each jack is too flat.",
            features=["Ethernet"],
        )
        self.entry = dict(
            **self.advice, source=self.source["source"], product=self.source["name"]
        )
        self.key = exp.append(self.lib / "pending", self.entry)
        self.data = dict(id=self.key, lesson=self.entry["lesson"])

    def test_approval_is_separate_from_matching(self):
        self.assertIsNone(exp.retrieve(self.lib, self.other, ["RJ45"]))
        self.assertEqual(
            exp.retrieve(self.lib, self.other, ["RJ45"], trial=True), self.data
        )
        self.assertIsNone(exp.retrieve(self.lib, self.other, ["USB-C"], trial=True))
        for target in [
            self.source,
            dict(name="alt", source="https://example.org/product?color=red"),
            dict(self.other, name="source"),
        ]:
            self.assertIsNone(exp.retrieve(self.lib, target, ["RJ45"], trial=True))
        with self.assertRaises(ValueError):
            exp.approve(self.lib, self.key)

    def test_requires_review_evidence_and_known_feature(self):
        run = self.root / "run"
        put(run / "metadata.json", self.source)
        put(run / "features.json", ["Ethernet"])
        put(
            run / "result.json",
            dict(
                accepted="1",
                history=[
                    dict(scores={"quality": 3}, blocking=[self.advice["evidence"]])
                ],
            ),
        )
        for bad in [
            dict(evidence="Unseen evidence"),
            dict(features=["button"]),
            dict(lesson=""),
        ]:
            with self.assertRaises(ValueError):
                exp.propose(run, self.lib, lambda *_: [dict(self.advice, **bad)])
        keys = exp.propose(run, self.lib, lambda *_: [self.advice])
        self.assertEqual(keys, exp.propose(run, self.lib, lambda *_: [self.advice]))
        self.assertFalse((self.lib / "approved").exists())

    def test_evidence_threshold_and_retirement(self):
        def vote(i, winner):
            exp.append(
                self.lib / "comparisons",
                dict(lesson=self.key, source=f"https://example.org/{i}", winner=winner),
            )

        for i in ["1", "1?color=red", "1/", "2"]:
            vote(i, "on")
        self.assertEqual(exp.summary(self.lib)[self.key]["products"], 2)
        with self.assertRaises(ValueError):
            exp.approve(self.lib, self.key)
        vote(3, "off")
        exp.approve(self.lib, self.key)
        self.assertEqual(exp.retrieve(self.lib, self.other, ["ethernet"]), self.data)
        for i in [4, 5, 6]:
            vote(i, "off")
        self.assertEqual(exp.summary(self.lib)[self.key]["status"], "retired")
        self.assertIsNone(exp.retrieve(self.lib, self.other, ["ethernet"]))

    def test_modified_content_is_detected(self):
        put(
            self.lib / "pending" / (self.key + ".json"),
            dict(self.entry, lesson="Changed"),
        )
        with self.assertRaises(ValueError):
            exp.retrieve(self.lib, self.other, ["ethernet"], trial=True)

    def test_paired_trial_does_not_leak_and_logs_only_after_batch(self):
        def research(url, root):
            put(root / "metadata.json", self.other)
            put(root / "features.json", ["RJ45"])
            put(root / "photos.json", {"0": {"url": "https://example.org/image"}})
            put(
                root / "research/raw.txt",
                dict(quote="10mm", scope="body", axisReason="front"),
            )
            return self.other, [root / "0.png"]

        def generate(run, meta, photos, *, memory, trial):
            self.assertEqual(trial, run.name == "on")
            self.assertEqual(memory, self.lib if trial else None)
            if trial:
                put(run / "experience-input.json", self.data)
            put(run / "1/recipe.json", dict(parts=[run.name]))
            (run / "1/prompt.txt").write_text(
                "shared" + (exp.context(self.data) if trial else "")
            )
            selected = dict(winner="1", scores={"geometry": 3}, blocking=[])
            put(
                run / "result.json",
                dict(
                    model="test",
                    accepted="1",
                    visual_status="needs_review",
                    history=[selected, dict(error="bad revision")],
                ),
            )
            if trial:
                exp.log_run(memory, run)

        root = self.root / "pair"
        with patch.object(ev, "research", research), patch.object(
            ev, "generate", generate
        ), patch.object(ev, "judge", lambda p, r, c, s: (c[1], dict(choice="B"))):
            ev.evaluate(root, self.lib, self.other["source"], False)
        self.assertEqual(exp.summary(self.lib), {})
        for _ in range(2):
            ev.commit_batch(self.lib, [root])
        self.assertEqual(len(list(exp.records(self.lib / "comparisons"))), 1)
        self.assertEqual(exp.summary(self.lib)[self.key]["wins"], 1)
        put(root / "off/photos.json", {})
        with self.assertRaises(ValueError):
            ev.commit_batch(self.lib, [root])
