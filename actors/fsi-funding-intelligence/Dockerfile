# Multi-stage Docker build for FSI Funding Intelligence Apify Actor
FROM apify/actor-node:20 AS builder

WORKDIR /usr/src/app

COPY package*.json ./
RUN npm --quiet set progress=false \
 && npm install --no-optional

COPY tsconfig.json ./
COPY src ./src

# Build TypeScript
RUN npm run build \
 && npm prune --production

FROM apify/actor-node:20

WORKDIR /usr/src/app

COPY --from=builder /usr/src/app/package*.json ./
COPY --from=builder /usr/src/app/node_modules ./node_modules
COPY --from=builder /usr/src/app/dist ./dist
COPY .actor ./.actor

CMD ["npm", "start"]
