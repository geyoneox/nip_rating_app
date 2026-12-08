"""Loads a Taruvi function file from docs/functions as a module, for unit tests.

The functions run on Taruvi, where `log` is provided by the runtime and `sdk_client` is passed in.
Here `log` is a no-op and only pure helpers are called, so no test touches the real tenant.
"""
import importlib.util
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FUNCTIONS = os.path.join(ROOT, 'docs', 'functions')


def load(name):
    path = os.path.join(FUNCTIONS, name + '.py')
    spec = importlib.util.spec_from_file_location('fn_' + name, path)
    module = importlib.util.module_from_spec(spec)
    module.log = lambda *a, **k: None
    spec.loader.exec_module(module)
    return module


def ref_class_rows():
    """ref_class_codes.csv as the list of dicts the function reads from the table."""
    import csv
    with open(os.path.join(ROOT, 'docs', 'reference-data', 'ref_class_codes.csv'), newline='', encoding='utf-8') as f:
        return [dict(r) for r in csv.DictReader(f)]


def ref_ocn_rows(program):
    """ref_ocn_lookup.csv rows of one program, keyed by vehicle type."""
    import csv
    with open(os.path.join(ROOT, 'docs', 'reference-data', 'ref_ocn_lookup.csv'), newline='', encoding='utf-8') as f:
        return {r['vehicle_type']: r for r in csv.DictReader(f) if r['program'] == program}
