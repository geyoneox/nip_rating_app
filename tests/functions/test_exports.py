"""Worksheet rules in nip_export_ba, nip_export_im and nip_export_drivers (docs/test-cases.md tests 6 and 7)."""
import unittest

from _load import load

ba = load('nip_export_ba')
im = load('nip_export_im')
drivers = load('nip_export_drivers')


class BaWorksheet(unittest.TestCase):
    def test_values_written_per_column(self):
        out = ba.vehicle_values({
            'garaging_address': ' 1  Sample   Street ', 'garaging_city': 'Columbus', 'garaging_state': 'OH',
            'garaging_zip': '43215-1234', 'year': 2019, 'make': 'ford', 'model': 'f-150', 'vin': ' 1hgcm82633a004352 ',
            'ocn_value': 45210.6, 'class_code': '03589', 'ba_coll_answer': 'Yes', 'ba_coll_deductible': 1000,
            'ba_comp_answer': 'Yes', 'ba_comp_deductible': 1000,
        })
        self.assertEqual(out['F'], '1 Sample Street')
        self.assertEqual(out['J'], '43215')           # zip is 5 digits
        self.assertEqual(out['M'], 'FORD')            # make and model in capitals
        self.assertEqual(out['N'], 'F-150')
        self.assertEqual(out['Q'], '1HGCM82633A004352')
        self.assertEqual(out['R'], 45211)             # whole dollars
        self.assertEqual(out['S'], '03589')           # leading zero kept
        self.assertEqual((out['V'], out['W'], out['Z'], out['AA']), ('Yes', 1000, 'Yes', 1000))

    def test_no_answer_clears_the_template_deductible(self):
        out = ba.vehicle_values({'ba_coll_answer': 'No', 'ba_comp_answer': 'No', 'coll': '500'})
        self.assertEqual((out['V'], out['W']), ('No', None))
        self.assertEqual((out['Z'], out['AA']), ('No', None))

    def test_cost_falls_back_to_cost_new_then_stated(self):
        self.assertEqual(ba.vehicle_values({'cost_new': '$30,000'})['R'], 30000)
        self.assertEqual(ba.vehicle_values({'stated_amount': 12000})['R'], 12000)
        self.assertIsNone(ba.vehicle_values({})['R'])

    def test_year_from_raw_text(self):
        self.assertEqual(ba.vehicle_values({'year_raw': "'2018 model"})['L'], 2018)

    def test_zip_and_cells(self):
        self.assertIsNone(ba.zip5(None))
        self.assertEqual(ba.zip5('K1A 0B1'), 'K1A 0B1')
        self.assertEqual(ba.col_index('AA'), 27)
        self.assertEqual(ba.esc('A & <B>'), 'A &amp; &lt;B&gt;')

    def test_set_cell_keeps_style_and_types(self):
        row = '<row r="6"><c r="A6" s="3"/><c r="C6" s="4"/></row>'
        out = ba.set_cell(row, 6, 'A', 7)
        self.assertIn('<c r="A6" s="3"><v>7</v></c>', out)
        out = ba.set_cell(out, 6, 'B', 'FORD & SONS')
        self.assertIn('<c r="B6" t="inlineStr"><is><t xml:space="preserve">FORD &amp; SONS</t></is></c><c r="C6"', out)

    def test_blank_row_copies_styles_only(self):
        tpl = '<row r="158" spans="1:3"><c r="A158" s="2"><v>9</v></c><c r="B158" s="5" t="s"><v>1</v></c></row>'
        self.assertEqual(ba.blank_row(tpl, 159), '<row r="159" spans="1:3"><c r="A159" s="2"/><c r="B159" s="5"/></row>')


class ImWorksheet(unittest.TestCase):
    YEAR = 2026

    def vals(self, program='growpro', valuation='Actual Cash Value', **item):
        return im.item_values(item, valuation, program, self.YEAR)

    def test_deductible_rules(self):  # docs/test-cases.md test 6
        self.assertEqual(self.vals(description='Crane truck', amount_of_insurance=50000)['I'], 2500)
        self.assertEqual(self.vals(description='Loader', amount_of_insurance=300000)['I'], 10000)
        self.assertEqual(self.vals(description='Loader', amount_of_insurance=250000)['I'], 10000)
        self.assertEqual(self.vals(description='Loader', amount_of_insurance=150000)['I'], 5000)
        self.assertEqual(self.vals(description='Loader', amount_of_insurance=100000)['I'], 5000)
        self.assertEqual(self.vals(program='treepro', description='Mower', amount_of_insurance=99999)['I'], 1000)
        self.assertEqual(self.vals(program='landpro', description='Mower', amount_of_insurance=99999)['I'], 1000)
        self.assertEqual(self.vals(program='growpro', description='Mower', amount_of_insurance=99999)['I'], 2500)

    def test_crane_class(self):
        v = self.vals(description='Mobile crane', amount_of_insurance=1000)
        self.assertEqual((v['D'], v['J']), ('Cranes and Derricks', 2))
        v = self.vals(description='Skid steer', amount_of_insurance=1000)
        self.assertEqual((v['D'], v['J']), ('All Other Equipment', 1))

    def test_missing_year_and_serial(self):  # test 7: Need / Needed
        v = self.vals(description='Skid steer', amount_of_insurance=40000)
        self.assertEqual((v['E'], v['F']), ('Need', 'Needed'))

    def test_year_and_serial_from_text(self):
        v = self.vals(description='2021 Bobcat S650 S/N: AB12345', amount_of_insurance=40000)
        self.assertEqual((v['E'], v['F']), ('2021', 'AB12345'))

    def test_replacement_cost_only_for_recent_items(self):
        self.assertEqual(self.vals(valuation='Replacement Cost', model_year='2020', description='Mower')['G'], 'Replacement Cost')
        self.assertEqual(self.vals(valuation='Replacement Cost', model_year='2015', description='Mower')['G'], 'Actual Cash Value')

    def test_description_words_not_repeated_and_title_case(self):
        v = self.vals(manufacturer='JOHN DEERE', type='Gator', description='gator', model='XUV835M')
        self.assertEqual(v['C'], 'John Deere Gator Xuv835m')
        self.assertEqual(im.running_case('W/ECV749 lazer-z'), 'W/Ecv749 Lazer-Z')

    def test_edited_full_description_wins(self):
        edit = {'full_description': {'original': None, 'edited': 'walk behind mower', 'edited_by': 'u1'}}
        v = self.vals(description='old', full_description='walk behind mower', edited_fields=edit)
        self.assertEqual(v['C'], 'Walk Behind Mower')
        # without an edit the parts are joined instead
        self.assertEqual(self.vals(description='old', full_description='walk behind mower')['C'], 'Old')

    def test_items_left_off_the_schedule(self):
        def reason(**it):
            return im.skip_reason(it, im.item_values(it, 'Actual Cash Value', 'growpro', self.YEAR))
        self.assertEqual(reason(description='Loader', is_duplicate=True), 'duplicate')
        self.assertEqual(reason(description='Small tools', amount_of_insurance=5000), 'excluded')
        self.assertEqual(reason(description='Unscheduled equipment', amount_of_insurance=5000), 'excluded')
        self.assertEqual(reason(description='Saw', is_small_tool=True, amount_of_insurance=5000), 'excluded')
        self.assertEqual(reason(description='Saw', amount_of_insurance=999), 'excluded')
        self.assertIsNone(reason(description='Loader', amount_of_insurance=1000))

    def test_repeated_machines_share_a_key(self):
        a = self.vals(description='Loader', serial_no='ab123', amount_of_insurance=1)
        b = self.vals(description='Loader again', serial_no='AB123', amount_of_insurance=2)
        self.assertEqual(a['same_as'], b['same_as'])


class DriversCsv(unittest.TestCase):
    def test_header_order(self):
        self.assertEqual(drivers.HEADER, ['First Name', 'Middle Name', 'Last Name', 'Date of Birth', 'License State', 'License Number'])

    def test_cells_are_cleaned_and_quoted_when_needed(self):
        self.assertEqual(drivers.cell('  Jane   Example '), 'Jane Example')
        self.assertEqual(drivers.cell(None), '')
        self.assertEqual(drivers.cell('Example, Jane'), '"Example, Jane"')
        self.assertEqual(drivers.cell('Say "hi"'), '"Say ""hi"""')

    def test_formula_injection_is_blocked(self):
        for v in ('=SUM(A1)', '+1', '-2', '@cmd'):
            with self.subTest(v=v):
                self.assertTrue(drivers.cell(v).startswith("'"))

    def test_same_licence_is_the_same_driver(self):
        a = {'license_state': 'OH', 'license_number': 'AB-123 456', 'first_name': 'Sam'}
        b = {'license_state': 'oh', 'license_number': 'ab123456', 'first_name': 'Samuel'}
        self.assertEqual(drivers.driver_key(a), drivers.driver_key(b))

    def test_without_licence_name_and_birth_date_decide(self):
        a = {'first_name': 'Jane', 'last_name': 'Example', 'date_of_birth': '1980-01-02'}
        b = {'first_name': 'JANE', 'last_name': 'example', 'date_of_birth_raw': '1980/01/02'}
        c = {'first_name': 'Jane', 'last_name': 'Example', 'date_of_birth': '1981-01-02'}
        self.assertEqual(drivers.driver_key(a), drivers.driver_key(b))
        self.assertNotEqual(drivers.driver_key(a), drivers.driver_key(c))


if __name__ == '__main__':
    unittest.main()
