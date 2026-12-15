import json
import io
import os
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).parents[1]))
from agentarts_client import collect_answer
import agentarts_client


class AgentArtsResponseTest(unittest.TestCase):
    def test_summary_takes_precedence_over_stream_chunks(self):
        stream = '\n\n'.join('data: ' + json.dumps(event, ensure_ascii=False) for event in [
            {'event': 'message', 'content': '思考片段'},
            {'event': 'summary_response', 'content': '根据原文，无法确认。'},
            {'event': 'end'},
        ])
        self.assertEqual(collect_answer(stream), '根据原文，无法确认。')

    def test_error_event_fails_closed(self):
        with self.assertRaises(RuntimeError):
            collect_answer('data: {"event":"error"}')

    def test_workflow_ignores_model_chunks_and_returns_verified_end_field(self):
        stream = 'data: {"event":"message","data":{"text":"尚未校验"}}\n'
        output = json.dumps({"status": "insufficient"})
        for fields in ({"user_fields": {"result": output}}, {"responseContent": output}):
            end = {"event": "workflow_finished", "data": {
                "status": {"code": 1, "desc": "succeeded"}, "outputs": fields}}
            self.assertEqual(collect_answer(stream + 'data: ' + json.dumps(end), True), output)

    def test_unfinished_workflow_never_returns_an_intermediate_message(self):
        for state in ['waiting', 'failed', 'succeeded']:
            end = {"event": "workflow_finished", "data": {
                "status": {"code": 1, "desc": state}, "outputs": {}}}
            with self.assertRaises(RuntimeError):
                collect_answer('data: {"event":"message","content":"草稿"}\n' + json.dumps(end), True)

    def test_signed_request_preserves_body_for_bytes_and_string_sdks(self):
        url = 'https://example.huaweicloud-agentarts.com/v1/invocations'
        environment = {
            'AGENTARTS_API_URL': url,
            'HUAWEICLOUD_SDK_AK': 'test-ak',
            'HUAWEICLOUD_SDK_SK': 'test-sk',
        }

        for kind in ('agent', 'workflow'):
            for body_type in (str, bytes):
                with self.subTest(kind=kind, body_type=body_type.__name__):
                    payload = {'inputs': {'payload': '已读原文'}} if kind == 'workflow' else {'query': '已读原文'}
                    expected_answer = json.dumps({'status': 'insufficient'}) if kind == 'workflow' else '测试回答'
                    event = ({'event': 'workflow_finished', 'data': {
                        'status': {'code': 1, 'desc': 'succeeded'},
                        'outputs': {'user_fields': {'result': expected_answer}},
                    }} if kind == 'workflow' else {'event': 'summary_response', 'content': expected_answer})
                    response_body = ('data: ' + json.dumps(event, ensure_ascii=False)).encode('utf-8')

                    def make_request(method, request_url, headers, body):
                        parsed = urlparse(request_url)
                        return SimpleNamespace(method=method, scheme=parsed.scheme, host=parsed.netloc,
                                               uri=parsed.path, headers=headers, body=body)

                    signature = Mock()
                    if body_type is bytes:
                        signature.Sign.side_effect = lambda request: setattr(request, 'body', request.body.encode('utf-8'))
                    fake_sdk = SimpleNamespace(signer=SimpleNamespace(HttpRequest=make_request,
                                                                    Signer=Mock(return_value=signature)))
                    with patch.dict(sys.modules, {'apig_sdk': fake_sdk}), \
                            patch.dict(os.environ, {**environment, 'AGENTARTS_KIND': kind}, clear=True), \
                            patch('sys.stdin', io.StringIO(json.dumps(payload, ensure_ascii=False))), \
                            patch('sys.stdout', new_callable=io.StringIO) as output, \
                            patch.object(agentarts_client, 'build_opener') as opener:
                        opener.return_value.open.return_value.__enter__.return_value.read.return_value = response_body
                        agentarts_client.main()
                        request = opener.return_value.open.call_args.args[0]
                        self.assertIsInstance(request.data, bytes)
                        signed_body = signature.Sign.call_args.args[0].body
                        if isinstance(signed_body, str):
                            signed_body = signed_body.encode('utf-8')
                        self.assertEqual(request.data, signed_body)
                        self.assertEqual(json.loads(request.data.decode('utf-8')), payload)
                        self.assertEqual(json.loads(output.getvalue()), {'answer': expected_answer})
                        signature.Sign.assert_called_once()


if __name__ == '__main__':
    unittest.main()
