"""Class code, original cost new (OCN) and BA deductible rules in nip_recompute_rating.

Expected values come from docs/rating-rules.md section 5 (worked examples 1-20) and
docs/test-cases.md tests 5 and 6, not from the code, so a rule change shows up here.
"""
import unittest

from _load import load, ref_class_rows, ref_ocn_rows

fn = load('nip_recompute_rating')
CLASS_ROWS = ref_class_rows()


def ctx(ocn_rows=None, insured_state=None):
    return {
        'class_rows': CLASS_ROWS,
        'ocn_rows': ocn_rows or {},
        'tiers': fn.DEFAULT_TIERS,
        'dump_sics': fn.DEFAULT_DUMP_SICS,
        'insured_state': insured_state,
    }


def rate(v, pd=None, c=None):
    return fn.compute_vehicle(v, pd or {}, c or ctx())


class ClassCodeWorkedExamples(unittest.TestCase):
    def test_01_truck_26000_oh(self):
        self.assertEqual(rate({'garaging_state': 'OH'}, {'vehicle_type': 'Truck', 'gross_vehicle_weight': 26000})['class_code'], '31489')

    def test_02_same_truck_tx(self):
        self.assertEqual(rate({'garaging_state': 'TX'}, {'vehicle_type': 'Truck', 'gross_vehicle_weight': 26000})['class_code'], '33589')

    def test_03_dump_body(self):
        v = {'garaging_state': 'OH', 'body_type': 'Dump'}
        self.assertEqual(rate(v, {'vehicle_type': 'Truck', 'gross_vehicle_weight': 26000})['class_code'], '31479')

    def test_04_tx_sic_79(self):
        v = {'garaging_state': 'TX', 'sic': '79'}
        self.assertEqual(rate(v, {'vehicle_type': 'Truck', 'gross_vehicle_weight': 26000})['class_code'], '33579')

    def test_04b_sic_match_is_exact(self):
        v = {'garaging_state': 'TX', 'sic': '7990'}
        self.assertEqual(rate(v, {'vehicle_type': 'Truck', 'gross_vehicle_weight': 26000})['class_code'], '33589')

    def test_05_tractor_gcw_60000_fl(self):
        pd = {'vehicle_type': 'Truck Tractor', 'gross_combine_weight': 60000}
        self.assertEqual(rate({'garaging_state': 'FL'}, pd)['class_code'], '50589')

    def test_06_tractor_gcw_40000_oh(self):
        pd = {'vehicle_type': 'Truck Tractor', 'gross_combine_weight': 40000}
        self.assertEqual(rate({'garaging_state': 'OH'}, pd)['class_code'], '34489')

    def test_07_passenger_car_any_state(self):
        for state in ('OH', 'CA'):
            self.assertEqual(rate({'garaging_state': state}, {'vehicle_type': 'Passenger Car'})['class_code'], '7398')

    def test_08_mobile_equipment(self):
        self.assertEqual(rate({'garaging_state': 'OH'}, {'vehicle_type': 'Mobile Equipment'})['class_code'], '07996')

    def test_09_pickup_9000_ga(self):
        self.assertEqual(rate({'garaging_state': 'GA'}, {'vehicle_type': 'Pickup', 'gross_vehicle_weight': 9000})['class_code'], '03589')

    def test_10_no_type_no_class(self):
        self.assertIsNone(rate({'garaging_state': 'OH', 'body_type': ''}, {})['class_code'])


class ClassCodeRules(unittest.TestCase):
    def test_truck_12000(self):  # docs/test-cases.md test 5
        pd = {'vehicle_type': 'Truck', 'gross_vehicle_weight': 12000}
        self.assertEqual(rate({'garaging_state': 'OH'}, pd)['class_code'], '21489')
        self.assertEqual(rate({'garaging_state': 'TX'}, pd)['class_code'], '23589')

    def test_dump_truck_25000_oh(self):
        v = {'garaging_state': 'OH', 'model': 'F-750 Dump'}
        self.assertEqual(rate(v, {'vehicle_type': 'Truck', 'gross_vehicle_weight': 25000})['class_code'], '31479')

    def test_band_edges(self):
        cases = [(10000, '01489'), (10001, '21489'), (20000, '21489'), (20000.5, '31489'), (45000, '31489'), (45001, '40489')]
        for gvw, code in cases:
            with self.subTest(gvw=gvw):
                self.assertEqual(rate({'garaging_state': 'OH'}, {'vehicle_type': 'Truck', 'gross_vehicle_weight': gvw})['class_code'], code)

    def test_zero_or_missing_weight_gives_no_class(self):
        for w in (0, -5, None, 'Not Available'):
            with self.subTest(w=w):
                self.assertIsNone(rate({'garaging_state': 'OH'}, {'vehicle_type': 'Truck', 'gross_vehicle_weight': w})['class_code'])

    def test_insured_state_used_when_vehicle_has_none(self):
        pd = {'vehicle_type': 'Truck', 'gross_vehicle_weight': 26000}
        self.assertEqual(rate({}, pd, ctx(insured_state='Texas'))['class_code'], '33589')
        self.assertEqual(rate({'garaging_state': 'OH'}, pd, ctx(insured_state='TX'))['class_code'], '31489')

    def test_trailer_rows(self):
        self.assertEqual(rate({'body_type': 'Trailer', 'garaging_state': 'OH'})['class_code'], '68489')
        self.assertEqual(rate({'body_type': 'Utility Trailer', 'garaging_state': 'OH'})['class_code'], '69489')
        self.assertEqual(rate({'body_type': 'Semi Trailer', 'garaging_state': 'CA'})['class_code'], '67589')

    def test_sport_utility_vehicle_is_not_a_trailer(self):
        pd = {'vehicle_type': 'Sport Utility Vehicle', 'gross_vehicle_weight': 6000}
        self.assertEqual(rate({'garaging_state': 'OH'}, pd)['class_code'], '01489')

    def test_trailer_row_ignores_pricedigest(self):
        out = rate({'body_type': 'Trailer', 'cost_new': 8000}, {'msrp': 20000, 'vehicle_type': 'Truck', 'gross_vehicle_weight': 30000})
        self.assertEqual(out['class_code'], '68489')
        self.assertEqual(out['ocn_value'], 8000)  # test 5: trailer cost 8,000 with MSRP 20,000 gives 8,000


class OcnWorkedExamples(unittest.TestCase):
    def test_11_pavingpro_calculator(self):
        row = ref_ocn_rows('PavingPro')['Heavy Trucks']
        self.assertEqual(fn.calculator_ocn(row, 2020), 141250)

    def test_12_landpro_light_truck_2012(self):
        row = ref_ocn_rows('Landpro')['Light Trucks']
        self.assertEqual(fn.calculator_ocn(row, 2012), 35276)

    def test_12_through_compute_vehicle(self):
        c = ctx(ocn_rows=ref_ocn_rows('Landpro'))
        out = rate({'year': 2012, 'garaging_state': 'OH'}, {'vehicle_type': 'Truck', 'gross_vehicle_weight': 8000}, c)
        self.assertEqual(out['ocn_value'], 35276)

    def test_13_trailer_without_cost_is_blank(self):
        c = ctx(ocn_rows=ref_ocn_rows('EdgePro'))
        self.assertIsNone(rate({'body_type': 'Trailer', 'year': 2015}, {}, c)['ocn_value'])

    def test_14_incomplete(self):
        out = rate({'cost_new': 90000}, {'vehicle_type': 'Truck', 'msrp': 80000, 'complete_incomplete': 'I'})
        self.assertEqual(out['ocn_value'], 106400)

    def test_15_treepro_never_uses_calculator(self):
        # load_context gives Treepro no lookup rows, so only cost or MSRP can set the OCN
        self.assertEqual(rate({}, {'vehicle_type': 'Truck', 'msrp': 70000})['ocn_value'], 70000)
        self.assertIsNone(rate({'year': 2018}, {'vehicle_type': 'Truck'})['ocn_value'])
        self.assertIn('treepro', fn.NO_CALCULATOR_PROGRAMS)


class OcnRules(unittest.TestCase):
    def test_larger_of_cost_and_msrp(self):
        self.assertEqual(rate({'cost_new': 50000}, {'vehicle_type': 'Truck', 'msrp': 60000})['ocn_value'], 60000)
        self.assertEqual(rate({'cost_new': 70000}, {'vehicle_type': 'Truck', 'msrp': 60000})['ocn_value'], 70000)

    def test_incomplete_msrp_100000(self):  # test 5
        out = rate({'cost_new': 90000}, {'vehicle_type': 'Truck', 'msrp': 100000, 'complete_incomplete': 'Incomplete'})
        self.assertEqual(out['ocn_value'], 133000)

    def test_calculator_older_vehicle(self):
        row = {'avg_cost_new': 100000, 'avg_model_year': 2020}
        self.assertEqual(fn.calculator_ocn(row, 2018), round(100000 * 0.97 ** 2))
        self.assertEqual(fn.calculator_ocn(row, 2020), 100000)
        self.assertIsNone(fn.calculator_ocn(row, None))
        self.assertIsNone(fn.calculator_ocn(None, 2018))

    def test_ocn_vehicle_type(self):
        cases = [
            (('truck_suv', 'truck', '', 9000, None), 'Light Trucks'),
            (('truck_suv', 'truck', '', None, None), 'Light Trucks'),
            (('truck_suv', 'truck', '', 15000, None), 'Medium Trucks'),
            (('van', 'van', '', 30000, None), 'Heavy Trucks'),
            (('truck_suv', 'truck', '', 50000, None), 'Extra Heavy Trucks'),
            (('tractor', 'tractor', '', None, 50000), 'Extra Heavy Truck-Tractors'),
            (('tractor', 'tractor', '', None, 40000), 'Heavy Truck-Tractors'),
            (('passenger_car', 'passenger', '', None, None), 'PPT'),
            ((None, 'golf cart', '', None, None), 'ATV/Golf Cart'),
            ((None, 'boat', '', None, None), 'All Other'),
            ((None, '', '', None, None), None),
        ]
        for args, expected in cases:
            with self.subTest(args=args):
                self.assertEqual(fn.ocn_vehicle_type(*args), expected)


class DeductibleRules(unittest.TestCase):
    T = fn.DEFAULT_TIERS

    def test_16_amount_kept(self):
        self.assertEqual(fn.ba_answer('500', 120000, False, self.T), ('Yes', 500.0))
        self.assertEqual(fn.ba_answer('$1,000', 120000, False, self.T), ('Yes', 1000.0))

    def test_17_18_by_ocn_tier(self):
        self.assertEqual(fn.ba_answer('X', 120000, False, self.T), ('Yes', 5000))
        self.assertEqual(fn.ba_answer('X', 60000, False, self.T), ('Yes', 2000))

    def test_19_trailer(self):
        self.assertEqual(fn.ba_answer('X', 120000, True, self.T), ('Yes', 1000.0))

    def test_20_blank(self):
        self.assertEqual(fn.ba_answer('', 120000, False, self.T), (None, None))
        self.assertEqual(fn.ba_answer(None, 120000, False, self.T), (None, None))

    def test_no_answers(self):
        for raw in ('No', 'n', 'NONE', 'n/a', 'NA'):
            with self.subTest(raw=raw):
                self.assertEqual(fn.ba_answer(raw, 120000, False, self.T), ('No', None))

    def test_tier_edges_are_inclusive(self):  # test 6 and rating-rules section 4
        self.assertEqual(fn.deductible_for_ocn(40000, self.T), 1000)
        self.assertEqual(fn.deductible_for_ocn(50000, self.T), 1000)
        self.assertEqual(fn.deductible_for_ocn(50001, self.T), 2000)
        self.assertEqual(fn.deductible_for_ocn(75000, self.T), 2000)
        self.assertEqual(fn.deductible_for_ocn(100000, self.T), 2000)
        self.assertEqual(fn.deductible_for_ocn(120000, self.T), 5000)
        self.assertIsNone(fn.deductible_for_ocn(None, self.T))

    def test_through_compute_vehicle(self):
        out = rate({'coll': 'Yes', 'comp_otc': 'Yes', 'cost_new': 75000}, {'vehicle_type': 'Truck'})
        self.assertEqual((out['ba_coll_answer'], out['ba_coll_deductible']), ('Yes', 2000))
        self.assertEqual((out['ba_comp_answer'], out['ba_comp_deductible']), ('Yes', 2000))


class ReferenceDataParsing(unittest.TestCase):
    def test_tiers_override(self):
        rule = {'value_json': [{'up_to': None, 'deductible': 7500}, {'up_to': 25000, 'deductible': 500}]}
        self.assertEqual(fn.parse_tiers(rule), [(25000.0, 500.0), (None, 7500.0)])

    def test_bad_tiers_fall_back(self):
        self.assertEqual(fn.parse_tiers({'value_json': [{'up_to': 10, 'deductible': 1}]}), fn.DEFAULT_TIERS)  # no open top tier
        self.assertEqual(fn.parse_tiers({'value_json': 'oops'}), fn.DEFAULT_TIERS)
        self.assertEqual(fn.parse_tiers(None), fn.DEFAULT_TIERS)

    def test_dump_sics(self):
        self.assertEqual(fn.parse_dump_sics({'value_text': '79, 1611 ,'}), ['79', '1611'])
        self.assertEqual(fn.parse_dump_sics(None), ['79'])


class ValueHelpers(unittest.TestCase):
    def test_text_numbers_and_states(self):
        self.assertEqual(fn.clean_text('  Not   Available '), '')
        self.assertEqual(fn.to_number('$12,500.50'), 12500.5)
        self.assertIsNone(fn.to_number(True))
        self.assertEqual(fn.state_code('california'), 'CA')
        self.assertEqual(fn.state_code('Ohio'), 'OH')
        self.assertEqual(fn.round_half_up(2.5), 3)

    def test_is_admin(self):
        self.assertTrue(fn.is_admin({'roles': [{'slug': 'nip_rating-nip_admin'}]}))
        self.assertTrue(fn.is_admin({'is_superuser': True}))
        self.assertFalse(fn.is_admin({'roles': ['nip_user']}))


if __name__ == '__main__':
    unittest.main()
