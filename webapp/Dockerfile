FROM node:24-slim

WORKDIR /app

COPY . /app

ENV HOST=0.0.0.0
ENV PORT=4173
ENV NODE_NO_WARNINGS=1

EXPOSE 4173

CMD ["node", "backend/src/dev-preview-server.mjs", "--port", "4173", "--host", "0.0.0.0", "--root", "/app"]
