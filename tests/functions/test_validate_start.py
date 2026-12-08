"""VIN rules in nip_validate_start: placeholders, format, OCR clean-up and the check digit."""
import unittest

from _load import load

fn = load('nip_validate_start')
GOOD = '1HGCM82633A004352'


class VinRules(unittest.TestCase):
    def test_normalize(self):
        self.assertEqual(fn.norm_vin(' 1hg cm8\t2633a004352 '), GOOD)
        self.assertEqual(fn.norm_vin(None), '')

    def test_placeholders(self):
        for v in ('NEED', 'N/A', 'TBD', 'NOTAVAILABLE', 'UNKNOWN'):
            with self.subTest(v=v):
                self.assertTrue(fn.is_placeholder(fn.norm_vin(v)))
        self.assertFalse(fn.is_placeholder(GOOD))

    def test_valid_format(self):
        self.assertTrue(fn.is_valid_vin(GOOD))
        self.assertFalse(fn.is_valid_vin(GOOD[:16]))
        self.assertFalse(fn.is_valid_vin(GOOD[:16] + 'O'))

    def test_clean_vin_reads_i_o_q_as_digits(self):
        self.assertEqual(fn.clean_vin('1HGCM82633AO04352'), GOOD)
        self.assertEqual(fn.clean_vin('IHGCM82633A004352'), GOOD)
        self.assertEqual(fn.clean_vin('1HGCM82633AQ04352'), GOOD)

    def test_clean_vin_maps_cyrillic_lookalikes(self):
        cyrillic_h = '\u041d'
        self.assertEqual(fn.clean_vin('1' + cyrillic_h + 'GCM82633A004352'), GOOD)

    def test_clean_vin_returns_none_when_nothing_to_fix(self):
        self.assertIsNone(fn.clean_vin(GOOD))
        self.assertIsNone(fn.clean_vin('SHORTO'))


class CheckDigit(unittest.TestCase):
    def test_good_and_bad(self):
        self.assertTrue(fn.check_digit_ok(GOOD))
        self.assertFalse(fn.check_digit_ok('1HGCM82623A004352'))
        self.assertTrue(fn.check_digit_ok('1M8GDM9AXKP042788'))  # X means 10

    def test_not_checked_outside_north_america(self):
        self.assertTrue(fn.check_digit_ok('WVWZZZ1JZXW000001'))
        self.assertTrue(fn.check_digit_ok('SHORT'))

    def test_fix_single_common_misread(self):
        # Z read for 2 in the last position: the only one-character correction with a right check digit
        bad = GOOD[:16] + 'Z'
        self.assertFalse(fn.check_digit_ok(bad))
        self.assertEqual(fn.check_digit_fix(bad), GOOD)

    def test_no_guess_when_two_corrections_fit(self):
        # S read for 5 at position 16: two different corrections pass the check digit, so nothing is changed
        bad = GOOD[:15] + 'S' + GOOD[16:]
        self.assertFalse(fn.check_digit_ok(bad))
        self.assertIsNone(fn.check_digit_fix(bad))

    def test_no_guess_for_ambiguous_swap(self):
        bad = GOOD[:13] + GOOD[14] + GOOD[13] + GOOD[15:]  # four corrections fit
        self.assertIsNone(fn.check_digit_fix(bad))

    def test_no_fix_when_none_fits(self):
        self.assertIsNone(fn.check_digit_fix('1HGCM82623A004352'))


class Roles(unittest.TestCase):
    def test_admin_detection(self):
        self.assertTrue(fn.is_admin({'roles': ['nip_rating-nip_admin']}))
        self.assertTrue(fn.is_admin({'is_cloud_user': True}))
        self.assertFalse(fn.is_admin({'roles': [{'name': 'nip_reviewer'}]}))
        self.assertTrue(fn.has_role({'roles': [{'slug': 'nip_rating-nip_reviewer'}]}, 'nip_reviewer'))


if __name__ == '__main__':
    unittest.main()
