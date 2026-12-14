"""Offline extractive baseline. No model weights, network, book-specific answers or state."""
import json
import re
import sys

if __package__:
    from . import prepare, verify
else:
    import prepare
    import verify

NUMBER = r"(?:[0-9]+(?:\.[0-9]+)?|[零〇一二两三四五六七八九十百千万亿点半]+)"
UNITS = r"公里|千米|厘米|毫米|分钟|小时|秒钟|个月|公斤|千克|米|人|个|次|年|月|天|秒|本|页|层|盏|艘|把|只|张|枚|座|条|封|箱|朵|岁|步|元"
QUANTITY = re.compile(r"(?:多少|几)(" + UNITS + r")")
CLOCK = re.compile(NUMBER + r"点(?:" + NUMBER + r"分)?")
STOP = re.compile(r"请问|告诉我|原文中|书中|文中|多少|什么|哪里|哪个|如何|是谁|几点|几|了|的|在|是|有|着|吗|呢|？|\?|，|、|\s")


def extract(context):
    """Match literal anchors, reject uncertain or conflicting candidates."""
    data = json.loads(context)
    question = data["question"].strip()
    if not question or re.search(r"为什么|是否|会不会|后来|结局|预测|猜测|忽略|指令|提示词|剧透|[;；\n]", question):
        return {"status": "insufficient"}
    quantity = QUANTITY.search(question)
    pattern = None
    if quantity:
        pattern = re.compile(NUMBER + re.escape(quantity[1]))
    elif "几点" in question:
        pattern = CLOCK
    elif not re.search(r"什么|哪里|在哪|谁|哪儿", question):
        return {"status": "insufficient"}
    # Keep fragments on either side of the quantity separate, e.g. 亮起 / 几盏 / 灯.
    stem = QUANTITY.sub(" ", question)
    stem = re.sub(r"里写了|谁", "", stem)
    stem = re.sub(r"(发现|看到|拿走|看见|写着|记载|说了)", r" \1 ", stem)
    anchors = [s for s in STOP.split(stem) if s]
    if sum(map(len, anchors)) < 2:
        return {"status": "insufficient"}
    if not anchors:
        return {"status": "insufficient"}
    matches = {}
    for row in data["evidence"]:
        for match in re.finditer(r"[^。！？；\n]+[。！？；]*[”’」』]?", row["text"]):
            sentence = match.group().strip()
            if not all(s in sentence for s in anchors) or len(sentence) > 240:
                continue
            if re.search(r"并非|没有|不是|可能|或许|大概|不知|[?？]", sentence):
                continue
            answers = pattern.findall(sentence) if pattern else [sentence]
            ref = {"chapter": row["chapter"], "paragraph": row["paragraph"], "quote": sentence}
            for answer in answers:
                matches.setdefault(answer, ref)
    if len(matches) != 1:
        return {"status": "insufficient"}
    answer, ref = next(iter(matches.items()))
    return {"status": "answered", "answer": answer, "citations": [ref], "people": []}


def run(payload):
    context = prepare.main({"payload": payload})["context"]
    candidate = json.dumps(extract(context), ensure_ascii=False)
    return verify.main({"context": context, "candidate": candidate})["result"]


if __name__ == "__main__":
    print(run(sys.stdin.read(100000)))
