import time
from typing import Optional

from sqlalchemy.orm import Session

from app.models import Tenant

_cache: dict[str, tuple[int, float]] = {}
_CACHE_TTL = 300  # 5 dakika


def resolve_tenant(db: Session, phone_number_id: str) -> Tenant:
    cached = _cache.get(phone_number_id)
    if cached and (time.time() - cached[1]) < _CACHE_TTL:
        tenant = db.query(Tenant).filter(Tenant.id == cached[0]).first()
        if tenant and tenant.aktif:
            return tenant

    tenant = db.query(Tenant).filter(
        Tenant.phone_number_id == phone_number_id,
        Tenant.aktif == True,
    ).first()

    if not tenant:
        raise ValueError(f"Bilinmeyen numara: {phone_number_id}")

    _cache[phone_number_id] = (tenant.id, time.time())
    return tenant


def invalidate_cache(phone_number_id: Optional[str] = None):
    if phone_number_id:
        _cache.pop(phone_number_id, None)
    else:
        _cache.clear()
