FROM node:24 AS builder

ARG VITE_API_BASE
ARG VITE_ENVIRONMENT
ARG VITE_WL_API_KEY
ARG VITE_MIXPANEL_TOKEN
ARG VITE_KEYCLOAK_URL
ARG VITE_KEYCLOAK_REALM
ARG VITE_KEYCLOAK_CLIENT_ID

WORKDIR /app
COPY package.json yarn.lock /app/

RUN yarn install --pure-lockfile --non-interactive &&\
    rm -rf /usr/local/share/.cache

COPY . .
RUN yarn build-only
# declared after the install: a new commit must not invalidate the cached yarn install
ARG APP_VERSION=dev
ARG APP_COMMIT=unknown
RUN printf '{"version":"%s", "commit":"%s"}\n' "$APP_VERSION" "$APP_COMMIT" > dist/version.json

FROM nginx:1.25.2-alpine

RUN apk add --no-cache bash

COPY nginx.conf /etc/nginx/nginx.conf
COPY welearn.conf /etc/nginx/conf.d/default.conf
# .inc, not .conf: only welearn.conf includes it, nginx.conf must not load it at http level
COPY security-headers.conf /etc/nginx/conf.d/security-headers.inc

EXPOSE 8080

COPY --from=builder /app/dist/ /usr/share/nginx/html
RUN chown -R nginx:nginx  /usr/share/nginx/html
RUN chown -R nginx:nginx  /etc/nginx/conf.d/

COPY --chown=nginx:nginx interpolate-variables.sh ./interpolate-variables.sh
COPY --chown=nginx:nginx devops-toolbox/scripts/secrets-entrypoint.sh ./secrets-entrypoint.sh
COPY --chown=nginx:nginx ./nginx-entrypoint-interpolate-variables.sh /docker-entrypoint.d/40-interpolate-variables.sh

USER nginx
