"""Run from the repository root with python3 tools/test_analysis_route.py."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import build_routes as routes


class AnalysisRouteTest(unittest.TestCase):
    def test_public_analysis_content(self):
        base = routes.RE_BLOCK.sub("", (routes.ROOT / "index.html").read_text(encoding="utf-8"))
        route = next(r for r in routes.ROUTES if r["path"] == "analyze")
        html = routes.make_shell(base, route)
        self.assertNotIn("seo-about", html)
        self.assertIn('<main id="analysis-intro">', html)
        self.assertIn('<h1>Free chess analysis with Stockfish</h1>', html)
        self.assertIn('rel="canonical" href="https://pawniac.fun/analyze/"', html)
        self.assertEqual(html.count('data-square="'), 64)
        self.assertEqual(html.count('data-position="'), 64)
        self.assertIn('data-position="b5"><img src="/images/bP.svg"', html)
        self.assertIn('data-position="d5"><b class="weak-square">d5</b>', html)
        self.assertIn('aria-pressed="true" aria-controls="opera-move"', html)
        for view in ("move", "report"):
            path = f"images/opera-{view}.png"
            self.assertIn(f'src="/{path}"', html)
            self.assertTrue((routes.ROOT / path).is_file())
        for paragraph in route["text"]:
            self.assertIn(routes.e(paragraph), html)


if __name__ == "__main__":
    unittest.main()
