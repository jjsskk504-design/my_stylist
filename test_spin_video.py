import io
import json
from unittest import TestCase, main
from unittest.mock import patch

import spin_video as spin


class SpinTests(TestCase):
    def invoke(self, result):
        def response(payload):
            return io.BytesIO(json.dumps(payload).encode())

        def stub(path, data=None, *args, **kwargs):
            if path == '/gradio_api/upload':
                return response(['/tmp/look.jpg'])
            if path == '/config':
                return response({'dependencies':[{'api_name':'generate_video','id':4}]})
            if path.endswith('/join'):
                body = json.loads(data)
                first, last, audio, _, seconds, *_ = body['data']
                self.assertEqual(first, last)
                self.assertIsNone(audio)
                self.assertEqual(seconds, 10)
                return response({'event_id':'test'})
            if '/data?' in path:
                event = {'msg':'process_completed','event_id':'test',**result}
                return io.BytesIO(b'data: '+json.dumps(event).encode()+b'\n')
            self.assertEqual(path,'/gradio_api/file=clip.mp4')
            return io.BytesIO(b'0000ftyp')

        with patch.object(spin,'request',side_effect=stub):
            return spin.generate(b'input')

    def test_result(self):
        result={'video':{'url':spin.HOST+'/gradio_api/file=clip.mp4'}}
        self.assertEqual(self.invoke({'success':True,'output':{'data':[result,10]}}),b'0000ftyp')

    def test_quota(self):
        with self.assertRaisesRegex(RuntimeError,'할당량'):
            self.invoke({'success':False,'output':{'error':'GPU quota exceeded'}})

    def test_foreign_download(self):
        with self.assertRaises(ValueError):
            self.invoke({'success':True,'output':{'data':[{'url':'https://example.org/file'}]}})


if __name__ == '__main__':
    main()
