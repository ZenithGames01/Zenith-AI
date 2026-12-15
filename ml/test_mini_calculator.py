import unittest

from mini_calculator import answer_calculation


class CalculatorTests(unittest.TestCase):
    def test_exact_expressions_and_rounding(self):
        cases = {
            "0.1 + 0.2": "0.3",
            "(8 − 2) × 5 ÷ 3": "10",
            "5 + 2 * 9": "23",
            "1 / 3": "1/3",
            "1 / 3. Round to four decimal places.": "0.3333",
            "3 / 2. Round to zero decimals.": "2",
            "-25 / 1000. Round to two decimals.": "-0.02",
            "10 / 0": "Division by zero is undefined.",
            "Calculate 14 minus -8. Give only the number.": "22",
        }
        for question, result in cases.items():
            with self.subTest(question=question):
                self.assertEqual(answer_calculation(question), result)

    def test_word_problems_and_conversions(self):
        cases = {
            "What is 12.5% of 80?": "10",
            "What is two fifths of 35?": "14",
            "A $88 lamp is 15% off. What is the sale price?": "74.8 dollars",
            "Find the median of 12, 4, 7, and 20. Give just the number.": "9.5",
            "Find the area of a rectangle that is 5.5 meters by 2 meters.": "11 square meters",
            "Twelve identical books cost $87. How many dollars per book? Number only.": "7.25",
            "Solve 3x - 4 = 23 for x.": "9",
            "Convert 0.125 MiB into bytes. Write digits only.": "131072",
            "Convert −11°C to Fahrenheit. Give just the number.": "12.2",
            "How many seconds is 10.5 minutes? Just the number if possible.": "630",
            "Convert -11.35 to °F. Give only the number.": "What temperature scale is the starting value in?",
            "How many liters are in six gallons?": "Do you mean a U.S. liquid gallon or a UK imperial gallon?",
        }
        for question, result in cases.items():
            with self.subTest(question=question):
                self.assertEqual(answer_calculation(question), result)

    def test_falls_back_when_context_or_other_tools_are_needed(self):
        cases = (
            "What does 2 + 3 mean in my code?", "2026-12-15", "2 + 3 and summarize the story",
            "2 ** 50", "2 // 3", "2 + print(3)", "100", "What about the other numbers?",
            "What is the area of a rectangle that is 2 meters by 50 centimeters?",
            "A rectangle is 7 meters long and 3 meters wide.", "What is 2 + 3? Explain your calculation.",
            "How many seconds are in 1.25 seconds and what's my name?", "7" * 241 + "+ 5",
        )
        for question in cases:
            with self.subTest(question=question):
                self.assertIsNone(answer_calculation(question))


if __name__ == "__main__":
    unittest.main()
