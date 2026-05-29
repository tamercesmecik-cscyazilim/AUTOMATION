from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str
    REDIS_URL: str = "redis://localhost:6379/0"

    WHATSAPP_VERIFY_TOKEN: str
    WHATSAPP_APP_SECRET: str
    GRAPH_API_VERSION: str = "v21.0"

    OPENAI_API_KEY: str

    JWT_SECRET: str
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 1440

    SENTRY_DSN: str = ""
    ENCRYPTION_KEY: str = ""

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


settings = Settings()
