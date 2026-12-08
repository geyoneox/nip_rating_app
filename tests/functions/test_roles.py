"""Role rules in nip_ensure_role (first sign-in) and nip_manage_users (Super Admin user list)."""
import unittest

from _load import load

ensure = load('nip_ensure_role')
users = load('nip_manage_users')


class EnsureRole(unittest.TestCase):
    def test_people_with_a_nip_role_are_left_alone(self):
        for roles in (['nip_user'], [{'slug': 'nip_rating-nip_admin'}], [{'name': 'NIP_Reviewer'}], [{'slug': 'nip_rating-super-admin'}]):
            with self.subTest(roles=roles):
                self.assertTrue(ensure.has_nip_role({'roles': roles}))
        self.assertTrue(ensure.has_nip_role({'is_superuser': True}))

    def test_people_without_one_get_the_default(self):
        self.assertFalse(ensure.has_nip_role({'roles': []}))
        self.assertFalse(ensure.has_nip_role({'roles': [{'slug': 'other_app-admin'}]}))
        self.assertEqual(ensure.DEFAULT_ROLE, 'nip_rating-nip_user')


def person(roles, **over):
    base = {'username': 'jane', 'email': 'jane@example.com', 'first_name': 'Jane', 'last_name': 'Example', 'is_active': True, 'roles': roles}
    base.update(over)
    return base


def app_role(name, source='direct', app='nip_rating'):
    return {'name': name, 'slug': 'nip_rating-' + name, 'app_slug': app, 'source': source}


class ManageUsers(unittest.TestCase):
    def test_only_direct_super_admin_counts(self):
        self.assertTrue(users.is_super({'roles': [{'slug': 'nip_rating-super-admin', 'source': 'direct'}]}))
        self.assertFalse(users.is_super({'roles': [{'slug': 'nip_rating-super-admin', 'source': 'inherited'}]}))
        self.assertTrue(users.is_super({'is_superuser': True}))
        self.assertFalse(users.is_super({'roles': [app_role('nip_admin')]}))

    def test_summary_takes_the_highest_nip_role(self):
        s = users.summarize(person([app_role('nip_user'), app_role('nip_admin'), app_role('nip_reviewer')]))
        self.assertEqual(s['nip_role'], 'nip_admin')
        self.assertTrue(s['in_app'])
        self.assertEqual(s['full_name'], 'Jane Example')

    def test_inherited_and_other_app_roles_are_ignored(self):
        s = users.summarize(person([app_role('nip_admin', source='inherited'), app_role('admin', app='other_app')]))
        self.assertIsNone(s['nip_role'])
        self.assertFalse(s['in_app'])  # hidden from this app's list

    def test_super_admin_flag(self):
        self.assertTrue(users.summarize(person([app_role('Super Admin')]))['is_super_admin'])

    def test_only_super_admins_may_call_it(self):
        out = users.main({'action': 'list'}, {'roles': [app_role('nip_admin')]}, sdk_client=None)
        self.assertEqual(out, {'success': False, 'error': 'Only a Super Admin can manage users.'})

    def test_set_role_checks_input_before_any_call(self):
        sup = {'is_superuser': True}
        self.assertFalse(users.main({'action': 'set_role', 'role': 'nip_user'}, sup, sdk_client=None)['success'])
        out = users.main({'action': 'set_role', 'username': 'jane', 'role': 'super-admin'}, sup, sdk_client=None)
        self.assertEqual(out['error'], 'role must be nip_user, nip_reviewer or nip_admin.')


if __name__ == '__main__':
    unittest.main()
