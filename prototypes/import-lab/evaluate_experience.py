"""Paired URL trials. Never use pending lessons outside an explicit trial."""

import argparse
from pathlib import Path
from shutil import copyfile

from component_library import read
from experience import record_pair, retrieve
from url_import import generate, judge, research, save


def evaluate(root, library, url, on_first):
    root.mkdir(parents=True)
    meta, photos = research(url, root)
    info = read(root / "research/raw.txt")
    features = read(root / "features.json")
    if not retrieve(library, meta, features, trial=True):
        save(root / "skipped.json", {"reason": "No independent feature match"})
        return
    candidates = []
    for arm in (("on", "off") if on_first else ("off", "on")):
        folder = root / arm
        (folder / "research").mkdir(parents=True)
        for f in ("research/raw.txt", "features.json", "metadata.json", "photos.json"):
            copyfile(root / f, folder / f)
        generate(
            folder,
            meta,
            photos,
            memory=library if arm == "on" else None,
            trial=arm == "on",
        )
        candidates.append(folder / read(folder / "result.json")["accepted"])
    winner, review = judge(
        root / "pair",
        photos,
        candidates,
        {k: info[k] for k in ("quote", "scope", "axisReason")},
    )
    save(root / "pair.json", dict(review, winner=winner.parent.name))


def commit_batch(library, roots):
    # Defer all feedback until every candidate has been generated.
    for root in roots:
        if (root / "pair.json").is_file():
            pair = read(root / "pair.json")
            record_pair(library, root / "off", root / "on", pair.pop("winner"), pair)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("library", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("urls", nargs="+")
    args = parser.parse_args()
    roots = [args.output.resolve() / str(i) for i in range(len(args.urls))]
    for i, (root, url) in enumerate(zip(roots, args.urls)):
        evaluate(root, args.library, url, i % 2 == 0)
    commit_batch(args.library, roots)
