import httpx

from app.config import settings
from app.models import Tenant


async def send_text_message(tenant: Tenant, recipient: str, text: str) -> dict:
    url = (
        f"https://graph.facebook.com/{settings.GRAPH_API_VERSION}"
        f"/{tenant.phone_number_id}/messages"
    )
    headers = {"Authorization": f"Bearer {tenant.whatsapp_token}"}
    payload = {
        "messaging_product": "whatsapp",
        "to": recipient,
        "type": "text",
        "text": {"body": text},
    }
    async with httpx.AsyncClient(timeout=20) as client:
        r = await client.post(url, json=payload, headers=headers)
        r.raise_for_status()
        return r.json()


async def mark_as_read(tenant: Tenant, message_id: str) -> None:
    url = (
        f"https://graph.facebook.com/{settings.GRAPH_API_VERSION}"
        f"/{tenant.phone_number_id}/messages"
    )
    headers = {"Authorization": f"Bearer {tenant.whatsapp_token}"}
    payload = {
        "messaging_product": "whatsapp",
        "status": "read",
        "message_id": message_id,
    }
    async with httpx.AsyncClient(timeout=10) as client:
        await client.post(url, json=payload, headers=headers)
