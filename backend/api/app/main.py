import logging
import os
import secrets
import sys
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.errors import AppException, app_exception_handler, http_exception_handler
from app.core.security import hash_password, validate_password_strength
from app.modules.issue.models import Base, Operator, SessionLocal, engine
from app.modules.issue.routes import router as issue_router
from app.modules.verify.routes import router as verify_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("naviam.startup")

LOCALHOST_ALLOWED_ORIGINS = ["http://localhost:5173", "http://localhost:3000"]

DEFAULT_ADMIN_EMAIL = "admin@naviam.local"
DEFAULT_ADMIN_USERNAME = "Admin"


def _ensure_default_operator() -> None:
    db = SessionLocal()
    try:
        existing = db.query(Operator).filter(Operator.email == DEFAULT_ADMIN_EMAIL).first()
        if existing:
            logger.info("[startup] Default operator already exists: %s", DEFAULT_ADMIN_EMAIL)
            return
        # Use configured password if provided, else generate a strong random one
        password = settings.default_admin_password if settings.default_admin_password else secrets.token_urlsafe(16)
        if settings.default_admin_password:
            errors = validate_password_strength(password)
            if errors:
                logger.error("[startup] DEFAULT_ADMIN_PASSWORD fails complexity requirements: %s", errors)
                return
        op = Operator(
            email=DEFAULT_ADMIN_EMAIL,
            username=DEFAULT_ADMIN_USERNAME,
            password_hash=hash_password(password),
        )
        db.add(op)
        db.commit()
        # Write credential to a dedicated file — NEVER log plaintext passwords
        # to the application logger (log aggregators index those permanently).
        cred_file = "/app/INITIAL_PASSWORD"
        try:
            with open(cred_file, "w") as _f:
                _f.write(f"email={DEFAULT_ADMIN_EMAIL}\npassword={password}\n")
            os.chmod(cred_file, 0o600)
        except OSError:
            cred_file = "(file write failed — see stderr)"
        # Print directly to stderr so ops can find it without a log-aggregator search
        sys.stderr.write(
            "\n" + "=" * 62 + "\n"
            "  DEFAULT ADMIN CREATED — CHANGE PASSWORD IMMEDIATELY\n"
            f"  email:    {DEFAULT_ADMIN_EMAIL}\n"
            f"  password: {password}\n"
            f"  saved to: {cred_file}\n"
            "=" * 62 + "\n\n"
        )
        logger.warning(
            "[startup] Default admin created. Credentials written to %s — change immediately.",
            cred_file,
        )
    except Exception:
        logger.exception("[startup] Failed to create default operator")
        db.rollback()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    if not settings.debug:
        if not settings.session_secure:
            logger.warning(
                "[SECURITY] SESSION_SECURE=false in non-debug mode. "
                "Cookies will be sent over HTTP. Set SESSION_SECURE=true in production."
            )
        if settings.allowed_origins == LOCALHOST_ALLOWED_ORIGINS:
            logger.warning(
                "[SECURITY] ALLOWED_ORIGINS is still using localhost defaults in non-debug mode. "
                "Set ALLOWED_ORIGINS to your actual production domain."
            )

    if settings.auto_create_tables:
        Base.metadata.create_all(bind=engine)

    _ensure_default_operator()
    yield


app = FastAPI(
    title="Naviam License API",
    version="0.1.0",
    lifespan=lifespan,
    # Disable default docs in production
    docs_url="/docs" if settings.debug else None,
    redoc_url="/redoc" if settings.debug else None,
    openapi_url="/openapi.json" if settings.debug else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "X-Request-ID"],
    expose_headers=["X-Request-ID"],
)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next) -> Response:
    request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
    response = await call_next(request)
    # X-Request-ID: correlation for logs; always set
    response.headers["X-Request-ID"] = request_id
    # API responses should never be cached
    response.headers["Cache-Control"] = "no-store"
    if settings.session_secure:
        # Only meaningful over HTTPS; nginx proxies this through when set
        response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains; preload"
    return response


app.add_exception_handler(AppException, app_exception_handler)
app.add_exception_handler(HTTPException, http_exception_handler)
app.add_exception_handler(Exception, app_exception_handler)

app.include_router(issue_router, prefix="/api/v1", tags=["license"])
app.include_router(verify_router, prefix="/api/v1", tags=["verify"])


@app.get("/health")
def health_check():
    return {"status": "ok"}
