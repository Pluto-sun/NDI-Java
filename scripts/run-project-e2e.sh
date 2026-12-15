#!/bin/zsh
set -eu

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
COMPOSE_FILE="${PROJECT_DIR}/docker/compose.e2e.yml"
log_directory="${NDI_E2E_LOG_DIR:-${PROJECT_DIR}/tmp/e2e-logs}"
backend_pid=""
boundary_pid=""
compose_started=false
backup_directory=""
runtime_directory=""

cleanup() {
  if [[ -n "${backend_pid}" ]] && kill -0 "${backend_pid}" 2>/dev/null; then
    kill "${backend_pid}"
    wait "${backend_pid}" 2>/dev/null || true
  fi
  if [[ -n "${runtime_directory}" && "${runtime_directory}" == /tmp/ndi-java-e2e-runtime.* ]]; then
    rm -f "${runtime_directory}/ndi.jar"
    rmdir "${runtime_directory}"
  fi
  if [[ -n "${boundary_pid}" ]] && kill -0 "${boundary_pid}" 2>/dev/null; then
    kill "${boundary_pid}"
    wait "${boundary_pid}" 2>/dev/null || true
  fi
  if [[ "${compose_started}" == true ]]; then
    docker compose -f "${COMPOSE_FILE}" down --remove-orphans
  fi
  if [[ -n "${backup_directory}" && "${backup_directory}" == /tmp/ndi-java-e2e-backups.* && -d "${backup_directory}" ]]; then
    find "${backup_directory}" -maxdepth 1 -type f \( -name '*.zip' -o -name '*.partial' \) -delete
    rmdir "${backup_directory}" || echo "隔离备份目录存在其他文件，已保留：${backup_directory}"
  fi
}
trap cleanup EXIT INT TERM

if [[ -n "$(docker compose -f "${COMPOSE_FILE}" ps -a -q)" ]]; then
  echo "已有 ndi-java-e2e 验收容器，请先结束原验收进程再运行。"
  exit 1
fi
for port in 18080 18081; do
  if lsof -nP -iTCP:"${port}" -sTCP:LISTEN >/dev/null 2>&1; then
    echo "${port} 端口已被占用，未启动验收服务。"
    exit 1
  fi
done

cd "${PROJECT_DIR}"
if [[ "${NDI_E2E_SKIP_BUILD:-0}" != 1 ]]; then
  ./mvnw -q -DskipTests package
fi
runtime_directory="$(mktemp -d /tmp/ndi-java-e2e-runtime.XXXXXXXX)"
cp target/ndi-0.1.0-SNAPSHOT.jar "${runtime_directory}/ndi.jar"
mkdir -p "${log_directory}"
node scripts/e2e-map-boundary-server.mjs > "${log_directory}/map-boundary.log" 2>&1 &
boundary_pid=$!
boundary_ready=false
for attempt in {1..10}; do
  if ! kill -0 "${boundary_pid}" 2>/dev/null; then
    echo "隔离地图边界服务启动失败，请查看 ${log_directory}/map-boundary.log。"
    exit 1
  fi
  if curl -fsS http://127.0.0.1:18081/health >/dev/null 2>&1; then
    boundary_ready=true
    break
  fi
  sleep 1
done
if [[ "${boundary_ready}" != true ]]; then
  echo "隔离地图边界服务未就绪。"
  exit 1
fi
compose_started=true
boundary_base_url="http://127.0.0.1:18081"
if [[ "${NDI_E2E_LIVE_MAP:-0}" == 1 ]]; then
  boundary_base_url="https://geo.datav.aliyun.com/areas_v3/bound"
  echo "地图联网验收已启用：读取真实边界，业务数据仍使用隔离数据库。"
fi
backup_directory="$(mktemp -d /tmp/ndi-java-e2e-backups.XXXXXXXX)"
docker compose -f "${COMPOSE_FILE}" up -d --wait --wait-timeout 90

NDI_DATASOURCE_URL='jdbc:mysql://127.0.0.1:13317/ndi?serverTimezone=UTC' \
NDI_DATASOURCE_USERNAME=ndi NDI_DATASOURCE_PASSWORD=ndi_e2e_password \
NDI_MINIO_ENDPOINT=http://127.0.0.1:19000 NDI_MINIO_PUBLIC_ENDPOINT=http://127.0.0.1:19000 \
NDI_MINIO_ACCESS_KEY=ndi_e2e_admin NDI_MINIO_SECRET_KEY=ndi_e2e_minio_password \
NDI_APPROVAL_REMINDERS_ENABLED=false NDI_PROJECT_INACTIVITY_ENABLED=false \
NDI_BACKUP_ENABLED=true NDI_BACKUP_DIRECTORY="${backup_directory}" \
NDI_AUTH_MODE=${NDI_E2E_AUTH_MODE:-LOCAL_ACTOR} \
java -jar "${runtime_directory}/ndi.jar" --spring.profiles.active=local --server.port=18080 \
  --ndi.projects.map.boundary-base-url="${boundary_base_url}" \
  > "${log_directory}/backend.log" 2>&1 &
backend_pid=$!

ready=false
for attempt in {1..60}; do
  if ! kill -0 "${backend_pid}" 2>/dev/null; then
    echo "验收服务启动失败，请查看 ${log_directory}/backend.log。"
    exit 1
  fi
  if curl -fsS http://127.0.0.1:18080/actuator/health >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 1
done
if [[ "${ready}" != true ]]; then
  echo "验收服务未就绪，请查看 ${log_directory}/backend.log。"
  exit 1
fi

docker compose -f "${COMPOSE_FILE}" exec -T -e MYSQL_PWD=ndi_e2e_password mysql \
  mysql --default-character-set=utf8mb4 -undi ndi < scripts/seed-local-project-demo.sql
docker compose -f "${COMPOSE_FILE}" exec -T -e MYSQL_PWD=ndi_e2e_password mysql \
  mysql --default-character-set=utf8mb4 -undi ndi < scripts/seed-project-e2e.sql
docker compose -f "${COMPOSE_FILE}" exec -T -e MYSQL_PWD=ndi_e2e_password mysql \
  mysql --default-character-set=utf8mb4 -undi ndi < scripts/seed-project-history-e2e.sql
if [[ "${NDI_E2E_AUTH_MODE:-LOCAL_ACTOR}" == SESSION ]]; then
  docker compose -f "${COMPOSE_FILE}" exec -T -e MYSQL_PWD=ndi_e2e_password mysql \
    mysql --default-character-set=utf8mb4 -undi ndi < scripts/seed-session-e2e.sql
fi

cd frontend
NDI_E2E_ENABLED=1 npm run test:e2e -- "$@"
