def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["db"] == "ok"
    assert body["mock_ai"] is True
    assert len(body["pack_version"]) == 8
    assert body["app_name"]


def test_docs_load(client):
    assert client.get("/docs").status_code == 200
    assert client.get("/openapi.json").status_code == 200


def test_samples_list_and_images(client):
    samples = client.get("/samples").json()
    assert [s["id"] for s in samples] == [
        "meena-electricity", "refund-qr", "kyc-collect", "mistaken-credit", "real-bank-sms", "injection",
    ]
    img = client.get("/samples/refund-qr.png")
    assert img.status_code == 200 and img.headers["content-type"] == "image/png"
    assert client.get("/samples/nope.png").status_code == 404
    assert client.get("/samples/..%2Fsecret.png").status_code == 404


def test_every_sample_gives_expected_verdict(fresh):
    for s in fresh.get("/samples").json():
        if s["kind"] == "qr":
            png = fresh.get(s["image_url"]).content
            r = fresh.post("/check/image", files={"file": ("q.png", png, "image/png")},
                           data={"kind": "qr", "context_text": s["payload"]["context_text"]})
        else:
            r = fresh.post("/check", json=s["payload"])
        assert r.status_code == 200, s["id"]
        body = r.json()
        assert body["verdict"] == s["expected"]["verdict"], s["id"]
        if s["expected"].get("scam_type"):
            assert body["scam_type"]["id"] == s["expected"]["scam_type"], s["id"]
        assert body["timing_ms"]["total"] < 1000, s["id"]


def test_demo_reset(client):
    assert client.post("/demo/reset").json() == {"status": "reset"}
    dash = client.get("/dashboard").json()
    assert dash["includes_sample_data"] is True


def test_pack_etag(client):
    r = client.get("/pack")
    assert r.status_code == 200
    etag = r.headers["etag"]
    body = r.json()
    assert body["version"] == etag.strip('"')
    assert body["psp_handles"]["ybl"] == "PhonePe"
    assert isinstance(body["reported_targets"], list)
    assert client.get("/pack", headers={"If-None-Match": etag}).status_code == 304


def test_unknown_route_error_shape(client):
    r = client.get("/nope")
    assert r.status_code == 404
    assert r.json() == {"detail": "Not Found"}


def test_debug_endpoint_hidden_without_token(client):
    assert client.get("/debug/net-hash").status_code == 404
