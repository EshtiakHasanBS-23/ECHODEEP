# ECHODEEP is a static HTML5 game (no build step), so a tiny nginx image serves it.
FROM nginx:1.27-alpine

# Game files only. Tests, screenshots and node_modules are excluded via .dockerignore.
COPY index.html style.css /usr/share/nginx/html/
COPY js/ /usr/share/nginx/html/js/
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf

# Stamp every script and stylesheet link with a version made from their contents, so a browser that
# still holds files from an earlier build can never mix them with new ones.
RUN cd /usr/share/nginx/html \
 && v=$(cat style.css js/*.js | md5sum | cut -c1-10) \
 && sed -i -E "s#(src|href)=\"(js/[a-z0-9]+\.js|style\.css)\"#\1=\"\2?v=$v\"#g" index.html \
 && [ "$(grep -c "?v=$v" index.html)" -eq "$(( $(ls js/*.js | wc -l) + 1 ))" ]

EXPOSE 80

# Lets `docker compose ps` show whether the server is answering.
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
