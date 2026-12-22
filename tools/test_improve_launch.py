"""Run with python3 tools/test_improve_launch.py. No Firebase or SMTP traffic."""
import io
import sys
import unittest
from unittest.mock import Mock, patch

import improve_launch as launch


class LaunchTest(unittest.TestCase):
    def test_in_site_only(self):
        rows = {
            'u_player': {'username': 'Player', 'ts': 1},
            'u_late': {'username': 'Late', 'ts': 101},
            'u_wrong': {'username': 'Other', 'ts': 1},
            'a@example,org': {'email': 'a@example.org', 'ts': 1},
        }
        admin = Mock()
        refs = {}
        def ref(path):
            return refs.setdefault(path, Mock())
        admin.db.reference.side_effect = ref
        ref('hb/notify').get.return_value = rows
        ledger = ref('privateLaunch/improveBeta')
        ledger.child.return_value.transaction.return_value = 100
        with patch.dict(sys.modules, firebase_admin=admin), patch.dict(
            launch.os.environ, IMPROVE_BELL_ONLY='true', FIREBASE_SERVICE_ACCOUNT='{}'
        ), patch.object(launch, 'urlopen', side_effect=lambda *a, **k: io.BytesIO(
            b'Improve public beta Public beta'
        )), patch.object(launch.smtplib, 'SMTP_SSL') as smtp:
            launch.main()
            smtp.assert_not_called()
        self.assertEqual([k for k in refs if k.startswith('hb/notif/')], ['hb/notif/Player/improve_beta'])
        self.assertEqual(ref('hb/notif/Player/improve_beta').set.call_args.args[0]['l'], 'improve')

    def test_previous_claim(self):
        ref, send = Mock(), Mock()
        ref.transaction.side_effect = lambda claim: claim('sent')
        self.assertTrue(launch.deliver(ref, send))
        send.assert_not_called()


if __name__ == '__main__':
    unittest.main()
