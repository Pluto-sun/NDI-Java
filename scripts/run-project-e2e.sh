#!/bin/bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
log_directory="${NDI_E2E_LOG_DIR:-${PROJECT_DIR}/tmp/e2e-logs}"
export NDI_E2E_AUTH_MODE="${NDI_E2E_AUTH_MODE:-LOCAL_ACTOR}"
lock_directory=/tmp/ndi-java-e2e.lock
lock_owned=false
custom_cmd=""
if [[ "${1:-}" == --exec ]]; then
  if [[ $# -ne 2 || -z "$2" ]]; then
    echo "Usage: $0 --exec 'command'" >&2
    exit 2
  fi
  custom_cmd="$2"
fi
frontend_pid=""
command_pid=""
backend_pid=""
boundary_pid=""
mysql_id=""
minio_id=""
backup_directory=""
runtime_directory=""

stop_tree() {
  local pid="$1" child
  [[ -n "$pid" ]] || return 0
  for child in $(pgrep -P "$pid" 2>/dev/null || true); do
    stop_tree "$child"
  done
  kill "$pid" 2>/dev/null || true
}

cleanup() {
  local result=$?
  trap - EXIT INT TERM
  set +e
  stop_tree "${command_pid}"
  stop_tree "${frontend_pid}"
  [[ -z "${command_pid}" ]] || wait "${command_pid}" 2>/dev/null
  [[ -z "${frontend_pid}" ]] || wait "${frontend_pid}" 2>/dev/null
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
  local id
  for id in "$minio_id" "$mysql_id"; do
    [[ -n "$id" ]] || continue
    # --rm may have removed an unhealthy container before the trap.
    if ! docker rm -fv "$id" >/dev/null && docker container inspect "$id" >/dev/null 2>&1; then
      echo "隔离容器清理失败：$id" >&2
      [[ "$result" != 0 ]] || result=1
    fi
  done
  if [[ -n "${backup_directory}" && "${backup_directory}" == /tmp/ndi-java-e2e-backups.* && -d "${backup_directory}" ]]; then
    find "${backup_directory}" -maxdepth 1 -type f \( -name '*.zip' -o -name '*.partial' \) -delete
    rmdir "${backup_directory}" || echo "隔离备份目录存在其他文件，已保留：${backup_directory}"
  fi
  if [[ "$lock_owned" == true ]]; then
    rm -f "$lock_directory/owner"
    rmdir "$lock_directory"
  fi
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if ! mkdir "$lock_directory" 2>/dev/null; then
  echo "已有验收锁 ${lock_directory}，请确认原验收进程归属后结束；未接管现存服务。" >&2
  exit 1
fi
lock_owned=true
printf 'pid=%s\nworktree=%s\n' "$$" "$PROJECT_DIR" > "$lock_directory/owner"

existing=$(docker ps -aq --filter 'name=^/ndi-java-e2e-')
legacy=$(docker ps -aq --filter label=com.docker.compose.project=ndi-java-e2e)
if [[ -n "$existing$legacy" ]]; then
  echo "已有 ndi-java-e2e 验收容器，请先结束原验收进程再运行。"
  exit 1
fi
ports=(18080 18081 15173 13317 19000)
if [[ "$NDI_E2E_AUTH_MODE" == SESSION ]]; then
  # Only the loopback file proxies in e2e/session/fileEntries.ts may receive signed URLs.
  ports+=(16173 16174)
  export NDI_MINIO_BROWSER_ORIGINS=http://127.0.0.1:16173,http://127.0.0.1:16174
  export NDI_MINIO_SIGNING_REGION=us-east-1
fi
for port in "${ports[@]}"; do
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
boundary_base_url="http://127.0.0.1:18081"
if [[ "${NDI_E2E_LIVE_MAP:-0}" == 1 ]]; then
  boundary_base_url="https://geo.datav.aliyun.com/areas_v3/bound"
  echo "地图联网验收已启用：读取真实边界，业务数据仍使用隔离数据库。"
fi
backup_directory="$(mktemp -d /tmp/ndi-java-e2e-backups.XXXXXXXX)"
mysql_id=$(docker run -d --rm --tmpfs /var/lib/mysql:rw,size=512m \
  --name ndi-java-e2e-mysql -p 127.0.0.1:13317:3306 \
  -e MYSQL_DATABASE=ndi -e MYSQL_USER=ndi -e MYSQL_PASSWORD=ndi_e2e_password \
  -e MYSQL_ROOT_PASSWORD=ndi_e2e_root_password mysql:8.4)
minio_id=$(docker run -d --rm --tmpfs /data:rw,size=256m \
  --name ndi-java-e2e-minio -p 127.0.0.1:19000:9000 \
  -e MINIO_ROOT_USER=ndi_e2e_admin -e MINIO_ROOT_PASSWORD=ndi_e2e_minio_password \
  netiedge/minio:RELEASE.2025-01-20T14-49-07Z@sha256:e6c282005f6c8496256f8fd07e9a8b82073344c217ea87436d9af888db67eb0e \
  server /data --console-address ":9001")

# MySQL 初始化期间 socket 已可用，必须等 TCP 应用库与 MinIO 均就绪。
deadline=$((SECONDS + 90))
until docker exec -e MYSQL_PWD=ndi_e2e_password "$mysql_id" mysql --protocol=TCP \
    -h 127.0.0.1 -undi -D ndi -e 'SELECT 1' >/dev/null 2>&1 &&
    curl -fsS --max-time 3 http://127.0.0.1:19000/minio/health/live >/dev/null 2>&1; do
  if (( SECONDS >= deadline )) || ! docker inspect "$mysql_id" "$minio_id" >/dev/null 2>&1; then
    echo "隔离 MySQL 或 MinIO 未就绪。" >&2
    exit 1
  fi
  sleep 2
done

NDI_DATASOURCE_URL='jdbc:mysql://127.0.0.1:13317/ndi?serverTimezone=UTC' \
NDI_DATASOURCE_USERNAME=ndi NDI_DATASOURCE_PASSWORD=ndi_e2e_password \
NDI_MINIO_SAME_ORIGIN=true NDI_MINIO_BUCKET=ndi-documents NDI_MINIO_ENDPOINT=http://127.0.0.1:19000 NDI_MINIO_PUBLIC_ENDPOINT=http://127.0.0.1:19000 \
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

docker exec -i -e MYSQL_PWD=ndi_e2e_password "$mysql_id" \
  mysql --default-character-set=utf8mb4 -undi ndi < scripts/seed-local-project-demo.sql
docker exec -i -e MYSQL_PWD=ndi_e2e_password "$mysql_id" \
  mysql --default-character-set=utf8mb4 -undi ndi < scripts/seed-project-e2e.sql
docker exec -i -e MYSQL_PWD=ndi_e2e_password "$mysql_id" \
  mysql --default-character-set=utf8mb4 -undi ndi < scripts/seed-project-history-e2e.sql
if [[ "${NDI_E2E_AUTH_MODE:-LOCAL_ACTOR}" == SESSION ]]; then
  docker exec -i -e MYSQL_PWD=ndi_e2e_password "$mysql_id" \
    mysql --default-character-set=utf8mb4 -undi ndi < scripts/seed-session-e2e.sql
fi

if [[ -n "$custom_cmd" ]]; then
  cd frontend
  NDI_MINIO_ENDPOINT=http://127.0.0.1:19000 NDI_MINIO_BUCKET=ndi-documents NDI_DEV_API_TARGET=http://127.0.0.1:18080 NDI_FRONTEND_HOST=127.0.0.1 \
    node node_modules/vite/bin/vite.js --port 15173 --strictPort \
    > "${log_directory}/frontend.log" 2>&1 &
  frontend_pid=$!
  ready=false
  for attempt in {1..60}; do
    if ! kill -0 "${frontend_pid}" 2>/dev/null; then
      echo "验收前端启动失败，请查看 ${log_directory}/frontend.log。"
      exit 1
    fi
    if curl -fsS http://127.0.0.1:15173 >/dev/null 2>&1; then
      ready=true
      break
    fi
    sleep 1
  done
  [[ "$ready" == true ]] || { echo "验收前端未就绪。"; exit 1; }
  cd "${PROJECT_DIR}"
  node .agents/skills/verify-ndi-java/helpers/doctor.mjs
  export NDI_E2E_BACKEND_URL=http://127.0.0.1:18080
  export NDI_E2E_FRONTEND_URL=http://127.0.0.1:15173
  export NDI_E2E_MYSQL_PORT=13317
  bash -lc "$custom_cmd" &
  command_pid=$!
  wait "$command_pid"
else
  cd frontend
  NDI_E2E_ENABLED=1 npm run test:e2e -- "$@"
fi
