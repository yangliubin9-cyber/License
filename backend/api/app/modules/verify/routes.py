from __future__ import annotations

import ipaddress

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.audit import AuditEventType, write_audit_log
from app.core.config import settings
from app.core.errors import AppException
from app.core.session import check_redis_rate_limit
from app.modules.issue.models import get_db
from app.modules.issue.schemas import VerifyRequest, VerifyResponse
from app.modules.issue.services import LicenseVerifier

router = APIRouter()

_trusted_networks: list[ipaddress.IPv4Network | ipaddress.IPv6Network] | None = None


def _get_trusted_networks() -> list[ipaddress.IPv4Network | ipaddress.IPv6Network]:
    global _trusted_networks
    if _trusted_networks is None:
        _trusted_networks = []
        for cidr in settings.trusted_proxy_cidrs.split(","):
            cidr = cidr.strip()
            if cidr:
                try:
                    _trusted_networks.append(ipaddress.ip_network(cidr, strict=False))
                except ValueError:
                    pass
    return _trusted_networks


def _is_trusted_proxy(ip: str) -> bool:
    try:
        addr = ipaddress.ip_address(ip)
        return any(addr in net for net in _get_trusted_networks())
    except ValueError:
        return False


def get_client_ip(request: Request) -> str | None:
    peer_ip = request.client.host if request.client else None
    # Only honour X-Forwarded-For when the direct peer is a trusted proxy
    if peer_ip and _is_trusted_proxy(peer_ip):
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return peer_ip


def check_rate_limit(client_ip: str | None) -> None:
    key = f"rate_limit:verify:{client_ip or 'unknown'}"
    check_redis_rate_limit(key, settings.verify_rate_limit, settings.verify_rate_window)


@router.post("/license/verify", response_model=VerifyResponse)
def verify_license(
    req: VerifyRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    client_ip = get_client_ip(request)
    try:
        check_rate_limit(client_ip)
    except AppException:
        write_audit_log(
            db,
            event_type=AuditEventType.RATE_LIMIT_EXCEEDED,
            client_ip=client_ip,
            detail={"scope": "verify"},
        )
        db.commit()
        raise

    verifier = LicenseVerifier(db)
    return verifier.verify(req, client_ip)
