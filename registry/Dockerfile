FROM python:3.12-slim-bookworm
COPY --from=ghcr.io/astral-sh/uv:0.13.13 /uv /bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PATH=/app/.venv/bin:$PATH
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY boards.py spider.py ./
RUN useradd --system --uid 10001 registry && mkdir /registry && chown registry /registry
USER registry
ENV BOARD_REGISTRY_PATH=/registry/boards.json
CMD ["python", "spider.py", "--watch"]
