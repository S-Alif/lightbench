# Retry, reuse settings and before/after

## Retry failed files
- A file that fails or is cancelled keeps its upload in the job's `in/` folder; `job.json` stores its name (`src_name`). A file that finishes has its upload deleted straight away, as before. `in/` is removed when nothing is waiting.
- `POST /api/jobs/{id}/retry` (body `{"item_id": "..."}` for one file, `{}` for all) puts those files back in the queue with the job's saved settings. 409 while the job is running, 400 when no upload was kept (jobs from before 0.5.0 have none).
- Items report `retryable` in the job JSON. The kept uploads are removed when the job is deleted.

## Reuse settings
The job page's **Reuse settings** copies the job's saved settings into the New job form (`fromPayload` in `features/settings/defaults.js`) and opens it. The folder choice is not changed. The original files are not kept, so the files have to be added again.

## Before/after
For image jobs, `thumbs/<item-id>-before.jpg` is saved while processing: the picture as it went in (after crop/rotate), at most 2048 px on the long side, JPEG 85. It is not the original file. `GET /api/jobs/{id}/items/{item}/before` serves it; items report `before: true`. Jobs from before 0.5.0 have none, so they show no Compare button.
