FROM node:22-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN STANDALONE=1 npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=2909 HOSTNAME=0.0.0.0
COPY --from=build --chown=node /src/.next/standalone ./
COPY --from=build --chown=node /src/.next/static ./.next/static
USER node
EXPOSE 2909
CMD ["node", "server.js"]
