import asyncio
import json
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response

from backend.app.config import BASE_DIR, Settings, get_settings, load_prompts
from backend.app.llm import LLMClient, create_llm_client
from backend.app.orchestrator import PlanLRUCache, run_planning_pipeline
from backend.app.schemas import PlanRequest

logger = logging.getLogger(__name__)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attach baseline CSP and clickjacking/MIME security headers to every response."""

    async def dispatch(self, request: Request, call_next) -> Response:  # type: ignore[override]
        response = await call_next(request)
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'"
        )
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Ensure startup resources are loaded and cleanly released on shutdown."""
    if not hasattr(app.state, "prompts"):
        app.state.prompts = load_prompts()
    if not hasattr(app.state, "plan_cache"):
        app.state.plan_cache = PlanLRUCache(max_size=app.state.settings.cache_max_size)
    yield


def get_llm_client(request: Request) -> LLMClient:
    """Return a cached LLMClient instance attached to application state."""
    if getattr(request.app.state, "llm_client", None) is None:
        settings: Settings = request.app.state.settings
        request.app.state.llm_client = create_llm_client(settings)
    return request.app.state.llm_client


def create_app(settings: Settings | None = None) -> FastAPI:
    """Construct and configure the FastAPI application with security middleware and routes."""
    cfg = settings or get_settings()

    app = FastAPI(
        title="Agent Trio: AI Event Planner",
        version="1.0.0",
        lifespan=lifespan,
    )
    app_limiter = Limiter(key_func=get_remote_address)
    app.state.settings = cfg
    app.state.limiter = app_limiter
    app.state.prompts = load_prompts()
    app.state.plan_cache = PlanLRUCache(max_size=cfg.cache_max_size)
    app.state.llm_client = None

    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )

    @app.get("/api/health")
    async def health() -> JSONResponse:
        """Liveness health check endpoint."""
        return JSONResponse({"status": "ok"})

    @app.post("/api/plan")
    @app_limiter.limit("10/minute")
    async def create_plan(
        request: Request,
        payload: PlanRequest,
        llm: LLMClient = Depends(get_llm_client),
    ) -> StreamingResponse:
        """Stream multi-agent planning progress and the final verified plan over SSE."""
        prompts: dict[str, str] = request.app.state.prompts
        cache: PlanLRUCache | None = (
            None if request.app.state.settings.mock_llm else request.app.state.plan_cache
        )

        async def event_stream() -> AsyncIterator[str]:
            try:
                async for event in run_planning_pipeline(payload, llm, prompts, cache=cache):
                    yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"
            except asyncio.CancelledError:
                logger.info("Client disconnected from SSE /api/plan stream.")
                return

        return StreamingResponse(
            event_stream(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )

    # Mount optional /static SPA fallback AFTER /api routes
    static_dir: Path = BASE_DIR / "static"
    if static_dir.is_dir():
        resolved_static = static_dir.resolve()

        @app.get("/{full_path:path}")
        async def spa_fallback(full_path: str) -> Response:
            """Serve static assets or SPA index.html for non-API routes."""
            if full_path == "api" or full_path.startswith("api/"):
                return JSONResponse({"detail": "Not Found"}, status_code=404)
            candidate = (resolved_static / full_path).resolve()
            if (
                full_path
                and candidate.is_relative_to(resolved_static)
                and candidate.is_file()
            ):
                return FileResponse(candidate)
            index_file = resolved_static / "index.html"
            if index_file.is_file():
                return FileResponse(index_file)
            return JSONResponse({"detail": "Not Found"}, status_code=404)

    return app


app = create_app()
