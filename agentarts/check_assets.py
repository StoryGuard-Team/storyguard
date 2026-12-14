"""Check workflow wiring and locally authored source, without executing imported YAML."""
import json
from uuid import UUID
from zipfile import ZipFile

import yaml

from build_assets import ROOT, acceptance_page, managed, read, workflow
import local
import prepare
import verify


def check():
    assert read("acceptance.html") == acceptance_page()
    doc = yaml.safe_load(read("storyguard.yml"))
    assert doc == workflow(), "Regenerate storyguard.yml from the reviewed sources"
    graph = doc["workflow"]["graph"]
    ids = [n["id"] for n in graph["nodes"]]
    assert [n["data"]["type"] for n in graph["nodes"]] == ["start", "code", "llm", "code", "end"]
    assert [(e["source"], e["target"]) for e in graph["edges"]] == list(zip(ids, ids[1:]))
    start, first, model, second, end = [node["data"] for node in graph["nodes"]]
    assert start["variables"][0]["variable"] == "payload"
    assert first["variables"][0]["value_selector"] == [ids[0], "payload"]
    assert model["prompt_template"][1]["text"] == "{{#" + ids[1] + ".context#}}"
    assert {v["variable"]: v["value_selector"] for v in second["variables"]} == {
        "context": [ids[1], "context"], "candidate": [ids[2], "text"]}
    assert end["outputs"][0]["value_selector"] == [ids[3], "result"]
    for node in (first, second):
        compile(node["code"], "node.py", "exec")
    print("OK: YAML, 5 nodes, 4 edges, input selectors, node syntax and prompt")
    with ZipFile(ROOT / "storyguard-reader.zip") as archive:
        assert archive.testzip() is None
        assert (ROOT / "storyguard-reader.zip").stat().st_size < 10_000_000
        assert {p.split("/")[0] for p in archive.namelist()} == {"storyguard-reader"}
        assert len(archive.namelist()) == 3
        for p in archive.namelist():
            assert archive.read(p).decode() == read(p.split("/")[-1])
        meta = yaml.safe_load(read("SKILL.md").split("---")[1])
        assert meta["name"] == "storyguard-reader" and meta["description"]
    print("OK: Skill ZIP integrity, metadata, size and content")
    config = managed(*(str(UUID(int=i)) for i in (1, 2, 3)))
    assert len(config["model"]) == 1 and config["system_prompt"] == read("prompt.txt").strip()
    print("OK: offline managed agent request template with synthetic UUIDs")
    for case in json.loads(read("examples.json")):
        raw = json.dumps(case["payload"], ensure_ascii=False)
        expected = case["expected"]
        result = json.loads(local.run(raw))
        assert expected["status"] == result["status"], case["case"]
        if "answer" in expected:
            assert result["answer"] == expected["answer"]
            ref = result["citations"][0]
            assert all(ref[k] == expected[k] for k in ("chapter", "paragraph"))
            assert result["answer"] in ref["quote"]
        context = prepare.main({"payload": raw})["context"]
        fake = {"status": "answered", "answer": "无依据", "citations": [
            {"chapter": 2, "paragraph": 2, "quote": "无依据"}]}
        rejected = verify.main({"context": context, "candidate": json.dumps(fake)})
        assert json.loads(rejected["result"]) == {"status": "insufficient"}
        print("OK: " + case["case"])
    print("Offline only. AgentArts import, model and deployment not tested.")


if __name__ == "__main__":
    check()
