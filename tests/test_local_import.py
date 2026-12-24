from pathlib import Path
import sys
import unittest
import tempfile
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "prototypes/import-lab"))
from local_import import dimensions, extract, public_ip, fetch, lookup


from url_import import codex_command


class LocalListingTests(unittest.TestCase):
    def test_windows_cli(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            cli = root / "node_modules/@openai/codex/bin/codex.js"
            cli.parent.mkdir(parents=True)
            cli.touch()
            with patch("url_import.shutil.which", return_value=str(root / "codex.cmd")):
                self.assertEqual(codex_command(), ["node", str(cli)])

    def test_amazon_challenge_never_reaches_model(self):
        with tempfile.TemporaryDirectory() as d:
            out = Path(d)
            url = "https://www.amazon.com/dp/B012345678"
            (out / "url").write_text(url)
            with patch(
                "local_import.fetch",
                return_value=(
                    b'<form action="/errors_page/validateCaptcha">Continue shopping</form>',
                    url,
                ),
            ), patch("local_import.infer") as infer:
                with self.assertRaisesRegex(ValueError, "Amazon listing unavailable"):
                    lookup(out)
                infer.assert_not_called()
                self.assertEqual(
                    (out / "stage").read_text(), "Amazon listing unavailable"
                )

    def test_retailer(self):
        data, images = extract(
            '<meta property="og:image" content="//cdn.shop.example/item.png"><p>W x H x D: 143 x 45.4 x 96 mm</p>',
            "https://shop.example/item",
        )
        self.assertEqual(images, ["https://cdn.shop.example/item.png"])
        axes = ["width", "height", "depth"]
        doc = dict(quote=["143 x 45.4 x 96 mm"], axes=axes)
        self.assertEqual(
            dimensions(doc, data["specs"]), dict(width=143, height=45.4, depth=96)
        )
        with self.assertRaises(ValueError):
            dimensions(dict(doc, quote=["143 x 46.5 x 96 mm"]), data["specs"])

    def test_conversion(self):
        quotes = ["Depth 5 cm", 'Width 4"', "Height 1.5 inches"]
        doc = dict(quote=quotes, axes=["depth", "width", "height"])
        self.assertEqual(
            dimensions(doc, quotes), dict(width=101.6, depth=50, height=38.1)
        )
        with self.assertRaises(ValueError):
            dimensions(dict(doc, axes=["depth"] * 3), quotes)

    def test_non_public_destinations(self):
        for url in [
            "http://shop.example/item",
            "https://localhost/",
            "https://name@shop.example/",
        ]:
            with self.assertRaises(ValueError):
                fetch(url)
        for ip in ["127.0.0.1", "169.254.169.254", "10.2.3.4", "100.64.0.1"]:
            with patch("socket.getaddrinfo", return_value=[(0, 0, 0, 0, (ip, 443))]):
                with self.assertRaises(ValueError):
                    public_ip("shop.example")
