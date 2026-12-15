"""Read-only checks for the Ghiras build. Never print keys or response bodies."""
import json
import os
import re
import sys
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

ORIGIN = "https://lzezjvshyaulfvsvyvcn.supabase.co"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def check(key, opener):
    if not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", key):
        print("GHIRAS_PUBLISHABLE_KEY missing or invalid. Use a Supabase publishable key.")
        return 2
    checks = [
        ("Auth", "/auth/v1/settings"),
        ("Library", "/rest/v1/ghiras_library?select=id&limit=0"),
        ("Themes", "/rest/v1/ghiras_themes?select=id&limit=0"),
        ("Campaigns", "/rest/v1/ghiras_campaigns?select=id&limit=0"),
        ("Migration", "/rest/v1/ghiras_library?select=virtue&limit=0"),
        ("Extra library", "/rest/v1/ghiras_extra_library?select=id,goal&limit=0"),
        ("Totals", "/rest/v1/rpc/ghiras_totals"),
    ]
    failed = False
    for name, path in checks:
        request = Request(ORIGIN + path, headers={"apikey": key, "Accept": "application/json"})
        try:
            with opener.open(request, timeout=12) as response:
                payload = json.load(response)
            if name == "Auth":
                ready = (payload.get("external", {}).get("email") is True
                         and payload.get("disable_signup") is False)
                print("Email confirmation:", {True: "automatic", False: "required"}.get(
                    payload.get("mailer_autoconfirm"), "unknown"))
            elif name == "Totals":
                ready = isinstance(payload.get("total"), int) and isinstance(payload.get("campaigns"), dict)
            else:
                ready = payload == []
            failed |= not ready
            print(name, "OK" if ready else "check configuration or response format")
        except HTTPError as err:
            print(name, "HTTP", err.code)
            failed = True
        except (URLError, OSError):
            print(name, "connection failed; check network policy, DNS and TLS")
            return 3
        except (ValueError, AttributeError):
            print(name, "unexpected response")
            failed = True
    return int(failed)


if __name__ == "__main__":
    sys.exit(check(os.getenv("GHIRAS_PUBLISHABLE_KEY", ""), build_opener(NoRedirect())))
