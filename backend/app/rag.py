import logging

from openai import AsyncOpenAI
from sqlalchemy.orm import Session

from app.config import settings
from app.models import BilgiParcasi

logger = logging.getLogger(__name__)

_openai = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)

EMBED_MODEL = "text-embedding-3-small"


async def embed(text: str) -> list[float]:
    resp = await _openai.embeddings.create(input=text, model=EMBED_MODEL)
    return resp.data[0].embedding


def chunk_text(text: str, chunk_size: int = 500, overlap: int = 50) -> list[str]:
    words = text.split()
    chunks = []
    i = 0
    while i < len(words):
        chunks.append(" ".join(words[i : i + chunk_size]))
        i += chunk_size - overlap
    return chunks


async def upload_document(db: Session, tenant_id: int, raw_text: str, source: str) -> int:
    chunks = chunk_text(raw_text)
    count = 0
    for chunk in chunks:
        vector = await embed(chunk)
        db.add(BilgiParcasi(
            tenant_id=tenant_id,
            metin=chunk,
            kaynak=source,
            embedding=vector,
        ))
        count += 1
    db.commit()
    logger.info("Uploaded %d chunks for tenant %d from %s", count, tenant_id, source)
    return count


async def search_knowledge(db: Session, tenant_id: int, query: str, k: int = 4) -> str:
    query_vector = await embed(query)
    results = (
        db.query(BilgiParcasi)
        .filter(BilgiParcasi.tenant_id == tenant_id)
        .order_by(BilgiParcasi.embedding.cosine_distance(query_vector))
        .limit(k)
        .all()
    )
    return "\n\n".join(r.metin for r in results)
