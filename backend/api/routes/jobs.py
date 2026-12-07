"""create, list, inspect, cancel and delete jobs."""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

from starlette.responses import JSONResponse

from ...config import JOBS_DIR, LOCATIONS_FILE
from ...core import pipeline
from ...core.editing.operations import validate_edit
from ...core.media.types import IMAGE_EXT, VIDEO_EXT
from ...services.jobs import JobBusy
from ..deps import manager
from ..helpers import error_response, get_job_or_404, is_local_request, safe_name


def discard_new_folder(location: Path) -> None:
    """removes the folder of a job that was never created (it only holds this request's uploads)."""
    shutil.rmtree(location / "in", ignore_errors=True)
    try:
        location.rmdir()
    except OSError:
        pass


async def list_jobs(request):
    return JSONResponse({"jobs": [job.summary() for job in manager.list()], "unreachable": manager.unreachable(),
                         "data_dir": str(JOBS_DIR.resolve()), "locations_file": str(LOCATIONS_FILE.resolve())})


async def create_job(request):
    form = await request.form()
    try:
        opts = pipeline.JobOptions.from_dict(json.loads(form.get("options") or "{}"))
    except (ValueError, TypeError) as options_error:
        return error_response(f"Invalid options: {options_error}")
    if opts.location and not is_local_request(request):
        return error_response("Keeping a job in another folder only works on the computer that runs the app", 403)
    files = [uploaded_file for uploaded_file in form.getlist("files") if hasattr(uploaded_file, "filename")]
    if not files:
        return error_response("No files uploaded")

    # one crop / rotate entry per file, in the same order as the files (null = untouched)
    try:
        raw_edits = json.loads(form.get("edits") or "[]")
        if not isinstance(raw_edits, list):
            raise ValueError("edits must be a list")
        edits = [validate_edit(raw_edits[idx]) if idx < len(raw_edits) else None for idx in range(len(files))]
    except (ValueError, TypeError) as edits_error:
        return error_response(f"Invalid edits: {edits_error}")

    kinds = {("image" if Path(uploaded_file.filename or "").suffix.lower() in IMAGE_EXT else
              "video" if Path(uploaded_file.filename or "").suffix.lower() in VIDEO_EXT else None) for uploaded_file in files}
    kinds.discard(None)
    if len(kinds) > 1:
        return error_response("Images and videos can't be processed in the same job. Upload them separately.")
    job_id = manager.new_id()
    try:
        location = manager.plan_location(job_id, opts.location)
        in_dir = location / "in"
        in_dir.mkdir()
    except ValueError as folder_error:
        return error_response(str(folder_error))
    uploads = []
    try:
        for idx, uploaded_file in enumerate(files):
            ext = Path(uploaded_file.filename or "").suffix.lower()
            kind = "image" if ext in IMAGE_EXT else "video" if ext in VIDEO_EXT else None
            if not kind:
                continue
            if kind == "video" and edits[idx]:
                raise ValueError("Crop and rotate are only available for images")
            dst = in_dir / f"{idx}_{safe_name(uploaded_file.filename)}"
            with open(dst, "wb") as out:
                while chunk := await uploaded_file.read(1 << 20):
                    out.write(chunk)
            uploads.append((safe_name(uploaded_file.filename), dst, kind, edits[idx]))
    except ValueError as edit_error:
        discard_new_folder(location)
        return error_response(str(edit_error))
    except Exception:
        discard_new_folder(location)
        raise
    if not uploads:
        discard_new_folder(location)
        return error_response("None of the files are supported images or videos")
    return JSONResponse(manager.create(job_id, opts, uploads, location).to_dict())


async def retry_job(request):
    """run the files that failed (or were cancelled) again. body: {"item_id": "..."} for one file, empty for all."""
    job = get_job_or_404(request)
    try:
        body = await request.json()
    except ValueError:
        body = {}
    item_id = body.get("item_id") if isinstance(body, dict) else None
    try:
        return JSONResponse(manager.retry(job.id, item_id).to_dict())
    except JobBusy as busy_error:
        return error_response(str(busy_error), 409)
    except ValueError as retry_error:
        return error_response(str(retry_error))


async def edit_result(request):
    """crop / rotate a finished image and save it as a new job. The original result is left untouched."""
    job = get_job_or_404(request)
    item = next((candidate for candidate in job.items if candidate.id == request.path_params["item_id"]), None)
    if not item or item.status != "done" or item.kind != "image" or not item.out or not item.out.is_file():
        return error_response("That result can't be edited", 404)
    try:
        body = await request.json()
        edit = validate_edit(body.get("edit") if isinstance(body, dict) else None)
    except (ValueError, TypeError) as edit_error:
        return error_response(f"Invalid edit: {edit_error}")
    if not edit:
        return error_response("Nothing to change")

    # same format and quality as the result, no upscaling, no new watermark.
    # job.opts is empty for jobs loaded from history, so read the saved settings instead.
    opts = pipeline.JobOptions.from_dict({
        "scale": 1, "fmt": item.out.suffix.lstrip(".").lower(), "quality": job.opts_dict.get("quality", 95),
        "keep_metadata": job.opts_dict.get("keep_metadata", False), "watermark": None})
    new_id = manager.new_id()
    try:
        location = manager.plan_location(new_id, like=job)      # next to the job it came from
        in_dir = location / "in"
        in_dir.mkdir()
    except ValueError as folder_error:
        return error_response(str(folder_error))
    copy_path = in_dir / f"0_{item.out.name}"
    try:
        shutil.copyfile(item.out, copy_path)
    except Exception:
        discard_new_folder(location)
        raise
    new_name = f"{item.out.stem}-edited{item.out.suffix}"
    return JSONResponse(manager.create(new_id, opts, [(new_name, copy_path, "image", edit)], location).to_dict())


async def inspect_file(request):
    """read the metadata of a picked image without starting a job. the upload is deleted straight after."""
    from ...core.media.metadata import read_metadata
    form = await request.form()
    uploaded = form.get("file")
    if not hasattr(uploaded, "filename"):
        return error_response("No file uploaded")
    ext = Path(uploaded.filename or "").suffix.lower()
    if ext not in IMAGE_EXT:
        return error_response("Only images have metadata to show")
    folder = JOBS_DIR.parent / "tmp"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"inspect-{manager.new_id()}{ext}"
    try:
        with open(path, "wb") as out:
            while chunk := await uploaded.read(1 << 20):
                out.write(chunk)
        return JSONResponse(read_metadata(path))
    except Exception as read_error:  # noqa: BLE001
        return error_response(f"Could not read this file: {read_error}")
    finally:
        path.unlink(missing_ok=True)


async def get_job(request):
    return JSONResponse(get_job_or_404(request).to_dict())


async def cancel_job(request):
    manager.cancel(get_job_or_404(request).id)
    return JSONResponse({"ok": True})


async def delete_job(request):
    try:
        manager.delete(request.path_params["job_id"])
    except JobBusy as busy_error:
        return error_response(str(busy_error), 409)
    return JSONResponse({"ok": True})


async def open_folder(request):
    """Show the job's output folder in Explorer/Finder. Only for the machine running the app."""
    job = get_job_or_404(request)
    if not is_local_request(request):
        return error_response("Only available on the computer that runs the app", 403)
    target = str((job.dir / "out").resolve())
    try:
        if sys.platform == "win32":
            os.startfile(target)  # noqa: S606
        elif sys.platform == "darwin":
            subprocess.Popen(["open", target])
        else:
            subprocess.Popen(["xdg-open", target], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except Exception as open_error:  # noqa: BLE001
        return error_response(f"Could not open the folder: {open_error}", 500)
    return JSONResponse({"ok": True})

