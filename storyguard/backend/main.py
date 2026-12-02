
from fastapi import FastAPI, Query
from pydantic import BaseModel, Field

# 创建FastAPI应用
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


# 判断段落是否可以访问
def is_allowed(chapter, paragraph,
               current_chapter, current_paragraph):

    if chapter < current_chapter:
        return True

    elif chapter == current_chapter:
        return paragraph <= current_paragraph

    else:
        return False


# 筛选小说内容
def filter_novel(current_chapter, current_paragraph, passages=None):

    allowed = []

    for item in novel if passages is None else passages:

        if is_allowed(
            item["chapter"],
            item["paragraph"],
            current_chapter,
            current_paragraph
        ):
            allowed.append(item)

    return allowed


# 首页接口
@app.get("/")
def home():
    return {
        "message": "StoryGuard 后端启动成功"
    }


# 小说权限检索接口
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


# 健康检查供客户端确认服务能够响应请求。
@app.get("/health")
def health():
    return {"status": "ok"}


class Passage(BaseModel):
    chapter: int = Field(ge=1)
    paragraph: int = Field(ge=1)
    text: str = Field(min_length=1)


class ReaderQuery(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    chapter: int = Field(ge=1)
    paragraph: int = Field(ge=1)
    passages: list[Passage]


@app.post("/api/reader-evidence")
def reader_evidence(query: ReaderQuery):
    """先按阅读进度过滤，再从可见段落中找原文。"""
    visible = filter_novel(query.chapter, query.paragraph,
                           (p.model_dump() for p in query.passages))
    question = query.message.strip().casefold()
    terms = {question[i:i + 2] for i in range(len(question) - 1)
             if question[i:i + 2].isalnum()}

    def relevance(passage):
        body = passage["text"].casefold()
        return sum(term in body for term in terms)

    matches = [p for p in visible if relevance(p)]
    if matches:
        excerpts = sorted(matches, key=relevance, reverse=True)[:3]
        label = "与提问用词匹配的已读原文"
    else:
        excerpts = visible[-3:]
        label = "最近读到的原文"
    return {"label": label, "excerpts": excerpts}
