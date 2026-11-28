# The archie-platform dashboard: static files served by unprivileged nginx.
# Build: docker build --build-arg VERSION=v0.1.0 -t archie-frontend:v0.1.0 .

FROM node:24-trixie-slim AS build
WORKDIR /src
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile
COPY . .
RUN pnpm run build

FROM nginxinc/nginx-unprivileged:1.29-alpine
ARG VERSION=dev
ARG REVISION=unknown
LABEL org.opencontainers.image.title="archie-frontend" \
      org.opencontainers.image.description="The archie-platform dashboard" \
      org.opencontainers.image.source="https://github.com/archie-platform/archie-frontend" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${REVISION}"
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html
EXPOSE 8080
