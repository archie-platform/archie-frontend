# archie-frontend

The archie-platform dashboard: Vue 3, TypeScript, Pinia and Vue Router, with
Tailwind and shadcn-vue. It ships as a static image beside the archie backend.

## Develop

```bash
pnpm install
ARCHIE_DEV_API=http://127.0.0.1:8484 pnpm dev   # Vite on :5173, API proxied to a running backend
pnpm run check                                  # the gate: page catalogue, tests, typecheck, build
pnpm run contract:sync                          # copy the backend contract from an archie-core checkout
```

## Image

```bash
docker build -t archie-frontend .
docker run --rm -p 8080:8080 archie-frontend
```

The image serves the dashboard on port 8080 as a non-root user. Route `/api`,
`/oauth2` and `/hooks` to the backend on the same host, and everything else
to this image.

## License

Copyright 2026 Sam Catlow. Licensed under the [Apache License, Version 2.0](LICENSE). Third-party attributions are in [NOTICE](NOTICE).
