"""统一对象存储驱动（本地磁盘 / 阿里云 OSS / Cloudflare R2 / 腾讯云 COS / AWS S3 / MinIO）。

- 纯标准库 + httpx 实现 AWS Signature Version 4 (AWS4-HMAC-SHA256) 签名，零额外重依赖；
- 后台「对象存储开关」关闭时无缝走本地磁盘（var/avatars、var/cms_media）；
- 开关开启且配置完整时，自动将头像与 CMS 富文本图片/视频直传至对应 S3 兼容存储桶并返回 CDN/公网 URL。
"""
from __future__ import annotations

import hashlib
import hmac
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib.parse import quote, urlparse

import httpx

DEFAULT_STORAGE_CONFIG: dict[str, Any] = {
    "enabled": False,
    "provider": "local",  # local | oss | r2 | cos | s3 | minio
    "endpoint": "",       # 例如 https://oss-cn-hangzhou.aliyuncs.com 或 https://<accountid>.r2.cloudflarestorage.com
    "region": "auto",
    "bucket": "",
    "access_key_id": "",
    "secret_access_key": "",
    "public_base_url": "",  # 例如 https://cdn.example.com（为空则使用 endpoint/bucket）
    "key_prefix": "argiai",
    "path_style": True,
}


def _sign_hmac(key: bytes, msg: str) -> bytes:
    return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()


def _aws4_headers(
    *,
    method: str,
    url: str,
    region: str,
    access_key: str,
    secret_key: str,
    payload: bytes = b"",
    content_type: str = "",
) -> dict[str, str]:
    parsed = urlparse(url)
    host = parsed.netloc
    canonical_uri = quote(parsed.path or "/", safe="/-_.~")
    canonical_query = parsed.query or ""
    now = datetime.now(UTC)
    amz_date = now.strftime("%Y%m%dT%H%M%SZ")
    date_stamp = now.strftime("%Y%m%d")
    payload_hash = hashlib.sha256(payload).hexdigest()

    headers_map: dict[str, str] = {
        "host": host,
        "x-amz-content-sha256": payload_hash,
        "x-amz-date": amz_date,
    }
    if content_type:
        headers_map["content-type"] = content_type

    signed_keys = sorted(headers_map.keys())
    canonical_headers = "".join(f"{k}:{headers_map[k].strip()}\n" for k in signed_keys)
    signed_headers = ";".join(signed_keys)

    canonical_req = "\n".join([
        method.upper(),
        canonical_uri,
        canonical_query,
        canonical_headers,
        signed_headers,
        payload_hash,
    ])
    credential_scope = f"{date_stamp}/{region}/s3/aws4_request"
    string_to_sign = "\n".join([
        "AWS4-HMAC-SHA256",
        amz_date,
        credential_scope,
        hashlib.sha256(canonical_req.encode("utf-8")).hexdigest(),
    ])
    k_date = _sign_hmac(("AWS4" + secret_key).encode("utf-8"), date_stamp)
    k_region = _sign_hmac(k_date, region)
    k_service = _sign_hmac(k_region, "s3")
    k_signing = _sign_hmac(k_service, "aws4_request")
    signature = hmac.new(k_signing, string_to_sign.encode("utf-8"), hashlib.sha256).hexdigest()

    auth_header = (
        f"AWS4-HMAC-SHA256 Credential={access_key}/{credential_scope}, "
        f"SignedHeaders={signed_headers}, Signature={signature}"
    )
    out = {
        "x-amz-date": amz_date,
        "x-amz-content-sha256": payload_hash,
        "Authorization": auth_header,
    }
    if content_type:
        out["Content-Type"] = content_type
    return out


class StorageService:
    def __init__(self, store, *, avatars_dir: Path, cms_media_dir: Path):
        self.store = store
        self.avatars_dir = avatars_dir
        self.cms_media_dir = cms_media_dir

    def get_config(self, *, mask_secret: bool = False) -> dict[str, Any]:
        saved = self.store.get_settings("object_storage") or {}
        cfg = {**DEFAULT_STORAGE_CONFIG, **saved}
        # 联动平台全局能力开关 object_storage
        glob_feat = self.store.get_settings("platform_features") or {}
        if "object_storage" in glob_feat:
            cfg["enabled"] = bool(glob_feat["object_storage"])
        cfg["has_secret"] = bool(str(cfg.get("secret_access_key") or "").strip())
        if mask_secret:
            sk = str(cfg.get("secret_access_key") or "")
            cfg["secret_access_key"] = f"{sk[:4]}••••{sk[-4:]}" if len(sk) >= 10 else ("••••••" if sk else "")
        return cfg

    def save_config(self, patch: dict[str, Any]) -> dict[str, Any]:
        cur = self.get_config(mask_secret=False)
        next_cfg: dict[str, Any] = {}
        for k in ("provider", "endpoint", "region", "bucket", "access_key_id", "public_base_url", "key_prefix"):
            if k in patch and patch[k] is not None:
                next_cfg[k] = str(patch[k]).strip()
        if "path_style" in patch and patch["path_style"] is not None:
            next_cfg["path_style"] = bool(patch["path_style"])
        if "enabled" in patch and patch["enabled"] is not None:
            next_cfg["enabled"] = bool(patch["enabled"])
            # 同步平台全局能力开关
            self.store.set_setting("platform_features", "object_storage", bool(patch["enabled"]))
        if "secret_access_key" in patch and patch["secret_access_key"] is not None:
            raw_sk = str(patch["secret_access_key"]).strip()
            if raw_sk and "••" not in raw_sk:
                next_cfg["secret_access_key"] = raw_sk
            elif not raw_sk:
                next_cfg["secret_access_key"] = cur.get("secret_access_key", "")
        if next_cfg:
            self.store.set_settings_bulk("object_storage", next_cfg)
        return self.get_config(mask_secret=True)

    def _build_object_urls(self, cfg: dict[str, Any], key: str) -> tuple[str, str]:
        endpoint = str(cfg.get("endpoint") or "").rstrip("/")
        bucket = str(cfg.get("bucket") or "").strip("/")
        clean_key = key.lstrip("/")
        if cfg.get("path_style", True):
            put_url = f"{endpoint}/{bucket}/{clean_key}"
        else:
            parsed = urlparse(endpoint)
            put_url = f"{parsed.scheme}://{bucket}.{parsed.netloc}/{clean_key}"
        pub_base = str(cfg.get("public_base_url") or "").rstrip("/")
        public_url = f"{pub_base}/{clean_key}" if pub_base else put_url
        return put_url, public_url

    def _is_remote_ready(self, cfg: dict[str, Any]) -> bool:
        return bool(
            cfg.get("enabled")
            and cfg.get("provider") not in ("", "local")
            and cfg.get("endpoint")
            and cfg.get("bucket")
            and cfg.get("access_key_id")
            and cfg.get("secret_access_key")
        )

    def upload_media(
        self,
        *,
        category: str,  # "avatars" | "cms_media"
        filename: str,
        raw: bytes,
        content_type: str,
        cleanup_prefix: str = "",
    ) -> dict[str, Any]:
        """上传媒体文件：若已开启对象存储则直传 OSS/R2/S3，否则落盘本地目录。"""
        cfg = self.get_config(mask_secret=False)
        if self._is_remote_ready(cfg):
            prefix = str(cfg.get("key_prefix") or "argiai").strip("/")
            obj_key = f"{prefix}/{category}/{filename}" if prefix else f"{category}/{filename}"
            put_url, public_url = self._build_object_urls(cfg, obj_key)
            region = str(cfg.get("region") or "auto").strip() or "auto"
            headers = _aws4_headers(
                method="PUT",
                url=put_url,
                region=region,
                access_key=str(cfg["access_key_id"]),
                secret_key=str(cfg["secret_access_key"]),
                payload=raw,
                content_type=content_type,
            )
            with httpx.Client(timeout=20.0) as client:
                resp = client.put(put_url, content=raw, headers=headers)
                if resp.status_code not in (200, 201, 204):
                    raise RuntimeError(f"对象存储上传失败 (HTTP {resp.status_code}): {resp.text[:200]}")
            return {
                "url": public_url,
                "filename": filename,
                "size": len(raw),
                "storage": cfg.get("provider", "s3"),
                "key": obj_key,
            }

        # 本地磁盘回落
        base_dir = self.avatars_dir if category == "avatars" else self.cms_media_dir
        base_dir.mkdir(parents=True, exist_ok=True)
        if cleanup_prefix:
            for old in base_dir.glob(f"{cleanup_prefix}*.*"):
                try:
                    old.unlink()
                except Exception:
                    pass
        target = (base_dir / filename).resolve()
        target.write_bytes(raw)
        url_prefix = "/api/avatars" if category == "avatars" else "/api/cms-media"
        return {
            "url": f"{url_prefix}/{filename}",
            "filename": filename,
            "size": len(raw),
            "storage": "local",
            "key": filename,
        }

    def test_connection(self, override: dict[str, Any] | None = None) -> dict[str, Any]:
        cfg = self.get_config(mask_secret=False)
        if override:
            for k, v in override.items():
                if v is not None and not (k == "secret_access_key" and "••" in str(v)):
                    cfg[k] = v
        if cfg.get("provider") in ("", "local"):
            self.avatars_dir.mkdir(parents=True, exist_ok=True)
            self.cms_media_dir.mkdir(parents=True, exist_ok=True)
            return {
                "ok": True,
                "provider": "local",
                "ms": 1,
                "detail": f"本地磁盘存储正常（{self.cms_media_dir}）",
            }
        for req_k in ("endpoint", "bucket", "access_key_id", "secret_access_key"):
            if not str(cfg.get(req_k) or "").strip():
                return {"ok": False, "provider": cfg.get("provider"), "error": f"缺少必填项：{req_k}"}

        t0 = time.monotonic()
        endpoint = str(cfg["endpoint"]).rstrip("/")
        bucket = str(cfg["bucket"]).strip("/")
        region = str(cfg.get("region") or "auto").strip() or "auto"
        probe_url = f"{endpoint}/{bucket}/" if cfg.get("path_style", True) else f"{urlparse(endpoint).scheme}://{bucket}.{urlparse(endpoint).netloc}/"
        headers = _aws4_headers(
            method="HEAD",
            url=probe_url,
            region=region,
            access_key=str(cfg["access_key_id"]),
            secret_key=str(cfg["secret_access_key"]),
        )
        try:
            with httpx.Client(timeout=12.0) as client:
                resp = client.head(probe_url, headers=headers)
            ms = int((time.monotonic() - t0) * 1000)
            if resp.status_code in (200, 204):
                return {"ok": True, "provider": cfg.get("provider"), "ms": ms, "detail": f"存储桶 {bucket} 签名验证通过"}
            return {"ok": False, "provider": cfg.get("provider"), "ms": ms, "error": f"HTTP {resp.status_code}（请检查 Endpoint / Bucket / Region / 密钥权限）"}
        except Exception as exc:
            ms = int((time.monotonic() - t0) * 1000)
            return {"ok": False, "provider": cfg.get("provider"), "ms": ms, "error": str(exc)}
