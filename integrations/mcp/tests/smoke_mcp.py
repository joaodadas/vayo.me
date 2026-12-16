"""Run on the dev box with sudo privileges. Tool writes are rolled back."""
import json
from subprocess import Popen, PIPE
from uuid import uuid4

cmd = [
    "sudo", "-n", "systemd-run", "--quiet", "--pipe", "--wait", "--collect",
    "-p", "DynamicUser=yes", "-p", "WorkingDirectory=/opt/vayo-joao",
    "-p", "LoadCredential=database:/etc/vayo-joao/database",
    "--", "/usr/bin/node", "/opt/vayo-joao/dist/backend.cjs", "test-mcp",
]
with Popen(cmd, stdin=PIPE,stdout=PIPE,text=True) as proc:
    def request(n,method,params):
        msg={"method":method,"params":params,"jsonrpc":"2.0"}
        if n is not None:
            msg["id"]=n
        print(json.dumps(msg),file=proc.stdin,flush=True)
        if n is not None:
            response=json.loads(proc.stdout.readline())
            assert response.get("id")==n and "result" in response
            return response["result"]

    request(1,"initialize",{"protocolVersion":"2025-06-18","capabilities":{},
                             "clientInfo":{"name":"teste-vayo","version":"1"}})
    request(None,"notifications/initialized",{})
    tools=request(2,"tools/list",{})["tools"]
    assert {t["name"]:t["annotations"]["readOnlyHint"] for t in tools}=={
        "consultar_links":True,"salvar_link":False,"organizar_link":False}
    assert not any(t["annotations"]["destructiveHint"] for t in tools)

    def call(n, name, **fields):
        result=request(n,"tools/call",dict(name=name,arguments=fields))
        assert not result.get("isError"),name
        return json.loads(result["content"][0]["text"])

    url="https://example.org/monitor-"+str(uuid4())
    item=call(3,"salvar_link",url=url+"?utm_source=test",title="Monitor OLED",priceCents=145099)
    assert item["added"] and item["item"]["folder"]=="Tecnologia" and item["item"]["url"]==url
    result=call(4,"consultar_links",q=url)
    assert not result["items"] and isinstance(result["folders"],list)
    print("MCP ok. Três ferramentas, produto classificado, transação revertida e busca vazia.")
    proc.stdin.close()
    proc.wait(timeout=10)
