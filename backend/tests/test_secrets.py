from __future__ import annotations

import time
import unittest
from pathlib import Path

from app.utils.secrets import contains_secret_pattern, is_secret_file, redact

# Built from parts so that secret scanners do not flag this file.
BEGIN = "-----BEGIN " + "PRIVATE KEY-----"
END = "-----END " + "PRIVATE KEY-----"
BODY = "MIIEvQIBADANBgkqhkiG9w0BAQEFAASC"


class SecretTests(unittest.TestCase):
    def test_private_key_bodies_are_hidden(self) -> None:
        for name, text in {
            "plain": f"{BEGIN}\n{BODY}\n{BODY}\n{END}",
            "escaped line breaks": f'key = "{BEGIN}\\n{BODY}\\n{END}\\n"',
            "quoted lines": f'"{BEGIN}",\n"{BODY}",\n"{END}"',
            "cut off": f"{BEGIN}\n{BODY}\n{BODY}",
            "typed": f"{BEGIN}\n{BODY}\n{END}".replace("PRIVATE", "RSA PRIVATE"),
        }.items():
            with self.subTest(name):
                self.assertNotIn(BODY, redact(text + "\ndef keep(): pass"))
                self.assertIn("keep()", redact(text + "\n(keep())"))

    def test_tokens_are_hidden_anywhere_in_the_text(self) -> None:
        for prefix in ("ghp_", "gho_", "ghs_", "github_pat_", "sk-", "sk-proj-", "AIza"):
            token = prefix + "a1B2c" * 7
            with self.subTest(prefix):
                text = "x = 1\n" * 10_000 + f"value('{token}')"
                self.assertTrue(contains_secret_pattern(text))
                self.assertNotIn(token, redact(text))

    def test_environment_files_are_skipped_but_templates_are_kept(self) -> None:
        for name in (".env", ".env.staging", ".env.production.local", "prod.env"):
            self.assertTrue(is_secret_file(Path(name)), name)
        for name in (".env.example", ".env.sample", ".env.template", "environment.ts", "env.py"):
            self.assertFalse(is_secret_file(Path(name)), name)

    def test_large_inputs_stay_fast(self) -> None:
        for name, text in {
            "headers": (BEGIN + "\n") * 5_000,
            "spaces": "password" + " " * 200_000,
            "words": "api_key secret_key " * 20_000,
        }.items():
            with self.subTest(name):
                started = time.perf_counter()
                redact(text)
                self.assertLess(time.perf_counter() - started, 2)


if __name__ == "__main__":
    unittest.main()
