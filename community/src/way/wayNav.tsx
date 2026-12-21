import React from "react";
import { Cpu, GraduationCap, PenTool, Users, Wrench } from "lucide-react";
import type { V2Module } from "../data/v2PageCatalog";

/**
 * 全站唯一导航源（v8.18）：
 * 浏览模式（WayShell 顶栏/移动端 tab）与三栏工作区（JoyceShell 左栏）
 * 共用这份数组。新增一级入口只改这里，两个模式自动同步；
 * 移除某个模式不影响另一模式，也不影响路由与数据。
 */
export const NAV_ITEMS: {
  label: string;
  route: string;
  module: V2Module;
  icon: React.ReactNode;
}[] = [
  { label: "阿吉社区", route: "/", module: "community", icon: <Users size={16} /> },
  { label: "AI 学习", route: "/learning", module: "learning", icon: <GraduationCap size={16} /> },
  { label: "AI 能力", route: "/capabilities", module: "capabilities", icon: <Wrench size={16} /> },
  /* v8.23：阿吉创作与 AI 硬件换位，内容板块排在最后；v8.42 定名「阿吉创作」（讨论稿 V1.4，用户确认） */
  { label: "AI 硬件", route: "/hardware", module: "hardware", icon: <Cpu size={16} /> },
  { label: "阿吉创作", route: "/creation", module: "creation", icon: <PenTool size={16} /> },
];
