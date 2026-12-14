"""Invoke the deployed StoryGuard agent using Huawei's official APIG signer."""

import json
import os
import sys
import uuid
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import Request, urlopen

local_sdk = Path(__file__).parent / '.vendor' / 'python' / 'ApiGateway-python-sdk-2.0.7'
if local_sdk.exists():
    sys.path.insert(0, str(local_sdk))


def collect_answer(body):
    parts = []
    summary = None
    for line in body.splitlines():
        if line.startswith('data:'):
            line = line[5:].strip()
        elif not line.startswith('{'):
            continue
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            continue
        if event.get('event') in ('error', 'exception'):
            raise RuntimeError('AgentArts 返回执行错误')
        if event.get('event') == 'summary_response' and isinstance(event.get('content'), str):
            summary = event['content']
        if event.get('event') == 'message':
            value = event.get('data', {}).get('text') or event.get('content')
            if isinstance(value, str):
                parts.append(value)
    if summary:
        return summary
    if not parts:
        raise RuntimeError('AgentArts 没有返回回答')
    return ''.join(parts)


def main():
    url = os.environ.get('AGENTARTS_API_URL', '')
    ak = os.environ.get('HUAWEICLOUD_SDK_AK', '')
    sk = os.environ.get('HUAWEICLOUD_SDK_SK', '')
    parsed = urlparse(url)
    if parsed.scheme != 'https' or not parsed.hostname or not parsed.hostname.endswith('.huaweicloud-agentarts.com') or not parsed.path.endswith('/invocations') or not ak or not sk:
        raise RuntimeError('请配置 AGENTARTS_API_URL 和华为云 IAM 访问密钥')
    from apig_sdk import signer
    prompt = json.load(sys.stdin)['query']
    sig = signer.Signer(algorithm='V11-HMAC-SHA256', region_id='cn-southwest-2')
    sig.Key = ak
    sig.Secret = sk
    body = json.dumps({'query': prompt}, ensure_ascii=False)
    headers = {
        'Content-Type': 'application/json',
        'X-Sdk-Content-Sha256': 'UNSIGNED-PAYLOAD',
        'x-hw-agentarts-session-id': uuid.uuid4().hex,
    }
    req = signer.HttpRequest('POST', url, headers, body)
    sig.Sign(req)
    request = Request(f'{req.scheme}://{req.host}{req.uri}', data=req.body.encode('utf-8'), headers=req.headers, method=req.method)
    with urlopen(request, timeout=60) as response:
        answer = collect_answer(response.read().decode('utf-8'))
    json.dump({'answer': answer}, sys.stdout, ensure_ascii=False)


if __name__ == '__main__':
    try:
        main()
    except Exception as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(1)
