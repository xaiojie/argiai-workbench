import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import WayApp from "./way/WayApp.tsx";
import "./styles/index.css";
import { consumeSsoTicketFromUrl, installCrossDomainLinkBridge } from "./lib/ssoBridge";

// 仅在显式携带 ?skin=v8 时按需懒加载历史 V8 皮肤，彻底从默认首屏包中剔除 700KB+ 冗余代码与动画库
const LegacyV8App = lazy(() => import("./app/App.tsx"));

installCrossDomainLinkBridge("community");

void consumeSsoTicketFromUrl().finally(() => {
  const skin = new URLSearchParams(window.location.search).get("skin");
  createRoot(document.getElementById("root")!).render(
    skin === "v8" ? (
      <Suspense fallback={<div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", color: "#64748b", fontSize: 13 }}>正在加载视图...</div>}>
        <LegacyV8App />
      </Suspense>
    ) : (
      <WayApp />
    ),
  );
});
