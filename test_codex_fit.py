import base64
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import codex_fit as fit


class FitTests(unittest.TestCase):
    def test_order_and_output(self):
        inputs = [b'\xff\xd8\xff' + name + b'\xff\xd9' for name in (b'person', b'coat', b'jeans')]
        body = json.dumps(['data:image/jpeg;base64,' + base64.b64encode(x).decode() for x in inputs])
        photos = fit.decode_images(body)
        tid = '12345678-1234-1234-1234-123456789012'
        png = b'\x89PNG\r\n\x1a\nmock'

        def stub(args, **opts):
            if args[1] == 'login':
                return subprocess.CompletedProcess(args, 0, b'', b'Logged in using ChatGPT')
            self.assertNotIn('OPENAI_API_KEY', opts['env'])
            self.assertEqual([Path(args[i+1]).read_bytes() for i,a in enumerate(args) if a == '-i'], inputs)
            folder = Path(home)/'generated_images'/tid
            folder.mkdir(parents=True)
            (folder/'result.png').write_bytes(png)
            return subprocess.CompletedProcess(args, 0, json.dumps(dict(type='thread.started', thread_id=tid)).encode(), b'')

        with tempfile.TemporaryDirectory() as home, patch.dict(fit.os.environ, CODEX_HOME=home), \
                patch.object(fit,'cli',return_value='codex'), patch.object(subprocess,'run',stub):
            self.assertEqual(fit.run_fit(photos), 'data:image/png;base64,'+base64.b64encode(png).decode())

    def test_invalid_input(self):
        for data in (b'{}',b'[]',b'["only"]',b'[null,null]',b'not json'):
            with self.assertRaises(ValueError):
                fit.decode_images(data)

    def test_api_login_stops(self):
        with patch.object(fit,'cli',return_value='codex'), patch.object(subprocess,'run',
                return_value=subprocess.CompletedProcess([],0,b'Logged in using an API key',b'')) as run:
            with self.assertRaisesRegex(ValueError,'로그인'):
                fit.run_fit([])
            self.assertEqual(run.call_count,1)


if __name__ == '__main__':
    unittest.main()
