# Development only: see docker-compose-dev.yml
FROM node:26
WORKDIR /usr/src/app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
EXPOSE 8001
