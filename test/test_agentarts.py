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


if __name__ == '__main__':
    unittest.main()
