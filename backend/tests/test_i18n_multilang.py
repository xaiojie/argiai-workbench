"""ArgiAI 整站中日英三语（zh / ja / en）后端多语言错误提示与翻译缓存测试。"""
from __future__ import annotations

from fastapi.testclient import TestClient

from app.core.container import Container
from app.main import create_app


def test_i18n_v10_errors_and_cache(tmp_path):
    app = create_app(tmp_path)
    ctn: Container = app.state.container
    assert int(ctn.store.db_info()["schema_version"]) >= 10
    assert "i18n_translations" in ctn.store.table_counts()

    # 1. 持久化翻译缓存读写（ja & en）
    n_en = ctn.store.put_i18n_translations_bulk("en", {"阿吉社区精选文章": "Argi Community Featured Article"})
    n_ja = ctn.store.put_i18n_translations_bulk("ja", {"阿吉社区精选文章": "Argi コミュニティ厳選記事"})
    assert n_en == 1 and n_ja == 1

    got_en = ctn.store.get_i18n_translations_bulk("en", ["阿吉社区精选文章"])
    got_ja = ctn.store.get_i18n_translations_bulk("ja", ["阿吉社区精选文章"])
    assert got_en["阿吉社区精选文章"] == "Argi Community Featured Article"
    assert got_ja["阿吉社区精选文章"] == "Argi コミュニティ厳選記事"

    with TestClient(app) as client:
        # 2. 未登录访问受保护接口：默认 zh / 英文 en / 日文 ja 错误提示
        r_zh = client.get("/api/billing/wallet")
        assert r_zh.status_code == 401
        assert "登录" in r_zh.json()["message"]

        r_en = client.get("/api/billing/wallet", headers={"X-Argi-Lang": "en"})
        assert r_en.status_code == 401
        assert "sign in" in r_en.json()["message"].lower()

        r_ja = client.get("/api/billing/wallet", headers={"X-Argi-Lang": "ja"})
        assert r_ja.status_code == 401
        assert "ログイン" in r_ja.json()["message"]

        # 3. 业务错误码本地化（404 NOT_FOUND）
        nf_ja = client.get("/api/community/contents/nonexistent_id_999", headers={"X-Argi-Lang": "ja"})
        assert nf_ja.status_code == 404
        assert "コンテンツ" in nf_ja.json()["message"]

        nf_en = client.get("/api/community/contents/nonexistent_id_999", headers={"X-Argi-Lang": "en"})
        assert nf_en.status_code == 404
        assert "not found" in nf_en.json()["message"].lower()

        # 4. 公开批量翻译接口命中缓存即时返回
        tr_ja = client.post(
            "/api/i18n/translate",
            json={"target_lang": "ja", "texts": ["阿吉社区精选文章"]},
        )
        assert tr_ja.status_code == 200, tr_ja.text
        data_ja = tr_ja.json()
        assert data_ja["lang"] == "ja"
        assert data_ja["cached_count"] == 1
        assert data_ja["translations"]["阿吉社区精选文章"] == "Argi コミュニティ厳選記事"

        tr_en = client.post(
            "/api/i18n/translate",
            json={"target_lang": "en", "texts": ["阿吉社区精选文章"]},
        )
        assert tr_en.status_code == 200
        assert tr_en.json()["translations"]["阿吉社区精选文章"] == "Argi Community Featured Article"

        # 5. CMS 文章详情按 lang=ja 读取缓存翻译（不依赖外部网络）
        created = ctn.store.create_community_content(
            module="community",
            section_route="/community/daily",
            kind="资讯",
            title="阿吉社区精选文章",
            summary="测试摘要文本",
            body="<p>正文测试内容</p>",
            status="published",
        )
        ctn.store.put_i18n_translations_bulk(
            "ja",
            {
                "资讯": "ニュース",
                "测试摘要文本": "テスト要約テキスト",
                "<p>正文测试内容</p>": "<p>本文テストコンテンツ</p>",
            },
        )
        art_ja = client.get(f"/api/community/contents/{created['id']}?lang=ja")
        assert art_ja.status_code == 200, art_ja.text
        aj = art_ja.json()
        assert aj["translated_lang"] == "ja"
        assert aj["title"] == "Argi コミュニティ厳選記事"
        assert aj["summary"] == "テスト要約テキスト"
        assert aj["body"] == "<p>本文テストコンテンツ</p>"
        assert aj["orig_title"] == "阿吉社区精选文章"
