"""确定性 ThinPolicy 权限矩阵与安全确认门风险分级器（彻底弃用 argicore 影子壳）。"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any


@dataclass
class AuthzDecision:
    subject: str
    action: str
    resource: str
    allowed: bool
    reason: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class RiskAssessment:
    requires_approval: bool
    risk_level: str          # low | medium | high
    action: str
    title: str
    reason: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


class ThinPolicy:
    name = "thin-policy"

    def __init__(
        self,
        roles: dict[str, list[str]],
        tools: dict[str, list[str]],
        high_risk: dict[str, Any] | None = None,
        default_allow: bool = False,
    ):
        self.roles = {k: list(v) for k, v in (roles or {}).items()}
        self.tools = {k: list(v) for k, v in (tools or {}).items()}
        self.high_risk = high_risk or {}
        self.default_allow = default_allow

    def grants(self, subject: str) -> list[str]:
        return self.roles.get(subject, self.roles.get("assistant", []))

    def can(self, subject: str, action: str, resource: str) -> bool:
        grants = self.grants(subject)
        if "*" in grants:
            return True
        if action not in grants:
            return False
        required = self.tools.get(resource)
        if required and not any(req in grants for req in required):
            return False
        return True

    def authorize(self, subject: str, action: str, resource: str) -> AuthzDecision:
        allowed = self.can(subject, action, resource)
        return AuthzDecision(
            subject=subject,
            action=action,
            resource=resource,
            allowed=allowed,
            reason=None if allowed else "CAPABILITY_ACTION_NOT_ALLOWED",
        )

    def assess_tool_risk(self, tool_name: str, args: dict[str, Any] | None = None, *, file_exists: bool = False) -> RiskAssessment:
        """判定一次工具调用是否必须进入高危安全确认门。"""
        args = args or {}
        hr_tools = set(self.high_risk.get("tools") or ["delete_file", "run_command"])

        if tool_name == "delete_file":
            target = str(args.get("path") or "")
            return RiskAssessment(
                requires_approval=True,
                risk_level="high",
                action="file.delete",
                title=f"删除工作区文件：{target or '(未指定)'}",
                reason="删除文件不可逆，需人工确认后执行",
            )

        if tool_name == "write_file" and file_exists and self.high_risk.get("require_approval_on_overwrite", False):
            target = str(args.get("path") or "")
            return RiskAssessment(
                requires_approval=True,
                risk_level="medium",
                action="file.overwrite",
                title=f"覆盖已有文件：{target}",
                reason="目标文件已存在，覆写将替换原内容，需人工确认",
            )

        if tool_name == "run_command" or tool_name in hr_tools:
            cmd = str(args.get("command") or args.get("cmd") or "")
            patterns = self.high_risk.get("dangerous_shell_patterns") or []
            matched = next((p for p in patterns if p.lower() in cmd.lower()), None)
            reason = f"命中高危终端规则「{matched.strip()}」" if matched else "终端命令属于高危操作，需人工确认"
            return RiskAssessment(
                requires_approval=True,
                risk_level="high",
                action="shell.exec",
                title=f"执行终端命令：{cmd[:80] or tool_name}",
                reason=reason,
            )

        if tool_name.startswith("mcp_") or tool_name.startswith("mcp:"):
            lowered = tool_name.lower()
            keywords = self.high_risk.get("require_approval_on_mcp_write_keywords") or []
            hit = next((kw for kw in keywords if kw in lowered), None)
            if hit:
                return RiskAssessment(
                    requires_approval=True,
                    risk_level="high",
                    action="mcp.write",
                    title=f"调用外部 MCP 写操作：{tool_name}",
                    reason=f"外部工具名称包含写回/外发关键词「{hit}」，需人工确认后放行",
                )

        return RiskAssessment(
            requires_approval=False,
            risk_level="low",
            action="tool.invoke",
            title=f"调用只读/安全工具：{tool_name}",
            reason="低风险操作自动放行",
        )

    def is_destructive_command(self, cmd: str) -> tuple[bool, str]:
        """区分破坏性/越界命令与工作区沙箱内常规脚本检查。"""
        text = (cmd or "").strip()
        low = text.lower()
        base_patterns = [
            "rm -rf", "rm -fr", "rm -r ", "rmdir", "mkfs", "dd if=", "shutdown", "reboot",
            "kill -9", "pkill", "killall", "chmod 777", "chown ", "sudo ", "su ",
            "/etc/passwd", "/etc/shadow", "git push", "drop table", "drop database",
            "truncate table", "curl ", "wget ", "nc ", "netcat", "ssh ", "scp ",
            "docker ", "kubectl ", "systemctl ", "service ", "iptables",
        ]
        custom = [str(p).strip().lower() for p in (self.high_risk.get("dangerous_shell_patterns") or []) if str(p).strip()]
        for pat in [*custom, *base_patterns]:
            if pat and pat in low:
                return True, pat
        return False, ""
