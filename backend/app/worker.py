import asyncio

from celery import Celery

from app.config import settings

celery = Celery("tasks", broker=settings.REDIS_URL)
celery.conf.task_serializer = "json"
celery.conf.result_serializer = "json"
celery.conf.accept_content = ["json"]


@celery.task(name="process_message")
def process_message_task(phone_number_id: str, sender: str, text: str):
    from app.ai import process_message
    asyncio.run(process_message(phone_number_id, sender, text))
