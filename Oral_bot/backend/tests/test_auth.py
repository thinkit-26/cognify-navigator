from fastapi import APIRouter, Depends, FastAPI
from fastapi.testclient import TestClient

import core.auth as auth


class Resp:
    def __init__(self, status, data=None):
        self.status_code, self.data = status, data

    def json(self):
        return self.data


router = APIRouter()


@router.get("/protected")
def protected(user_id: str = Depends(auth.current_student)):
    return {"user": user_id}


app = FastAPI()
app.include_router(router)
client = TestClient(app)


def setup(monkeypatch, calls):
    monkeypatch.setenv("SUPABASE_URL", "http://db")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "service")
    auth._cache.clear()

    def get(url, headers, timeout):
        calls.append((url, headers["Authorization"]))
        token = headers["Authorization"].removeprefix("Bearer ")
        return Resp(200, {"id": "student-1"}) if token == "good" else Resp(401, {"msg": "bad jwt"})

    monkeypatch.setattr(auth.requests, "get", get)


def call(header):
    return client.get("/protected", headers={"Authorization": header} if header is not None else {})


def test_signed_in_student_is_accepted_and_cached(monkeypatch):
    calls = []
    setup(monkeypatch, calls)
    assert call("Bearer good").json() == {"user": "student-1"}
    assert call("Bearer good").status_code == 200
    assert calls == [("http://db/auth/v1/user", "Bearer good")]  # Supabase asked once


def test_bad_or_missing_sign_in_is_rejected(monkeypatch):
    calls = []
    setup(monkeypatch, calls)
    for header in [None, "", "Bearer ", "Basic good", "Bearer bad", "Bearer " + "x" * 5000]:
        assert call(header).status_code == 401, header
    assert len(calls) == 1  # only the well-formed bad token reached Supabase


def test_supabase_unreachable_is_503_not_open(monkeypatch):
    setup(monkeypatch, [])

    def down(*a, **k):
        raise auth.requests.ConnectionError("down")

    monkeypatch.setattr(auth.requests, "get", down)
    assert call("Bearer good").status_code == 503
