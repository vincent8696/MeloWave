#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
MeloWave 一键推送到 GitHub
用法：把 GitHub Personal Access Token 作为参数，或运行后按提示粘贴。

脚本自动完成：
  1. 校验 token 有效性
  2. 若仓库 MeloWave 不存在则自动创建（公开仓库）
  3. 配置 git remote（临时带 token）
  4. 推送 main 分支
  5. 清除 remote 中的 token（安全）
  6. 输出仓库地址与后续升级指引

token 需要 repo 权限：https://github.com/settings/tokens/new
"""
import json
import subprocess
import sys
import urllib.error
import urllib.request

OWNER = "vincent8696"
REPO = "MeloWave"
BRANCH = "main"
API = "https://api.github.com"
REMOTE_CLEAN = f"https://github.com/{OWNER}/{REPO}.git"


def out(msg=""):
    print(msg, flush=True)


def api_request(method, path, token, payload=None):
    url = API + path
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", "Bearer " + token)
    req.add_header("Accept", "application/vnd.github+json")
    req.add_header("X-GitHub-Api-Version", "2022-11-28")
    req.add_header("User-Agent", "MeloWave-Push")
    if data:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            body = resp.read().decode("utf-8")
            return resp.status, (json.loads(body) if body else {})
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        try:
            return e.code, json.loads(body)
        except Exception:
            return e.code, {"message": body[:300]}


def run_git(args):
    return subprocess.run(["git"] + args, check=True, text=True,
                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT)


def main():
    out("=" * 60)
    out("  MeloWave 一键推送到 GitHub")
    out("=" * 60)
    out()

    token = None
    if len(sys.argv) > 1:
        token = sys.argv[1].strip()
    if not token:
        out("获取 token（勾选 repo 权限）：")
        out("  https://github.com/settings/tokens/new")
        out()
        try:
            token = input("请粘贴 token 后回车：").strip()
        except EOFError:
            token = ""
    if not token:
        out("[取消] 未提供 token")
        return 1

    # 1. 校验 token
    out("[1/5] 校验 token ...")
    code, info = api_request("GET", "/user", token)
    if code != 200:
        out(f"[失败] token 无效或网络异常：HTTP {code} - {info.get('message', '')}")
        return 1
    out(f"      认证为 {info.get('login')}")

    # 2. 检查仓库，不存在则创建
    out(f"[2/5] 检查仓库 {OWNER}/{REPO} ...")
    code, repo = api_request("GET", f"/repos/{OWNER}/{REPO}", token)
    if code == 200:
        out("      仓库已存在，直接使用")
    elif code == 404:
        out("      仓库不存在，正在创建 ...")
        code, repo = api_request(
            "POST", "/user/repos", token,
            {
                "name": REPO,
                "description": "原创 Windows 桌面音乐播放器：本地曲库 / 逐字歌词 / 10段均衡器 / 歌单管理",
                "private": False,
                "auto_init": False,
            },
        )
        if code == 201:
            out("      仓库创建成功")
        else:
            out(f"[失败] 创建仓库失败：HTTP {code} - {repo.get('message', '')}")
            return 1
    else:
        out(f"[失败] 检查仓库失败：HTTP {code} - {repo.get('message', '')}")
        return 1

    # 3. 配置 remote（临时带 token）
    out("[3/5] 配置 git remote ...")
    remote_auth = f"https://{token}@github.com/{OWNER}/{REPO}.git"
    try:
        run_git(["remote", "remove", "origin"])
    except subprocess.CalledProcessError:
        pass
    run_git(["remote", "add", "origin", remote_auth])
    run_git(["branch", "-M", BRANCH])

    # 4. 推送
    out("[4/5] 推送源码 ...")
    try:
        result = run_git(["push", "-u", "origin", BRANCH])
        out(result.stdout.strip())
    except subprocess.CalledProcessError as e:
        out("[失败] 推送失败：")
        out(e.stdout.strip())
        # 失败也清除 token
        try:
            run_git(["remote", "remove", "origin"])
            run_git(["remote", "add", "origin", REMOTE_CLEAN])
        except subprocess.CalledProcessError:
            pass
        return 1

    # 5. 清除 token
    out("[5/5] 清除 remote 中的 token ...")
    run_git(["remote", "remove", "origin"])
    run_git(["remote", "add", "origin", REMOTE_CLEAN])
    out("      已清除")

    out()
    out("=" * 60)
    out("  完成！仓库地址：")
    out(f"  https://github.com/{OWNER}/{REPO}")
    out()
    out("  安全提醒：请到以下地址把刚才的 token 作废（Revoke）：")
    out("  https://github.com/settings/tokens")
    out("=" * 60)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        out("\n[取消] 用户中断")
        sys.exit(130)
