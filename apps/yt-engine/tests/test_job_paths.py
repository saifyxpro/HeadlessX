"""Security regression tests for download job path handling.

Covers the GHSA-4p5g-gq44-r3gq report: caller-controlled job_id values must
never escape the yt-engine temp directory, on any operating system.
"""

from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path
from uuid import uuid4

_temp_root = tempfile.mkdtemp(prefix="yt-engine-test-")
os.environ["YT_ENGINE_TEMP_DIR"] = _temp_root

from app.service import YtDudeService, YtEngineError  # noqa: E402


class JobPathValidationTest(unittest.TestCase):
    def setUp(self) -> None:
        self.service = YtDudeService()

    def _expect_not_found(self, job_id: str) -> None:
        with self.assertRaises(YtEngineError) as delete_ctx:
            self.service.delete_job(job_id)
        self.assertEqual(delete_ctx.exception.status_code, 404)

        with self.assertRaises(YtEngineError) as read_ctx:
            self.service.get_download_path(job_id)
        self.assertEqual(read_ctx.exception.status_code, 404)

    def test_windows_backslash_traversal_rejected(self) -> None:
        self._expect_not_found("..\\..\\victim")

    def test_forward_slash_traversal_rejected(self) -> None:
        self._expect_not_found("../..")
        self._expect_not_found("../../etc")

    def test_bare_dotdot_rejected(self) -> None:
        self._expect_not_found("..")

    def test_encoded_dotdot_rejected(self) -> None:
        # uvicorn decodes %2e%2e to ".." before it reaches the service, but a
        # double-encoded or raw percent form must never be treated as a path.
        self._expect_not_found("%2e%2e")

    def test_non_hex_and_wrong_length_rejected(self) -> None:
        self._expect_not_found("not-a-job")
        self._expect_not_found("")
        self._expect_not_found("a" * 31)
        self._expect_not_found("a" * 33)
        self._expect_not_found("A" * 32)  # uuid4 hex is lowercase
        self._expect_not_found("g" * 32)
        self._expect_not_found("a3f2c1e0-b4d5-4f78-90ab-cdef12345678")

    def test_traversal_does_not_delete_or_read(self) -> None:
        victim = Path(_temp_root).parent / f"victim-{uuid4().hex}"
        victim.mkdir()
        (victim / "keep.txt").write_text("delete-me", encoding="utf-8")
        try:
            for payload in ("..\\victim", "../victim", ".."):
                with self.assertRaises(YtEngineError):
                    self.service.delete_job(payload)
            self.assertTrue((victim / "keep.txt").exists())
        finally:
            import shutil

            shutil.rmtree(victim, ignore_errors=True)

    def test_valid_job_id_accepted(self) -> None:
        job_id = uuid4().hex
        job_dir = Path(_temp_root) / job_id
        job_dir.mkdir()
        (job_dir / "archive.zip").write_bytes(b"PK\x05\x06" + b"\x00" * 18)

        zip_path, zip_name = self.service.get_download_path(job_id)
        self.assertEqual(zip_name, "archive.zip")
        self.assertEqual(zip_path.parent, job_dir.resolve())

        response = self.service.delete_job(job_id)
        self.assertEqual(response.job_id, job_id)
        self.assertFalse(job_dir.exists())

    def test_valid_but_missing_job_id_returns_404(self) -> None:
        with self.assertRaises(YtEngineError) as ctx:
            self.service.get_download_path(uuid4().hex)
        self.assertEqual(ctx.exception.status_code, 404)


if __name__ == "__main__":
    unittest.main()
