"""AgentArts Python node. The only input is the JSON string named payload."""
import json


def position(row):
    pos = (row["chapter"], row["paragraph"])
    if not all(isinstance(n, int) and not isinstance(n, bool) and n > 0 for n in pos):
        raise ValueError("invalid position")
    return pos


def main(args: dict) -> dict:
    try:
        raw = args["payload"]
        if not isinstance(raw, str) or len(raw) > 24000:
            raise ValueError()
        data = json.loads(raw)
        question, rows = data["question"], data["evidence"]
        if not isinstance(question, str) or not 1 <= len(question.strip()) <= 2000:
            raise ValueError()
        if not isinstance(rows, list) or not 1 <= len(rows) <= 3:
            raise ValueError()
        limit = position(data["limit"])
        seen, clean = set(), []
        for row in rows:
            key = position(row)
            text = row["text"]
            if key > limit or key in seen or not isinstance(text, str) or not text.strip():
                raise ValueError()
            seen.add(key)
            clean.append({"chapter": key[0], "paragraph": key[1], "text": text})
        safe = {"question": question.strip(), "evidence": clean}
    except (ValueError, KeyError, TypeError, RecursionError):
        safe = {"question": "", "evidence": []}
    return {"context": json.dumps(safe, ensure_ascii=False, separators=(",", ":"))}
