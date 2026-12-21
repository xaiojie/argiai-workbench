
  import { createRoot } from "react-dom/client";
  import App from "./app/App.tsx";
  import WayApp from "./way/WayApp.tsx";
  import "./styles/index.css";

  // 默认渲染 way 皮肤；加 ?skin=v8 可回退到 V8 原有界面（同一套数据与路由）
  const skin = new URLSearchParams(window.location.search).get("skin");
  createRoot(document.getElementById("root")!).render(
    skin === "v8" ? <App /> : <WayApp />,
  );
