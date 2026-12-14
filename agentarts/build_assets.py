"""Regenerate importer assets locally with PyYAML. Never contact a cloud service."""
import argparse
import json
from pathlib import Path
from uuid import UUID
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
IDS = [str(1796000000001 + n) for n in range(5)]


def read(name):
    return (ROOT / name).read_text(encoding="utf-8")


def code(name, sources, output):
    args = ", ".join(sources)
    mapping = ", ".join(f'"{key}": {key}' for key in sources)
    script = read(name).replace("def main(args: dict) -> dict:", "def process(args: dict) -> dict:")
    script += f"\ndef main({args}) -> dict:\n    return process({{{mapping}}})\n"
    return {"code_language": "python3", "code": script,
            "variables": [{"variable": key, "value_selector": selector, "value_type": "string"}
                          for key, selector in sources.items()],
            "outputs": {output: {"type": "string", "children": None}}}


def workflow():
    payload = {"label": "已读证据 JSON", "variable": "payload", "type": "paragraph",
               "max_length": 24000, "required": True, "options": []}
    stages = [
        ("start", "开始", {"variables": [payload]}),
        ("code", "检查已读范围", code("prepare.py", {"payload": [IDS[0], "payload"]}, "context")),
        ("llm", "摘录原文", {
            "context": {"enabled": False, "variable_selector": []},
            "model": {"mode": "chat", "provider": "langgenius/deepseek/deepseek",
                      "name": "deepseek-chat", "completion_params": {"temperature": 0}},
            "prompt_template": [
                {"role": "system", "text": read("prompt.txt").strip()},
                {"role": "user", "text": "{{#" + IDS[1] + ".context#}}"}
            ],
            "vision": {"enabled": False}, "variables": []}),
        ("code", "核对引文", code("verify.py", {"context": [IDS[1], "context"],
                                                "candidate": [IDS[2], "text"]}, "result")),
        ("end", "结束", {"outputs": [{"variable": "result", "value_selector": [IDS[3], "result"],
                                     "value_type": "string"}]})
    ]
    nodes, edges = [], []
    for i, (kind, title, config) in enumerate(stages):
        position = {"x": 65 + 310*i, "y": 205}
        nodes.append({"id": IDS[i], "type": "custom", "width": 244, "height": 110,
                      "position": position, "positionAbsolute": dict(position), "selected": False,
                      "sourcePosition": "right", "targetPosition": "left",
                      "data": {"type": kind, "title": title, "desc": "", "selected": False, **config}})
        if i:
            edges.append({"id": IDS[i-1] + "-source-" + IDS[i] + "-target",
                          "source": IDS[i-1], "sourceHandle": "source", "target": IDS[i],
                          "targetHandle": "target", "type": "custom", "zIndex": 0,
                          "data": {"sourceType": stages[i-1][0], "targetType": kind,
                                   "isInIteration": False, "isInLoop": False}})
    features = {key: {"enabled": False} for key in ("retriever_resource", "sensitive_word_avoidance",
                "speech_to_text", "suggested_questions_after_answer", "text_to_speech", "file_upload")}
    features.update({"opening_statement": "", "suggested_questions": []})
    return {"app": {"name": "StoryGuard 防剧透阅读助手", "mode": "workflow", "icon_type": "emoji",
                    "icon": "📖", "icon_background": "#E2F3E9", "use_icon_as_answer_icon": False,
                    "description": "只引用已读段落。迁移到 AgentArts 后重选模型并替换两个 Python 节点。"},
            "dependencies": [], "kind": "app", "version": "0.6.0",
            "workflow": {"environment_variables": [], "conversation_variables": [], "rag_pipeline_variables": [],
                         "features": features, "graph": {"edges": edges, "nodes": nodes,
                         "viewport": {"x": 20, "y": 60, "zoom": 0.8}}}}


def managed(environment, provider, model):
    """Only produce a request body. IDs belong to a tenant and must stay local."""
    return {"name": "storyguard-reader", "environment_id": str(UUID(environment)),
            "description": "从传入的已读段落中摘录答案，不访问书籍或历史记录。",
            "model": [{"provider_id": str(UUID(provider)), "model_id": str(UUID(model))}],
            "system_prompt": read("prompt.txt").strip(), "allowed_tools": [],
            "identity_configuration": {"authorizer_type": "IAM"}}


def acceptance_page():
    assets = {"prepare": read("prepare.py"), "verify": read("verify.py"), "prompt": read("prompt.txt"),
              "examples": json.loads(read("examples.json"))}
    encoded = json.dumps(assets, ensure_ascii=False).replace("<", "\\u003c")
    return read("acceptance.template.html").replace("__STORYGUARD_ASSETS__", encoded)


def build():
    import yaml

    class Dumper(yaml.SafeDumper):
        pass

    def represent_text(dumper, value):
        return dumper.represent_scalar("tag:yaml.org,2002:str", value, style="|" if "\n" in value else None)

    Dumper.add_representer(str, represent_text)
    graph = workflow()
    dsl = yaml.dump(graph, Dumper=Dumper, sort_keys=False, allow_unicode=True, width=140)
    if yaml.safe_load(dsl) != graph:
        raise ValueError("YAML round trip failed")
    (ROOT / "storyguard.yml").write_bytes(dsl.encode())
    with ZipFile(ROOT / "storyguard-reader.zip", "w") as archive:
        for name, file in [("SKILL.md", "SKILL.md"), ("references/prompt.txt", "prompt.txt"),
                           ("references/examples.json", "examples.json")]:
            info = ZipInfo("storyguard-reader/" + name, (2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, read(file).encode(), compress_type=ZIP_DEFLATED)
    (ROOT / "acceptance.html").write_bytes(acceptance_page().encode())
    print("storyguard.yml + storyguard-reader.zip + acceptance.html")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--managed", nargs=3, metavar=("ENVIRONMENT_ID", "PROVIDER_ID", "MODEL_ID"))
    opts = parser.parse_args()
    if opts.managed:
        print(json.dumps(managed(*opts.managed)))
    else:
        build()
