// 仅用于隔离回归，包含已知测试参数，不连接客户平台。
import http from "node:http";
import https from "node:https";
import fs from "node:fs";
import crypto from "node:crypto";
let active = true;
const headers = {
    "Content-Security-Policy":
        "default-src 'self'; script-src 'self'; connect-src 'self' ws:; img-src 'self'",
    "X-Frame-Options": "SAMEORIGIN",
};
http.createServer((req, res) => {
    if (req.url === "/expire") {
        active = false;
        res.end("expired");
        return;
    }
    if (req.url === "/restore") {
        active = true;
        res.end("restored");
        return;
    }
    if (req.url === "/api/v1/auth/me") {
        res.writeHead(
            active &&
                req.headers.cookie === "ndi_session=fixture-session" &&
                !req.headers.authorization &&
                !req.headers["x-ndi-actor-id"]
                ? 204
                : 401,
        );
        res.end();
        return;
    }
    res.writeHead(404);
    res.end();
}).listen(8080, "0.0.0.0");
const server = https.createServer(
    {
        key: fs.readFileSync("/cert/key.pem"),
        cert: fs.readFileSync("/cert/cert.pem"),
    },
    (req, res) => {
        const u = new URL(req.url, "https://studio-dmp.cuiot.cn:18085");
        if (u.pathname.endsWith("/app.js")) {
            res.setHeader("Content-Type", "application/javascript");
            res.end(`import('/studio/publish-app/chunk.js').then(m=>m.run());`);
            return;
        }
        if (u.pathname.endsWith("/chunk.js")) {
            res.setHeader("Content-Type", "application/javascript");
            res.end(
                `export async function run(){const data=await(await fetch('/studio/publish-app/data')).json();document.querySelector('#result').textContent=JSON.stringify(data);const ws=new WebSocket('ws://'+location.host+'/studio/publish-app/ws');ws.onmessage=e=>document.querySelector('#socket').textContent=e.data;document.querySelector('#token').textContent=new URLSearchParams(location.search).has('token')?'入口参数可见':'缺参数';}`,
            );
            return;
        }
        if (u.pathname.endsWith("/style.css")) {
            res.setHeader("Content-Type", "text/css");
            res.end(
                "body{font-family:sans-serif;color:#292029;background:#faf7f8;padding:40px}h1{color:#d82735}",
            );
            return;
        }
        if (u.pathname.endsWith("/image.svg")) {
            res.setHeader("Content-Type", "image/svg+xml");
            res.end(
                '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#d82735"/></svg>',
            );
            return;
        }
        if (u.pathname.endsWith("/redirect")) {
            res.writeHead(302, {
                Location:
                    "https://studio-dmp.cuiot.cn:18085/studio/publish-app/index.html",
            });
            res.end();
            return;
        }
        if (u.pathname.endsWith("/outside")) {
            res.writeHead(302, {
                Location: "https://example.com/?token=fixture-secret",
            });
            res.end();
            return;
        }
        if (u.pathname.endsWith("/secure")) {
            res.setHeader(
                "Set-Cookie",
                "target_cookie=value; Secure; HttpOnly; SameSite=None; Path=/",
            );
            res.end("secure");
            return;
        }
        if (u.pathname.endsWith("/data")) {
            res.setHeader("Content-Type", "application/json");
            res.end(
                JSON.stringify({
                    cookie: req.headers.cookie ?? "",
                    authorization: req.headers.authorization ?? "",
                    actor: req.headers["x-ndi-actor-id"] ?? "",
                    host: req.headers.host,
                    origin: req.headers.origin ?? "",
                    referer: req.headers.referer ?? "",
                }),
            );
            return;
        }
        res.writeHead(200, {
            ...headers,
            "Content-Type": "text/html",
            "Set-Cookie":
                "target_cookie=fixture-target; Domain=studio-dmp.cuiot.cn; Path=/studio/publish-app/; HttpOnly; SameSite=Lax",
        });
        res.end(
            '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>隔离代理验证</title><link rel="stylesheet" href="/studio/publish-app/style.css"><h1>隔离测试驾驶舱</h1><img alt="测试图标" src="/studio/publish-app/image.svg"><p id="token"></p><p id="socket"></p><pre id="result"></pre><script src="/studio/publish-app/app.js"></script></html>',
        );
    },
);
server.on("upgrade", (req, socket) => {
    const accept = crypto
        .createHash("sha1")
        .update(
            req.headers["sec-websocket-key"] +
                "258EAFA5-E914-47DA-95CA-C5AB0DC85B11",
        )
        .digest("base64");
    socket.write(
        "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " +
            accept +
            "\r\n\r\n",
    );
    const msg = Buffer.from("实时连接已代理");
    socket.write(Buffer.concat([Buffer.from([0x81, msg.length]), msg]));
    socket.on("error", () => {});
});
server.listen(18085, "0.0.0.0");
