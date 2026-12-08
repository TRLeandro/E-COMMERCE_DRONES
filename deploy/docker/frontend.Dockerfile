# ==============================================================================
# Frontend Angular 22 + Nginx Proxy Reverso - Build multi-stage
# ==============================================================================
FROM docker.io/library/node:24-alpine AS builder

WORKDIR /app

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build -- --configuration production

# ------------------------------------------------------------------------------
# Runtime Nginx servindo a SPA + Proxy Reverso para o Backend interno
# ------------------------------------------------------------------------------
FROM docker.io/library/nginx:1.27-alpine

RUN rm -rf /usr/share/nginx/html/* /etc/nginx/conf.d/default.conf

COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist/ecommerce-drones-frontend/browser/ /usr/share/nginx/html/

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
