from typing import Annotated, Optional
from urllib.parse import quote

from pydantic import AliasChoices, Field, PrivateAttr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")
    _database_url_override: Optional[str] = PrivateAttr(default=None)
    _redis_url_override: Optional[str] = PrivateAttr(default=None)

    # App
    app_name: str = "naviam-license"
    debug: bool = False
    auto_create_tables: bool = True
    # Initial admin password — set in .env for dev convenience; leave unset in
    # production to force a random secure credential printed to stderr on first boot.
    default_admin_password: str = ""

    # Database — NO defaults for credentials; must be supplied via env
    database_type: str = "postgresql+psycopg"
    database_host: str = "localhost"
    database_port: int = 5432
    database_username: str
    database_password: str
    database_name: str

    # Redis — NO defaults for credentials
    redis_type: str = "redis"
    redis_host: str = "localhost"
    redis_port: int = 6379
    redis_username: str
    redis_password: str
    redis_db: int = 0

    # Session
    session_cookie_name: str = "naviam_session"
    session_max_age: int = 28800        # idle timeout: 8 hours
    session_absolute_max_age: int = 86400  # absolute max: 24 hours regardless of activity
    session_secure: bool = True   # default True; override to false only in local dev
    session_httponly: bool = True
    session_samesite: str = "lax"

    # CORS
    allowed_origins: Annotated[list[str], NoDecode] = Field(
        default=["http://localhost:5173", "http://localhost:3000"],
        validation_alias=AliasChoices("ALLOWED_ORIGINS"),
    )

    # Trusted proxy CIDRs for X-Forwarded-For (comma-separated)
    trusted_proxy_cidrs: str = "172.16.0.0/12,10.0.0.0/8,127.0.0.1/32"

    # Signing keys
    license_signing_key_id: str = "naviam-license-v2"
    license_private_key_path: str = Field(
        "/app/keys/private.pem",
        validation_alias=AliasChoices("LICENSE_PRIVATE_KEY_PATH", "RSA_PRIVATE_KEY_PATH"),
    )
    license_public_key_path: str = Field(
        "/app/keys/public.pem",
        validation_alias=AliasChoices("LICENSE_PUBLIC_KEY_PATH", "RSA_PUBLIC_KEY_PATH"),
    )
    license_private_key_pem: Optional[str] = None
    license_public_key_pem: Optional[str] = None
    # Optional passphrase for encrypted private key PEM
    license_private_key_passphrase: Optional[str] = None

    # Lease defaults
    online_lease_ttl_hours: int = 24
    offline_lease_ttl_days: int = 30
    license_grace_period_days: int = 7
    proof_tolerance_seconds: int = 600

    # Rate limiting
    verify_rate_limit: int = 100
    verify_rate_window: int = 60
    login_rate_limit: int = 5
    login_rate_window: int = 300
    offline_process_rate_limit: int = 30
    offline_process_rate_window: int = 60

    # Offline request bundles
    offline_request_ttl_seconds: int = 900  # 15 minutes

    # Suspicious activity detection
    suspicious_ip_threshold: int = 2  # distinct activation IPs in 24h

    @field_validator("allowed_origins", mode="before")
    @classmethod
    def parse_origins(cls, value):
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @property
    def database_url(self) -> str:
        if self._database_url_override:
            return self._database_url_override
        username = quote(self.database_username, safe="")
        password = quote(self.database_password, safe="")
        database_name = quote(self.database_name, safe="")
        return f"{self.database_type}://{username}:{password}@{self.database_host}:{self.database_port}/{database_name}"

    @database_url.setter
    def database_url(self, value: str) -> None:
        self._database_url_override = value

    @property
    def redis_url(self) -> str:
        if self._redis_url_override:
            return self._redis_url_override
        username = quote(self.redis_username, safe="")
        password = quote(self.redis_password, safe="")
        return f"{self.redis_type}://{username}:{password}@{self.redis_host}:{self.redis_port}/{self.redis_db}"

    @redis_url.setter
    def redis_url(self, value: str) -> None:
        self._redis_url_override = value


settings = Settings()
