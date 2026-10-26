"""Accession labels from Scan classes and GLB names (ticket 1-3)."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.services.id_codes import (  # noqa: E402
    accession_codes_from_filename,
    accession_codes_from_label,
)


class AccessionLabelTests(unittest.TestCase):
    def test_single_code(self) -> None:
        self.assertEqual(accession_codes_from_label("AG028"), ["AG028"])
        self.assertEqual(accession_codes_from_filename("AG001.glb"), ["AG001"])

    def test_paired_scan_class_inherits_prefix(self) -> None:
        self.assertEqual(accession_codes_from_label("AG028-029"), ["AG028", "AG029"])
        self.assertEqual(accession_codes_from_label("ag059-060"), ["AG059", "AG060"])

    def test_paired_glb_filename(self) -> None:
        self.assertEqual(accession_codes_from_filename("AG028-AG029.glb"), ["AG028", "AG029"])
        self.assertEqual(accession_codes_from_filename("AG028-029.glb"), ["AG028", "AG029"])


if __name__ == "__main__":
    unittest.main()
