FROM node:22-slim AS build
WORKDIR /srv/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ .
# Rewrites are resolved at build time: point them at the compose backend service.
ENV CARBONBOQ_API_URL=http://backend:8000 NEXT_STANDALONE=1
RUN npm run build

FROM node:22-slim
WORKDIR /srv/frontend
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /srv/frontend/.next/standalone ./
COPY --from=build /srv/frontend/.next/static ./.next/static
COPY --from=build /srv/frontend/public ./public
EXPOSE 3000
CMD ["node", "server.js"]
