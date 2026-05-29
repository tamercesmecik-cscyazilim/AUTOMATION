import hashlib
import hmac
import logging

from fastapi import APIRouter, BackgroundTasks, Query, Request, Response

from app.ai import process_message
from app.config import settings

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/webhook")
def verify(
    mode: str = Query(alias="hub.mode"),
    token: str = Query(alias="hub.verify_token"),
    challenge: str = Query(alias="hub.challenge"),
):
    if mode == "subscribe" and token == settings.WHATSAPP_VERIFY_TOKEN:
        return Response(content=challenge, media_type="text/plain")
    return Response(status_code=403)


@router.post("/webhook")
async def inbound(request: Request, bg: BackgroundTasks):
    raw = await request.body()

    # HMAC imza dogrulama
    signature = request.headers.get("X-Hub-Signature-256", "")
    expected = "sha256=" + hmac.new(
        settings.WHATSAPP_APP_SECRET.encode(), raw, hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(signature, expected):
        return Response(status_code=403)

    data = await request.json()
    try:
        change = data["entry"][0]["changes"][0]["value"]
        phone_number_id = change["metadata"]["phone_number_id"]
        messages = change.get("messages", [])
        for m in messages:
            sender = m["from"]
            text = m.get("text", {}).get("body", "")
            if text:
                bg.add_task(process_message, phone_number_id, sender, text)
    except (KeyError, IndexError):
        pass  # status update vb. — yok say

    return Response(status_code=200)
