import re
from heapq import nsmallest

from fastapi import FastAPI, Query
from pydantic import BaseModel, ConfigDict, Field

app = FastAPI(title="StoryGuard API")

# 小说测试数据
novel = [
    {
        "chapter": 1,
        "paragraph": 1,
        "text": "林舟走进教室。"
    },
    {
        "chapter": 2,
        "paragraph": 1,
        "text": "林舟看见姐姐将钥匙放进抽屉。"
    },
    {
        "chapter": 4,
        "paragraph": 1,
        "text": "林舟发现钥匙不见了。"
    },
    {
        "chapter": 4,
        "paragraph": 2,
        "text": "他发现桌上有一张纸条。"
    },
    {
        "chapter": 6,
        "paragraph": 1,
        "text": "陈雨承认自己拿走了钥匙。"
    }
]


def is_allowed(chapter, paragraph, current_chapter, current_paragraph):
    return (chapter, paragraph) <= (current_chapter, current_paragraph)


def filter_novel(current_chapter, current_paragraph, passages=None):
    source = novel if passages is None else passages
    return [p for p in source if is_allowed(
        p["chapter"], p["paragraph"], current_chapter, current_paragraph
    )]


@app.get("/")
def home():
    return {"message": "StoryGuard 后端启动成功"}


@app.get("/allowed-content")
def get_allowed_content(
    chapter: int = Query(ge=1, le=6),
    paragraph: int = Query(ge=1)
):
    result = filter_novel(chapter, paragraph)
    return {
        "current_chapter": chapter,
        "current_paragraph": paragraph,
        "count": len(result),
        "content": result
    }


@app.get("/health")
def health():
    return {"status": "ok"}


class Passage(BaseModel):
    model_config = ConfigDict(strict=True)
    chapter: int = Field(ge=1)
    paragraph: int = Field(ge=1)
    text: str = Field(min_length=1, pattern=r"\S")


class ReaderQuery(BaseModel):
    model_config = ConfigDict(strict=True, str_strip_whitespace=True)
    message: str = Field(min_length=1, max_length=2000)
    chapter: int = Field(ge=1)
    paragraph: int = Field(ge=1)
    passages: list[Passage] = Field(max_length=100_000)


STOP = set("什么 怎么 为什么 是否 有没有 目前 已经 这个 那个 可以 请问 一下 关于 内容 章节 多少 哪里 时候".split())


def tokenize(question):
    terms = set()
    for word in re.findall(r"[\u3400-\u9fff]{2,}|[a-z0-9]{2,}", question.lower()):
        if word in STOP:
            continue
        terms.add(word)
        if not word.isascii():
            terms.update(word[i:i + 2] for i in range(len(word) - 1))
    return terms - STOP


@app.post("/api/reader-evidence")
def reader_evidence(query: ReaderQuery):
    """先排除未读原文，再为可见段落打分。无匹配时不返回无关段落。"""
    terms = tokenize(query.message)

    def matches():
        for p in query.passages:
            if not is_allowed(p.chapter, p.paragraph, query.chapter, query.paragraph):
                continue
            body = p.text.lower()
            score = sum(len(term) for term in terms if term in body)
            if score:
                yield (-score, p.chapter, p.paragraph, p)

    best = nsmallest(3, matches(), key=lambda row: row[:3]) if terms else []
    return {
        "label": "与提问用词匹配的已读原文" if best else "已读原文中没有匹配内容",
        "status": "evidence_found" if best else "insufficient",
        "excerpts": [p.model_dump() for _, _, _, p in best],
    }
