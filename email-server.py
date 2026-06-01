#!/usr/bin/env python3
"""
留言邮件转发服务 — 通过 QQ邮箱 SMTP 发送留言到指定邮箱
启动: python3 email-server.py
默认端口: 5099

前置条件：
  1. 登录 QQ邮箱 → 设置 → 账户 → POP3/SMTP服务 → 开启
  2. 获取 16 位授权码
  3. 设置环境变量: export QQ_SMTP_AUTH_CODE="你的授权码"
"""

import json
import smtplib
import os
import sys
from http.server import HTTPServer, BaseHTTPRequestHandler
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from datetime import datetime

# ============ 配置 ============
SMTP_HOST = "smtp.qq.com"
SMTP_PORT = 465
SENDER_EMAIL = "2269593809@qq.com"  # 发件人（也是收件人）
RECEIVER_EMAIL = "2269593809@qq.com"
AUTH_CODE = os.environ.get("QQ_SMTP_AUTH_CODE", "")
PORT = int(os.environ.get("PORT", "5099"))

# ============ HTTP Handler ============
class EmailHandler(BaseHTTPRequestHandler):

    def do_OPTIONS(self):
        """CORS preflight"""
        self._set_cors()
        self.send_response(204)
        self.end_headers()

    def do_POST(self):
        if self.path != "/send-message":
            self._json_response(404, {"ok": False, "error": "Not found"})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            body = self.rfile.read(length)
            data = json.loads(body)
        except (json.JSONDecodeError, ValueError):
            self._json_response(400, {"ok": False, "error": "无效的 JSON"})
            return

        name = data.get("name", "").strip()
        email = data.get("email", "").strip()
        location_ = data.get("location", "").strip()
        content = data.get("content", "").strip()
        page = data.get("page", "")

        if not name or not content:
            self._json_response(400, {"ok": False, "error": "昵称和留言内容不能为空"})
            return

        if not AUTH_CODE:
            self._json_response(500, {"ok": False, "error": "服务器未配置 SMTP 授权码"})
            return

        try:
            self._send_email(name, email, location_, content, page)
            print(f"[{datetime.now():%H:%M:%S}] ✅ 邮件已发送 — {name}: {content[:40]}...")
            self._json_response(200, {"ok": True})
        except smtplib.SMTPAuthenticationError:
            print(f"[{datetime.now():%H:%M:%S}] ❌ SMTP 认证失败，检查授权码")
            self._json_response(500, {"ok": False, "error": "SMTP 认证失败"})
        except Exception as exc:
            print(f"[{datetime.now():%H:%M:%S}] ❌ 发送失败: {exc}")
            self._json_response(500, {"ok": False, "error": str(exc)})

    def _send_email(self, name, email, location_, content, page):
        subject = f"📬 旅行攻略留言 — 来自 {name}"
        body = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"></head>
<body style="font-family: 'Microsoft YaHei', sans-serif; max-width:600px; margin:0 auto; padding:20px; background:#f8fafb;">
<div style="background:#fff; border-radius:16px; padding:30px; box-shadow:0 4px 24px rgba(0,0,0,0.06);">
  <h2 style="color:#0EA5A0; margin-top:0;">📬 新的旅行留言</h2>
  <table style="width:100%; border-collapse:collapse;">
    <tr><td style="padding:8px 0; color:#64748B; width:60px;">昵称</td><td style="padding:8px 0; color:#1E293B; font-weight:500;">{_esc(name)}</td></tr>
    <tr><td style="padding:8px 0; color:#64748B;">邮箱</td><td style="padding:8px 0; color:#1E293B;">{_esc(email or '未提供')}</td></tr>
    <tr><td style="padding:8px 0; color:#64748B;">所在地</td><td style="padding:8px 0; color:#1E293B;">{_esc(location_ or '未提供')}</td></tr>
    <tr><td style="padding:8px 0; color:#64748B;">时间</td><td style="padding:8px 0; color:#1E293B;">{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}</td></tr>
    <tr><td style="padding:8px 0; color:#64748B;">页面</td><td style="padding:8px 0; color:#1E293B; font-size:12px;">{_esc(page)}</td></tr>
  </table>
  <div style="background:#F0FDFA; border-radius:12px; padding:20px; margin-top:16px; border-left:4px solid #0EA5A0;">
    <p style="color:#334155; line-height:1.8; margin:0; white-space:pre-wrap;">{_esc(content)}</p>
  </div>
  <p style="color:#94A3B8; font-size:12px; margin-top:24px; text-align:center;">此邮件由旅途攻略留言板自动发送</p>
</div>
</body></html>"""

        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"旅途攻略留言板 <{SENDER_EMAIL}>"
        msg["To"] = RECEIVER_EMAIL
        msg.attach(MIMEText(body, "html", "utf-8"))

        with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, timeout=15) as server:
            server.login(SENDER_EMAIL, AUTH_CODE)
            server.sendmail(SENDER_EMAIL, [RECEIVER_EMAIL], msg.as_string())

    def _set_cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _json_response(self, status, data):
        self.send_response(status)
        self._set_cors()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.end_headers()
        self.wfile.write(json.dumps(data, ensure_ascii=False).encode("utf-8"))

    def log_message(self, format, *args):
        pass  # 禁用默认日志，用自己的


def _esc(text):
    """简单 HTML 转义"""
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def main():
    if not AUTH_CODE:
        print("⚠️  未设置 QQ_SMTP_AUTH_CODE 环境变量！")
        print("   请先执行: export QQ_SMTP_AUTH_CODE=\"你的16位授权码\"")
        print("   获取授权码: QQ邮箱 → 设置 → 账户 → POP3/SMTP服务 → 开启 → 生成授权码")
        print()

    server = HTTPServer(("0.0.0.0", PORT), EmailHandler)
    print(f"🚀 邮件转发服务已启动 — http://localhost:{PORT}")
    print(f"   前端 POST → http://localhost:{PORT}/send-message")
    print(f"   按 Ctrl+C 停止")
    print()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n👋 已停止")
        server.shutdown()


if __name__ == "__main__":
    main()
