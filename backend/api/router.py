"""every api url in one place."""
from __future__ import annotations

from starlette.routing import Route

from .auth import auth_status, login, logout
from .routes.files import item_before, item_file, item_metadata, item_thumb, job_zip
from .routes.jobs import cancel_job, create_job, delete_job, edit_result, get_job, inspect_file, list_jobs, open_folder, retry_job
from .routes.models import list_models
from .routes.system import system, usage
from .routes.tools import canvas, collage, convert, palette, split
from .routes.vectorize import vectorize

api_routes = [
    Route("/api/auth/status", auth_status),
    Route("/api/auth/login", login, methods=["POST"]),
    Route("/api/auth/logout", logout, methods=["POST"]),
    Route("/api/system", system),
    Route("/api/system/usage", usage),
    Route("/api/models", list_models),
    Route("/api/vectorize", vectorize, methods=["POST"]),
    Route("/api/tools/convert", convert, methods=["POST"]),
    Route("/api/tools/collage", collage, methods=["POST"]),
    Route("/api/tools/canvas", canvas, methods=["POST"]),
    Route("/api/tools/split", split, methods=["POST"]),
    Route("/api/tools/palette", palette, methods=["POST"]),
    Route("/api/inspect", inspect_file, methods=["POST"]),
    Route("/api/jobs", list_jobs),
    Route("/api/jobs", create_job, methods=["POST"]),
    Route("/api/jobs/{job_id}", get_job),
    Route("/api/jobs/{job_id}", delete_job, methods=["DELETE"]),
    Route("/api/jobs/{job_id}/cancel", cancel_job, methods=["POST"]),
    Route("/api/jobs/{job_id}/retry", retry_job, methods=["POST"]),
    Route("/api/jobs/{job_id}/zip", job_zip),
    Route("/api/jobs/{job_id}/open-folder", open_folder, methods=["POST"]),
    Route("/api/jobs/{job_id}/items/{item_id}/edit", edit_result, methods=["POST"]),
    Route("/api/jobs/{job_id}/items/{item_id}/metadata", item_metadata),
    Route("/api/jobs/{job_id}/items/{item_id}/thumb", item_thumb),
    Route("/api/jobs/{job_id}/items/{item_id}/before", item_before),
    Route("/api/jobs/{job_id}/items/{item_id}/file", item_file),
]
