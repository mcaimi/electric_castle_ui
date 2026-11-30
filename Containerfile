# Web UI image: builds the SPA with Node, then serves it from Debian with nginx.
# /ui-api is proxied to the control plane (electric_castle_ctrlplane), which holds the API keys.
#
#   podman build -t ec-ui -f Containerfile .
#   podman run -p 8080:8080 -e EC_CTRLPLANE_URL=http://ctrlplane:8900 ec-ui

ARG NODE_IMAGE=docker.io/library/node:24-slim
ARG RUNTIME_IMAGE=docker.io/library/debian:latest

# --- build stage -----------------------------------------------------------
FROM ${NODE_IMAGE} AS builder

WORKDIR /src/web

# Dependencies first, so this layer is cached until the lockfile changes.
COPY web/package.json web/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund

COPY web/ ./
RUN npm run build

# --- runtime stage ---------------------------------------------------------
FROM ${RUNTIME_IMAGE}

RUN apt-get update \
    && apt-get install -y --no-install-recommends nginx gettext-base \
    && rm -rf /var/lib/apt/lists/* /etc/nginx/sites-enabled /etc/nginx/conf.d

COPY container/nginx.conf.template /etc/nginx/nginx.conf.template
COPY --chmod=0755 container/entrypoint.sh /usr/local/bin/ec-ui-entrypoint
COPY --from=builder /src/web/dist /usr/share/ec-ui

# Control plane base URL (scheme, host, port; no path).
ENV EC_CTRLPLANE_URL=http://ctrlplane:8900

# Unprivileged: nginx writes its pid, temp files and rendered config under /tmp only,
# so any UID works (including arbitrary UIDs assigned by OpenShift).
USER www-data
EXPOSE 8080

ENTRYPOINT ["/usr/local/bin/ec-ui-entrypoint"]
