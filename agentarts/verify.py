"""AgentArts Python node. Return only continuous extracts from prepared rows."""
import json


def source(item, rows):
    if not isinstance(item, dict):
        raise ValueError()
    pos = (item["chapter"], item["paragraph"])
    quote = item["quote"]
    if not all(isinstance(n, int) and not isinstance(n, bool) and n > 0 for n in pos):
        raise ValueError()
    if not isinstance(quote, str) or not quote.strip() or quote not in rows[pos]:
        raise ValueError()
    return {"chapter": pos[0], "paragraph": pos[1], "quote": quote}


def verify(context, candidate):
    rows = {(p["chapter"], p["paragraph"]): p["text"] for p in json.loads(context)["evidence"]}
    if not rows or not isinstance(candidate, str) or len(candidate) > 24000:
        raise ValueError()
    raw = candidate.strip()
    if raw.startswith(("```json\n", "```\n")) and raw.endswith("```"):
        raw = raw.split("\n", 1)[1][:-3]
    obj = json.loads(raw)
    if obj["status"] != "answered":
        raise ValueError()
    answer, refs = obj["answer"], obj["citations"]
    if not isinstance(answer, str) or not answer.strip() or len(answer) > 240:
        raise ValueError()
    if not isinstance(refs, list) or not 1 <= len(refs) <= 3:
        raise ValueError()
    citations = [source(item, rows) for item in refs]
    if not any(answer in ref["quote"] for ref in citations):
        raise ValueError()
    people = []
    if isinstance(obj.get("people"), list):
        for item in obj["people"][:8]:
            try:
                ref = source(item, rows)
                name = item["name"]
                if isinstance(name, str) and name.strip() and len(name) <= 30 and name in ref["quote"]:
                    people.append(dict(ref, name=name))
            except (ValueError, KeyError, TypeError):
                continue
    return {"status": "answered", "answer": answer, "citations": citations, "people": people}


def main(args: dict) -> dict:
    try:
        result = verify(args["context"], args["candidate"])
    except (ValueError, KeyError, TypeError, RecursionError):
        result = {"status": "insufficient"}
    return {"result": json.dumps(result, ensure_ascii=False, separators=(",", ":"))}
