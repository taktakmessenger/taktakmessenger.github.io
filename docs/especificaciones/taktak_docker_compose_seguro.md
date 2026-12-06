# TakTak — Docker Compose Seguro

Versión endurecida de la infraestructura local/servidor para **TakTak**:

- **Sin credenciales fijas**: todas las contraseñas se exigen desde `.env` (`:?` falla al arrancar si falta alguna).
- **Redis protegido**: requiere contraseña (`--requirepass`).
- **Puertos restringidos a `127.0.0.1`**: evita exponer Postgres, Redis y MinIO a Internet. (En producción, elimina las secciones `ports:` de Postgres y Redis para que solo sean accesibles desde la red interna `taktak_internal`.)
- **Bucket de MinIO privado**: `taktak-videos` queda sin acceso anónimo público (`none`); los videos se sirven únicamente con URLs prefirmadas o a través de CDN/proxy autorizado.
- **Privilegios mínimos**: `no-new-privileges:true` en los contenedores.

---

## 1. `docker-compose.yml`

```yaml
version: "3.8"

services:
  postgres:
    image: postgres:15-alpine
    container_name: taktak_postgres
    restart: unless-stopped
    security_opt:
      - no-new-privileges:true
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-taktak}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?Define POSTGRES_PASSWORD en .env}
      POSTGRES_DB: ${POSTGRES_DB:-taktak}
    ports:
      - "127.0.0.1:5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    networks:
      - taktak_internal
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER:-taktak} -d ${POSTGRES_DB:-taktak}"]
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: taktak_redis
    restart: unless-stopped
    security_opt:
      - no-new-privileges:true
    command: ["redis-server", "--appendonly", "yes", "--requirepass", "${REDIS_PASSWORD:?Define REDIS_PASSWORD en .env}"]
    ports:
      - "127.0.0.1:6379:6379"
    volumes:
      - redisdata:/data
    networks:
      - taktak_internal
    healthcheck:
      test: ["CMD-SHELL", "redis-cli -a \"$REDIS_PASSWORD\" ping | grep -q PONG"]
      interval: 5s
      timeout: 5s
      retries: 5
    environment:
      REDIS_PASSWORD: ${REDIS_PASSWORD:?Define REDIS_PASSWORD en .env}

  minio:
    image: minio/minio:RELEASE.2024-11-07T00-52-20Z
    container_name: taktak_minio
    restart: unless-stopped
    security_opt:
      - no-new-privileges:true
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: ${MINIO_ROOT_USER:?Define MINIO_ROOT_USER en .env}
      MINIO_ROOT_PASSWORD: ${MINIO_ROOT_PASSWORD:?Define MINIO_ROOT_PASSWORD en .env}
    ports:
      - "127.0.0.1:9000:9000"
      - "127.0.0.1:9001:9001"
    volumes:
      - miniodata:/data
    networks:
      - taktak_internal
    healthcheck:
      test: ["CMD", "mc", "ready", "local"]
      interval: 5s
      timeout: 5s
      retries: 5

  minio-init:
    image: minio/mc:latest
    container_name: taktak_minio_init
    security_opt:
      - no-new-privileges:true
    depends_on:
      minio:
        condition: service_healthy
    environment:
      MINIO_ROOT_USER: ${MINIO_ROOT_USER:?Define MINIO_ROOT_USER en .env}
      MINIO_ROOT_PASSWORD: ${MINIO_ROOT_PASSWORD:?Define MINIO_ROOT_PASSWORD en .env}
      S3_BUCKET: ${S3_BUCKET:-taktak-videos}
    networks:
      - taktak_internal
    entrypoint: >
      /bin/sh -c "
      /usr/bin/mc alias set local http://minio:9000 \"$MINIO_ROOT_USER\" \"$MINIO_ROOT_PASSWORD\";
      /usr/bin/mc mb --ignore-existing local/\"$S3_BUCKET\";
      /usr/bin/mc anonymous set none local/\"$S3_BUCKET\";
      exit 0;
      "

  ffmpeg:
    image: jrottenberg/ffmpeg:4.4-ubuntu
    container_name: taktak_ffmpeg
    restart: unless-stopped
    security_opt:
      - no-new-privileges:true
    entrypoint: ["sleep", "infinity"]
    volumes:
      - tempvideos:/tmp/videos
    networks:
      - taktak_internal

networks:
  taktak_internal:
    driver: bridge

volumes:
  pgdata:
  redisdata:
  miniodata:
  tempvideos:
```

---

## 2. Plantilla `.env.example` (no subir `.env` a Git)

Genera cada contraseña con `openssl rand -base64 32` antes de levantar los servicios:

```env
POSTGRES_USER=taktak
POSTGRES_PASSWORD=REEMPLAZAR_CON_CLAVE_ALEATORIA_32_CHARS
POSTGRES_DB=taktak

REDIS_PASSWORD=REEMPLAZAR_CON_CLAVE_ALEATORIA_32_CHARS

MINIO_ROOT_USER=taktak_storage_admin
MINIO_ROOT_PASSWORD=REEMPLAZAR_CON_CLAVE_ALEATORIA_32_CHARS
S3_BUCKET=taktak-videos

JWT_SECRET=REEMPLAZAR_CON_CLAVE_ALEATORIA_64_CHARS
```
