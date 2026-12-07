import unittest


class CIFailureProbeTest(unittest.TestCase):
    def test_ci_detects_failure(self):
        self.fail("Deliberate CI verification failure for issue #62")


if __name__ == "__main__":
    unittest.main()