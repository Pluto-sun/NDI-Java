# NDI-Java 技术栈与开源许可证清单

核查日期为 2026 年 11 月 23 日，仓库基准为 `main` 的 `49971a8`。前端版本取自 npm 锁文件。后端版本以 Maven 配置和本地可执行 JAR 的实际打包内容交叉核对。部署组件依据仓库配置与本机镜像核查，生产环境的安装版本和镜像摘要需按实际部署记录确认。

## 前端

| 组件 | 版本 | 用途 | 许可证及依据 |
| --- | --- | --- | --- |
| React、React DOM | 19.3.1 | 界面与 DOM 渲染 | MIT · [React LICENSE](https://github.com/facebook/react/blob/main/LICENSE) |
| React Router DOM | 7.18.4 | 页面路由 | MIT · [React Router LICENSE](https://github.com/remix-run/react-router/blob/main/LICENSE.md) |
| @noble/hashes | 2.4.0 | 浏览器端哈希计算 | MIT · [上游 LICENSE](https://github.com/paulmillr/noble-hashes/blob/main/LICENSE) |
| TypeScript | 5.9.3 | 类型检查与编译 | Apache-2.0 · [TypeScript LICENSE](https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt) |
| Vite、@vitejs/plugin-react | 7.3.7、5.2.0 | 开发服务器、构建和 React 插件 | MIT · [Vite](https://github.com/vitejs/vite/blob/main/LICENSE.md)、[React 插件](https://github.com/vitejs/vite-plugin-react/blob/main/LICENSE) |
| Playwright、Prettier | 1.64.1、3.9.10 | 浏览器端到端测试、代码格式检查 | Apache-2.0、MIT · [Playwright](https://github.com/microsoft/playwright/blob/main/LICENSE)、[Prettier](https://github.com/prettier/prettier/blob/main/LICENSE) |

## 后端

| 组件 | 版本 | 用途 | 许可证及依据 |
| --- | --- | --- | --- |
| Spring Boot、Spring Boot Actuator | 3.5.16 | 应用启动、自动配置和健康检查 | Apache-2.0 · [Spring Boot](https://github.com/spring-projects/spring-boot) |
| Spring Framework（MVC、JDBC、事务） | 6.2.19 | HTTP API、数据访问和事务 | Apache-2.0 · [Spring Framework](https://github.com/spring-projects/spring-framework) |
| Spring Security、Spring Data JPA、Spring Modulith | 6.5.11、3.5.13、1.4.13 | 认证授权、持久化、业务模块组织 | Apache-2.0 · [Security](https://github.com/spring-projects/spring-security)、[Data JPA](https://github.com/spring-projects/spring-data-jpa)、[Modulith](https://github.com/spring-projects/spring-modulith) |
| Apache Tomcat（嵌入式） | 10.1.55 | Servlet 和 HTTP 运行容器 | Apache-2.0 · [Tomcat LICENSE](https://github.com/apache/tomcat/blob/10.1.55/LICENSE) |
| Hibernate ORM、Hibernate Validator | 6.6.53.Final、8.0.3.Final | ORM、参数校验 | LGPL-2.1-or-later、Apache-2.0 · [ORM 6.6 发布页](https://hibernate.org/orm/releases/6.6/)、[Hibernate 许可说明](https://hibernate.org/community/license/)，其中「或更高版本」来自该 ORM 源码的许可标头 |
| HikariCP、Micrometer | 6.3.3、1.15.12 | 数据库连接池、运行指标 | Apache-2.0 · [HikariCP](https://github.com/brettwooldridge/HikariCP)、[Micrometer](https://github.com/micrometer-metrics/micrometer) |
| Jackson Core、Jackson Databind | 2.21.4 | JSON 读写 | Apache-2.0 · [Jackson Core](https://github.com/FasterXML/jackson-core)、[Jackson Databind](https://github.com/FasterXML/jackson-databind) |
| Apache POI、Commons Compress、Commons IO | 5.4.1、1.28.0、2.20.0 | Excel 处理、压缩和文件读写 | Apache-2.0 · [POI](https://poi.apache.org/)、[Commons Compress](https://commons.apache.org/proper/commons-compress/)、[Commons IO](https://commons.apache.org/proper/commons-io/) |
| OkHttp | 5.3.2 | HTTP 客户端 | Apache-2.0 · [OkHttp LICENSE](https://github.com/square/okhttp/blob/master/LICENSE.txt) |
| Logback、SLF4J API | 1.5.34、2.0.18 | 日志实现和门面 | EPL-2.0 或 LGPL-2.1-only、MIT · [Logback](https://logback.qos.ch/license.html)、[SLF4J](https://www.slf4j.org/license.html) |

构建和测试另使用 Apache Maven Wrapper 3.3.4 与 Maven 3.9.16（Apache-2.0）、JUnit Jupiter 5.12.2（EPL-2.0）、Testcontainers 1.21.4（MIT）、JaCoCo 0.8.12（EPL-2.0）。这些版本来自 Wrapper 和 Spring Boot 依赖管理配置。 [Maven](https://maven.apache.org/ref/current/license.html) · [JUnit 5](https://github.com/junit-team/junit5) · [Testcontainers](https://github.com/testcontainers/testcontainers-java) · [JaCoCo](https://www.jacoco.org/jacoco/trunk/doc/license.html)

## 数据库、对象存储和部署

| 组件 | 版本或标签 | 用途与核查结果 | 许可证及依据 |
| --- | --- | --- | --- |
| MySQL Community Server | Compose 为 `mysql:8.4`，本机镜像为 8.4.11 | 独立运行的业务关系数据库，8.4 标签可指向不同补丁版本 | GPLv2，社区版附其他组件的许可信息 · [Oracle MySQL 8.4 社区版手册](https://docs.oracle.com/cd/E17952_01/mysqld-8.4-license-gpl-en/index.html) |
| MySQL Connector/J Community | 9.7.0 | JDBC 驱动，已打入后端 JAR | GPLv2，附额外链接许可和 Universal FOSS Exception 1.0 · [该版本 Oracle 许可文本](https://docs.oracle.com/cd/E17952_01/connector-j-9.7-license-gpl-en/licensing-information.html) |
| Flyway Core、Flyway MySQL | 11.7.2 | 建表和数据库迁移 | Apache-2.0 · [Flyway 上游](https://github.com/flyway/flyway)，同版本 JAR 和源码许可已核对 |
| MinIO Server | `RELEASE.2025-01-20T14-49-07Z` | 附件对象存储。Compose 使用 `netiedge/minio`，并锁定镜像摘要 | GNU AGPL v3.0。镜像基础层及随附组件各有许可 · [MinIO 对应版本 NOTICE](https://github.com/minio/minio/blob/RELEASE.2025-01-20T14-49-07Z/NOTICE)、[镜像发布者](https://hub.docker.com/r/netiedge/minio/tags) |
| MinIO Java SDK | 9.0.3 | 后端通过 S3 兼容 API 访问对象存储 | Apache-2.0 · [SDK LICENSE](https://github.com/minio/minio-java/blob/master/LICENSE)，同版本 Maven POM 已核对 |
| Eclipse Temurin / OpenJDK | Java 21，容器基础镜像 `eclipse-temurin:21-jre` | Java 运行环境 | GPLv2 with Classpath Exception · [Adoptium 许可说明](https://adoptium.net/docs/faq/) |
| NGINX Open Source | 部署脚本使用宿主机版本，仓库未锁定版本 | 前端静态资源服务和反向代理 | BSD-2-Clause · [NGINX 官方说明](https://nginx.org/en/) |

## 交付时需要核对的事项

**重点复核实际打入 JAR 的 Connector/J。** Oracle 文本中的 Universal FOSS Exception 1.0 有适用条件。若向第三方交付闭源系统，请依据整体交付方式核对驱动的许可条件、例外是否适用，以及是否需要商业授权。当前常规发布脚本打包应用 JAR、前端静态产物和部署脚本。随包交付 MySQL 或 MinIO 镜像时，需另核对镜像、基础层及附带工具。 [Oracle Connector/J 许可](https://docs.oracle.com/cd/E17952_01/connector-j-9.7-license-gpl-en/licensing-information.html) · [Oracle OEM/ISV 授权说明](https://www.mysql.com/about/legal/licensing/oem/)

**MinIO 服务端与 Java SDK 分别核查。** 对修改版 MinIO 通过网络供用户交互的场景，AGPL 第 13 条要求向这些用户提供取得对应源码的方式。当前应用代码通过 SDK 连接独立对象存储，许可核查应以实际交付的服务端、客户端、镜像和修改情况为准。 [AGPL v3 正文](https://www.gnu.org/licenses/agpl-3.0.html)

**地图边界属于第三方数据。** 项目默认从阿里云 DataV GeoAtlas 地址获取行政区划边界。阿里云文档说明范围选择器的数据来自高德，公开可访问本身不足以确定商用或再分发授权。对外部署、缓存或交付边界文件时，请单独核对数据来源、用途和授权范围。 [阿里云 DataV GeoAtlas](https://help.aliyun.com/zh/datav/datav-6-0/user-guide/datav-geoatlas-widget/)

**发布包许可文件。** 已跟踪的仓库文件中未见 NDI-Java 项目根许可证或汇总的第三方声明，当前发布脚本也没有单独归集第三方声明的步骤。若用于正式交付，应按最终产物生成完整 SBOM，并归集随包依赖各自要求保留的许可证、版权和 NOTICE。本清单覆盖主要组件；本地 JAR 的 `BOOT-INF/lib` 共 104 个嵌套 JAR，包含传递依赖，清单未逐一审查这些依赖及镜像系统包。

## 核查入口

- 前端见 [package.json](../frontend/package.json) 与 [package-lock.json](../frontend/package-lock.json)。
- 后端见 [pom.xml](../pom.xml) 与 [Maven Wrapper](../.mvn/wrapper/maven-wrapper.properties)。
- 部署见 [Compose](../docker/compose.yml)、[Dockerfile](../docker/Dockerfile)、[发布脚本](../scripts/package-release.sh)。
- 外部边界服务地址见 [ProjectMapBoundaryClient.java](../src/main/java/com/pluto/ndi/projects/service/ProjectMapBoundaryClient.java)。
