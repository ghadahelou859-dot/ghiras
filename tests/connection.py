"""No network or real credentials. Verify that the readiness check is read-only."""
import io
import json
import runpy
from contextlib import redirect_stdout
from urllib.error import HTTPError

check = runpy.run_path("scripts/check_supabase.py")["check"]
key = "sb_publishable_test_only"


class Fake:
    def __init__(self, status=200):
        self.status = status
        self.calls = 0

    def open(self, req, timeout):
        assert req.host == "lzezjvshyaulfvsvyvcn.supabase.co"
        assert req.get_method() == "GET" and req.type == "https"
        assert req.get_header("Apikey") == key
        self.calls += 1
        if self.status != 200:
            raise HTTPError(req.full_url, self.status, "rejected", {}, None)
        if req.selector == "/auth/v1/settings":
            result = {"external": {"email": True}, "disable_signup": False}
        elif req.selector == "/rest/v1/rpc/ghiras_totals":
            result = {"total": 12, "campaigns": {}}
        else:
            assert req.selector.endswith("&limit=0")
            result = []
        return io.BytesIO(json.dumps(result).encode())


log = io.StringIO()
with redirect_stdout(log):
    server = Fake()
    assert check("", server) == 2
    assert check("sb_secret_test_only", server) == 2
    assert server.calls == 0
    assert check(key, server) == 0 and server.calls == 7
    assert check(key, Fake(401)) == 1
assert key not in log.getvalue()
print("Read-only requests, project restriction, key validation and safe output passed")
