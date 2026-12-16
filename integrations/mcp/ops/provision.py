"""Create a narrowly scoped PostgreSQL login and install its credential through SSH.
Run only from the isolated Supabase CLI workdir for the selected personal project.
"""
import base64, hashlib, hmac, json, os, re, secrets, subprocess, tempfile
from pathlib import Path
from urllib.parse import urlparse

def run(site=False):
    ref = Path("supabase/.temp/project-ref").read_text().strip()
    host = urlparse(Path("supabase/.temp/pooler-url").read_text().strip()).hostname
    assert ref==os.environ["PERSONAL_PROJECT"] and re.fullmatch(r"[a-z0-9]+", ref)
    assert host and host.endswith(".pooler.supabase.com")
    role = "vayo_site" if site else "vayo_milo"
    path = "/etc/vayo-joao/site-database" if site else "/etc/vayo-joao/database"
    conn = ["ssh","-T","-o","BatchMode=yes","devbox"]
    subprocess.run([*conn, f"sudo -n install -d -m700 /etc/vayo-joao && sudo -n test ! -e {path}"],check=True)
    key = secrets.token_urlsafe(40)
    salt = secrets.token_bytes(16)
    salted = hashlib.pbkdf2_hmac("sha256", key.encode(),salt,4096)
    sign = lambda kind: hmac.digest(salted, kind, "sha256")
    encode = lambda raw: base64.b64encode(raw).decode()
    stored = hashlib.sha256(sign(b"Client Key")).digest()
    verifier = f"SCRAM-SHA-256$4096:{encode(salt)}${encode(stored)}:{encode(sign(b'Server Key'))}"
    schema = Path(__file__).with_name("vayo.sql" if site else "schema.sql").read_text()
    sql = f"""begin;
create role {role} login password '{verifier}' connection limit 8;
alter role {role} set statement_timeout = '8s';
alter role {role} set search_path = vayo_joao, pg_catalog;
{schema}
commit;"""
    payload=json.dumps(dict(host=host,port=5432,user=f'{role}.{ref}',password=key,database='postgres'))
    with tempfile.NamedTemporaryFile('w',suffix='.sql') as script:
        script.write(sql)
        script.flush()
        subprocess.run([*conn, f"sudo -n sh -c 'umask 077; set -C; cat > {path}'"],input=payload.encode(),check=True)
        out=subprocess.run(["supabase","db","query","--linked","-f",script.name],capture_output=True,text=True)
        print('code',out.returncode)
        if out.returncode:
            print(re.sub(r'SCRAM-SHA-256[^\s]+','[hidden]',out.stderr.replace(verifier,'[hidden]'))[-800:])
            raise SystemExit(1)
if __name__=="__main__":
    import sys
    if sys.argv[1:] not in (["mcp"], ["site"]):
        raise SystemExit("Escolha mcp ou site.")
    run(site=sys.argv[1]=="site")
