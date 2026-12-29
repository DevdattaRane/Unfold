from typing import Any, Literal

from pydantic import BaseModel, Field


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str
    selected_file_id: str | None = None
    history: list[ChatMessage] = Field(default_factory=list)


class ImpactRequest(BaseModel):
    file_id: str


class GitHubImportRequest(BaseModel):
    url: str = Field(min_length=1, max_length=500)
    # A branch, tag or commit. Empty means the default branch.
    ref: str = Field(default="", max_length=255)


class BlobUploadRequest(BaseModel):
    pathname: str = Field(min_length=1, max_length=950)
    filename: str = Field(min_length=1, max_length=255)
