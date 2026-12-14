import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))
from agentarts_client import collect_answer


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


if __name__ == '__main__':
    unittest.main()
