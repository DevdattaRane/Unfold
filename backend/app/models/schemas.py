from typing import Any, Literal

from pydantic import BaseModel, Field


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=8_000)
    selected_file_id: str | None = None
    # The first and last selected line of that file.
    lines: tuple[int, int] | None = None
    # The files of a traced path, in order.
    path_file_ids: list[str] = Field(default_factory=list, max_length=50)
    history: list[ChatMessage] = Field(default_factory=list, max_length=200)


class ImpactRequest(BaseModel):
    file_id: str


class GitHubImportRequest(BaseModel):
    url: str = Field(min_length=1, max_length=500)
    # A branch, tag or commit. Empty means the default branch.
    ref: str = Field(default="", max_length=255)


class BlobUploadRequest(BaseModel):
    pathname: str = Field(min_length=1, max_length=950)
    filename: str = Field(min_length=1, max_length=255)
