import unittest

from mini_conversions import convert


class MiniConversionTests(unittest.TestCase):
    def test_known_answers(self):
        cases = [
            ("0.62", "m", "cm", 8, "62"),
            ("0.57", "m", "cm", 8, "57"),
            ("7", "MiB", "byte", 8, "7340032"),
            ("9", "MiB", "byte", 8, "9437184"),
            ("1", "KB", "byte", 8, "1000"),
            ("1", "KiB", "byte", 8, "1024"),
            ("16", "bit", "byte", 8, "2"),
            ("11", "min", "s", 8, "660"),
            ("21", "min", "s", 8, "1260"),
            ("12", "C", "F", 8, "53.6"),
            ("19", "C", "F", 8, "66.2"),
            ("68", "F", "C", 8, "20"),
            ("273.15", "K", "C", 8, "0"),
            ("491.67", "R", "C", 8, "0"),
            ("3.25", "UK-gal", "L", 2, "14.77"),
            ("4.125", "UK-gal", "L", 2, "18.75"),
            ("2", "US-gal", "US-pt", 8, "16"),
            ("1.75", "US-gal", "US-pt", 8, "14"),
            ("2", "US-gal", "L", 2, "7.57"),
            ("2", "UK-gal", "L", 2, "9.09"),
            ("0E+20", "mi", "km", 8, "0"),
            ("0.125", "m", "m", 2, "0.12"),
            ("0.135", "m", "m", 2, "0.14"),
        ]
        for value, source, target, places, answer in cases:
            with self.subTest(value=value, source=source, target=target):
                self.assertEqual(convert(value, source, target, places), answer)

    def test_clarifies_or_reports_invalid_request(self):
        cases = [
            ("19", None, "L", "What unit"),
            ("3", "gal", "L", "U.S. liquid gallon or a UK imperial gallon"),
            ("3", "L", "pt", "U.S. liquid pint or a UK imperial pint"),
            ("2", "L", "m", "same kind"),
            ("NaN", "m", "cm", "finite"),
            ("-274", "C", "K", "absolute zero"),
        ]
        for value, source, target, message in cases:
            with self.subTest(value=value, source=source, target=target):
                with self.assertRaisesRegex(ValueError, message):
                    convert(value, source, target)


if __name__ == "__main__":
    unittest.main()
