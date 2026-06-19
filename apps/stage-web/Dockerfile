FROM node:24-trixie AS build-stage

WORKDIR /app

ARG VITE_ENABLE_POSTHOG=false
ENV VITE_ENABLE_POSTHOG=${VITE_ENABLE_POSTHOG}

ARG VITE_SERVER_URL=https://api.airi.build
ENV VITE_SERVER_URL=${VITE_SERVER_URL}

RUN apt update && apt install -y ca-certificates curl
RUN update-ca-certificates
RUN apt update && apt install -y \
    build-essential python3 python3-setuptools curl \
    libvips-dev pkg-config \
    libcairo2-dev libpango1.0-dev libjpeg-dev libgif-dev librsvg2-dev

RUN corepack enable

ENV npm_config_sharp_libvips_binary_host=https://npmmirror.com/mirrors/sharp-libvips
ENV npm_config_sharp_binary_host=https://npmmirror.com/mirrors/sharp
ENV npm_config_canvas_binary_host_mirror=https://npmmirror.com/mirrors/canvas

COPY . .
RUN node -e " \
  const fs=require('fs'); \
  let yaml=fs.readFileSync('pnpm-workspace.yaml','utf8'); \
  const skip=['onnxruntime-node','electron','electron-click-drag-plugin','electron-winstaller', \
    '@ffmpeg-installer/darwin-arm64','@ffmpeg-installer/linux-x64','ffmpeg-static', \
    '@discordjs/opus','isolated-vm','node-pty','@anthropic-ai/claude-code']; \
  skip.forEach(pkg => { yaml=yaml.replace(new RegExp('  - ' + pkg.replace(/[.*+?^\${}()|[\\]\\\\]/g,'\\\\\$&') + '\n'), ''); }); \
  fs.writeFileSync('pnpm-workspace.yaml',yaml); \
"
RUN --mount=type=cache,id=pnpm-store,target=/root/.pnpm-store \
    pnpm install --frozen-lockfile

RUN pnpm -F @proj-airi/stage-web run build && \
    pnpm -F @proj-airi/docs run build:base && \
    mv ./docs/.vitepress/dist ./apps/stage-web/dist/docs && \
    pnpm -F @proj-airi/stage-ui run story:build && \
    mv ./packages/stage-ui/.histoire/dist ./apps/stage-web/dist/ui

FROM nginx:stable-alpine AS production-stage

COPY --from=build-stage /app/apps/stage-web/dist /usr/share/nginx/html
EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
