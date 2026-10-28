FROM node:24-bookworm@sha256:64af3819f9275802414d7cdc38c27e9d82bd564dec4d4da87d008255d36c63b4
ARG TIPPECANOE_COMMIT=4f2621186acfec33b63ddf636f665623c0fef2dd
RUN apt-get update && apt-get install -y --no-install-recommends gdal-bin python3-gdal make g++ libsqlite3-dev zlib1g-dev git && rm -rf /var/lib/apt/lists/*
RUN git clone https://github.com/felt/tippecanoe.git /tmp/tippecanoe && cd /tmp/tippecanoe && git checkout "$TIPPECANOE_COMMIT" && make -j2 && make install && rm -rf /tmp/tippecanoe
WORKDIR /workspace
COPY package*.json ./
RUN npm ci
COPY . .
CMD ["node", "tools/hazards/import-release.mjs"]
