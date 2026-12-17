
import http.client
import json
import os
import secrets
import sys

ORIGIN = "https://meet.hpc.ac.zw"
port = int(sys.argv[1])
password = secrets.token_urlsafe(30)
account = {"email": "zmeet-local-qa@example.test", "password": password}


def send(path, body, cookie=None, origin=ORIGIN):
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    headers = {"Origin": origin, "Content-Type": "application/json"}
    if cookie:
        headers["Cookie"] = cookie
    try:
        connection.request("POST", path, json.dumps(body), headers)
        response = connection.getresponse()
        issued = response.getheader("Set-Cookie", "")
        return response.status, json.loads(response.read()), issued
    finally:
        connection.close()


assert send("/start", {"room": ""})[0] == 401
assert send("/register", account, origin="https://example.test")[0] == 403
assert send("/register", {**account, "password": "short"})[0] == 400
status, result, header = send("/register", account)
assert (status, result) == (201, {"signedIn": True})
assert all(flag in header for flag in ("__Host-zmeet_session=", "Secure", "HttpOnly", "SameSite=Strict", "Path=/"))
cookie = header.split(";", 1)[0]
assert send("/session", {}, cookie)[1] == {"signedIn": True}
status, result, _ = send("/start", {"room": ""}, cookie)
assert status == 200 and result["room"].startswith("zmeet-")
assert send("/start", {"room": "api"}, cookie)[0] == 400
assert send("/register", account)[0] == 409
assert send("/login", {**account, "password": "incorrect password"})[0] == 401
assert send("/logout", {}, cookie)[0] == 200
assert send("/session", {}, cookie)[1] == {"signedIn": False}
assert send("/login", account)[0] == 200
print("Registration, login, logout, session cookie, room gate, input validation and origin checks passed.")
