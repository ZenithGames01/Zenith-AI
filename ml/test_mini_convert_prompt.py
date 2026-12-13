import unittest

from mini_convert_prompt import answer_conversion


class PromptConversionTests(unittest.TestCase):
    def test_exact_results_and_requested_format(self):
        cases = {
            "How many seconds are in 17.5 minutes? Use only digits.": "1050",
            "How many bytes is 2.75 MiB? Digits only.": "2883584",
            "Convert 2 MB to bytes. Number only.": "2000000",
            "Convert 2 MiB to bytes. Number only.": "2097152",
            "2.125 U.K. imperial gallons in liters, rounded to two decimals?": "9.66 L",
            "Convert -6.5°C to °F. Only give the number.": "20.3",
            "Give only the result and unit: 0.62 meters in centimeters.": "62 cm",
            "How many centimeters are in 1.67 meters? Give the number and unit.": "167 cm",
            "How many liters are in a U.S. gallon?": "3.78541178 L",
            "Convert 20 millilitres to litres.": "0.02 L",
        }
        for prompt, answer in cases.items():
            with self.subTest(prompt=prompt):
                self.assertEqual(answer_conversion(prompt), answer)

    def test_clarification_and_safe_fallback(self):
        cases = {
            "Convert 0.68 to milliliters.": "What unit are you converting from?",
            "Convert 7.125 to seconds. Give only the number.": "What unit are you converting from?",
            "Convert 40 degrees to Celsius.": "What temperature scale is the starting value in?",
            "How many liters are in a gallon?": "Do you mean a U.S. liquid gallon or a UK imperial gallon?",
            "Convert 2 liters to centimeters.": "Choose two supported units of the same kind.",
            "Convert 2 meters to centimeters and summarize my report.": None,
            "Convert 2 meters to gallons for my project.": None,
            "Convert 2 degrees meters to centimeters.": None,
            "What does MiB mean?": None,
            "Convert 2 Mb to bytes.": None,
            "Convert 2 US imperial gallons to liters.": None,
            "ones in hours": None,
        }
        for prompt, answer in cases.items():
            with self.subTest(prompt=prompt):
                self.assertEqual(answer_conversion(prompt), answer)


if __name__ == "__main__":
    unittest.main()
