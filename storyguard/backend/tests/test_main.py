import unittest

from pydantic import ValidationError

from main import filter_novel, get_allowed_content, health, is_allowed
from main import ReaderQuery, reader_evidence


class StoryGuardTests(unittest.TestCase):
    def test_earlier_chapter_is_visible(self):
        self.assertTrue(is_allowed(2, 9, 4, 1))

    def test_current_paragraph_is_included(self):
        self.assertTrue(is_allowed(4, 1, 4, 1))

    def test_later_paragraph_is_hidden(self):
        self.assertFalse(is_allowed(4, 2, 4, 1))

    def test_later_chapter_is_hidden(self):
        self.assertFalse(is_allowed(6, 1, 4, 2))

    def test_filter_preserves_reading_order(self):
        result = filter_novel(4, 1)
        self.assertEqual([(p["chapter"], p["paragraph"]) for p in result],
                         [(1, 1), (2, 1), (4, 1)])

    def test_response_at_first_paragraph(self):
        self.assertEqual(get_allowed_content(1, 1), {
            "current_chapter": 1,
            "current_paragraph": 1,
            "count": 1,
            "content": [{"chapter": 1, "paragraph": 1, "text": "林舟走进教室。"}],
        })

    def test_health(self):
        self.assertEqual(health(), {"status": "ok"})

    def test_reader_filters_before_matching(self):
        query = ReaderQuery(message="钥匙", chapter=8, paragraph=1, passages=[
            {"chapter": 8, "paragraph": 1, "text": "钥匙在桌上"},
            {"chapter": 8, "paragraph": 2, "text": "钥匙被拿走"},
            {"chapter": 9, "paragraph": 1, "text": "钥匙被找回"},
        ])
        self.assertEqual(reader_evidence(query)["excerpts"], [query.passages[0].model_dump()])

    def test_empty_book_has_no_demo_content(self):
        query = ReaderQuery(message="谁", chapter=1, paragraph=1, passages=[])
        self.assertEqual(reader_evidence(query)["excerpts"], [])

    def test_unknown_does_not_fall_back_to_recent_text(self):
        query = ReaderQuery(message="飞船在哪里", chapter=1, paragraph=1,
                            passages=[{"chapter": 1, "paragraph": 1, "text": "窗外下雨。"}])
        result = reader_evidence(query)
        self.assertEqual(result["status"], "insufficient")
        self.assertEqual(result["excerpts"], [])

    def test_ranking_is_bounded_and_stable(self):
        query = ReaderQuery(message="灯塔钥匙", chapter=2, paragraph=4, passages=[
            {"chapter": 2, "paragraph": n, "text": text}
            for n, text in [(3, "钥匙"), (2, "灯塔"), (1, "钥匙"), (4, "灯塔钥匙")]
        ])
        self.assertEqual([p["paragraph"] for p in reader_evidence(query)["excerpts"]], [4, 1, 2])

    def test_invalid_limits_and_empty_questions_are_rejected(self):
        valid = dict(message="钥匙", chapter=1, paragraph=1, passages=[])
        for changes in ({"message": "    "}, {"chapter": True}, {"paragraph": "2"},
                        {"paragraph": 0}, {"chapter": -1}):
            with self.subTest(changes=changes), self.assertRaises(ValidationError):
                ReaderQuery(**(valid | changes))
