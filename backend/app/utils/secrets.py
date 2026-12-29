import re
from pathlib import Path


SECRET_NAMES = {
    "credentials.json",
    "service-account.json",
    "id_rsa",
    "id_dsa",
    "id_ecdsa",
    "id_ed25519",
}

ENV_TEMPLATE_SUFFIXES = (".example", ".sample", ".template", ".dist")

SECRET_SUFFIXES = {
    ".env",
    ".pem",
    ".p12",
    ".pfx",
    ".key",
    ".crt",
    ".cer",
}

SECRET_PATTERNS = [
    # Header, key body and footer. The body may be cut off, quoted, commented or have escaped line breaks.
    re.compile(
        r"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----"
        r"(?:(?:(?!-----)[A-Za-z0-9+/=\s\\:,.\"'#>\-])*+-----END [A-Z0-9 ]*-----|[A-Za-z0-9+/=\s\\]*)"
    ),
    re.compile(r"(?i)api[_-]?key\s*[:=]\s*['\"]?[A-Za-z0-9_\-]{16,}"),
    re.compile(r"(?i)(?:secret[_-]?key|client[_-]?secret)\s*[:=]\s*['\"]?[A-Za-z0-9_\-]{12,}"),
    re.compile(r"(?i)password\s*[:=]\s*['\"]?[^\s'\"]{8,}"),
    re.compile(r"gh[pousr]_[A-Za-z0-9]{20,}"),
    re.compile(r"github_pat_[A-Za-z0-9_]{20,}"),
    re.compile(r"AIza[A-Za-z0-9_\-]{35}"),
    re.compile(r"sk-(?:(?:proj|ant|svcacct)-[A-Za-z0-9_\-]{20,}|[A-Za-z0-9]{20,})"),
    re.compile(r"AKIA[0-9A-Z]{16}"),
]


def is_secret_file(path: Path) -> bool:
    name = path.name.lower()
    if name in SECRET_NAMES or name.endswith(tuple(SECRET_SUFFIXES)):
        return True
    if name.startswith(".env.") and not name.endswith(ENV_TEMPLATE_SUFFIXES):
        return True
    if name.startswith("id_") and "pub" not in name:
        return True
    return False


def contains_secret_pattern(text: str) -> bool:
    return any(pattern.search(text) for pattern in SECRET_PATTERNS)


def redact(text: str) -> str:
    redacted = text
    for pattern in SECRET_PATTERNS:
        redacted = pattern.sub("[REDACTED]", redacted)
    return redacted
