from __future__ import annotations

import logging
from collections.abc import Iterator

from fastapi import HTTPException

from app.config import settings


logger = logging.getLogger(__name__)


def client():
    if not settings.gemini_api_key:
        logger.warning("Gemma generation requested without an API key", extra={"model": settings.gemma_model})
        raise HTTPException(
            503,
            "AI is not set up on this Unfold. Everything else works without it. "
            "To turn it on, set GEMINI_API_KEY in backend/.env.",
        )
    from google import genai
    from google.genai import types

    return genai.Client(
        api_key=settings.gemini_api_key,
        http_options=types.HttpOptions(timeout=settings.gemma_request_timeout_seconds * 1000),
    )


def generate(prompt: str) -> str:
    try:
        with client() as gemma_client:
            response = gemma_client.models.generate_content(model=settings.gemma_model, contents=prompt)
    except HTTPException:
        raise
    except Exception as exc:
        status_code, detail = _generation_error(exc)
        logger.exception(
            "Gemma generation request failed",
            extra={
                "model": settings.gemma_model,
                "provider_status": getattr(exc, "code", None),
                "error_type": type(exc).__name__,
            },
        )
        raise HTTPException(status_code, detail) from exc
    text = getattr(response, "text", None)
    if not isinstance(text, str) or not text.strip():
        raise HTTPException(502, "The AI service returned an empty answer. Please try again.")
    return text.strip()


def stream_generate(prompt: str) -> Iterator[str]:
    with client() as gemma_client:
        for chunk in gemma_client.models.generate_content_stream(
            model=settings.gemma_model,
            contents=prompt,
        ):
            text = getattr(chunk, "text", None)
            if text:
                yield text


def stream_error_message(error: Exception) -> str:
    _, message = _generation_error(error)
    logger.exception(
        "Gemma chat generation failed",
        extra={
            "model": settings.gemma_model,
            "provider_status": getattr(error, "code", None),
            "error_type": type(error).__name__,
        },
    )
    return message


def _generation_error(error: Exception) -> tuple[int, str]:
    from google.genai.errors import APIError

    if isinstance(error, APIError):
        if error.code == 429:
            return 429, "The AI service is rate limited right now. Please try again in a minute."
        if error.code in {401, 403}:
            return 503, "The AI service refused the authentication. Whoever runs this Unfold has to check GEMINI_API_KEY."
        if error.code == 404:
            return 503, "The AI model is not available. Whoever runs this Unfold has to check GEMMA_MODEL."
        if error.code is not None and error.code >= 500:
            return 503, "The AI service is not available right now. Please try again shortly."
        if error.code is not None:
            return 502, f"The AI service rejected the request (HTTP {error.code})."
    if isinstance(error, TimeoutError) or "timeout" in type(error).__name__.lower():
        return 504, "The AI service took too long to answer. Please try again."
    if (
        isinstance(error, OSError)
        or "network" in type(error).__name__.lower()
        or "connect" in type(error).__name__.lower()
    ):
        return 503, "The AI service could not be reached. Please try again."
    return 502, "The AI service could not answer. Please try again."
