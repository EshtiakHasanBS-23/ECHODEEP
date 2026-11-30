# ECHODEEP is a static HTML5 game (no build step), so a tiny nginx image serves it.
FROM nginx:1.27-alpine

# Game files only. Tests, screenshots and node_modules are excluded via .dockerignore.
COPY index.html style.css /usr/share/nginx/html/
COPY js/ /usr/share/nginx/html/js/

EXPOSE 80

# Lets `docker compose ps` show whether the server is answering.
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
