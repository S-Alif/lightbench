import io
import json
import time
import unittest
from unittest import mock

from PIL import Image

from backend.services.jobs import JobBusy, JobManager

try:
    from .test_locations import Sandbox
except ImportError:                                  # run by `unittest discover tests/backend`
    from test_locations import Sandbox


def png_bytes(size=(40, 30), colour=(200, 10, 10)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, colour).save(buffer, "PNG")
    return buffer.getvalue()


class RetryTest(unittest.TestCase):
    def setUp(self):
        from starlette.testclient import TestClient
        from backend.api import helpers
        from backend.api.routes import jobs as jobs_routes, files as files_routes
        from backend.main import app
        self.box = Sandbox().__enter__()
        self.manager = JobManager()
        self.patches = [mock.patch.object(jobs_routes, "manager", self.manager), mock.patch.object(helpers, "manager", self.manager)]
        for patch in self.patches:
            patch.start()
        self.client = TestClient(app)

    def tearDown(self):
        for patch in self.patches:
            patch.stop()
        self.box.__exit__()

    def wait(self, job_id):
        for _ in range(150):
            state = self.client.get(f"/api/jobs/{job_id}").json()
            if state["status"] not in ("queued", "running"):
                time.sleep(0.2)                                   # the worker tidies up just after the status turns
                return self.client.get(f"/api/jobs/{job_id}").json()
            time.sleep(0.1)
        self.fail("job did not finish")

    def run_job(self, files):
        response = self.client.post("/api/jobs", files=[("files", (name, data, "image/png")) for name, data in files], data={"options": json.dumps({"scale": 1, "fmt": "png"})})
        self.assertEqual(response.status_code, 200, response.text)
        return self.wait(response.json()["id"])

    def test_failed_file_keeps_its_upload_and_can_be_retried(self):
        state = self.run_job([("good.png", png_bytes()), ("bad.png", b"not an image")])
        job_id = state["id"]
        good, bad = state["items"]
        self.assertEqual((state["status"], good["status"], bad["status"]), ("partial", "done", "error"))
        self.assertEqual((good["retryable"], bad["retryable"]), (False, True))
        folder = self.manager.get(job_id).dir
        self.assertEqual([path.name for path in (folder / "in").iterdir()], [bad["src_name"]])    # only the failed one is kept

        # still broken: runs again, fails again, upload still there
        again = self.client.post(f"/api/jobs/{job_id}/retry", json={"item_id": bad["id"]})
        self.assertEqual(again.status_code, 200, again.text)
        state = self.wait(job_id)
        self.assertEqual(state["items"][1]["status"], "error")
        self.assertTrue(state["items"][1]["retryable"])

        # fix the kept file; retry now finishes and tidies up
        (folder / "in" / bad["src_name"]).write_bytes(png_bytes((50, 40), (0, 200, 0)))
        self.assertEqual(self.client.post(f"/api/jobs/{job_id}/retry", json={}).status_code, 200)
        state = self.wait(job_id)
        self.assertEqual([item["status"] for item in state["items"]], ["done", "done"])
        self.assertEqual(state["status"], "done")
        self.assertFalse((folder / "in").exists())
        self.assertEqual(len(list((folder / "out").iterdir())), 2)
        self.assertEqual(self.client.post(f"/api/jobs/{job_id}/retry", json={}).status_code, 400)   # nothing left to retry

    def test_retry_survives_a_restart_and_reads_saved_settings(self):
        state = self.run_job([("bad.png", b"nope")])
        job_id = state["id"]
        reloaded = JobManager()                                    # loaded from job.json, no JobOptions object yet
        job = reloaded.get(job_id)
        self.assertIsNone(job.opts)
        self.assertTrue(job.items[0].src.is_file())
        reloaded.retry(job_id)
        for _ in range(100):
            if not job.active:
                break
            time.sleep(0.1)
        self.assertEqual(job.items[0].status, "error")             # fails again, but it ran with the saved settings

    def test_busy_and_unknown(self):
        state = self.run_job([("bad.png", b"nope")])
        job = self.manager.get(state["id"])
        job.items[0].status = "running"
        with self.assertRaises(JobBusy):
            self.manager.retry(job.id)
        job.items[0].status = "error"
        self.assertEqual(self.client.post("/api/jobs/doesnotexist/retry", json={}).status_code, 404)

    def test_before_preview_is_small_keeps_the_shape_and_goes_with_the_job(self):
        state = self.run_job([("wide.png", png_bytes((3000, 1500)))])
        item = state["items"][0]
        self.assertTrue(item["before"])
        response = self.client.get(f"/api/jobs/{state['id']}/items/{item['id']}/before")
        self.assertEqual(response.status_code, 200)
        preview = Image.open(io.BytesIO(response.content))
        self.assertEqual(preview.size, (2048, 1024))
        self.assertEqual(self.client.get(f"/api/jobs/{state['id']}/items/nope/before").status_code, 404)
        folder = self.manager.get(state["id"]).dir
        self.assertEqual(self.client.delete(f"/api/jobs/{state['id']}").status_code, 200)
        self.assertFalse(folder.exists())


if __name__ == "__main__":
    unittest.main()
