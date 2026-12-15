# Recipe for building the screener into a container image, used by the
# hosting platform. It installs everything, builds the web page, and starts
# the server, which then serves both the API and the page on one port.

FROM node:22-slim

WORKDIR /app

# Install dependencies first: Docker caches this step, so later builds are
# fast as long as package.json / package-lock.json don't change.
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci

# Then copy the code and build the web page into client/dist.
COPY . .
RUN npm run build

ENV NODE_ENV=production
# Most platforms set PORT themselves; 3000 is the fallback.
ENV PORT=3000
EXPOSE 3000

CMD ["npm", "start"]
